// A hull dressed for the camera: the battle's own Blender hulls (view/hull-glb.ts) in a skin with plating, lit
// windows, and damage. A wound scorches and glows where it was hit and cools with time; a hull that breaks is drawn
// once per piece, each piece keeping its part of the length with a torn, white-hot edge and a burning inside.
import * as THREE from "three";
import type { Side } from "../names.ts";
import { SHEETS } from "../view/sheets.ts";
import { sheetModel } from "../view/ships.ts";
import { hullOf } from "../view/hull-glb.ts";
import { bare, bells, type Nozzle } from "./nozzles.ts";
import type { Vec } from "./fx.ts";
import { Mounts } from "./mounts.ts";
import { type FineLamps, fineGuns, fineLamps, fineShip, fineSpec, gameKind } from "./fine.ts";
import type { FilmShip } from "./ships/index.ts";
import type { FilmKind } from "./ships/specs.ts";
import { TEAR } from "./tear.ts";

/** Wounds one hull carries at once; a new one past that takes the oldest's place. */
export const WOUNDS = 28;
/** Battle units a hull is long, and how much of a metre one is. */
export const lengthOf = (kind: FilmKind) => SHEETS[gameKind(kind)].gameLength;
export const unitOf = (kind: FilmKind) => SHEETS[gameKind(kind)].gameLength / SHEETS[gameKind(kind)].length;
/** How big a hull is in metres: the film ship's own size when the kind has one. */
const sizeOf = (kind: FilmKind, fine: boolean): { length: number; height: number; beam: number } => fineSpec(kind, fine)?.size ?? SHEETS[gameKind(kind)];
export const beamOf = (kind: FilmKind, fine: boolean) => sizeOf(kind, fine).beam * unitOf(kind);
export const heightOf = (kind: FilmKind, fine: boolean) => sizeOf(kind, fine).height * unitOf(kind);
export const sideOf = (kind: FilmKind): Side => SHEETS[gameKind(kind)].side;

type Uniforms = {
  uT: { value: number };
  /** World to hull metres. */
  uToHull: { value: THREE.Matrix4 };
  /** Hull metres along x this piece keeps. */
  uKeep: { value: THREE.Vector2 };
  /** When it broke (far in the future: it hasn't). */
  uBroke: { value: number };
  uPower: { value: number };
  /** How hard its drives burn: cold, their mouths are dark. */
  uDrive: { value: number };
  uWound: { value: THREE.Vector4[] };
  uWoundAt: { value: number[] };
  uLen: { value: number };
  uWindow: { value: THREE.Color };
};

const HEAD = /* glsl */ `
uniform float uT, uBroke, uPower, uDrive, uLen; uniform vec2 uKeep; uniform vec4 uWound[${WOUNDS}]; uniform float uWoundAt[${WOUNDS}]; uniform vec3 uWindow;
varying vec3 vHull;
${TEAR}`;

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
          float R = uWound[i].w * min(1., .35 + age * 4.), d = length(vHull - uWound[i].xyz) / R; if (d > 2.) continue; d += (fbm(vHull * 14. / uWound[i].w) - .5) * .9;
          soot = max(soot, smoothstep(1.5, .55, d)); hot = max(hot, smoothstep(.62, .1, d) * (.25 + .75 * exp(-age * .22)) * (.8 + .2 * sin(uT * 13. + float(i) * 5.))); }
        diffuseColor.rgb *= 1. - soot * .9;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (small.x - .5) * .3 * fineFade + (big.x - .5) * .22 + soot * .4, .2, 1.);")
      .replace("#include <emissivemap_fragment>", /* glsl */ `
        float crack = fbm(vHull * 40. / uLen + 3.);
        if (hot > 0.) totalEmissiveRadiance += burn(hot * (.35 + crack)) * .5;
        ${dark || painted ? "" : /* glsl */ `/* Lit ports: rows of cells on the sides, one in a few alight, a mean glow once they are too small to draw. */
        if (an.y < .75) { vec2 wq = vec2(an.x > .7 ? vHull.z : vHull.x, vHull.y) / vec2(9., 11.), wc = floor(wq), wf = fract(wq);
          float row = step(.62, h13(vec3(wc.y, 3., 1.))), on = step(.6, h13(vec3(wc, 7.))) * step(.35, vnoise(vec3(wc * .13, 2.)));
          float cell = step(.3, wf.x) * step(wf.x, .7) * step(.35, wf.y) * step(wf.y, .62), sharp = clamp(1.6 - fwidth(wq.x) * 2., 0., 1.);
          /* A ship short of power puts some of them out and leaves them out. Only one that is dying flickers. */
          float dying = uPower >= .99 ? 1. : uPower > .17 ? step(h13(vec3(wc, 11.)), .35 + uPower) : step(h13(vec3(wc, 11.)), uPower) * step(.3, fract(sin(floor(uT * 17.) * 12.9 + wc.x) * 43.));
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

/** Down a drive's mouth: a hot plate at the back behind its vanes, and walls that take its light, less towards the lip. Banked low it still burns. */
const THROAT = /* glsl */ `
varying vec3 vMouth;
float throat() {
  float r = length(vMouth.yx), burnt = sqrt(uDrive), wall = step(.001, vMouth.z);
  vec2 vane = abs(fract(vMouth.xy * 3.5 + .5) - .5); float bars = smoothstep(.03, .1, min(vane.x, vane.y));
  float back = (.2 + 1.5 * exp(-r * r * 4.5)) * mix(.3, 1., bars) * (.93 + .07 * sin(uT * 5. + vHull.z));
  float side = pow(max(0., 1. - vMouth.z), 2.4) * .42 * mix(.45, 1., smoothstep(.02, .07, abs(fract(vMouth.z * 3. + .5) - .5))) + .01;
  return burnt * mix(back, side, wall);
}`;

/** Lit things (drives, lamps) in light the bloom can take hold of, dimming with the ship's power. */
function lamp(src: THREE.Material & { color?: THREE.Color }, u: Uniforms, drive: boolean) {
  const throat = src.name === "glow-throat";
  const base = (src.color ?? new THREE.Color(1, 1, 1)).clone().multiplyScalar(drive ? 7 : 2.6);
  const m = new THREE.MeshBasicMaterial({ color: base, side: src.side });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vHull; uniform mat4 uToHull;${throat ? " attribute vec3 aMouth; varying vec3 vMouth;" : ""}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\nvHull = (uToHull * modelMatrix * vec4(transformed, 1.)).xyz;${throat ? " vMouth = aMouth;" : ""}`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${HEAD}${throat ? THROAT : ""}`)
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (uBroke < 1e8 && inside(vHull) < 0.) discard;")
      .replace("#include <color_fragment>", `#include <color_fragment>\ndiffuseColor.rgb *= ${throat ? "throat() * " : drive ? "max(.004, uDrive) * " : ""}max(.015, uPower * (uPower > .17 ? 1. : mix(.35, 1., step(.45, fract(sin(floor(uT * 7.)) * 43758.5)))));`);
  };
  m.customProgramCacheKey = () => (throat ? "war-hull-throat" : drive ? "war-hull-drive" : "war-hull-lamp");
  return m;
}

/** One ship on the war stage. */
export class HullModel {
  readonly root = new THREE.Group();
  readonly side: Side;
  readonly unit: number;
  readonly len: number;
  nozzles: Nozzle[] = [];
  /** Her weapons, once she is loaded. */
  mounts: Mounts | null = null;
  /** Its pieces: one until it breaks, then one for each part of its length. */
  private pieces: { group: THREE.Group; u: Uniforms; mid: number }[] = [];
  private level: THREE.Object3D | null = null;
  private film: FilmShip | null = null;
  /** Her searchlights, when she is a film ship that has some. */
  lamps: FineLamps | null = null;
  /** The film ship's plain faces, three corners each, in hull metres: what a shot can land on. */
  private faces: THREE.Triangle[] = [];
  private wounds = Array.from({ length: WOUNDS }, () => new THREE.Vector4());
  private woundAt = Array.from({ length: WOUNDS }, () => 1e9);
  private woundN = 0;
  private cuts = "";
  /** The film ship's two levels of detail, in each piece of her, and how far off the plainer one takes over on a full-size picture. */
  private levels: { lod: THREE.LOD; far: number }[] = [];

  /** `fine`: she wears the film ships (fine.ts). */
  constructor(readonly kind: FilmKind, readonly fine: boolean) {
    this.side = sideOf(kind); this.unit = unitOf(kind); this.len = SHEETS[gameKind(kind)].length;
    this.root.scale.setScalar(this.unit);
  }

  /** The hull's near model, its Blender one or the sheet-built one when there is none. */
  async load(): Promise<void> {
    if (this.level) return;
    const [film, guns] = await Promise.all([fineShip(this.kind, this.fine), fineGuns(this.side, this.fine)]);
    if (film) {
      const deck = film.deck.geometry.index ? film.deck.geometry.toNonIndexed() : film.deck.geometry, p = deck.getAttribute("position"), at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i);
      for (let i = 0; i < p.count; i += 3) this.faces.push(new THREE.Triangle(at(i), at(i + 1), at(i + 2)));
      this.film = film; this.level = film.model; this.nozzles = [...film.nozzles]; this.mounts = new Mounts(this.kind, this.fine, film.deck, guns, film.guns);
      if (film.lamps?.length) { this.lamps = await fineLamps(film.lamps, this.side); this.root.add(this.lamps.root); }
      this.cut([]);
      return;
    }
    const hull = await hullOf(gameKind(this.kind));
    let near: THREE.Object3D | undefined = hull?.near;
    if (!near) { const lod = sheetModel(gameKind(this.kind)).children[0]; near = lod instanceof THREE.LOD ? lod.levels[0]?.object : undefined; }
    if (!near) return;
    const { level, nozzles } = bare(near, this.len);
    if (nozzles.length) level.add(bells(nozzles, new THREE.Color(this.side === "navy" ? 0x9fd4ff : 0xff8a30)));
    this.level = level; this.nozzles = nozzles;
    this.mounts = new Mounts(this.kind, this.fine, level, guns);
    this.cut([]);
  }

  /** The plainer level is for when its bevels are under a pixel, and a picture this many lines tall has bigger pixels. */
  seenIn(lines: number) { for (const { lod, far } of this.levels) { const plain = lod.levels[1]; if (plain) plain.distance = far * Math.min(1, lines / 1080); } }

  /** Breaks it at these fractions of its length (-1 stern to 1 nose): none is whole. */
  cut(at: readonly number[]) {
    const key = at.join(), half = this.len / 2;
    if (!this.level || (this.pieces.length && key === this.cuts)) return;
    this.cuts = key;
    for (const m of this.mounts?.all ?? []) m.root.removeFromParent();
    this.mounts?.deck.removeFromParent();
    for (const p of this.pieces) { this.root.remove(p.group); p.group.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.Material) o.material.dispose(); }); }
    this.levels = [];
    const ends = [-1e5, ...[...at].sort((a, b) => a - b).map((f) => f * half), 1e5];
    this.pieces = ends.slice(1).map((hi, i) => {
      const lo = ends[i] ?? -1e5;
      const u: Uniforms = { uT: { value: 0 }, uToHull: { value: new THREE.Matrix4() }, uKeep: { value: new THREE.Vector2(lo, hi) }, uBroke: { value: 1e9 }, uPower: { value: 1 }, uDrive: { value: 1 }, uWound: { value: this.wounds }, uWoundAt: { value: this.woundAt }, uLen: { value: this.len }, uWindow: { value: new THREE.Color(this.side === "navy" ? 0xffe2b4 : 0xffb060) } };
      const group = new THREE.Group(), model = this.level!.clone(true), depth = shade(u);
      const made = new Map<THREE.Material, THREE.Material>();
      this.film?.dress(model, u);
      if (this.film && model instanceof THREE.LOD) this.levels.push({ lod: model, far: model.levels[1]?.distance ?? 0 });
      model.traverse((o) => {
        if (this.film) { if (o instanceof THREE.Mesh) o.customDepthMaterial = depth; return; }
        if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.Material)) return;
        const src = o.material;
        let m = made.get(src);
        if (!m) { m = src instanceof THREE.MeshStandardMaterial ? skin(src, u) : lamp(src, u, /engine|fire|throat/.test(src.name)); made.set(src, m); }
        o.material = m; o.customDepthMaterial = depth;
        o.castShadow = o.receiveShadow = src instanceof THREE.MeshStandardMaterial;
      });
      group.add(model); this.root.add(group);
      return { group, u, mid: (Math.max(lo, -half) + Math.min(hi, half)) / 2 };
    });
  }

  /** Every weapon on the piece of her it is bolted to: whole, she is drawn as one. */
  private bolt(broke: boolean) {
    if (!this.mounts) return;
    const ends = this.cuts.split(",").filter(Boolean).map((f) => (Number(f) * this.len) / 2).sort((a, b) => a - b), on = (x: number) => this.pieces[broke ? ends.filter((e) => x > e).length : 0]!.group;
    for (const m of this.mounts.all) { const g = on(m.at.x); if (m.root.parent !== g) g.add(m.root); }
    this.lamps?.bolt(broke ? on : undefined);
    const whole = this.pieces[0]!.group; if (this.mounts.deck.parent !== whole) whole.add(this.mounts.deck); this.mounts.deck.visible = !broke;
  }

  /** Every wound gone. */
  heal() { for (let i = 0; i < WOUNDS; i++) { this.wounds[i]!.set(0, 0, 0, 0); this.woundAt[i] = 1e9; } this.woundN = 0; }
  /** Where a shot meant for `at` (hull fractions) meets the ship. `from`: which way it comes from, in her own frame. The
   *  film ships are open between their bays, so a place in her box can be thin air, or deep inside her. */
  land(at: Vec, from?: THREE.Vector3): Vec {
    if (!this.faces.length) return at;
    const s = sizeOf(this.kind, this.fine), p = new THREE.Vector3((at[0] * s.length) / 2, (at[1] * s.height) / 2, (at[2] * s.beam) / 2), hit = new THREE.Vector3(), best = new THREE.Vector3();
    let far = Infinity;
    if (from) {
      const ray = new THREE.Ray(from.clone().normalize().multiplyScalar(s.length * 2).add(p), from.clone().normalize().negate());
      for (const f of this.faces) if (ray.intersectTriangle(f.a, f.b, f.c, false, hit)) { const d = hit.distanceTo(ray.origin); if (d < far) { far = d; best.copy(hit); } }
    }
    // Straight through a gap, or nobody says from where: the plate nearest it.
    if (far === Infinity) for (const f of this.faces) { f.closestPointToPoint(p, hit); const d = hit.distanceTo(p); if (d < far) { far = d; best.copy(hit); } }
    return [(best.x * 2) / s.length, (best.y * 2) / s.height, (best.z * 2) / s.beam];
  }
  /** A hit at hull fractions (length, height, beam: -1 to 1), `size` metres across, from second `born`. */
  wound(at: Vec, size: number, born: number) {
    const s = sizeOf(this.kind, this.fine), i = this.woundN++ % WOUNDS, on = this.land(at);
    this.wounds[i]!.set((on[0] * s.length) / 2, (on[1] * s.height) / 2, (on[2] * s.beam) / 2, size);
    this.woundAt[i] = born;
  }

  /** As it is at second `t`: its pieces drifting apart since it broke, its lights at `power`. */
  at(t: number, power: number, brokeAt: number, apart = 1, drive = 1) {
    const age = Math.max(0, t - brokeAt) * 3.4, broke = this.pieces.length > 1 && t >= brokeAt;
    if (this.pieces.length) this.bolt(broke);
    this.pieces.forEach((p, i) => {
      const u = p.u;
      p.group.visible = broke || i === 0 || this.pieces.length === 1;
      u.uT.value = t; u.uPower.value = broke ? 0 : power; u.uDrive.value = broke ? 0 : Math.min(1, drive * 2.4);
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
  /** A point on the hull (fractions, as `wound`'s) in the world. */
  point(at: Vec, out = new THREE.Vector3()) {
    const s = sizeOf(this.kind, this.fine);
    return out.set((at[0] * s.length) / 2, (at[1] * s.height) / 2, (at[2] * s.beam) / 2).applyMatrix4(this.root.matrixWorld);
  }
}
