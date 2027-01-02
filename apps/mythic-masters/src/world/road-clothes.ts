// What the road's people wear (road-people.ts says who stands where and what their hands do; story-folk.ts puts these on them).
// Everything is cut on the player's own figure at rest: metres, facing +z, the soles on 0, the face at z 0.27, the crown of
// the head at CROWN. The rules of the style are at the top of story-folk.ts.
import * as THREE from "three";
import type { Vehicle } from "../road.ts";
import { skirt, smooth, spine, tails, type Bone, type Paint, type Piece, type Rack, type Suit, type Weights } from "./bearer-dress.ts";

/** A set of clothes with somebody in it. */
export interface Person extends Omit<Suit, "gloves" | "face" | "cuff"> {
  skin: number; brow: number;
  /** How thick the trunk is, and the head's size, against the player's. */
  trunk?: number; head?: number;
  /** Eyes half shut, and no brows. */
  lids?: true;
  /** The nose, against everybody's: width, length, how far out. */
  nose?: [number, number, number];
  /** How much the mouth turns up at the ends, metres. */
  smile?: number;
  beard?: true;
}
type At = [number, number, number];
export const HEAD: Bone = "Head";
const CROWN: At = [0.005, 1.88, 0.15], BACK = (): Weights => [["Spine", 0.6], ["Spine01", 0.4]], COLLAR = (): Weights => [["Spine", 0.7], ["neck", 0.3]];
const GOLD = 0xf0c04a;
const lathe = (pts: [number, number][], from = 0, len = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 28, from, len);
const lump = (w: number, h: number, d: number) => { const g = new THREE.SphereGeometry(1, 18, 14), p = g.getAttribute("position"), q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45; for (let i = 0; i < p.count; i++) p.setXYZ(i, q(p.getX(i)) * w, q(p.getY(i)) * h, q(p.getZ(i)) * d); return g; };
export const ball = (r: Rack, rad: number, paint: Paint, on: Bone | ((p: THREE.Vector3) => Weights), at: At, size: At = [1, 1, 1]) => r.add(new THREE.SphereGeometry(rad, 12, 9), paint, on, { at, size });
const darker = (hex: number, k = 0.7) => new THREE.Color(hex).multiplyScalar(k).getHex();
/** A coat below the waist, its hem a shade darker. */
const tail = (r: Rack, hex: number, o: NonNullable<Parameters<typeof skirt>[2]> & { hem: number }, edge = darker(hex)) => skirt(r, (p) => ({ hex: p.y < o.hem + 0.045 ? edge : hex }), o);
const collar = (r: Rack, hex: number, tall = 1.5) => r.add(new THREE.TorusGeometry(0.092, 0.03, 8, 20).rotateX(Math.PI / 2), { hex }, COLLAR, { at: [0, 1.56, 0.03], turn: [0.3, 0, 0], size: [1, tall, 1] });
/** A pack's straps, over the shoulders and under the arms. */
const straps = (r: Rack, hex: number) => { for (const s of [-1, 1]) r.strap([[s * 0.1, 1.5, -0.12], [s * 0.115, 1.56, 0], [s * 0.115, 1.48, 0.13], [s * 0.125, 1.32, 0.165], [s * 0.15, 1.18, 0.04], [s * 0.13, 1.12, -0.13]], 0.017, { hex }, spine); };
/** Dungarees, waders, a waistcoat: cloth right round from `low` to `high`, and a bib in front up to `bib`. `belly` pushes it out. */
function wrap(r: Rack, hex: number, o: { low: number; high: number; bib?: number; belly?: number }) {
  const swell = (y: number) => (o.belly ?? 0) * Math.exp(-(((y - 1.16) / 0.13) ** 2)), at = (a: number, y: number): At => [Math.sin(a) * (0.172 + swell(y)), y, 0.045 + Math.cos(a) * (0.132 + swell(y))];
  r.sheet(48, 10, (u, v) => at(u * Math.PI * 2, o.high + (o.low - o.high) * v), { hex }, tails);
  if (!o.bib) return;
  const top = o.bib; r.sheet(16, 6, (u, v) => at((u - 0.5) * 1.5, top + (o.high - top) * v), { hex }, spine);
  for (const s of [-1, 1]) { r.strap([[s * 0.1, top, 0.165], [s * 0.1, 1.5, 0.11], [s * 0.095, 1.565, 0.01], [s * 0.07, 1.48, -0.11], [s * 0.03, o.high, -0.11]], 0.014, { hex: darker(hex) }, spine); ball(r, 0.018, { hex: GOLD }, spine, [s * 0.1, top - 0.02, 0.172], [1, 1, 0.6]); }
}
/** Hair under a hat: what would come through its crown is pressed down. */
const pressed = (top: number) => (q: THREE.Vector3, _: THREE.Vector3, piece: Piece) => { if (piece === "skull" && q.y > top - 0.03) { q.y = top - 0.03 + (q.y - top + 0.03) * 0.15; q.z = Math.min(q.z, 0.21); } if ((piece === "mop" || piece === "tuft") && q.y > top) q.y = top + (q.y - top) * 0.15; };

const turned = (r: Rack, pts: [number, number][], hex: number, tilt = -0.1, lean = 0) => r.add(lathe(pts), { hex }, HEAD, { at: CROWN, turn: [tilt, 0, lean] });
const peak = (r: Rack, hex: number) => r.add(new THREE.CylinderGeometry(0.17, 0.178, 0.014, 20, 1, false, -1.05, 2.1), { hex }, HEAD, { at: [0.005, 1.885, 0.19], turn: [0.38, 0, 0] });
type Hat = (r: Rack) => void;
const hat = {
  /** The Captain's own: it has never been to sea. */
  captain: (r: Rack) => { turned(r, [[0.138, 0], [0.142, 0.045]], 0x16242e); turned(r, [[0.142, 0.045], [0.2, 0.09], [0.19, 0.12], [0, 0.135]], 0xf4eedc); peak(r, 0x10181e); ball(r, 0.03, { hex: GOLD }, HEAD, [0.005, 1.92, 0.3], [1, 1, 0.4]); },
  /** A guide's: all three the same. */
  guide: (r: Rack) => { turned(r, [[0.138, 0], [0.142, 0.045]], GOLD); turned(r, [[0.142, 0.045], [0.195, 0.095], [0.18, 0.125], [0, 0.14]], 0xd0382a); peak(r, 0x2a1a18); ball(r, 0.026, { hex: 0xf4e6b8 }, HEAD, [0.005, 1.965, 0.318], [1, 1, 0.5]); },
  hard: (r: Rack) => { turned(r, [[0.205, -0.008], [0.17, 0.01], [0.16, 0.07], [0.13, 0.128], [0.07, 0.162], [0, 0.17]], 0xf2f0ea); for (const x of [-0.05, 0, 0.05]) r.add(new THREE.TorusGeometry(0.158, 0.011, 6, 22, Math.PI).rotateY(Math.PI / 2), { hex: 0xd8d4c8 }, HEAD, { at: [0.005 + x, 1.886, 0.152], turn: [-0.1, 0, 0], size: [1, x ? 1.02 : 1.09, 1] }); },
  knit: (hex: number): Hat => (r) => { turned(r, [[0.145, -0.02], [0.158, 0.012], [0.15, 0.045]], darker(hex), -0.14); turned(r, [[0.143, 0.035], [0.132, 0.115], [0.078, 0.165], [0, 0.175]], hex, -0.14); ball(r, 0.045, { hex: 0xf4ecd8 }, HEAD, [0.005, 2.085, 0.12]); },
  boater: (ribbon: number): Hat => (r) => { turned(r, [[0.14, 0], [0.255, 0], [0.26, 0.01], [0.255, 0.02], [0.14, 0.02]], 0xe2c67c); turned(r, [[0.14, 0.018], [0.14, 0.108], [0.134, 0.115], [0, 0.115]], 0xecd694); turned(r, [[0.144, 0.022], [0.144, 0.068]], ribbon); },
  /** An admiral's, worn across. */
  bicorne: (hex: number, trim: number): Hat => (r) => {
    const V = (x: number, y: number) => new THREE.Vector2(x, y), half = (k: number) => { const s = new THREE.Shape([V(-0.3, 0.03), V(-0.17, 0.02), V(0, 0.015), V(0.17, 0.02), V(0.3, 0.03)]); s.quadraticCurveTo(0.2, 0.24, 0, 0.27); s.quadraticCurveTo(-0.2, 0.24, -0.3, 0.03); return new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false }).scale(k, k, 1); };
    for (const s of [-1, 1]) { r.add(half(1.06), { hex: trim }, HEAD, { at: [0.005, 1.874, 0.139 + s * 0.118], turn: [s * -0.1, 0, 0] }); r.add(half(0.96), { hex }, HEAD, { at: [0.005, 1.882, 0.139 + s * 0.131], turn: [s * -0.1, 0, 0] }); }
    turned(r, [[0.14, 0], [0.145, 0.12], [0.08, 0.18], [0, 0.185]], hex, 0); ball(r, 0.042, { hex: trim }, HEAD, [0.1, 2.0, 0.29], [1, 1, 0.4]); ball(r, 0.022, { hex: 0xd0382a }, HEAD, [0.1, 2.0, 0.305], [1, 1, 0.5]);
  },
  foil: (tall: number): Hat => (r) => {
    const g = new THREE.ConeGeometry(0.155, tall, 11, 5, true), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { const d = 1 + (((i % 12) * 7) % 5 - 2) * 0.03; p.setXYZ(i, p.getX(i) * d, p.getY(i), p.getZ(i) * d); }
    r.add(g, { hex: 0xe2e6ec }, HEAD, { at: [0.005, 1.875 + tall / 2, 0.13], turn: [-0.08, 0, 0] }); turned(r, [[0.15, -0.01], [0.19, 0], [0.19, 0.02], [0.14, 0.035]], 0xaeb6c0);
    ball(r, 0.036, { hex: 0x9af060, lit: 0.9 }, HEAD, [0.005, 1.9 + tall, 0.13 - tall * 0.08]);
  },
  /** Leaves with a face looking out of them. */
  leaves: (n: number, wide: number, y: number): Hat => (r) => { for (let i = 0; i < n; i++) { const a = i * 2.4, v = i / n, w = wide * Math.sin(Math.acos(1 - 1.7 * v) * 0.9 + 0.35), at: At = [Math.sin(a) * w, y + wide * (1 - 1.7 * v) * 0.95, 0.11 + Math.cos(a) * w]; if (at[1] < 1.95 && at[2] > 0.16) continue; leaf(r, i, HEAD, at, 0.085); } },
  brim: (hex: number, band: number): Hat => (r) => { turned(r, [[0.28, 0.01], [0.27, 0], [0.15, 0.012], [0.138, 0.02], [0.13, 0.1], [0.085, 0.19], [0.03, 0.2], [0, 0.19]], hex, -0.08); turned(r, [[0.142, 0.02], [0.138, 0.06]], band, -0.08); },
  bucket: (hex: number): Hat => (r) => { turned(r, [[0.235, -0.045], [0.225, -0.04], [0.145, 0.015], [0.13, 0.1], [0.115, 0.118], [0, 0.125]], hex, -0.06); turned(r, [[0.15, 0.012], [0.143, 0.045]], darker(hex), -0.06); },
};
const LEAVES = [0x4c8a34, 0x6aa83e, 0x3a7030, 0x86b848];
const leaf = (r: Rack, i: number, on: Bone | Weights, at: At, size: number) => r.add(new THREE.IcosahedronGeometry(size + ((i * 5) % 4) * 0.012, 1), { hex: LEAVES[i % 4]! }, typeof on === "string" ? on : () => on, { at, turn: [i * 2.4, i, 0], size: [1, 0.72, 1] });
/** Shoulder boards with a fringe. */
const epaulettes = (r: Rack, hex: number) => { for (const s of [-1, 1]) { r.add(new THREE.CylinderGeometry(0.066, 0.074, 0.03, 16), { hex }, BACK, { at: [s * 0.185, 1.525, 0.05], turn: [0, 0, -s * 0.45] }); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.8; r.strap([[s * (0.19 + Math.cos(a) * 0.062), 1.51, 0.05 + Math.sin(a) * 0.07], [s * (0.2 + Math.cos(a) * 0.07), 1.46, 0.05 + Math.sin(a) * 0.076]], 0.01, { hex: darker(hex, 0.85) }, BACK); } } };
const medals = (r: Rack, n: number, z: number) => { for (let i = 0; i < n; i++) { const x = 0.05 + (i % 2) * 0.05, y = 1.44 - Math.floor(i / 2) * 0.08; r.add(new THREE.BoxGeometry(0.03, 0.04, 0.012), { hex: [0xd0382a, 0x3a7cc8, 0x4fa878, 0xe8e0d0][i % 4]! }, spine, { at: [x, y, z] }); ball(r, 0.02, { hex: GOLD }, spine, [x, y - 0.032, z + 0.006], [1, 1, 0.5]); } };

/** What the three put on for a show: the same idea for each, cut three ways. Without one, their own clothes. */
interface Costume { coat: number; trousers: number; /** A long coat's hem; short, if left out. */ hem?: number; /** The colour of the hem. */ edge?: number; hat: Hat; more?(r: Rack): void }
type Three = "delve" | "level" | "nil";
const hivis = (r: Rack) => { for (const s of [-1, 1]) r.strap([[s * 0.1, 1.15, 0.165], [s * 0.1, 1.35, 0.17], [s * 0.1, 1.5, 0.115], [s * 0.1, 1.565, 0.01], [s * 0.1, 1.48, -0.105], [s * 0.1, 1.15, -0.105]], 0.018, { hex: 0xf4f08a }, spine); };
const twigs = (r: Rack) => { for (const [s, on] of [[1, "LeftForeArm"], [-1, "RightForeArm"]] as const) for (let i = 0; i < 4; i++) { const u = 0.12 + i * 0.22, q = i * 1.9, x = s * (0.334 + 0.134 * u), y = 1.218 - 0.243 * u, z = -0.07 - 0.03 * u, tip: At = [x + Math.sin(q) * 0.15, y + 0.04, z + Math.cos(q) * 0.15]; r.strap([[x, y, z], tip], 0.01, { hex: 0x5a4024 }, on); leaf(r, i, on, tip, 0.045); } };
const spaceman = (r: Rack) => { for (const s of [-1, 1]) r.add(new THREE.ConeGeometry(0.12, 0.18, 11, 2, true), { hex: 0xe2e6ec }, BACK, { at: [s * 0.235, 1.535, 0.012], turn: [0, 0, -s * 1.15] }); };
const lamp = (r: Rack, z: number) => { r.add(new THREE.CylinderGeometry(0.056, 0.056, 0.03, 18).rotateX(Math.PI / 2), { hex: 0x9af060, lit: 0.7 }, spine, { at: [0, 1.33, z] }); r.add(new THREE.TorusGeometry(0.06, 0.011, 7, 22), { hex: 0x8a929c }, spine, { at: [0, 1.33, z + 0.012] }); };
const COSTUME: Partial<Record<Vehicle, Record<Three, Costume>>> = {
  // road menders
  van: { delve: { coat: 0xf07a20, trousers: 0x4a4440, edge: 0xf4f08a, hat: hat.hard, more: hivis }, level: { coat: 0xf07a20, trousers: 0xd8ccb0, edge: 0xf4f08a, hat: hat.hard, more: hivis }, nil: { coat: 0xf07a20, trousers: 0x55535a, edge: 0xf4f08a, hat: hat.hard, more: hivis } },
  // lumberjacks: the shirt that goes round all three is road-people.ts's
  hearse: { delve: { coat: 0xb8362a, trousers: 0x4a5c88, hat: hat.knit(0x3a6a98) }, level: { coat: 0xb8362a, trousers: 0x6a5036, hat: hat.knit(0x5a8040) }, nil: { coat: 0xb8362a, trousers: 0x3a3a48, hat: hat.knit(0x46464e) } },
  // three admirals of three navies
  sidecar: {
    delve: { coat: 0x2c4a90, trousers: 0xe8e0cc, hat: hat.bicorne(0x223a74, GOLD), more: (r) => { epaulettes(r, GOLD); medals(r, 4, 0.175); } },
    level: { coat: 0xf0ece0, trousers: 0x2a4478, hem: 0.55, hat: hat.bicorne(0xf0ece0, 0x3060b0), more: (r) => { epaulettes(r, 0x3060b0); medals(r, 2, 0.165); } },
    nil: { coat: 0x2f7050, trousers: 0x2a2a32, hat: hat.bicorne(0x24563e, 0xccd0d8), more: (r) => epaulettes(r, 0xccd0d8) },
  },
  // a tree, a different tree, and a bush
  tandem: {
    delve: { coat: 0x7a5636, trousers: 0x6a4a2e, hat: hat.leaves(44, 0.27, 2.04), more: twigs }, level: { coat: 0x8a6440, trousers: 0x7a5636, hat: hat.leaves(52, 0.32, 2.08), more: twigs },
    nil: { coat: 0x3e5a30, trousers: 0x4a4030, hat: hat.leaves(26, 0.22, 1.99), more: (r) => { for (let i = 0; i < 96; i++) { const q = i * 2.4, u = i / 96, y = 1.43 - u * 0.86, w = 0.2 + Math.sin(u * 2.8) * 0.13; const at: At = [Math.sin(q) * w, y, 0.045 + Math.cos(q) * w * 0.85]; leaf(r, i, tails(new THREE.Vector3(...at)), at, 0.085); } } },
  },
  // visitors from elsewhere
  trolley: { delve: { coat: 0xc8d0da, trousers: 0xb0b8c4, hat: hat.foil(0.32), more: (r) => { spaceman(r); lamp(r, 0.19); } }, level: { coat: 0xd4dae2, trousers: 0xb8c0cc, hat: hat.foil(0.46), more: (r) => { spaceman(r); lamp(r, 0.165); } }, nil: { coat: 0xc8d0da, trousers: 0xb0b8c4, hat: hat.foil(0.38), more: (r) => { spaceman(r); lamp(r, 0.165); } } },
};
/** The hat they wear with their own clothes. */
const OWN: Partial<Record<Vehicle, Record<Three, Hat>>> = { bus: { delve: hat.guide, level: hat.guide, nil: hat.guide }, punt: { delve: hat.boater(0xd0382a), level: hat.boater(0x2f9a9a), nil: hat.boater(0x3a3a40) } };

/** Small and round: white hair in all directions, round glasses, the Earth on a string. */
function delve(v: Vehicle): Person {
  const c = COSTUME[v]?.delve, top = c?.hat ?? OWN[v]?.delve, coat = c?.coat ?? 0xe6c876;
  return { coat, trousers: c?.trousers ?? 0x7a4630, boots: 0xa83a28, sole: 0xe8e0cc, hair: 0xdedad0, hairTip: 0xffffff, thick: 0.03, skin: 0xeab08c, brow: 0xe8e4da, trunk: 1.28, head: 1.12,
    move(q, w, piece, bone) {
      if (piece === "mop") { const a = Math.atan2(q.x, q.z - 0.14), spike = Math.max(0, Math.sin(a * 6 + 1) * 0.6 + Math.sin(a * 3 + q.y * 30) * 0.6), front = smooth(0.2, 0.26, q.z); if (q.y < 1.74) q.y = 1.74 - (1.74 - q.y) * 0.45; const out = (0.03 + 0.1 * spike) * (1 - 0.8 * front); q.x += Math.sin(a) * out; q.z += Math.cos(a) * out * 0.8; q.y += out * (0.5 + smooth(1.75, 1.95, q.y)); }
      else if (piece === "trunk" && /Spine|Hips/.test(bone)) q.addScaledVector(w, 0.075 * Math.exp(-(((q.y - 1.16) / 0.13) ** 2)));
      // a hat holds the top down, and the rest gets out at the sides
      if (top && (piece === "mop" || piece === "tuft") && q.y > 1.86) { const in_ = smooth(1.86, 1.96, q.y) * 0.5; q.set(0.005 + (q.x - 0.005) * (1 - in_), 1.86 + (q.y - 1.86) * 0.12, 0.14 + (q.z - 0.14) * (1 - in_)); }
    },
    kit(r) {
      tail(r, coat, { hem: c ? 0.9 : 0.73, wide: c ? 0.25 : 0.29, gap: 0.2, folds: 6, top: 0.225 }, c ? c.edge : 0xb8964a);
      if (v !== "hearse") { r.add(new THREE.TorusGeometry(0.222, 0.02, 7, 32).rotateX(Math.PI / 2), { hex: 0x6a3a22 }, spine, { at: [0, 1.12, 0.055], size: [1.02, 1.3, 0.9] }); r.add(new THREE.BoxGeometry(0.075, 0.07, 0.03), { hex: GOLD }, spine, { at: [0, 1.12, 0.268] }); }
      for (const s of [-1, 1]) { r.add(new THREE.TorusGeometry(0.044, 0.008, 7, 20), { hex: 0x3a2418 }, HEAD, { at: [0.005 + s * 0.05, 1.768, 0.292] }); r.strap([[0.1 * s, 1.775, 0.28], [0.115 * s, 1.78, 0.18]], 0.006, { hex: 0x3a2418 }, HEAD); }
      r.strap([[-0.02, 1.775, 0.297], [0.03, 1.775, 0.297]], 0.006, { hex: 0x3a2418 }, HEAD);
      if (!c) {
        for (const s of [-1, 1]) r.strap([[s * 0.085, 1.54, 0.09], [s * 0.06, 1.42, 0.17], [0, 1.33, 0.2]], 0.008, { hex: 0x5a3420 }, spine);
        ball(r, 0.045, { hex: 0x3f9a78 }, spine, [0, 1.3, 0.215]); r.add(new THREE.TorusGeometry(0.047, 0.007, 6, 20), { hex: GOLD }, spine, { at: [0, 1.3, 0.215], turn: [0, 0.4, 0] });
      }
      top?.(r); c?.more?.(r);
    } };
}
/** The tallest: a sea-blue coat with brass buttons, and a moustache you could hang two coats on. */
function level(v: Vehicle): Person {
  const c = COSTUME[v]?.level, coat = c?.coat ?? 0x1f6f8c, hem = c ? c.hem : 0.55;
  return { coat, trousers: c?.trousers ?? 0xe4d8ba, boots: 0x2a221e, sole: 0xcfc3a6, hair: 0x3a2216, hairTip: 0x6a4026, thick: 0.02, skin: 0xb0744c, brow: 0x2a1810, trunk: 0.98, beard: true, move: pressed(1.85),
    kit(r) {
      tail(r, coat, hem ? { hem, wide: 0.29, gap: 0.45, folds: 7 } : { hem: 0.88, folds: 5 }, c?.edge);
      if (hem) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) ball(r, 0.018, { hex: GOLD }, spine, [s * (0.05 + i * 0.008), 1.19 + i * 0.075, 0.163 - Math.abs(i - 1.3) * 0.006], [1, 1, 0.6]);
      collar(r, darker(coat, 0.82));
      for (const s of [-1, 1]) for (let i = 0; i < 16; i++) { const u = i / 15, x = s * (0.012 + u * 0.14), y = 1.672 - Math.sin(u * 2.4) * 0.03 + u ** 3 * 0.1; ball(r, 0.03 * (1 - u * 0.6), { hex: i % 3 ? 0x4a2c1a : 0x3a2216 }, HEAD, [x, y, 0.29 - u * u * 0.09], [1.15, 1, 0.8]); }
      (c?.hat ?? OWN[v]?.level ?? hat.captain)(r); c?.more?.(r);
    } };
}
/** Grey on grey: straight black hair to the shoulders, a fringe she looks out from under, and a dress to the ankles. */
function nil(v: Vehicle): Person {
  const c = COSTUME[v]?.nil, coat = c?.coat ?? 0x6e6c74, HAIR: Paint = { hex: 0x24202c };
  return { coat, trousers: c?.trousers ?? 0x46444c, boots: 0x26242a, sole: 0x8a8690, hair: 0x24202c, hairTip: 0x322c3c, thick: 0.016, skin: 0xe8dcd6, brow: 0x24202c, trunk: 0.9, lids: true, nose: [0.6, 0.9, 0.6], smile: -0.004,
    move(q, _, piece) { if (piece === "mop" || piece === "tuft") q.set(0.005 + (q.x - 0.005) * 0.72, 1.8 + (q.y - 1.8) * 0.72, 0.11 + (q.z - 0.11) * 0.72); },
    kit(r) {
      if (c) tail(r, coat, { hem: 0.88, folds: 5 }, c.edge); else tail(r, coat, { hem: 0.3, wide: 0.27, gap: 0.01, folds: 9 });
      collar(r, darker(coat, 0.8), 2);
      const fall = new THREE.CylinderGeometry(0.157, 0.185, 0.36, 48, 6, true, 0.82, Math.PI * 2 - 1.64), p = fall.getAttribute("position"); for (let i = 0; i < p.count; i++) { const f = 1 + 0.02 * Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 22); p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f); }
      r.add(fall, HAIR, (q) => (q.y > 1.6 ? [[HEAD, 1]] : [[HEAD, 0.6], ["Spine", 0.4]]), { at: [0.005, 1.7, 0.125] });
      r.add(new THREE.SphereGeometry(0.162, 32, 12, 0, Math.PI * 2, 0, 1.5), HAIR, HEAD, { at: [0.005, 1.852, 0.128], size: [1, c || OWN[v] ? 0.55 : 0.85, 1.02] });
      r.add(new THREE.CylinderGeometry(0.162, 0.166, 0.07, 20, 1, true, -0.95, 1.9), HAIR, HEAD, { at: [0.005, 1.832, 0.128] });
      (c?.hat ?? OWN[v]?.nil)?.(r); c?.more?.(r);
    } };
}

const MET = {
  /** A teal smock, a white mop under a flat cap, a red bag of film. */
  photo: { coat: 0x2f8f8a, trousers: 0x5e3350, boots: 0x3a2a24, sole: 0xe8e0cc, hair: 0xb4aca4, hairTip: 0xe6e0d8, thick: 0.024, skin: 0x754730, brow: 0xcfc8c0, move: pressed(1.87),
    kit(r) {
      tail(r, 0x2f8f8a, { hem: 0.79, wide: 0.22, folds: 6 }, 0x226c68);
      r.add(lathe([[0.13, 0], [0.175, 0.025], [0.17, 0.055], [0.1, 0.075], [0, 0.08]]), { hex: 0xd8a02c }, HEAD, { at: CROWN, turn: [0.14, 0, 0], size: [1, 1, 1.08] });
      r.add(new THREE.CylinderGeometry(0.15, 0.16, 0.016, 20, 1, false, -1, 2), { hex: 0xa87818 }, HEAD, { at: [0.005, 1.872, 0.205], turn: [0.25, 0, 0] });
      r.strap([[0.12, 1.5, 0.03], [0.09, 1.44, -0.1], [0, 1.3, -0.128], [-0.11, 1.16, -0.1], [-0.19, 1.04, -0.02]], 0.014, { hex: 0x4a2c1c }, spine);
      r.strap([[0.12, 1.5, 0.03], [0.09, 1.42, 0.13], [0, 1.3, 0.155], [-0.11, 1.16, 0.15], [-0.19, 1.04, 0.08]], 0.014, { hex: 0x4a2c1c }, spine);
      r.add(lump(0.06, 0.1, 0.13), { hex: 0xb8382a }, "Hips", { at: [-0.25, 0.95, 0.03], turn: [0, 0.1, -0.1] });
      r.add(lump(0.066, 0.045, 0.136), { hex: 0x86261c }, "Hips", { at: [-0.255, 1.02, 0.03], turn: [0, 0.1, -0.1] });
    } },
  /** A plum coat to the knee, a wide straw hat, and a pack taller than their head with pans on it. */
  pedlar: { coat: 0x96468a, trousers: 0x4d6a34, boots: 0x6a3a20, sole: 0xd8ccb0, hair: 0x4a2c1c, hairTip: 0x7a4c2c, thick: 0.026, skin: 0x7c4c30, brow: 0x24140c, move: pressed(1.86),
    kit(r) {
      tail(r, 0x96468a, { hem: 0.63, wide: 0.27, gap: 0.35, folds: 7 }, 0x6c2f64);
      turned(r, [[0.3, -0.03], [0.29, -0.012], [0.15, 0.012], [0.135, 0.02], [0.125, 0.13], [0.07, 0.165], [0, 0.16]], 0xe0b85c, -0.06, 0.05); turned(r, [[0.139, 0.02], [0.135, 0.062]], 0xc8402e, -0.06, 0.05);
      const tan: Paint = { hex: 0xb87c38 }, dark: Paint = { hex: 0x7a4c20 };
      r.add(lump(0.2, 0.27, 0.12), tan, BACK, { at: [0, 1.33, -0.235], turn: [0.08, 0, 0] }); r.add(lump(0.21, 0.06, 0.135), dark, BACK, { at: [0, 1.6, -0.215], turn: [0.1, 0, 0] });
      for (const [y, hex, len] of [[1.71, 0x3a7a9a, 0.5], [1.82, 0xc8402e, 0.4]] as const) r.add(new THREE.CylinderGeometry(0.06, 0.06, len, 14).rotateZ(Math.PI / 2), { hex }, BACK, { at: [0, y, -0.215] });
      for (const s of [-1, 1]) r.strap([[s * 0.11, 1.88, -0.21], [s * 0.11, 1.8, -0.29], [s * 0.11, 1.5, -0.365], [s * 0.11, 1.15, -0.35]], 0.011, dark, BACK);
      straps(r, dark.hex);
      r.add(lathe([[0, 0], [0.085, 0], [0.1, 0.05]]), { hex: 0xc4ccd0 }, BACK, { at: [0.225, 1.3, -0.25], turn: [0, 0, -1.4] }); r.strap([[0.24, 1.38, -0.25], [0.24, 1.54, -0.25]], 0.01, { hex: 0x5a5450 }, BACK);
      r.add(new THREE.CylinderGeometry(0.06, 0.075, 0.13, 14), { hex: 0xc86a2c }, BACK, { at: [-0.25, 1.24, -0.25] });
    } },
  /** Not lost: a rust coat, a tall brown hat, and a pack with more maps in it than anyone needs. */
  hiker: { coat: 0xc8502a, trousers: 0x5c6a3a, boots: 0x8a5a30, sole: 0xe8e0cc, hair: 0xc8a058, hairTip: 0xe8cc88, thick: 0.026, skin: 0xf0c0a0, brow: 0x9a7438, smile: 0.012, move: pressed(1.86),
    kit(r) {
      tail(r, 0xc8502a, { hem: 0.84, wide: 0.215, folds: 5 }); hat.brim(0x8a6238, 0x3a2a1c)(r); straps(r, 0x2c5a66);
      r.add(lump(0.17, 0.22, 0.1), { hex: 0x3a7a88 }, BACK, { at: [0, 1.31, -0.22], turn: [0.1, 0, 0] }); r.add(lump(0.178, 0.05, 0.11), { hex: 0x2c5a66 }, BACK, { at: [0, 1.52, -0.2], turn: [0.16, 0, 0] });
      for (const [x, tall, lean] of [[-0.1, 0.5, 0.22], [0, 0.62, -0.04], [0.09, 0.46, -0.26]] as const) { r.add(new THREE.CylinderGeometry(0.034, 0.034, tall, 12), { hex: 0xf0e4c4 }, BACK, { at: [x, 1.66, -0.24], turn: [0.1, 0, lean] }); r.add(new THREE.CylinderGeometry(0.037, 0.037, 0.03, 12), { hex: 0xd0382a }, BACK, { at: [x - Math.sin(lean) * 0.1, 1.66 + Math.cos(lean) * 0.1, -0.23], turn: [0.1, 0, lean] }); }
    } },
  /** A cream shirt, blue dungarees over a belly, a straw hat and a red neckerchief. */
  farmer: { coat: 0xe4d4a4, trousers: 0x3f6494, boots: 0x6a4426, sole: 0xd8ccb0, hair: 0xb06a34, hairTip: 0xd89050, thick: 0.03, skin: 0xe8a888, brow: 0x8a4c22, trunk: 1.22, head: 1.06, smile: 0.01, nose: [1.25, 1.1, 1.1],
    move(q, w, piece, bone) { pressed(1.86)(q, w, piece); if (piece === "trunk" && /Spine|Hips/.test(bone)) q.addScaledVector(w, 0.035 * Math.exp(-(((q.y - 1.16) / 0.13) ** 2))); },
    kit(r) {
      wrap(r, 0x3f6494, { low: 0.95, high: 1.22, bib: 1.42, belly: 0.06 });
      turned(r, [[0.3, -0.05], [0.29, -0.04], [0.15, 0.01], [0.138, 0.02], [0.128, 0.11], [0.08, 0.15], [0, 0.15]], 0xe8cc78, -0.08); turned(r, [[0.142, 0.018], [0.137, 0.055]], 0x3f6494, -0.08);
      r.add(new THREE.TorusGeometry(0.098, 0.03, 8, 20).rotateX(Math.PI / 2), { hex: 0xd0382a }, COLLAR, { at: [0, 1.555, 0.03], turn: [0.35, 0, 0] }); r.add(new THREE.ConeGeometry(0.07, 0.13, 3).rotateX(Math.PI), { hex: 0xd0382a }, spine, { at: [0, 1.475, 0.155], turn: [-0.25, 0, 0], size: [1, 1, 0.35] });
    } },
  /** A white coat, yellow rubber boots, goggles pushed up, and a bun with a pencil through it. */
  scientist: { coat: 0xf0f0ea, trousers: 0x50688a, boots: 0xe8b82a, sole: 0x6a5a3a, hair: 0x2c2028, hairTip: 0x4a3844, thick: 0.02, skin: 0xdca078, brow: 0x2c2028, smile: -0.01,
    kit(r) {
      tail(r, 0xf0f0ea, { hem: 0.6, wide: 0.27, gap: 0.5, folds: 7 }, 0xc8ccd0); collar(r, 0xd8dadc, 1);
      for (let i = 0; i < 3; i++) ball(r, 0.016, { hex: 0x50688a }, spine, [0.02, 1.2 + i * 0.09, 0.163], [1, 1, 0.6]);
      ball(r, 0.095, { hex: 0x3a2a34 }, HEAD, [0.005, 1.995, 0.08]); r.strap([[-0.15, 1.975, 0.09], [0.17, 2.065, 0.07]], 0.011, { hex: 0xf0a830 }, HEAD);
      r.strap([[0.14, 1.87, 0.02], [0.15, 1.87, 0.16], [0.09, 1.875, 0.28], [0.005, 1.875, 0.305], [-0.08, 1.875, 0.28], [-0.14, 1.87, 0.16], [-0.13, 1.87, 0.02]], 0.014, { hex: 0x4a3a30 }, HEAD);
      for (const s of [-1, 1]) { r.add(new THREE.CylinderGeometry(0.046, 0.046, 0.03, 18).rotateX(Math.PI / 2), { hex: 0x8ad0dc }, HEAD, { at: [0.005 + s * 0.052, 1.878, 0.305], turn: [-0.15, s * 0.2, 0] }); r.add(new THREE.TorusGeometry(0.046, 0.013, 7, 20), { hex: 0xe86a2a }, HEAD, { at: [0.005 + s * 0.052, 1.88, 0.318], turn: [-0.15, s * 0.2, 0] }); }
    } },
  /** They met you an hour ago: a leaf-green coat, a teal hat, and a watch the size of a saucer. */
  twins: { coat: 0x6a9a34, trousers: 0x6a3e2a, boots: 0x3a2a24, sole: 0xe8e0cc, hair: 0x2a1c18, hairTip: 0x4c3428, thick: 0.024, skin: 0x8a5638, brow: 0x1e1410, smile: 0.016, move: pressed(1.86),
    kit(r) {
      tail(r, 0x6a9a34, { hem: 0.76, wide: 0.23, gap: 0.15, folds: 6 }); hat.bucket(0x2f8a98)(r);
      for (const s of [-1, 1]) r.strap([[s * 0.09, 1.55, 0.07], [s * 0.07, 1.45, 0.16], [0, 1.37, 0.175]], 0.011, { hex: GOLD }, spine);
      r.add(new THREE.CylinderGeometry(0.078, 0.078, 0.03, 24).rotateX(Math.PI / 2), { hex: 0xf8f2e0 }, spine, { at: [0, 1.29, 0.18] }); r.add(new THREE.TorusGeometry(0.08, 0.014, 8, 26), { hex: GOLD }, spine, { at: [0, 1.29, 0.19] });
      r.strap([[0, 1.29, 0.2], [0, 1.345, 0.2]], 0.006, { hex: 0x2a1c18 }, spine); r.strap([[0, 1.29, 0.2], [0.036, 1.268, 0.2]], 0.007, { hex: 0x2a1c18 }, spine);
    } },
  /** Out every night: a long midnight coat, a wool hat, and a scarf that goes round twice. */
  stargazer: { coat: 0x3448a0, trousers: 0x4a3060, boots: 0x3a2a24, sole: 0xd8ccb0, hair: 0x8a3a24, hairTip: 0xb85a34, thick: 0.026, skin: 0xa86c48, brow: 0x5a2416, move: pressed(1.84),
    kit(r) {
      tail(r, 0x3448a0, { hem: 0.52, wide: 0.28, gap: 0.3, folds: 7 }); hat.knit(0xe0982c)(r);
      for (const [y, size, hex] of [[1.55, 1.1, 0xe0982c], [1.6, 0.98, 0xd0382a]] as const) r.add(new THREE.TorusGeometry(0.1, 0.036, 8, 22).rotateX(Math.PI / 2), { hex }, COLLAR, { at: [0, y, 0.035], turn: [0.3, 0, 0], size: [size, 1, size] });
      for (let i = 0; i < 5; i++) r.add(new THREE.BoxGeometry(0.085, 0.085, 0.026), { hex: i % 2 ? 0xe0982c : 0xd0382a }, spine, { at: [0.075, 1.48 - i * 0.085, 0.165 + Math.sin(i) * 0.004], turn: [0, 0, 0.05] });
    } },
  /** Dressed for a river: waders to the chest, a brick-red shirt, a yellow sou'wester. */
  fisher: { coat: 0xb8442c, trousers: 0x4a7048, boots: 0x2c4a34, sole: 0xc8b890, hair: 0x3a2418, hairTip: 0x5c3c28, thick: 0.026, skin: 0x86543a, brow: 0x24160e, trunk: 1.05, move: pressed(1.85),
    kit(r) {
      wrap(r, 0x4a7048, { low: 0.95, high: 1.3, bib: 1.44, belly: 0.02 });
      r.add(lathe([[0.25, -0.05], [0.24, -0.04], [0.148, 0.012], [0.138, 0.08], [0.09, 0.135], [0, 0.15]]), { hex: 0xf0c020 }, HEAD, { at: [0.005, 1.88, 0.13], turn: [-0.22, 0, 0], size: [1, 1, 1.18] });
      for (const [x, hex] of [[-0.045, 0xf0c020], [0.0, 0x4ac0d0], [0.045, 0xf06a8a]] as const) { ball(r, 0.016, { hex }, spine, [x, 1.36, 0.186], [0.7, 1.5, 0.6]); } // flies, in a row
    } },
  /** Plays for the four who left: shirt and dark waistcoat, a red bow tie, and the hat that was already on. */
  band: { coat: 0xf0e6d0, trousers: 0x3c2c4a, boots: 0x201a20, sole: 0xe8e0cc, hair: 0x241a1c, hairTip: 0x40302e, thick: 0.022, skin: 0x7a4c34, brow: 0x1a1210, smile: 0.008, move: pressed(1.86),
    kit(r) {
      wrap(r, 0x5a2c5c, { low: 1.0, high: 1.36 });
      for (let i = 0; i < 3; i++) ball(r, 0.017, { hex: GOLD }, spine, [0.005, 1.1 + i * 0.09, 0.18], [1, 1, 0.6]);
      for (const s of [-1, 1]) r.add(new THREE.ConeGeometry(0.045, 0.09, 10), { hex: 0xd0382a }, spine, { at: [s * 0.045, 1.5, 0.15], turn: [0, 0, s * 1.57], size: [1, 1, 0.6] });
      ball(r, 0.02, { hex: 0xa82a20 }, spine, [0, 1.5, 0.165]);
      turned(r, [[0.15, 0], [0.215, 0.012], [0.22, 0.024], [0.14, 0.02], [0.128, 0.22], [0.14, 0.25], [0, 0.25]], 0x2e2432, -0.1, 0.12); turned(r, [[0.141, 0.022], [0.137, 0.072]], 0xd0382a, -0.1, 0.12);
    } },
  /** Home from the shops: white curls, a rose cardigan, and a string bag with the bread sticking out. */
  limp: { coat: 0xc8586a, trousers: 0x5a6480, boots: 0x5a3424, sole: 0xe8e0cc, hair: 0xd8d2c8, hairTip: 0xf4f0e8, thick: 0.028, skin: 0xa8704c, brow: 0xd8d2c8, trunk: 1.14, smile: 0.014,
    move(q, _, piece) { if (piece === "mop" && q.y < 1.78) q.y = 1.78 - (1.78 - q.y) * 0.25; },
    kit(r) {
      tail(r, 0xc8586a, { hem: 0.86, wide: 0.22, gap: 0.12, folds: 5 }); for (let i = 0; i < 4; i++) ball(r, 0.019, { hex: 0xf4ecd8 }, spine, [0, 1.16 + i * 0.085, 0.165], [1, 1, 0.6]);
      for (let i = 0; i < 46; i++) { const v = i / 46, a = i * 2.4, up = Math.acos(1 - 1.35 * v), at: At = [0.005 + Math.sin(a) * Math.sin(up) * 0.165, 1.8 + Math.cos(up) * 0.17, 0.12 + Math.cos(a) * Math.sin(up) * 0.155]; if (at[2] > 0.19 && at[1] < 1.86) continue; ball(r, 0.05, { hex: i % 3 ? 0xe4dfd6 : 0xf8f5ee }, HEAD, at); }
      r.strap([[0.12, 1.52, 0.1], [0, 1.34, 0.172], [-0.14, 1.14, 0.15], [-0.24, 1.02, 0.05]], 0.01, { hex: 0xe8d8a8 }, spine); r.add(lump(0.075, 0.12, 0.11), { hex: 0xe0c070 }, "Hips", { at: [-0.285, 0.92, 0.03], turn: [0, 0, -0.08] });
      for (const [z, lean] of [[0.06, -0.25], [0.0, -0.1]] as const) r.add(new THREE.CapsuleGeometry(0.034, 0.3, 5, 12), { hex: 0xc87c34 }, "Hips", { at: [-0.3, 1.08, z], turn: [lean * -1, 0, 0.12] });
      ball(r, 0.05, { hex: 0xd83a28 }, "Hips", [-0.3, 1.03, 0.1]);
    } },
} satisfies Record<string, Person>;
/** Somebody on the road: a name for what they have on, and the clothes. */
export interface Story { key: string; person: Person }
export const metIn = (who: keyof typeof MET): Story => ({ key: who, person: MET[who] });
const THREE_OF_THEM = { delve, level, nil };
/** One of the three, dressed for a show. */
export const showIn = (who: Three, v: Vehicle): Story => ({ key: `${who}:${COSTUME[v] || OWN[v] ? v : "own"}`, person: THREE_OF_THEM[who](v) });
