// A hull dressed for the camera: the battle's own Blender hulls (view/hull-glb.ts) in a skin with plating, lit
// windows, and damage. A wound scorches and glows where it was hit and cools with time; a hull that breaks is drawn
// once per piece, each piece keeping its part of the length with a torn, white-hot edge and a burning inside.
import * as THREE from "three";
import type { ShipKind, Side } from "../names.ts";
import { SHEETS } from "../view/sheets.ts";
import { sheetModel } from "../view/ships.ts";
import { hullOf } from "../view/hull-glb.ts";
import { NOISE, type Vec } from "./fx.ts";

/** Wounds one hull carries at once; a new one past that takes the oldest's place. */
/** Strikes on a shield still showing at once. */
export const STRIKES = 8;
export const WOUNDS = 10;
/** Battle units a hull is long, and how much of a metre one is. */
export const lengthOf = (kind: ShipKind) => SHEETS[kind].gameLength;
export const unitOf = (kind: ShipKind) => SHEETS[kind].gameLength / SHEETS[kind].length;
export const beamOf = (kind: ShipKind) => SHEETS[kind].beam * unitOf(kind);
export const heightOf = (kind: ShipKind) => SHEETS[kind].height * unitOf(kind);
export const sideOf = (kind: ShipKind): Side => SHEETS[kind].side;

type Uniforms = {
  uT: { value: number };
  /** World to hull metres. */
  uToHull: { value: THREE.Matrix4 };
  /** Hull metres along x this piece keeps. */
  uKeep: { value: THREE.Vector2 };
  /** When it broke (far in the future: it hasn't). */
  uBroke: { value: number };
  uPower: { value: number };
  uWound: { value: THREE.Vector4[] };
  uWoundAt: { value: number[] };
  uLen: { value: number };
  /** The shield: where it was last struck (hull metres, and how hard) and when, how near it is to failing (0 to 1), and
   *  the seconds since it was let go (below 0: it is up). */
  uStrike: { value: THREE.Vector4[] }; uStrikeAt: { value: number[] }; uFail: { value: number }; uFell: { value: number };
  /** The seconds since its strength was moved across, and to which side. */
  uTuned: { value: THREE.Vector2 };
  uWindow: { value: THREE.Color };
};

const HEAD = /* glsl */ `
uniform float uT, uBroke, uPower, uLen; uniform vec2 uKeep; uniform vec4 uWound[${WOUNDS}]; uniform float uWoundAt[${WOUNDS}]; uniform vec3 uWindow;
uniform vec4 uStrike[${STRIKES}]; uniform float uStrikeAt[${STRIKES}], uFail, uFell; uniform vec2 uTuned;
varying vec3 vHull;
${NOISE}
float torn(vec3 p){ vec3 q = floor(p * 46. / uLen); return (fbm(p * 11. / uLen) - .5) * uLen * .2 + (h13(q) - .5) * uLen * .045 + (vnoise(p * 130. / uLen) - .5) * uLen * .02; }
/* The shield, which nobody sees until something touches it: the blow runs out through the plates as a thin front with
   fine light crawling behind it, and is gone. Let go, one last front goes from her nose to her stern. */
float vein(vec3 p){ float a = 1. - abs(2. * fbm(p) - 1.); return pow(a, 26.); }
vec3 ward(vec3 p){
  vec3 q = p / uLen; float light = 0., heat = 0.;
  if (uFell < 0.) for (int i = 0; i < ${STRIKES}; i++) { float age = uT - uStrikeAt[i], k = uStrike[i].w; if (age < 0. || age > 3. || k <= 0.) continue;
    float d = length(q - uStrike[i].xyz / uLen) * (1. + (fbm(q * 22. + float(i)) - .5) * .5), far = k * (.012 + .13 * (1. - exp(-age * 2.4)));
    float front = exp(-pow((d - far) / (.0022 + age * .004), 2.)) * exp(-age * 3.2), behind = smoothstep(far, far * .2, d) * vein(q * 52. + age * .2) * exp(-age * 2.4), core = exp(-d * d * 1500. / (k * k)) * exp(-age * 9.);
    light += k * (front * .42 + behind * .55 + exp(-d * d * 420. / (k * k)) * exp(-age * 3.) * .16 + core * 1.5); }
  /* Moved across: a hairline of light goes over her from the tired side to the fresh one, and that side holds a sheen. */
  if (uFell < 0. && uTuned.x < 5.) { float z = q.z * uTuned.y, at = -.32 + uTuned.x * .3, d = z - at + (fbm(q * 18.) - .5) * .03; light += exp(-pow(d / .0032, 2.)) * .55 + smoothstep(.01, -.01, d) * exp(d * 14.) * vein(q * 48.) * .35 + smoothstep(.0, .2, z) * smoothstep(1.2, 2., uTuned.x) * exp(-uTuned.x * .7) * .07; }
  if (uFell < 0. && uFail > 0.) light += uFail * uFail * vein(q * 40. + vec3(uT * .1, 0., 0.)) * smoothstep(.5, .75, fbm(q * 5. + vec3(uT * .35, uT * .1, 0.))) * .4;
  if (uFell >= 0. && uFell < 4.) { float at = .5 - uFell * .42, d = q.x - at + (fbm(q * 14.) - .5) * .1; light += exp(-pow(d / .0035, 2.)) * .7 + smoothstep(.0, .01, d) * exp(-d * 20.) * vein(q * 48.) * .9; heat = 1.; }
  return mix(vec3(.42, .7, 1.), vec3(1., .55, .24), clamp(uFail * .75 + heat * .4, 0., 1.)) * light;
}
/* Metres inside the piece's nearer torn end (negative: torn away). */
float inside(vec3 p){ float x = p.x + torn(vec3(p.x * .5, p.yz)); return min(x - uKeep.x, uKeep.y - x); }
`;

function skin(src: THREE.MeshStandardMaterial, u: Uniforms): THREE.MeshStandardMaterial {
  const m = src.clone(), dark = /dark|iron/.test(src.name), painted = /accent|trim/.test(src.name);
  m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide;
  m.roughness = dark ? 0.7 : 0.5; m.metalness = painted ? 0.25 : 0.55;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHull; uniform mat4 uToHull;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvHull = (uToHull * modelMatrix * vec4(transformed, 1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${HEAD}
      /* A plate's tone and its seam, on the two axes the face lies along. */
      vec2 plates(vec2 q, float size){ vec2 g = q / size; g.x += floor(g.y) * .37; vec2 c = floor(g), f = fract(g); float h = h13(vec3(c, size));
        if (h > .6) { f.x = fract(f.x * 2.); c.x += .5; h = h13(vec3(c * 2., size + 3.)); }
        vec2 e = min(f, 1. - f) * size, w = fwidth(q) + .35; float seam = 1. - min(smoothstep(0., w.x + .5, e.x * (h > .6 ? .5 : 1.)), smoothstep(0., w.y + .5, e.y));
        return vec2(h, seam * clamp(size / (max(w.x, w.y) * 7.), 0., 1.)); }`)
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nfloat keep = uBroke < 1e8 ? inside(vHull) : 1e6; if (keep < 0.) discard;")
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec3 an = abs(normalize(cross(dFdx(vHull), dFdy(vHull))));
        vec2 q = an.y > .6 ? vHull.xz : an.x > .7 ? vHull.zy : vHull.xy;
        vec2 big = plates(q, 62.), small = plates(q + 7., 15.);
        float grime = fbm(vHull * vec3(.006, .02, .02)), fineFade = clamp(1.4 - fwidth(q.x) * .16, 0., 1.);
        diffuseColor.rgb *= (.8 + big.x * .3) * mix(1., .84 + small.x * .3, fineFade) * (.62 + grime * .62);
        diffuseColor.rgb *= (1. - big.y * .55) * (1. - small.y * .3 * fineFade);
        /* Wounds: soot round each, the metal in it still hot. */
        float hot = 0., soot = 0.;
        for (int i = 0; i < ${WOUNDS}; i++) { float age = uT - uWoundAt[i]; if (age < 0. || uWound[i].w <= 0.) continue;
          float R = uWound[i].w * min(1., .35 + age * 4.), d = length(vHull - uWound[i].xyz) / R + (fbm(vHull * 14. / uWound[i].w) - .5) * .9;
          soot = max(soot, smoothstep(1.5, .55, d)); hot = max(hot, smoothstep(.62, .1, d) * (.25 + .75 * exp(-age * .22)) * (.8 + .2 * sin(uT * 13. + float(i) * 5.))); }
        diffuseColor.rgb *= 1. - soot * .9;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (small.x - .5) * .3 * fineFade + (big.x - .5) * .22 + soot * .4, .2, 1.);")
      .replace("#include <emissivemap_fragment>", /* glsl */ `
        float crack = fbm(vHull * 40. / uLen + 3.);
        if (hot > 0.) totalEmissiveRadiance += burn(hot * (.35 + crack)) * .5;
        if (uFell < 4.) totalEmissiveRadiance += ward(vHull) * 1.6;
        ${dark || painted ? "" : /* glsl */ `/* Lit ports: rows of cells on the sides, one in a few alight, a mean glow once they are too small to draw. */
        if (an.y < .75) { vec2 wq = vec2(an.x > .7 ? vHull.z : vHull.x, vHull.y) / vec2(9., 11.), wc = floor(wq), wf = fract(wq);
          float row = step(.62, h13(vec3(wc.y, 3., 1.))), on = step(.6, h13(vec3(wc, 7.))) * step(.35, vnoise(vec3(wc * .13, 2.)));
          float cell = step(.3, wf.x) * step(wf.x, .7) * step(.35, wf.y) * step(wf.y, .62), sharp = clamp(1.6 - fwidth(wq.x) * 2., 0., 1.);
          float dying = uPower >= .99 ? 1. : step(h13(vec3(wc, 11.)), uPower) * step(.3, fract(sin(floor(uT * 17.) * 12.9 + wc.x) * 43.));
          totalEmissiveRadiance += uWindow * row * on * mix(.09, cell, sharp) * 2.4 * dying * (1. - soot); }`}
        if (uBroke < 1e8) { float age = max(0., uT - uBroke), cool = .05 + .95 * exp(-age * .34);
          float edge = smoothstep(uLen * .03, 0., keep); totalEmissiveRadiance += burn(edge * cool * (crack * 1.9 - .25)) * .3; diffuseColor.rgb *= 1. - smoothstep(uLen * .14, 0., keep) * .8;
          if (!gl_FrontFacing) { float deck = step(.72, fract(vHull.y / 13.)) + step(.8, fract(vHull.x / 17.)); diffuseColor.rgb = vec3(.03);
            totalEmissiveRadiance += burn(smoothstep(uLen * .22, 0., keep) * cool * (crack * 1.7 - .35) * (.8 + .2 * sin(uT * 9. + vHull.x * .1))) * (.35 + .4 * min(1., deck)); } }
        else if (!gl_FrontFacing) diffuseColor.rgb *= .25;`);
  };
  m.customProgramCacheKey = () => `war-hull-${dark || painted ? "plain" : "ports"}`;
  return m;
}

/** The shadow of a broken piece is torn where the piece is. */
function shade(u: Uniforms) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHull; uniform mat4 uToHull;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvHull = (uToHull * modelMatrix * vec4(transformed, 1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${HEAD}`)
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (uBroke < 1e8 && inside(vHull) < 0.) discard;");
  };
  m.customProgramCacheKey = () => "war-hull-shade";
  return m;
}

/** Lit things (drives, lamps) in light the bloom can take hold of, dimming with the ship's power. */
function lamp(src: THREE.Material & { color?: THREE.Color }, u: Uniforms, drive: boolean) {
  const base = (src.color ?? new THREE.Color(1, 1, 1)).clone().multiplyScalar(drive ? 7 : 2.6);
  const m = new THREE.MeshBasicMaterial({ color: base });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHull; uniform mat4 uToHull;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvHull = (uToHull * modelMatrix * vec4(transformed, 1.)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${HEAD}`)
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (uBroke < 1e8 && inside(vHull) < 0.) discard;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= max(.015, uPower * (uPower > .99 ? 1. : step(.45, fract(sin(floor(uT * 15.)) * 43758.5))));");
  };
  m.customProgramCacheKey = () => "war-hull-lamp";
  return m;
}

/** A drive's mouth in hull metres: where the plume starts and how wide. */
export type Nozzle = { x: number; y: number; z: number; r: number };
/** The drive mouths, from the lit meshes at the stern: vertices near each other are one bell. */
function nozzlesOf(level: THREE.Object3D, len: number): Nozzle[] {
  const pts: THREE.Vector3[] = [], v = new THREE.Vector3();
  level.updateMatrixWorld(true);
  level.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.Material) || !/engine|fire/.test(o.material.name)) return;
    const p = o.geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.x < -len * 0.2) pts.push(v.clone()); }
  });
  const out: { n: number; x: number; y0: number; y1: number; z0: number; z1: number }[] = [], gap = len * 0.018;
  for (const p of pts) {
    const at = out.find((c) => p.y > c.y0 - gap && p.y < c.y1 + gap && p.z > c.z0 - gap && p.z < c.z1 + gap);
    if (!at) out.push({ n: 1, x: p.x, y0: p.y, y1: p.y, z0: p.z, z1: p.z });
    else { at.n++; at.x = Math.min(at.x, p.x); at.y0 = Math.min(at.y0, p.y); at.y1 = Math.max(at.y1, p.y); at.z0 = Math.min(at.z0, p.z); at.z1 = Math.max(at.z1, p.z); }
  }
  return out.flatMap((c) => { const r = Math.max(c.y1 - c.y0, c.z1 - c.z0) / 2; return r > len * 0.003 ? [{ x: c.x, y: (c.y0 + c.y1) / 2, z: (c.z0 + c.z1) / 2, r }] : []; }).sort((a, b) => b.r - a.r).slice(0, 8);
}

/** One ship on the war stage. */
export class HullModel {
  readonly root = new THREE.Group();
  readonly side: Side;
  readonly unit: number;
  readonly len: number;
  nozzles: Nozzle[] = [];
  /** Its pieces: one until it breaks, then one for each part of its length. */
  private pieces: { group: THREE.Group; u: Uniforms; mid: number }[] = [];
  private level: THREE.Object3D | null = null;
  private wounds = Array.from({ length: WOUNDS }, () => new THREE.Vector4());
  private woundAt = Array.from({ length: WOUNDS }, () => 1e9);
  private woundN = 0;
  private strikes = Array.from({ length: STRIKES }, () => new THREE.Vector4());
  private strikeAt = Array.from({ length: STRIKES }, () => 1e9);
  private cuts = "";

  constructor(readonly kind: ShipKind) {
    this.side = sideOf(kind); this.unit = unitOf(kind); this.len = SHEETS[kind].length;
    this.root.scale.setScalar(this.unit);
  }

  /** The hull's near model, its Blender one or the sheet-built one when there is none. */
  async load(): Promise<void> {
    if (this.level) return;
    const hull = await hullOf(this.kind);
    let near: THREE.Object3D | undefined = hull?.near;
    if (!near) { const lod = sheetModel(this.kind).children[0]; near = lod instanceof THREE.LOD ? lod.levels[0]?.object : undefined; }
    if (!near) return;
    this.level = near;
    this.nozzles = nozzlesOf(near, this.len);
    this.cut([]);
  }

  /** Breaks it at these fractions of its length (-1 stern to 1 nose): none is whole. */
  cut(at: readonly number[]) {
    const key = at.join(), half = this.len / 2;
    if (!this.level || (this.pieces.length && key === this.cuts)) return;
    this.cuts = key;
    for (const p of this.pieces) { this.root.remove(p.group); p.group.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) o.material.dispose(); }); }
    const ends = [-1e5, ...[...at].sort((a, b) => a - b).map((f) => f * half), 1e5];
    this.pieces = ends.slice(1).map((hi, i) => {
      const lo = ends[i] ?? -1e5;
      const u: Uniforms = { uT: { value: 0 }, uToHull: { value: new THREE.Matrix4() }, uKeep: { value: new THREE.Vector2(lo, hi) }, uBroke: { value: 1e9 }, uPower: { value: 1 }, uWound: { value: this.wounds }, uWoundAt: { value: this.woundAt }, uLen: { value: this.len }, uStrike: { value: this.strikes }, uStrikeAt: { value: this.strikeAt }, uFail: { value: 0 }, uFell: { value: 1e9 }, uTuned: { value: new THREE.Vector2(1e9, 1) }, uWindow: { value: new THREE.Color(this.side === "navy" ? 0xffe2b4 : 0xffb060) } };
      const group = new THREE.Group(), model = this.level!.clone(true), depth = shade(u);
      const made = new Map<THREE.Material, THREE.Material>();
      model.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.Material)) return;
        const src = o.material;
        let m = made.get(src);
        if (!m) { m = src instanceof THREE.MeshStandardMaterial ? skin(src, u) : lamp(src, u, /engine|fire/.test(src.name)); made.set(src, m); }
        o.material = m; o.customDepthMaterial = depth;
        o.castShadow = o.receiveShadow = src instanceof THREE.MeshStandardMaterial;
      });
      group.add(model); this.root.add(group);
      return { group, u, mid: (Math.max(lo, -half) + Math.min(hi, half)) / 2 };
    });
  }

  /** Every wound gone. */
  heal() { for (let i = 0; i < WOUNDS; i++) { this.wounds[i]!.set(0, 0, 0, 0); this.woundAt[i] = 1e9; } this.woundN = 0; }
  /** A hit at hull fractions (length, height, beam: -1 to 1), `size` metres across, from second `born`. */
  wound(at: Vec, size: number, born: number) {
    const s = SHEETS[this.kind], i = this.woundN++ % WOUNDS;
    this.wounds[i]!.set((at[0] * s.length) / 2, (at[1] * s.height) / 2, (at[2] * s.beam) / 2, size);
    this.woundAt[i] = born;
  }

  /** As it is at second `t`: its pieces drifting apart since it broke, its lights at `power`. */
  at(t: number, power: number, brokeAt: number, apart = 1) {
    const age = Math.max(0, t - brokeAt) * 3.4, broke = this.pieces.length > 1 && t >= brokeAt;
    this.pieces.forEach((p, i) => {
      const u = p.u;
      p.group.visible = broke || i === 0 || this.pieces.length === 1;
      u.uT.value = t; u.uPower.value = broke ? 0 : power;
      u.uBroke.value = broke ? brokeAt : 1e9;
      p.group.position.set(0, 0, 0); p.group.rotation.set(0, 0, 0);
      if (broke) {
        // Each piece turns about its own middle, thrown off by the blast between them.
        const way = i - (this.pieces.length - 1) / 2, s = Math.sin(i * 7.3 + this.len), go = age * apart;
        const rz = -way * go * 0.05, ry = way * go * 0.028 + s * go * 0.012, rx = s * go * 0.045;
        p.group.rotation.set(rx, ry, rz);
        const mid = new THREE.Vector3(p.mid, 0, 0), turned = mid.clone().applyEuler(p.group.rotation);
        p.group.position.copy(mid).sub(turned).add(new THREE.Vector3(way * go * this.len * 0.011, (0.3 - Math.abs(way)) * go * this.len * 0.006, s * go * this.len * 0.004));
      }
      p.group.updateWorldMatrix(true, false);
      u.uToHull.value.copy(p.group.matrixWorld).invert();
    });
  }
  /** Its shield at this second: the strikes still showing on it, how near failing, and how long since it was let go. */
  ward(strikes: readonly { at: number; where: Vec; size: number }[], fail: number, fell: number, tuned?: { at: number; to: 1 | -1 }, t = 0) {
    const s = SHEETS[this.kind];
    for (let i = 0; i < STRIKES; i++) { const k = strikes[i]; this.strikeAt[i] = k?.at ?? 1e9; if (k) this.strikes[i]!.set((k.where[0] * s.length) / 2, (k.where[1] * s.height) / 2, (k.where[2] * s.beam) / 2, k.size); }
    for (const p of this.pieces) { p.u.uFail.value = fail; p.u.uFell.value = fell; p.u.uTuned.value.set(tuned ? t - tuned.at : 1e9, tuned?.to ?? 1); }
  }
  /** A point on the hull (fractions, as `wound`'s) in the world. */
  point(at: Vec, out = new THREE.Vector3()) {
    const s = SHEETS[this.kind];
    return out.set((at[0] * s.length) / 2, (at[1] * s.height) / 2, (at[2] * s.beam) / 2).applyMatrix4(this.root.matrixWorld);
  }
}
