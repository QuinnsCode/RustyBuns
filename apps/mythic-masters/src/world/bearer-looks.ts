// What the Book's bearer wears (bearer.ts). The figure Blender built (public/models/bearer.glb) is one black shape; this
// takes it apart by its loose pieces and its bones, colours each (coat, trousers, boots, hair), swells the torso and arms
// into cloth, and hangs new pieces on the same skeleton: coat tails, a pack, a cloak. It all goes back as one mesh with
// a draw of its own, so a dressed figure costs what the black one did. The face stays in shadow and the hands are gloved: who is in there
// is yours to say. One piece in each look is in the colour the player picked for their ground (world/hues.ts).
import * as THREE from "three";
import { clamp } from "@rustybuns/util";

type Bone = "Hips" | "Spine02" | "Spine01" | "Spine" | "neck" | "Head" | `${"Left" | "Right"}${"UpLeg" | "Leg" | "Shoulder" | "Arm" | "ForeArm" | "Hand"}`;
type Weights = [Bone, number][];
interface Paint { hex: number; /** Glows this much of its own colour. */ lit?: number; /** Worn in the player's colour. */ mark?: boolean }
type Vary = (p: THREE.Vector3) => Paint;
const mix = (a: number, b: number, k: number) => a + (b - a) * clamp(k, 0, 1), smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const bump = (x: number, z: number, y: number) => Math.sin(x * 31 + y * 9) * 0.5 + Math.sin(z * 37 - y * 13 + 1) * 0.5;

/** Cloth and kit, piece by piece, in the figure's own space at rest: metres, facing +z, the soles on 0. */
class Rack {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly col: number[] = []; readonly lit: number[] = []; readonly joint: number[] = []; readonly weight: number[] = []; readonly index: number[] = [];
  private readonly c = new THREE.Color();
  constructor(private readonly bones: Map<string, number>) {}
  vertex(p: THREE.Vector3, n: THREE.Vector3, paint: Paint, shade = 1) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.c.set(paint.hex).multiplyScalar(shade); this.col.push(this.c.r, this.c.g, this.c.b); this.lit.push(paint.lit ?? 0, paint.mark ? shade : 0);
  }
  hang(w: Weights) {
    const best = w.filter(([, k]) => k > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), all = best.reduce((s, [, k]) => s + k, 0);
    for (let i = 0; i < 4; i++) { this.joint.push(best[i] ? this.bones.get(best[i]![0]) ?? 0 : 0); this.weight.push(best[i] ? best[i]![1] / all : 0); }
  }
  /** One piece: `on` says which bones carry each point of it. */
  add(g: THREE.BufferGeometry, paint: Paint | Vary, on: Bone | ((p: THREE.Vector3) => Weights), o: { at?: [number, number, number]; turn?: [number, number, number]; size?: [number, number, number] } = {}) {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.turn ?? [0, 0, 0]))), new THREE.Vector3(...(o.size ?? [1, 1, 1]))));
    g.computeVertexNormals();
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), base = this.pos.length / 3, v = new THREE.Vector3(), m = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); this.vertex(v, m.fromBufferAttribute(n, i), typeof paint === "function" ? paint(v) : paint, 1 + bump(v.x, v.z, v.y) * 0.07); this.hang(typeof on === "function" ? on(v) : [[on, 1]]); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.index.push(base + i);
    g.dispose();
  }
  /** A strap, a cord or a rolled hem along these points. */
  strap(points: [number, number, number][], r: number, paint: Paint, on: Bone | ((p: THREE.Vector3) => Weights), flat = 1, closed = false) {
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)), closed), points.length * 5, r, flat === 1 ? 7 : 5, closed), paint, on);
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
const spine = (p: THREE.Vector3): Weights => p.y > 1.42 ? [["Spine", 1]] : p.y > 1.27 ? [["Spine", (p.y - 1.27) / 0.15], ["Spine01", (1.42 - p.y) / 0.15]] : p.y > 1.13 ? [["Spine01", (p.y - 1.13) / 0.14], ["Spine02", (1.27 - p.y) / 0.14]] : [["Spine02", clamp((p.y - 0.99) / 0.14, 0, 1)], ["Hips", clamp((1.13 - p.y) / 0.14, 0, 1)]];
/** Cloth below the waist: each side goes with its own leg, more the lower it hangs. */
const tails = (p: THREE.Vector3): Weights => {
  if (p.y > 1.02) return spine(p);
  const k = smooth(1.02, 0.6, p.y) * 0.8, left = smooth(-0.13, 0.13, p.x), low = smooth(0.62, 0.3, p.y) * 0.35;
  return [["Hips", 1 - k], ["LeftUpLeg", k * left * (1 - low)], ["RightUpLeg", k * (1 - left) * (1 - low)], ["LeftLeg", k * left * low], ["RightLeg", k * (1 - left) * low]];
};
/** A skirt of cloth round the hips, from the waist to `hem`: `gap` radians left open in front, split up the back to `vent`. */
function skirt(r: Rack, o: { hem: number; wide: number; gap: number; folds: number; vent?: number; ragged?: number; from?: number; paint: Paint | Vary }) {
  const from = o.from ?? 1.14;
  r.sheet(64, 14, (u, v) => {
    const a = o.gap / 2 + u * (Math.PI * 2 - o.gap), rag = (o.ragged ?? 0) * (0.5 + 0.5 * Math.sin(u * 41) * Math.sin(u * 97 + 2)), y = from - v * (from - o.hem) + rag * v ** 3;
    const fold = Math.sin(a * o.folds) * 0.02 * v + Math.sin(a * o.folds * 2.7 + 1) * 0.006 * v, back = Math.abs(a - Math.PI), open = o.vent && y < o.vent ? Math.exp(-((back / 0.12) ** 2)) * 0.05 * ((o.vent - y) / o.vent) : 0;
    const rad = 0.16 + (o.wide - 0.16) * v ** 0.8 + fold - open;
    return [Math.sin(a) * rad * 1.04, y, 0.062 - v * 0.03 + Math.cos(a) * rad * 0.86];
  }, o.paint, tails);
}

/** One look: the colour of each part of the figure under it, how thick its coat is, and what hangs on it. */
export interface BearerLook {
  coat: number; trousers: number; boots: number; sole: number; hair: number; hairTip: number; gloves: number;
  /** How far the coat stands off the body (metres), and how far up the wrist it stops short of the hand. */
  thick: number;
  /** It hangs past the knee. */
  long?: boolean;
  /** Its own colour, this much, however dark it is. */
  night: number;
  kit(r: Rack): void;
}
const FACE = 0x0c0a10;
export const LOOKS = {
  /** A long waxed coat, a scarf thrown back over the shoulders, and a satchel. */
  coat: {
    coat: 0xa8622e, trousers: 0x3a4152, boots: 0x4a2c1c, sole: 0xcfc3a6, hair: 0x6a3d22, hairTip: 0xa06a3a, gloves: 0x3a2620, thick: 0.022, night: 0.12, long: true,
    kit(r) {
      const COAT: Vary = (p) => ({ hex: p.y < 0.56 ? 0x7c4522 : 0xa8622e });
      skirt(r, { hem: 0.43, wide: 0.32, gap: 0.5, folds: 7, vent: 0.92, paint: COAT });
      // the seam down the back, the half belt and its two buttons
      r.strap([[0, 1.47, -0.128], [0, 1.36, -0.13], [0, 1.24, -0.122], [0, 1.15, -0.105]], 0.0045, { hex: 0x6e3c1c }, spine);
      r.strap([[-0.15, 1.13, -0.03], [-0.09, 1.13, -0.1], [0, 1.13, -0.125], [0.09, 1.13, -0.1], [0.15, 1.13, -0.03]], 0.02, { hex: 0x7c4522 }, spine);
      for (const s of [-1, 1]) r.add(new THREE.SphereGeometry(0.014, 8, 6), { hex: 0xe0b860 }, spine, { at: [s * 0.07, 1.13, -0.135] });
      // a caped shoulder, scalloped at its edge
      r.sheet(40, 6, (u, v) => { const a = 0.75 + u * (Math.PI * 2 - 1.5), w = mix(0.1, 0.262, v ** 0.7), y = 1.57 - v * 0.185 - Math.sin(a * 6) * 0.008 * v; return [Math.sin(a) * w * 1.05, y, 0.028 - 0.03 * v + Math.cos(a) * w * 0.76]; }, { hex: 0xb8703a }, (p) => [["Spine", 1], ["LeftShoulder", smooth(0.08, 0.24, p.x) * 0.9], ["RightShoulder", smooth(0.08, 0.24, -p.x) * 0.9]]);
      // the scarf, and its two ends down the back
      for (const [y, w] of [[1.565, 0.088], [1.6, 0.078]] as const) r.add(new THREE.TorusGeometry(w, 0.032, 8, 22).rotateX(Math.PI / 2), { hex: 0xffffff, mark: true }, () => [["neck", 0.6], ["Spine", 0.4]], { at: [0, y, 0.045], turn: [0.3, 0, 0] });
      for (const [s, len] of [[0.045, 0.52], [-0.03, 0.4]] as const) r.sheet(6, 14, (u, v) => [s + (u - 0.5) * (0.085 + v * 0.02) + Math.sin(v * 5 + s * 40) * 0.012, 1.585 - v * len, -0.06 - 0.145 * smooth(0, 0.16, v) + 0.04 * smooth(0.45, 0.8, v) + 0.012 * Math.sin(v * 9) + 0.01 * Math.cos(u * 6)], (p) => ({ hex: p.y < 1.585 - len * 0.86 ? 0xb0a898 : 0xffffff, mark: true }), spine);
      // the satchel at the hip, on a strap across the back
      r.strap([[-0.13, 1.5, 0.02], [-0.09, 1.46, -0.115], [0, 1.33, -0.142], [0.11, 1.18, -0.118], [0.19, 1.04, -0.05]], 0.0135, { hex: 0x4a2c1c }, spine);
      r.add(new THREE.BoxGeometry(0.075, 0.2, 0.25, 2, 3, 3), { hex: 0x6a4024 }, () => [["Hips", 1]], { at: [0.245, 0.93, 0], turn: [0, -0.1, 0.09] });
      r.add(new THREE.BoxGeometry(0.03, 0.12, 0.262, 1, 2, 3), { hex: 0x7e5030 }, () => [["Hips", 1]], { at: [0.287, 0.975, 0], turn: [0, -0.1, 0.09] });
      r.add(new THREE.BoxGeometry(0.012, 0.03, 0.035), { hex: 0xe0b860 }, () => [["Hips", 1]], { at: [0.305, 0.925, 0], turn: [0, -0.1, 0.09] });
    },
  },
  /** Dressed for weather: a yellow rain jacket, and a canvas pack with a lamp on it that stays lit. */
  trail: {
    coat: 0xe0a81e, trousers: 0x34587c, boots: 0x7a4426, sole: 0xe8e0cc, hair: 0xa8401c, hairTip: 0xdc7a34, gloves: 0x2e3a34, thick: 0.026, night: 0.1,
    kit(r) {
      skirt(r, { hem: 0.88, wide: 0.205, gap: 0.05, folds: 5, paint: (p) => ({ hex: p.y < 0.915 ? 0xb07c10 : 0xe0a81e }) });
      const pack: Paint = { hex: 0x4c6a40 }, dark: Paint = { hex: 0x35492e }, tan: Paint = { hex: 0xb08850 }, back = (): Weights => [["Spine", 0.6], ["Spine01", 0.4]];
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
      r.add(new THREE.TorusGeometry(0.095, 0.042, 8, 20).rotateX(Math.PI / 2), { hex: 0xc48e12 }, () => [["Spine", 0.6], ["neck", 0.4]], { at: [0, 1.565, 0.02], turn: [0.35, 0, 0], size: [1, 1, 1] });
      r.add(new THREE.CylinderGeometry(0.03, 0.034, 0.075, 10), { hex: 0xffa040, lit: 1.6 }, back, { at: [-0.225, 1.13, -0.29] });
      for (const y of [1.085, 1.175]) r.add(new THREE.CylinderGeometry(0.038, 0.042, 0.016, 10), { hex: 0x3a3430 }, back, { at: [-0.225, y, -0.29] });
      r.strap([[-0.225, 1.18, -0.29], [-0.22, 1.215, -0.285], [-0.2, 1.24, -0.27]], 0.004, { hex: 0x3a3430 }, back);
      // a tin mug on the other side
      r.add(new THREE.CylinderGeometry(0.034, 0.03, 0.06, 12, 1, true), { hex: 0xc4ccd0 }, back, { at: [0.232, 1.13, -0.27], turn: [0.3, 0, 0.2] });
    },
  },
  /** The curse, dressed: still black, in a torn cloak lined with your colour, an eye that burns on its back, and hair gone white. */
  cursed: {
    coat: 0x1e1a2a, trousers: 0x15131d, boots: 0x2a2230, sole: 0x4a4050, hair: 0xb9b6c6, hairTip: 0xf2f0f6, gloves: 0x0c0a10, thick: 0.012, night: 0.16, long: true,
    kit(r) {
      const cloak = (u: number, v: number, off: number): [number, number, number] => {
        const a = 1.15 + u * (Math.PI * 2 - 2.3), rag = 0.13 * Math.abs(Math.sin(u * 19) * Math.cos(u * 47 + 1)) + 0.05 * Math.abs(Math.sin(u * 83)), w = mix(0.1, 0.235, smooth(0, 0.16, v)) + 0.1 * v - off, fold = Math.sin(a * 8) * 0.026 * v + Math.sin(a * 17 + 1) * 0.008 * v;
        return [Math.sin(a) * (w + fold) * 1.02, 1.575 - v * 1.2 + rag * v ** 2, 0.035 - 0.05 * smooth(0, 0.3, v) + Math.cos(a) * (w + fold) * 0.8];
      };
      const on = (p: THREE.Vector3): Weights => p.y > 1.02 ? [...spine(p).map(([b, k]) => [b, k] as [Bone, number])] : tails(p);
      r.sheet(64, 16, (u, v) => cloak(u, v, 0), (p) => ({ hex: p.y < 0.72 ? 0x17131f : 0x2b2440 }), on);
      r.sheet(32, 9, (u, v) => cloak(0.02 + u * 0.96, 0.12 + v * 0.865, 0.012), { hex: 0xffffff, mark: true, lit: 0.12 }, on);
      // the collar stands up round the neck
      r.sheet(28, 4, (u, v) => { const a = 1.0 + u * (Math.PI * 2 - 2.0), w = 0.135 - 0.05 * Math.sin(v * 2.4) + v * 0.05; return [Math.sin(a) * w, 1.5 + v * (0.15 + 0.03 * Math.cos(a - Math.PI)), 0.035 + Math.cos(a) * w * 0.95]; }, { hex: 0x3a3056 }, () => [["Spine", 0.7], ["neck", 0.3]]);
      // the eye on its back: two lids, a ring, and stitches running down from it like ink
      const ember: Paint = { hex: 0xff8a3a, lit: 1.5 }, Y = 1.24, z = (x: number, y: number) => -0.234 - (Y - y) * 0.055 + x * x * 1.5;
      for (const s of [-1, 1]) r.strap([-1, -0.6, 0, 0.6, 1].map((q) => { const x = q * 0.105, y = Y + s * 0.052 * (1 - q * q); return [x, y, z(x, y)]; }), 0.0065, ember, on);
      r.add(new THREE.TorusGeometry(0.03, 0.0065, 6, 20), ember, on, { at: [0, Y, z(0, Y) - 0.002], turn: [-0.06, 0, 0] });
      r.add(new THREE.SphereGeometry(0.013, 10, 8), ember, on, { at: [0, Y, z(0, Y) - 0.002] });
      for (const [x, n] of [[-0.07, 3], [-0.035, 5], [0, 7], [0.035, 5], [0.07, 3]] as const) for (let i = 0; i < n; i++) { const y = Y - 0.095 - i * 0.052 + Math.abs(x) * 0.5; r.strap([[x, y, z(x, y) - 0.012], [x, y - 0.014, z(x, y - 0.014) - 0.012], [x, y - 0.028, z(x, y - 0.028) - 0.012]], 0.0045, { hex: 0xff8a3a, lit: 1.3 - i * 0.14 }, on); }
    },
  },
} satisfies Record<string, BearerLook>;
export type LookId = keyof typeof LOOKS;

interface Dressed { geometry: THREE.BufferGeometry; inverses: THREE.Matrix4[] }
const made = new Map<LookId, Dressed>();
const isBody = (o: THREE.Object3D, name: string): o is THREE.SkinnedMesh => o instanceof THREE.SkinnedMesh && !Array.isArray(o.material) && o.material.name === name;
const find = (root: THREE.Object3D, name: string) => { let m: THREE.SkinnedMesh | undefined; root.traverse((o) => { if (isBody(o, name)) m = o; }); return m; };

/** Cuts a look for the model at rest (before a clip has moved it): once a look, whoever wears it. */
function cut(rest: THREE.Object3D, id: LookId): Dressed | undefined {
  const old = made.get(id); if (old) return old;
  const body = find(rest, "bearer"), sole = find(rest, "sole"), look: BearerLook = LOOKS[id];
  if (!body || !sole) return;
  rest.updateMatrixWorld(true);
  const names = body.skeleton.bones.map((b) => b.name), rack = new Rack(new Map(names.map((n, i) => [n, i])));
  const v = new THREE.Vector3(), n = new THREE.Vector3(), tip = new THREE.Vector3(), at = (name: Bone) => body.skeleton.bones[names.indexOf(name)]!.getWorldPosition(new THREE.Vector3());
  const hand = { L: at("LeftHand"), R: at("RightHand") }, elbow = { L: at("LeftForeArm"), R: at("RightForeArm") };
  for (const mesh of [body, sole]) {
    const g = mesh.geometry, p = g.getAttribute("position"), nor = g.getAttribute("normal"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), ix = g.index!, base = rack.pos.length / 3;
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
    for (let i = 0; i < p.count; i++) {
      const q = where[i]!, w = way[i]!, bone = main[i]!, piece = root(weld[i]!), b = box.get(piece)!, side = q.x > 0 ? "L" : "R";
      let hex = look.trousers, shade = 1 + bump(q.x, q.z, q.y) * 0.05;
      if (mesh === sole) hex = look.sole;
      else if (piece !== trunk && bone === "Head") {
        const skull = piece !== mop && b.max.y - b.min.y > 0.25, chin = b.max.y < 1.7;
        if (skull) hex = FACE; else { hex = look.hair; const a = Math.atan2(q.x, q.z - 0.12), lock = 0.5 + 0.5 * Math.sin(a * 23 + q.y * 30); shade = 0.72 + 0.4 * lock; if (!chin && lock > 0.62) hex = look.hairTip; if (piece === mop) q.addScaledVector(w, 0.012 * (lock - 0.4)); }
      }
      else if (piece !== trunk && /Hand/.test(bone)) hex = look.gloves;
      else if (piece !== trunk && /Foot|Toe/.test(bone)) hex = look.boots;
      else if (piece === trunk && (/Spine|Shoulder|Arm/.test(bone) || (bone === "Hips" && q.y > 1.06))) {
        hex = look.coat; let out = look.thick;
        if (/ForeArm/.test(bone)) { const u = clamp(q.distanceTo(elbow[side]) / hand[side].distanceTo(elbow[side]), 0, 1); out *= 1 + u * 0.6; if (u > 0.93) { hex = look.gloves; out = 0.002; } else if (u > 0.8) { shade *= 0.72; out *= 1.35; } }
        // it creases at the elbows and gathers at the waist
        out += 0.006 * Math.sin(q.y * 62 + q.x * 18 + q.z * 30) * (0.08 + 0.7 * Math.exp(-((q.distanceTo(elbow[side]) / 0.12) ** 2)) + Math.exp(-(((q.y - 1.14) / 0.09) ** 2)));
        q.addScaledVector(w, out);
      }
      else if (piece === trunk && /Hand/.test(bone)) hex = look.gloves;
      else if (piece === trunk && /neck|Head/.test(bone)) hex = FACE;
      else {
        // a leg under a long coat is slimmer, so the cloth clears it
        if (look.long && /UpLeg/.test(bone)) q.addScaledVector(w, -0.022 * smooth(0.5, 0.62, q.y));
        if (/Foot|Toe/.test(bone) && q.y < 0.07) hex = look.sole; // it shows through the shoe's
        shade *= 1 + 0.12 * Math.sin(q.y * 46 + q.x * 9) * Math.exp(-(((q.y - 0.54) / 0.12) ** 2)); 
      }
      rack.vertex(q, w, { hex }, shade);
      for (let j = 0; j < 4; j++) { rack.joint.push(si.getComponent(i, j)); rack.weight.push(sw.getComponent(i, j)); }
    }
    for (let k = 0; k < ix.count; k++) rack.index.push(base + ix.getX(k));
  }
  look.kit(rack);
  const d = { geometry: rack.geometry(), inverses: body.skeleton.bones.map((b) => b.matrixWorld.clone().invert()) };
  made.set(id, d);
  return d;
}

const cloths = new Map<string, THREE.MeshStandardMaterial>();
/** The look's cloth with `mark` for the piece that is the player's own colour: one material a colour. */
function cloth(night: number, mark: number) {
  const key = `${night}:${mark}`; let m = cloths.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ name: "bearer", vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    // its own colour, a little, so it is never a black shape at night; more where a piece is lit
    m.onBeforeCompile = (s) => {
      s.uniforms.uMark = { value: new THREE.Color(mark) }; s.uniforms.uNight = { value: night };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aLit; varying float vLit; uniform vec3 uMark;").replace("#include <color_vertex>", "#include <color_vertex>\nvLit = aLit.x; vColor.rgb = mix(vColor.rgb, vColor.rgb * uMark, step(0.01, aLit.y));");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLit; uniform float uNight;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (uNight + vLit);");
    };
    m.customProgramCacheKey = () => "bearer-cloth";
    cloths.set(key, m);
  }
  return m;
}

/** Dresses `fig`, a copy of the model `rest` (which has not moved): its black body gives way to one in this look. Hands back how to change its colour. */
export function dress(rest: THREE.Object3D, fig: THREE.Object3D, id: LookId, mark: number): ((mark: number) => void) | undefined {
  const d = cut(rest, id), body = find(fig, "bearer"), sole = find(fig, "sole");
  if (!d || !body?.parent) return;
  const m = new THREE.SkinnedMesh(d.geometry, cloth(LOOKS[id].night, mark));
  m.castShadow = true; body.parent.add(m); m.bind(new THREE.Skeleton(body.skeleton.bones, d.inverses), new THREE.Matrix4());
  body.removeFromParent(); sole?.removeFromParent();
  return (to) => { m.material = cloth(LOOKS[id].night, to); };
}
