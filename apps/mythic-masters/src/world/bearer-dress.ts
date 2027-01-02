// What the Book's bearer wears (bearer.ts). The figure Blender built (public/models/bearer.glb) is one black shape; this
// takes it apart by its loose pieces and its bones, colours each (jacket, trousers, boots, hair), swells the torso and arms
// into cloth, and hangs new pieces on the same skeleton: the jacket's skirt, a pack with a lamp. It all goes back as one mesh with
// a draw of its own, so a dressed figure costs what the black one did. The face stays in shadow and the hands are gloved: who is in there
// is yours to say. The blanket rolled on the pack is in the colour the player picked for their ground (world/hues.ts),
// and in a room with friends so are the pack and the hood: four yellow jackets from behind are told apart by those.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";

export type Bone = "Hips" | "Spine02" | "Spine01" | "Spine" | "neck" | "Head" | `${"Left" | "Right"}${"UpLeg" | "Leg" | "Shoulder" | "Arm" | "ForeArm" | "Hand"}`;
export type Weights = [Bone, number][];
export interface Paint { hex: number; /** Glows this much of its own colour. */ lit?: number; /** Worn in the player's colour: always, or only in a room, this much of it. */ mark?: true | number }
export type Vary = (p: THREE.Vector3) => Paint;
export const smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const bump = (x: number, z: number, y: number) => Math.sin(x * 31 + y * 9) * 0.5 + Math.sin(z * 37 - y * 13 + 1) * 0.5;

/** Cloth and kit, piece by piece, in the figure's own space at rest: metres, facing +z, the soles on 0. */
export class Rack {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly col: number[] = []; readonly lit: number[] = []; readonly joint: number[] = []; readonly weight: number[] = []; readonly index: number[] = [];
  private readonly c = new THREE.Color();
  constructor(private readonly bones: Map<string, number>) {}
  vertex(p: THREE.Vector3, n: THREE.Vector3, paint: Paint, shade = 1) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.c.set(paint.hex).multiplyScalar(shade); this.col.push(this.c.r, this.c.g, this.c.b); this.lit.push(paint.lit ?? 0, paint.mark === true ? shade : -(paint.mark ?? 0) * shade);
  }
  private last: Weights = []; private lastJoint: number[] = []; private lastWeight: number[] = [];
  hang(w: Weights) {
    if (w === this.last) { this.joint.push(...this.lastJoint); this.weight.push(...this.lastWeight); return; }
    const best = w.filter(([, k]) => k > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), all = best.reduce((s, [, k]) => s + k, 0);
    for (let i = 0; i < 4; i++) { this.joint.push(best[i] ? this.bones.get(best[i]![0]) ?? 0 : 0); this.weight.push(best[i] ? best[i]![1] / all : 0); }
    this.last = w; this.lastJoint = this.joint.slice(-4); this.lastWeight = this.weight.slice(-4);
  }
  /** One piece: `on` says which bones carry each point of it. */
  add(g: THREE.BufferGeometry, paint: Paint | Vary, on: Bone | ((p: THREE.Vector3) => Weights), o: { at?: [number, number, number]; turn?: [number, number, number]; size?: [number, number, number] } = {}) {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.turn ?? [0, 0, 0]))), new THREE.Vector3(...(o.size ?? [1, 1, 1]))));
    g.computeVertexNormals();
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), base = this.pos.length / 3, v = new THREE.Vector3(), m = new THREE.Vector3(), whole: Weights = typeof on === "function" ? [] : [[on, 1]];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); this.vertex(v, m.fromBufferAttribute(n, i), typeof paint === "function" ? paint(v) : paint, 1 + bump(v.x, v.z, v.y) * 0.07); this.hang(typeof on === "function" ? on(v) : whole); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.index.push(base + i);
    g.dispose();
  }
  /** A strap, a cord or a rolled hem along these points. */
  strap(points: [number, number, number][], r: number, paint: Paint, on: Bone | ((p: THREE.Vector3) => Weights)) {
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q))), points.length * 5, r, 7), paint, on);
  }
  /** A sheet hung from `top` down to `hem`: `at(u, v)` puts it, u across 0..1 and v down 0..1. */
  sheet(cols: number, rows: number, at: (u: number, v: number) => [number, number, number], paint: Paint | Vary, on: (p: THREE.Vector3) => Weights) {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { pos.push(...at(i / cols, j / rows)); if (i < cols && j < rows) { const q = j * (cols + 1) + i; idx.push(q, q + cols + 1, q + 1, q + 1, q + cols + 1, q + cols + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.add(g, paint, on);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute("aLit", new THREE.Float32BufferAttribute(this.lit, 2));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.joint, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.weight, 4)); g.setIndex(this.index);
    return g;
  }
}

/** Down the back: which bones carry a point at this height. */
export const spine = (p: THREE.Vector3): Weights => p.y > 1.42 ? [["Spine", 1]] : p.y > 1.27 ? [["Spine", (p.y - 1.27) / 0.15], ["Spine01", (1.42 - p.y) / 0.15]] : p.y > 1.13 ? [["Spine01", (p.y - 1.13) / 0.14], ["Spine02", (1.27 - p.y) / 0.14]] : [["Spine02", clamp((p.y - 0.99) / 0.14, 0, 1)], ["Hips", clamp((1.13 - p.y) / 0.14, 0, 1)]];
/** Cloth below the waist: each side goes with its own leg, more the lower it hangs. */
export const tails = (p: THREE.Vector3): Weights => {
  if (p.y > 1.02) return spine(p);
  const k = smooth(1.02, 0.6, p.y) * 0.8, left = smooth(-0.13, 0.13, p.x), low = smooth(0.62, 0.3, p.y) * 0.35;
  return [["Hips", 1 - k], ["LeftUpLeg", k * left * (1 - low)], ["RightUpLeg", k * (1 - left) * (1 - low)], ["LeftLeg", k * left * low], ["RightLeg", k * (1 - left) * low]];
};
/** A coat's skirt round the hips, from the waist to its hem, with a gap left open in front. */
export function skirt(r: Rack, paint: Vary, o: { hem?: number; wide?: number; gap?: number; folds?: number; top?: number } = {}) {
  const FROM = 1.14, { hem: HEM = 0.88, wide: WIDE = 0.205, gap: GAP = 0.05, folds: FOLDS = 5, top: TOP = 0.16 } = o;
  r.sheet(64, 14, (u, v) => {
    const a = GAP / 2 + u * (Math.PI * 2 - GAP), rad = TOP + (WIDE - TOP) * v ** 0.8 + Math.sin(a * FOLDS) * 0.02 * v + Math.sin(a * FOLDS * 2.7 + 1) * 0.006 * v;
    return [Math.sin(a) * rad * 1.04, FROM - v * (FROM - HEM), 0.062 - v * 0.03 + Math.cos(a) * rad * 0.86];
  }, paint, tails);
}

/** Which loose piece of the figure a point is on. */
export type Piece = "trunk" | "skull" | "mop" | "tuft" | "chin" | "hand" | "shoe" | "sole";
/** One set of clothes for the figure: the colour of each part of it, how far the coat stands off the body (metres), and what hangs on it. */
export interface Suit {
  coat: number; trousers: number; boots: number; sole: number; hair: number; hairTip: number; gloves: number; face: number; thick: number;
  /** What shows at the end of the sleeve; the gloves, if left out. */
  cuff?: number;
  kit(r: Rack): void;
  /** Has the last word on where a point goes (`w` is its way out). */
  move?(q: THREE.Vector3, w: THREE.Vector3, piece: Piece, bone: string): void;
}
/** Dressed for weather: a yellow rain jacket, and a canvas pack with a lamp on it that stays lit. */
const LOOK: Suit = { coat: 0xe0a81e, trousers: 0x34587c, boots: 0x7a4426, sole: 0xe8e0cc, hair: 0xa8401c, hairTip: 0xdc7a34, gloves: 0x2e3a34, face: 0x0c0a10, thick: 0.026, kit };
/** How much of its own colour cloth keeps however dark it is. */
const NIGHT = 0.1;
/** What hangs on the figure besides its own clothes. */
function kit(r: Rack) {
  skirt(r, (p) => ({ hex: p.y < 0.915 ? 0xb07c10 : 0xe0a81e }));
  const pack: Paint = { hex: 0x4c6a40, mark: 1 }, dark: Paint = { hex: 0x35492e, mark: 0.6 }, tan: Paint = { hex: 0xb08850 }, back = (): Weights => [["Spine", 0.6], ["Spine01", 0.4]];
  const lump = (w: number, h: number, d: number) => { const g = new THREE.SphereGeometry(1, 20, 16), p = g.getAttribute("position"), q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45; for (let i = 0; i < p.count; i++) p.setXYZ(i, q(p.getX(i)) * w, q(p.getY(i)) * h, q(p.getZ(i)) * d); return g; };
  r.add(lump(0.17, 0.225, 0.095), pack, back, { at: [0, 1.31, -0.215], turn: [0.1, 0, 0] });
  r.add(lump(0.178, 0.05, 0.108), dark, back, { at: [0, 1.52, -0.195], turn: [0.16, 0, 0] });
  r.add(lump(0.115, 0.095, 0.04), dark, back, { at: [0, 1.24, -0.318], turn: [0.1, 0, 0] });
  for (const s of [-1, 1]) {
    r.add(lump(0.04, 0.1, 0.06), dark, back, { at: [s * 0.19, 1.23, -0.215], turn: [0.1, 0, 0] });
    r.strap([[s * 0.085, 1.56, -0.29], [s * 0.085, 1.45, -0.325], [s * 0.085, 1.34, -0.335], [s * 0.085, 1.24, -0.365]], 0.0095, tan, back);
    r.strap([[s * 0.1, 1.5, -0.12], [s * 0.115, 1.56, 0], [s * 0.115, 1.48, 0.125], [s * 0.125, 1.32, 0.16], [s * 0.15, 1.18, 0.04], [s * 0.13, 1.12, -0.13]], 0.016, dark, spine);
  }
  // the blanket rolled on top, in your colour, two straps round it
  r.add(new THREE.CylinderGeometry(0.068, 0.068, 0.42, 16, 6).rotateZ(Math.PI / 2), (p) => ({ hex: Math.abs(Math.abs(p.x) - 0.17) < 0.03 ? 0xb8b0a0 : 0xffffff, mark: true }), back, { at: [0, 1.62, -0.205] });
  for (const s of [-1, 1]) r.add(new THREE.TorusGeometry(0.071, 0.009, 6, 18).rotateY(Math.PI / 2), tan, back, { at: [s * 0.085, 1.62, -0.205] });
  // the hood, down; and the lamp
  r.add(new THREE.TorusGeometry(0.095, 0.042, 8, 20).rotateX(Math.PI / 2), { hex: 0xc48e12, mark: 0.85 }, () => [["Spine", 0.6], ["neck", 0.4]], { at: [0, 1.565, 0.02], turn: [0.35, 0, 0], size: [1, 1, 1] });
  r.add(new THREE.CylinderGeometry(0.03, 0.034, 0.075, 10), { hex: 0xffa040, lit: 1.6 }, back, { at: [-0.225, 1.13, -0.29] });
  for (const y of [1.085, 1.175]) r.add(new THREE.CylinderGeometry(0.038, 0.042, 0.016, 10), { hex: 0x3a3430 }, back, { at: [-0.225, y, -0.29] });
  r.strap([[-0.225, 1.18, -0.29], [-0.22, 1.215, -0.285], [-0.2, 1.24, -0.27]], 0.004, { hex: 0x3a3430 }, back);
  // a tin mug on the other side
  r.add(new THREE.CylinderGeometry(0.034, 0.03, 0.06, 12, 1, true), { hex: 0xc4ccd0 }, back, { at: [0.232, 1.13, -0.27], turn: [0.3, 0, 0.2] });
}

interface Dressed { geometry: THREE.BufferGeometry; inverses: THREE.Matrix4[] }
let made: Dressed | undefined;
const isBody = (o: THREE.Object3D, name: string): o is THREE.SkinnedMesh => o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name === name;
const find = (root: THREE.Object3D, name: string) => { let m: THREE.SkinnedMesh | undefined; root.traverse((o) => { if (isBody(o, name)) m = o; }); return m; };

/** Cuts the player's clothes for the model at rest (before a clip has moved it): once, whoever wears them. */
function cut(rest: THREE.Object3D): Dressed | undefined {
  if (made) return made;
  const s = sew(rest, LOOK); return s && (made = { geometry: s.rack.geometry(), inverses: s.bones.map((b) => b.matrixWorld.clone().invert()) });
}
/** A mesh of the figure at rest: where each point is, its way out, the bone that has most of it, and the loose piece it is on. */
interface Part { mesh: THREE.SkinnedMesh; where: THREE.Vector3[]; way: THREE.Vector3[]; main: string[]; piece: number[]; box: Map<number, THREE.Box3>; trunk: number; mop: number }
interface Apart { parts: Part[]; sole: THREE.SkinnedMesh; bones: THREE.Bone[]; hand: Record<"L" | "R", THREE.Vector3>; elbow: Record<"L" | "R", THREE.Vector3> }
const aparts = new WeakMap<THREE.Object3D, Apart>();
/** The figure taken apart, once: the same for everybody who is dressed from it. */
export function apart(rest: THREE.Object3D): Apart | undefined {
  const old = aparts.get(rest); if (old) return old;
  const body = find(rest, "bearer"), sole = find(rest, "sole");
  if (!body || !sole) return;
  rest.updateMatrixWorld(true);
  const names = body.skeleton.bones.map((b) => b.name), parts: Part[] = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3(), tip = new THREE.Vector3(), at = (name: Bone) => body.skeleton.bones[names.indexOf(name)]!.getWorldPosition(new THREE.Vector3());
  const hand = { L: at("LeftHand"), R: at("RightHand") }, elbow = { L: at("LeftForeArm"), R: at("RightForeArm") };
  for (const mesh of [body, sole]) {
    const g = mesh.geometry, p = g.getAttribute("position"), nor = g.getAttribute("normal"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), ix = g.index!;
    const where: THREE.Vector3[] = [], way: THREE.Vector3[] = [], main: string[] = [], same = new Map<string, number>(), weld: number[] = [];
    for (let i = 0; i < p.count; i++) {
      mesh.applyBoneTransform(i, v.fromBufferAttribute(p, i)); v.applyMatrix4(mesh.matrixWorld);
      mesh.applyBoneTransform(i, tip.fromBufferAttribute(p, i).addScaledVector(n.fromBufferAttribute(nor, i), 1e-3)); tip.applyMatrix4(mesh.matrixWorld);
      where.push(v.clone()); way.push(tip.clone().sub(v).normalize());
      let m = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, m)) m = j; main.push(names[si.getComponent(i, m)] ?? "");
      const key = v.toArray().map((x) => Math.round(x * 5000)).join(); if (!same.has(key)) same.set(key, i); weld.push(same.get(key)!);
    }
    // the loose pieces it was joined from: head, tufts, shoes, hands, and the body they stick out of
    const up = weld.map((_, i) => i), root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
    for (let k = 0; k < ix.count; k += 3) for (const q of [1, 2]) up[root(weld[ix.getX(k + q)]!)] = root(weld[ix.getX(k)]!);
    const box = new Map<number, THREE.Box3>(); weld.forEach((w, i) => { const r = root(w), b = box.get(r) ?? new THREE.Box3(); box.set(r, b.expandByPoint(where[i]!)); });
    let trunk = -1, tall = 0; for (const [r, b] of box) if (b.max.y - b.min.y > tall) { tall = b.max.y - b.min.y; trunk = r; }
    let mop = -1, wide = 0; for (const [r, b] of box) if (r !== trunk && b.min.y > 1.4 && b.max.x - b.min.x > wide) { wide = b.max.x - b.min.x; mop = r; }
    parts.push({ mesh, where, way, main, piece: weld.map(root), box, trunk, mop });
  }
  const all: Apart = { parts, sole, bones: body.skeleton.bones, hand, elbow }; aparts.set(rest, all);
  return all;
}
/** The figure at rest in a suit, all one piece, on its own bones. */
export function sew(rest: THREE.Object3D, look: Suit): { rack: Rack; bones: THREE.Bone[] } | undefined {
  const a = apart(rest); if (!a) return;
  const { sole, bones, hand, elbow } = a, rack = new Rack(new Map(bones.map((b, i) => [b.name, i])));
  for (const { mesh, where, way, main, piece: on, box, trunk, mop } of a.parts) {
    const g = mesh.geometry, si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), ix = g.index!, base = rack.pos.length / 3;
    for (let i = 0; i < where.length; i++) {
      const q = where[i]!.clone(), w = way[i]!.clone(), bone = main[i]!, piece = on[i]!, b = box.get(piece)!, side = q.x > 0 ? "L" : "R"; let kind: Piece = mesh === sole ? "sole" : "trunk";
      let hex = look.trousers, shade = 1 + bump(q.x, q.z, q.y) * 0.05;
      if (mesh === sole) hex = look.sole;
      else if (piece !== trunk && bone === "Head") {
        const skull = piece !== mop && b.max.y - b.min.y > 0.25, chin = b.max.y < 1.7; kind = skull ? "skull" : chin ? "chin" : piece === mop ? "mop" : "tuft";
        if (skull) hex = look.face; else { hex = look.hair; const a = Math.atan2(q.x, q.z - 0.12), lock = 0.5 + 0.5 * Math.sin(a * 23 + q.y * 30); shade = 0.72 + 0.4 * lock; if (!chin && lock > 0.62) hex = look.hairTip; if (piece === mop) q.addScaledVector(w, 0.012 * (lock - 0.4)); }
      }
      else if (piece !== trunk && /Hand/.test(bone)) { hex = look.gloves; kind = "hand"; }
      else if (piece !== trunk && /Foot|Toe/.test(bone)) { hex = look.boots; kind = "shoe"; }
      else if (piece === trunk && (/Spine|Shoulder|Arm/.test(bone) || (bone === "Hips" && q.y > 1.06))) {
        hex = look.coat; let out = look.thick;
        if (/ForeArm/.test(bone)) { const u = clamp(q.distanceTo(elbow[side]) / hand[side].distanceTo(elbow[side]), 0, 1); out *= 1 + u * 0.6; if (u > 0.93) { hex = look.cuff ?? look.gloves; out = 0.002; } else if (u > 0.8) { shade *= 0.72; out *= 1.35; } }
        // it creases at the elbows and gathers at the waist
        out += 0.006 * Math.sin(q.y * 62 + q.x * 18 + q.z * 30) * (0.08 + 0.7 * Math.exp(-((q.distanceTo(elbow[side]) / 0.12) ** 2)) + Math.exp(-(((q.y - 1.14) / 0.09) ** 2)));
        q.addScaledVector(w, out);
      }
      else if (piece === trunk && /Hand/.test(bone)) hex = look.cuff ?? look.gloves;
      else if (piece === trunk && /neck|Head/.test(bone)) hex = look.face;
      else {
        if (/Foot|Toe/.test(bone) && q.y < 0.07) hex = look.sole; // it shows through the shoe's
        shade *= 1 + 0.12 * Math.sin(q.y * 46 + q.x * 9) * Math.exp(-(((q.y - 0.54) / 0.12) ** 2)); 
      }
      look.move?.(q, w, kind, bone);
      rack.vertex(q, w, { hex }, shade);
      for (let j = 0; j < 4; j++) { rack.joint.push(si.getComponent(i, j)); rack.weight.push(sw.getComponent(i, j)); }
    }
    for (let k = 0; k < ix.count; k++) rack.index.push(base + ix.getX(k));
  }
  look.kit(rack);
  return { rack, bones };
}

/** The player's own colour, and whether others are there to be told apart from. */
export interface Mark { hex: number; room: boolean; /** How much light the clothes take, 0 to 1 (1 if left out): a film's night can be brighter than the world's. */ dim?: number }
const cloths = new Map<string, THREE.MeshStandardMaterial>();
/** The cloth, with `mark` for the pieces that are in the player's own colour: one material a colour. */
export function cloth(mark: Mark) {
  const dim = mark.dim ?? 1, key = `${mark.hex}:${mark.room}:${dim}`; let m = cloths.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ name: "bearer", vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    m.color.setScalar(dim);
    // its own colour, a little, so it is never a black shape at night; more where a piece is lit
    // a dye is deeper than the light the ground hums in, or daylight washes it out
    const dye = new THREE.Color(mark.hex), hsl = dye.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace); if (mark.room) dye.setHSL(hsl.h, Math.min(1, hsl.s * 1.25), hsl.l * 0.72, THREE.SRGBColorSpace);
    m.onBeforeCompile = (s) => {
      s.uniforms.uMark = { value: dye }; s.uniforms.uRoom = { value: mark.room ? 1 : 0 }; s.uniforms.uNight = { value: NIGHT };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aLit; varying float vLit; uniform vec3 uMark; uniform float uRoom;").replace("#include <color_vertex>", "#include <color_vertex>\nvLit = aLit.x; vColor.rgb = aLit.y > 0.01 ? vColor.rgb * uMark : mix(vColor.rgb, uMark * -aLit.y, uRoom * step(0.01, -aLit.y));");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLit; uniform float uNight;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (uNight + vLit);");
    };
    m.customProgramCacheKey = () => "bearer-cloth";
    cloths.set(key, m);
  }
  return m;
}

/** Dresses `fig`, a copy of the model `rest` (which has not moved): its black body gives way to a dressed one. Hands back how to change its colour. */
export function dress(rest: THREE.Object3D, fig: THREE.Object3D, mark: Mark): ((mark: Mark) => void) | undefined {
  const d = cut(rest), body = find(fig, "bearer"), sole = find(fig, "sole");
  if (!d || !body?.parent) return;
  const m = new THREE.SkinnedMesh(d.geometry, cloth(mark));
  m.castShadow = true; body.parent.add(m); m.bind(new THREE.Skeleton(body.skeleton.bones, d.inverses), new THREE.Matrix4());
  body.removeFromParent(); sole?.removeFromParent();
  return (to) => { m.material = cloth(to); };
}
