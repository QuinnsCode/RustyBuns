// The shapes a creature's land is told with (#8262): a scored trunk, boots by a tree, a boat up a hill. Each is a few
// low-poly parts pushed into one list, so a whole den's land draws as one mesh; `flat` ones (tracks, pools, rings) go
// in a second list that is laid on the ground. ground-of.ts says what stands where, ground-view.ts holds the meshes.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import type { Print, Spot, Thing, Track } from "./ground-of.ts";
import { crag } from "./stony.ts";

const unit = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; return (n.getAttribute("position").array as Float32Array); };
const BOX = unit(new THREE.BoxGeometry(1, 1, 1)), BALL = unit(new THREE.IcosahedronGeometry(1, 1)), CONE = unit(new THREE.ConeGeometry(1, 1, 7)), TUBE = unit(new THREE.CylinderGeometry(1, 1, 1, 8)), HOOP = unit(new THREE.TorusGeometry(1, 0.12, 5, 14));
/** Broken stones (stony.ts), a few of each: plainer ones for what you could lift. */
const stoneOf = (seed: number, detail: number) => { const g = crag(seed, detail); g.computeBoundingSphere(); const k = 1 / (g.boundingSphere!.center.length() + g.boundingSphere!.radius); return unit(g.scale(k, k, k)); };
const BLOCKS = [2, 5, 9].map((s) => stoneOf(s, 2)), STONES = [3, 7, 11].map((s) => stoneOf(s, 1)), PEBBLES = [4, 8, 12].map((s) => stoneOf(s, 0));
const c = new THREE.Color(), v = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), sc = new THREE.Vector3();
type P3 = readonly [number, number, number];

/** One den's pieces as they pile up: solid triangles with a colour and how much each glows, and flat ones with an alpha. */
export class Pile {
  pos: number[] = []; col: number[] = []; glow: number[] = [];
  fpos: number[] = []; fcol: number[] = [];
  private base = new THREE.Matrix4();
  private lx = 0; private lz = 0; private cos = 1; private sin = 0; private k = 1;

  /** The next parts are the piece at (x, y, z), turned by `yaw` (0 faces +x), `size` times as big. */
  stand(x: number, y: number, z: number, yaw: number, size: number) {
    this.base.compose(at.set(x, y, z), q.setFromEuler(e.set(0, -yaw, 0)), sc.setScalar(size));
    this.lx = x; this.lz = z; this.cos = Math.cos(yaw); this.sin = Math.sin(yaw); this.k = size;
  }
  private add(shape: Float32Array, p: P3, s: P3, hex: number, r: P3 = [0, 0, 0], glow = 0, taper = 1) {
    m4.compose(at.set(...p), q.setFromEuler(e.set(...r)), sc.set(...s)).premultiply(this.base);
    c.setHex(hex);
    for (let i = 0; i < shape.length; i += 3) {
      const up = shape[i + 1]! + 0.5, w = 1 + (taper - 1) * up;
      v.set(shape[i]! * w, shape[i + 1]!, shape[i + 2]! * w).applyMatrix4(m4);
      this.pos.push(v.x, v.y, v.z); this.col.push(c.r, c.g, c.b); this.glow.push(glow);
    }
  }
  box(p: P3, s: P3, hex: number, r?: P3, glow?: number) { this.add(BOX, p, s, hex, r, glow); }
  ball(p: P3, s: P3, hex: number, r?: P3, glow?: number) { this.add(BALL, p, s, hex, r, glow); }
  /** A broken stone, its faces each a little lighter or darker and its top caught by the sky and grown over. */
  rock(p: P3, s: P3, hex: number, r?: P3, glow?: number) {
    const pick = Math.abs(Math.round((p[0] * 7 + p[2] * 13 + s[0] * 31) * 10)) % 3, from = this.pos.length;
    const wide = Math.max(...s) * this.k;
    this.add((wide > 1 ? BLOCKS : wide > 0.35 ? STONES : PEBBLES)[pick]!, p, s, hex, r, glow);
    if (glow) return;
    const P = this.pos, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = from; i < P.length; i += 9) {
      a.set(P[i + 3]! - P[i]!, P[i + 4]! - P[i + 1]!, P[i + 5]! - P[i + 2]!); b.set(P[i + 6]! - P[i]!, P[i + 7]! - P[i + 1]!, P[i + 8]! - P[i + 2]!);
      const up = Math.max(0, a.cross(b).normalize().y), k = 0.85 + 0.45 * Math.abs(Math.sin(i * 12.9)) + up * 0.7;
      for (let j = i; j < i + 9; j += 3) { this.col[j] = this.col[j]! * k + up * up * 0.012; this.col[j + 1] = this.col[j + 1]! * k + up * up * 0.028; this.col[j + 2] = this.col[j + 2]! * k; }
    }
  }
  cone(p: P3, r0: number, h: number, hex: number, r?: P3, glow?: number) { this.add(CONE, p, [r0, h, r0], hex, r, glow); }
  hoop(p: P3, s: P3, hex: number, r?: P3, glow?: number) { this.add(HOOP, p, s, hex, r, glow); }
  /** A post of radius `r0` at its foot and `r1` at its top, its middle at `p`. */
  post(p: P3, r0: number, r1: number, h: number, hex: number, r?: P3, glow?: number) { this.add(TUBE, p, [r0, h, r0], hex, r, glow, r1 / r0); }
  /** A stick from `a` to `b`. */
  stick(a: P3, b: P3, r0: number, r1: number, hex: number, glow = 0) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = d.length();
    e.setFromQuaternion(q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    this.post([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r0, r1, h, hex, [e.x, e.y, e.z], glow);
  }
  /** A four-cornered plate, seen from both sides: `inner` is the colour of its back. */
  plate(a: P3, b: P3, cc: P3, d: P3, hex: number, inner = hex) {
    for (const [tri, h] of [[[a, b, cc, a, cc, d], hex], [[a, cc, b, a, d, cc], inner]] as const) {
      c.setHex(h);
      for (const p of tri) { v.set(...p).applyMatrix4(this.base); this.pos.push(v.x, v.y, v.z); this.col.push(c.r, c.g, c.b); this.glow.push(0); }
    }
  }
  /** A flat patch lying on the ground: an oval round (x, z) in the piece's own metres, `a0` opaque in the middle and `a1` at its rim, in `rings` steps so it can follow the ground. */
  oval(x: number, z: number, rx: number, rz: number, hex: number, a0: number, a1 = a0, rings = 1, sides = 9, turn = 0, wob = 0) {
    c.setHex(hex);
    const ct = Math.cos(turn), st = Math.sin(turn), put = (u: number, i: number) => {
      const a = (i / sides) * Math.PI * 2, w = u * (1 + wob * Math.sin(a * 3 + x) * u), px = Math.cos(a) * rx * w, pz = Math.sin(a) * rz * w, ox = (x + px * ct - pz * st) * this.k, oz = (z + px * st + pz * ct) * this.k;
      this.fpos.push(this.lx + ox * this.cos - oz * this.sin, 0, this.lz + ox * this.sin + oz * this.cos); this.fcol.push(c.r, c.g, c.b, a0 + (a1 - a0) * u);
    };
    for (let g = 0; g < rings; g++) for (let i = 0; i < sides; i++) {
      const u0 = g / rings, u1 = (g + 1) / rings;
      put(u0, i); put(u1, i + 1); put(u1, i);
      if (g) { put(u0, i); put(u0, i + 1); put(u1, i + 1); }
    }
  }
}

const BARK = 0x4e3c2c, DARK = 0x231d1a, SAP = 0xf0d09a, WOOD = 0x8a6a46, PALE = 0xd8b888, BONE = 0xe8e0cc, STONE = 0x807c74, RUST = 0x8a4a2a, IRON = 0x5a6068, REED = 0x7a8a42, CHAR = 0x181412;

/** A trunk snapped off `h` metres up, its break jagged and pale. */
function trunk(p: Pile, h: number, r: number, hex: number, broken: number, rnd: () => number, x = 0, z = 0) {
  p.post([x, h / 2 - 0.2, z], r * 1.06, r * 0.9, h + 0.4, hex);
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + rnd(), s = 0.4 + 0.8 * rnd(); p.cone([x + Math.cos(a) * r * 0.45, h + s / 2 - 0.12, z + Math.sin(a) * r * 0.45], r * 0.42, s, broken, [Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15]); }
  for (let i = 0; i < 3; i++) { const a = 1.6 + rnd() * 3, y = h * (0.45 + 0.4 * rnd()); p.stick([x, y, z], [x + Math.cos(a) * (r + 0.6), y + 0.35, z + Math.sin(a) * (r + 0.6)], 0.09, 0.03, hex); }
}
/** Raking cuts down a trunk's near face. */
function rake(p: Pile, y: number, r: number, cuts: number, turn: number) {
  for (let i = 0; i < cuts; i++) {
    const a = turn + (i - (cuts - 1) / 2) * 0.24, len = 1.15 - Math.abs(i - (cuts - 1) / 2) * 0.1;
    p.box([Math.cos(a) * r, y + 0.06 * i, Math.sin(a) * r], [0.09, len, 0.075], SAP, [0.13, -a, 0]);
    p.box([Math.cos(a) * r * 0.99, y - len / 2 - 0.25 + 0.06 * i, Math.sin(a) * r * 0.99], [0.05, 0.5, 0.03], 0xb07a3a, [0.03, -a, 0]);
  }
}
function boot(p: Pile, x: number, z: number, turn = 0) {
  const ct = Math.cos(turn), st = Math.sin(turn);
  p.post([x, 0.32, z], 0.13, 0.15, 0.5, 0x6a4424, [0, -turn, 0]);
  p.box([x + 0.14 * ct, 0.09, z + 0.14 * st], [0.46, 0.18, 0.22], 0x6a4424, [0, -turn, 0]);
  p.box([x + 0.14 * ct, 0.02, z + 0.14 * st], [0.5, 0.06, 0.25], 0x1c1612, [0, -turn, 0]);
  p.hoop([x, 0.56, z], [0.14, 0.14, 0.2], 0xb0302a, [Math.PI / 2, 0, 0]);
}
function skull(p: Pile, x: number, y: number, z: number, s: number, horns = false) {
  p.ball([x, y, z], [0.22 * s, 0.17 * s, 0.17 * s], BONE); p.box([x + 0.24 * s, y - 0.05 * s, z], [0.26 * s, 0.13 * s, 0.14 * s], BONE);
  for (const w of [-1, 1]) { p.ball([x + 0.13 * s, y + 0.04 * s, z + 0.11 * s * w], [0.05 * s, 0.05 * s, 0.04 * s], CHAR); if (horns) p.stick([x - 0.05 * s, y + 0.1 * s, z + 0.12 * s * w], [x - 0.25 * s, y + 0.36 * s, z + 0.3 * s * w], 0.04 * s, 0.01, 0xa89878); }
}
function reeds(p: Pile, n: number, spread: number, rnd: () => number) {
  for (let i = 0; i < n; i++) { const a = rnd() * 6.28, r = spread * (0.4 + 0.6 * rnd()), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 1.3 + 1.1 * rnd(); p.stick([x, -0.1, z], [x + 0.2 * (rnd() - 0.5), h, z + 0.2 * (rnd() - 0.5)], 0.03, 0.02, REED); if (i % 3 === 0) p.post([x, h, z], 0.06, 0.06, 0.32, 0x5a3820); }
}
/** Water lying there: dark in the middle, the sky in it toward its edge, with a wet rim and a line of light on it. */
function water(p: Pile, x: number, z: number, r: number, hex = 0x16242a) { const sides = r > 4 ? 32 : 16; p.oval(x, z, r * 1.35, r * 1.2, 0x2a2016, 0.75, 0, 3, sides, 0, 0.12); p.oval(x, z, r, r * 0.85, r > 4 ? 0x3a565e : 0x54707a, 0.95, r > 4 ? 0.5 : 0.9, 3, sides, 0, 0.12); p.oval(x + r * 0.05, z, r * 0.86, r * 0.72, hex, 0.97, 0.15, 4, sides, 0, 0.12); p.oval(x - r * 0.2, z - r * 0.25, r * 0.45, r * 0.12, 0xa8c4cc, 0.5, 0, 1, 10, 0.4); }
function rail(p: Pile, z0: number, z1: number, broken: boolean, rnd: () => number) {
  for (const z of [z0, z1]) p.post([0, 0.65, z], 0.09, 0.08, 1.5, WOOD, [broken ? 0.3 * (rnd() - 0.5) : 0, 0, broken ? 0.7 * (rnd() - 0.5) : 0]);
  for (const y of [0.5, 0.95]) if (broken) { p.stick([0, y, z0], [0.2, y - 0.25, z0 + (z1 - z0) * 0.42], 0.06, 0.05, PALE); p.stick([0.6 * rnd(), 0.08, z0 + (z1 - z0) * 0.5], [0.9 * rnd(), 0.12, z1], 0.06, 0.05, PALE); } else p.stick([0, y, z0], [0, y, z1], 0.06, 0.06, WOOD);
}
function lampPost(p: Pile, lit: boolean, lean: number) {
  p.stick([0, -0.2, 0], [lean, 4, 0], 0.11, 0.08, 0x3a4246); p.stick([lean, 4, 0], [lean + 0.8, 4.2, 0], 0.06, 0.05, 0x3a4246);
  if (lit) { p.ball([lean + 0.85, 4, 0], [0.24, 0.3, 0.24], 0xffd890, undefined, 1); p.oval(0.8, 0, 3, 3, 0xffd890, 0.28, 0, 3, 14); } else { p.cone([lean + 0.85, 4.1, 0], 0.32, 0.3, 0x3a4246); for (let i = 0; i < 7; i++) p.cone([0.7 + Math.cos(i * 2.1) * 0.5, 0.06, Math.sin(i * 2.1) * 0.5], 0.08, 0.16, 0xc8dce0, [i, i, 0]); }
}
function pebbles(p: Pile, n: number, r: number, hex: number, rnd: () => number, size = 0.3) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + rnd() * 0.3, s = size * (0.7 + 0.6 * rnd()); p.rock([Math.cos(a) * r, s * 0.4, Math.sin(a) * r], [s, s * 0.7, s], hex, [rnd() * 3, rnd() * 3, 0]); } }
function tornShirt(p: Pile, x: number, y: number, z: number, hex: number) {
  p.box([x, y, z], [0.07, 0.75, 0.62], hex, [0.06, 0, 0]); p.box([x, y - 0.45, z - 0.2], [0.06, 0.42, 0.16], hex, [0.22, 0, 0]); p.box([x, y - 0.4, z + 0.22], [0.06, 0.3, 0.12], hex, [-0.2, 0, 0]);
  for (const w of [-1, 1]) p.box([x, y + 0.12, z + 0.46 * w], [0.07, 0.62, 0.2], hex, [0.5 * w, 0, 0]);
  for (let i = -1; i < 2; i++) p.box([x + 0.04, y + 0.02, z + i * 0.14], [0.02, 0.5, 0.04], DARK, [0.15, 0, 0]);
}

type Make = (p: Pile, s: Spot, rnd: () => number, creature: string) => void;
const MAKE: Record<Thing, Make> = {
  claws(p, s, rnd, id) {
    const h = 5.4 + 1.6 * rnd(), top = 0.95 + 3.4 * s.near;
    trunk(p, h, 0.46, BARK, PALE, rnd);
    const cuts = id === "wampus-cat" ? 6 : 4;
    rake(p, top, 0.5, cuts, 0);
    if (s.ring > 0) rake(p, top * 0.62, 0.53, cuts, 0.95);
    if (s.ring > 1) { rake(p, top + 0.5, 0.46, cuts, -1.1); rake(p, top * 0.55, 0.53, cuts, -0.6); }
  },
  snag(p, s, rnd, id) {
    if (id === "hidebehind" && s.ring === 3) { // its den: trunks too close together, an axe and a hat on every one
      for (let i = 0; i < 9; i++) { const a = 0.7 + i * 0.62, x = Math.cos(a) * 2.4, z = Math.sin(a) * 2.4; trunk(p, 5 + 2 * rnd(), 0.4, 0x2a221c, 0x4a3c2e, rnd, x, z); p.ball([x * 0.82, 2, z * 0.82], [0.24, 0.12, 0.24], 0xa83024); }
      for (let i = 0; i < 4; i++) { boot(p, Math.cos(i * 1.4) * 1.1, Math.sin(i * 1.4) * 1.1, i); boot(p, Math.cos(i * 1.4 + 0.3) * 1.1, Math.sin(i * 1.4 + 0.3) * 1.1, i); }
      p.oval(0, 0, 3, 3, 0x060505, 0.9, 0, 4, 16); return;
    }
    if (id === "splintercat") { // it goes through them head first: a hole the shape of a cat, right through a standing trunk
      trunk(p, 5.5 + 2 * rnd(), 0.62, BARK, 0xf0cc90, rnd);
      p.ball([0.3, 1.55, 0], [0.5, 0.52, 0.46], 0x0b0806); for (const w of [-1, 1]) p.cone([0.5, 2.15, 0.27 * w], 0.17, 0.5, 0x0b0806);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; p.cone([0.72, 1.55 + Math.sin(a) * 0.62, Math.cos(a) * 0.56], 0.1, 0.55 + 0.3 * rnd(), 0xf0cc90, [Math.sin(a) * 0.5, 0, -1.2]); }
      p.oval(1.8, 0, 1.9, 1, 0xd8b070, 0.65, 0, 3, 14, 0, 0.12); for (let i = 0; i < 14; i++) p.cone([1 + 2 * rnd(), 0.12, 1.6 * (rnd() - 0.5)], 0.07, 0.5 + 0.6 * rnd(), 0xf0cc90, [1.5, rnd() * 3, rnd()]);
      return;
    }
    const h = 1.5 + 0.9 * rnd();
    trunk(p, h, 0.5, BARK, 0xf0cc90, rnd);
    p.stick([1.0, 0.45, 0.5], [6.6, 0.5, 1.7], 0.44, 0.28, BARK); // the rest of it, thrown down
    for (let i = 0; i < 6; i++) p.cone([1 + 0.2 * rnd(), 0.45 + 0.3 * Math.sin(i), 0.5 + 0.3 * Math.cos(i)], 0.14, 0.8, 0xf0cc90, [0, 0, 1.4 + 0.3 * rnd()]);
    for (let i = 0; i < 4; i++) p.stick([3 + i, 0.6, 1.1], [3.5 + i, 1.7, 1.1 + 1.4 * (i % 2 ? 1 : -1)], 0.09, 0.03, BARK);
    if (id === "splintercat") p.ball([0.5, h - 0.1, 0], [0.16, 0.2, 0.2], 0x8a8a8e);
  },
  axe(p, _s, rnd) {
    trunk(p, 6, 0.48, 0x3a2e24, PALE, rnd);
    p.stick([0.45, 1.5, 0.1], [1.35, 1.15, 0.35], 0.05, 0.055, 0xd8b070); p.box([0.5, 1.5, 0.1], [0.42, 0.34, 0.09], 0xb8c0c8, [0, 0.2, -0.3]); p.box([0.36, 1.5, 0.1], [0.1, 0.42, 0.1], 0xe8eef2, [0, 0.2, -0.3]);
    p.ball([0.75, 0.1, -0.7], [0.3, 0.16, 0.3], 0xa83024); p.hoop([0.75, 0.05, -0.7], [0.36, 0.36, 0.4], 0x7a2018, [Math.PI / 2, 0, 0]);
  },
  boots(p, _s, rnd) { trunk(p, 6.5, 0.5, 0x3a2e24, PALE, rnd); boot(p, 1.05, 0.24, Math.PI); boot(p, 1.05, -0.24, Math.PI); p.oval(-0.5, 0, 1.5, 1.2, 0x0c0a08, 0.7, 0, 2, 12); },
  gate(p, _s, rnd) {
    for (const z of [-1.5, 1.5]) p.post([0, 0.9, z], 0.13, 0.12, 2, WOOD);
    for (const y of [0.35, 0.8, 1.25]) p.stick([0, y, -1.45], [1.7, y - 0.1, -0.3], 0.05, 0.05, PALE); // the gate, hanging open
    p.stick([0.2, 0.35, -1.3], [1.6, 1.15, -0.4], 0.045, 0.045, PALE);
    p.cone([0, 2.1, 1.5], 0.2, 0.34, 0xd8a83a); p.ball([0, 1.92, 1.5], [0.06, 0.08, 0.06], DARK);
    p.stick([0, 1.2, 1.5], [0.3, 1, 5], 0.05, 0.05, WOOD); p.stick([0, 0.6, 1.5], [0.3, 0.5, 5], 0.05, 0.05, WOOD); p.post([0.3, 0.7, 5], 0.12, 0.1, 1.6, WOOD, [0, 0, 0.1 * rnd()]);
  },
  goat(p) { // a white goat on its side, drained: flat as a rug, two red dots at the neck
    const W = 0xe4e0d6;
    p.ball([0, 0.24, 0], [0.72, 0.24, 0.42], W); p.stick([0.55, 0.26, 0], [1.02, 0.24, 0.12], 0.17, 0.13, W); p.ball([1.14, 0.22, 0.16], [0.26, 0.15, 0.15], W); p.box([1.38, 0.18, 0.2], [0.16, 0.13, 0.13], 0xc8b8ae);
    for (const x of [-0.5, -0.32, 0.32, 0.5]) p.stick([x, 0.2, 0.3], [x + 0.12, 0.1, 1.05], 0.06, 0.04, W);
    p.stick([1.08, 0.34, 0.1], [0.82, 0.58, -0.02], 0.05, 0.015, 0x8a7a62); p.stick([1.12, 0.34, 0.2], [0.86, 0.56, 0.22], 0.05, 0.015, 0x8a7a62);
    for (const z of [0.0, 0.13]) p.ball([0.8, 0.41, z], [0.045, 0.035, 0.045], 0xb01010);
    p.oval(0.1, 0.3, 1.5, 1.2, 0xb8a888, 0.7, 0, 2, 12);
  },
  boat(p) { // a rowing boat run up the bank, bow in the air, with a bite the size of a door out of its side
    const L = 5.6, tilt = 0.1, N = 14, PLANK = [0x8a2f24, 0x9c3a2a, 0xe6e0d0, 0xf0ebdc];
    /** The point `u` from stern (0) to bow (1) and `k` from keel (0) to rail (1), on side `w`. */
    const hull = (u: number, k: number, w: number): P3 => {
      const full = u < 0.55 ? 0.78 + 0.22 * Math.sin((u / 0.55) * 1.57) : Math.cos(((u - 0.55) / 0.45) * 1.57) ** 0.8;
      const x = (u - 0.4) * L + 0.35 * k * Math.max(0, u - 0.7) * 3, y = (0.78 + 0.55 * Math.max(0, u - 0.45) ** 1.6 * 2) * k + 0.3 * Math.max(0, u - 0.72) ** 1.2 * (1 - k) * 2;
      return [x * Math.cos(tilt) - y * Math.sin(tilt), 0.1 + (x + 0.4 * L) * Math.sin(tilt) + y * Math.cos(tilt), w * 0.95 * full * Math.sin(k * 1.35 + 0.05) ** 0.75];
    };
    const bitten = (u: number, k: number) => ((u - 0.46) / 0.15) ** 2 + ((k - 1.05) / (0.72 + 0.12 * Math.sin(u * 95))) ** 2 < 1;
    for (const w of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) {
      const u0 = i / N, u1 = (i + 1) / N, k0 = j / 4, k1 = (j + 1) / 4;
      if (w > 0 && bitten((u0 + u1) / 2, (k0 + k1) / 2)) continue;
      p.plate(hull(u0, k0, w), hull(u1, k0, w), hull(u1, k1, w * 1.03), hull(u0, k1, w * 1.03), w > 0 ? PLANK[j]! : 0x6b5238, w > 0 ? 0x6b5238 : PLANK[j]!); // painted outside, bare wood in
    }
    for (let j = 0; j < 4; j++) p.plate(hull(0, j / 4, -1), hull(0, j / 4, 1), hull(0, (j + 1) / 4, 1), hull(0, (j + 1) / 4, -1), PLANK[j]!, 0x6b5238);
    for (const w of [-1, 1]) for (let i = 0; i < N; i++) { const u0 = i / N, u1 = (i + 1) / N; if (!(w > 0 && bitten((u0 + u1) / 2, 0.9))) p.stick(hull(u0, 1, w), hull(u1, 1, w), 0.06, 0.06, 0x2c4a5e); } // the painted rail
    for (let i = 0; i < 7; i++) { const u = 0.33 + i * 0.043, k = 0.32 + 0.55 * Math.abs((i - 3) / 3) ** 1.5, a = hull(u, k, 1), b = hull(u + 0.02 * ((i % 3) - 1), k + 0.2, 1.04); p.stick(a, b, 0.07, 0.01, PALE); } // splinters round the bite
    for (const u of [0.24, 0.62]) p.plate(hull(u - 0.03, 0.72, -1), hull(u + 0.04, 0.72, -1), hull(u + 0.04, 0.72, 0.95), hull(u - 0.03, 0.72, 0.95), 0xb89060); // the benches
    p.ball([1.9, 0, 0], [1.7, 0.42, 1.2], 0x3a3022); p.ball([-0.4, 0, 0], [2.4, 0.2, 1.6], 0x32291c, [0, 0.4, 0]); // the bank of mud it pushed up ahead of it and sits on
    p.stick(hull(0.99, 0.1, 0), hull(1, 1.12, 0), 0.07, 0.06, 0xe8e0cc); // the stem
    p.stick([-0.9, 0.95, -0.8], [1.7, 0.12, -2.4], 0.045, 0.045, 0xc8a878); p.box([1.95, 0.12, -2.55], [0.75, 0.05, 0.24], 0xe8e0cc, [0, 0.55, 0]);
    p.oval(-0.4, 0.3, 3.1, 1.9, 0x2a2016, 0.7, 0, 3, 14, 0, 0.12); p.oval(-2, 0, 1.7, 1.4, 0x16242a, 0.9, 0.7, 2, 14, 0, 0.12); // the mud it was driven up out of
  },
  reeds(p, s, rnd) { water(p, 0, 0, 1.1 + 0.7 * s.near); reeds(p, 16, 1.5 + 0.6 * s.near, rnd); },
  pool(p, s, rnd, id) {
    const den = s.ring === 3, r = den ? (id === "champ" ? 6.4 : 4.4) : (id === "champ" ? 3.2 : 1.4) + 1.3 * s.near;
    water(p, 0, 0, r, 0x0c1a20); reeds(p, den ? 26 : id === "champ" ? 16 : 7, r * 1.25, rnd);
    if (id === "champ" && !den) for (let i = 0; i < 3; i++) p.ball([Math.cos(i * 2.2) * r * 1.2, 0.08, Math.sin(i * 2.2) * r * 1.2], [0.3, 0.07, 0.11], 0x9ab0b8, [0, i, 0]); // fish, thrown out on the bank
    if (id === "champ" && den) { // rings on still water, and the back of something long going through it
      for (let i = 1; i < 4; i++) for (let j = 0; j < 22; j++) { const a = (j / 22) * 6.28, d = i * 1.6; p.oval(Math.cos(a) * d, Math.sin(a) * d * 0.85, 0.16, 0.045, 0xb8dce0, 0.6, 0.4, 1, 6, a + 1.57); }
      // one long back lying along the top of the water, three low swells in it, ridged from end to end, going down to a tail that lifts out
      const back = (u: number): P3 => [4.6 - 9.4 * u, 0.12 + 0.62 * (1 - 0.5 * u) * Math.sin(u * 6 * Math.PI - 0.5) * Math.min(1, u * 8), 1.1 * Math.sin(u * 5.4)], thick = (u: number) => 0.7 * Math.sin(Math.min(1, u * 3 + 0.3) * 1.57) * (1 - 0.82 * u);
      for (let i = 0; i < 48; i++) {
        const u = i / 48, a = back(u), b = back(u + 1 / 48);
        if (a[1] < -0.9 && b[1] < -0.9) continue;
        p.stick(a, b, thick(u), thick(u + 1 / 48), i % 2 ? 0x24352f : 0x2c4038);
        if (i % 2 && a[1] > 0.1) p.cone([a[0], a[1] + thick(u) * 1.05, a[2]], 0.12, 0.34 * (1 - 0.5 * u), 0x17241f, [0, 0, 0.35]);
      }
      for (const w of [-1, 1]) p.plate([-4.6, 0.05, -0.8], [-5, 0.85, -0.8 + 0.14 * w], [-5.9, 1.15, -0.8 + 0.95 * w], [-5.4, 0.45, -0.8 + 0.25 * w], 0x24352f);
      for (const w of [-1, 1]) for (let i = 0; i < 9; i++) p.oval(4.7 - i * 0.75, w * (0.35 + i * 0.32), 0.42, 0.06, 0xcfe8ea, 0.65 - i * 0.05, 0.1, 1, 6, w * -0.5); // the wave it pushes
    }
  },
  lamp(p, _s, rnd) { lampPost(p, false, 0.9 * (rnd() - 0.5)); },
  mothlamp(p) {
    lampPost(p, true, 0);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 3.1 + 1.5 * ((i * 0.37) % 1), r = 0.35 + 0.9 * ((i * 0.61) % 1); for (const w of [-1, 1]) p.box([0.85 + Math.cos(a) * r, y, Math.sin(a) * r + 0.07 * w], [0.13, 0.015, 0.15], 0xb8b0a4, [0.6 * w, a, 0]); }
  },
  bunker(p, _s, rnd) { // a weed-grown concrete igloo, its door open on red light
    p.ball([-1.6, 0, 0], [3.2, 2.5, 3], 0x55604a); p.box([1.15, 1.1, 0], [0.7, 2.5, 3.4], 0x9a9a92); p.box([1.52, 0.95, 0], [0.06, 1.9, 1.5], 0x0a0606); p.box([1.55, 0.95, 0], [0.04, 1.5, 0.9], 0x8a0c06, undefined, 0.55);
    p.box([1.75, 0.95, 1.35], [0.12, 1.9, 1.3], RUST, [0, 0.9, 0]);
    for (const w of [-1, 1]) p.box([1.9, 0.5, 2 * w], [1.6, 1.3, 0.3], 0x8a8a82, [0, -0.35 * w, 0]);
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.28; p.stick([-1.6 + Math.cos(a) * 2, 1.4 + rnd(), Math.sin(a) * 2], [-1.6 + Math.cos(a) * 2.3, 2.6 + rnd(), Math.sin(a) * 2.3], 0.03, 0.01, 0x6a7a42); }
  },
  beads(p) { // thirteen beads in a row on a stump
    p.post([0, 0.42, 0], 0.95, 0.85, 1, BARK); p.post([0, 0.94, 0], 0.84, 0.82, 0.06, PALE);
    for (let i = 0; i < 13; i++) p.ball([0.35 * Math.sin(i * 0.25 - 1.5) + 0.35, 1.06, -0.72 + i * 0.12], [0.065, 0.065, 0.065], [0xc02a8a, 0x2aa05a, 0xe8b820][i % 3]!, undefined, 0.35);
    for (const w of [-1, 1]) { p.post([0.2, 1.12, 0.45 * w], 0.05, 0.05, 0.3, 0xf0ead8); p.cone([0.2, 1.34, 0.45 * w], 0.04, 0.14, 0xffc050, undefined, 1); }
  },
  shirt(p, _s, rnd) { trunk(p, 4.2, 0.24, BARK, PALE, rnd); p.stick([0, 2.3, 0], [1.1, 2.6, 0.5], 0.09, 0.05, BARK); tornShirt(p, 0.8, 2, 0.4, [0xb04038, 0xd8d4c8, 0x3f5f88][Math.floor(rnd() * 3)]!); p.box([0.9, 0.05, -0.8], [0.9, 0.06, 0.4], 0x35507a, [0, rnd() * 3, 0]); },
  horn(p, _s, rnd) {
    let a: P3 = [0, 0.15, 0];
    for (let i = 0; i < 6; i++) { const u = (i + 1) / 6, b: P3 = [Math.sin(u * 2.3) * 1.35, 0.15 + (1 - Math.cos(u * 2.3)) * 0.85, 0.12 * u]; p.stick(a, b, 0.2 - i * 0.032, 0.2 - (i + 1) * 0.032, i % 2 ? 0x17120f : 0x2a221c); a = b; }
    p.oval(0.4, 0, 1.4, 1, CHAR, 0.8, 0, 2, 12); for (let i = 0; i < 4; i++) p.rock([rnd() * 1.4, 0.05, rnd() * 1.4 - 0.7], [0.09, 0.07, 0.09], 0xff5a14, undefined, 0.8);
  },
  blackrock(p, s, rnd) {
    const h = 1.3 + 1.6 * s.near; p.rock([0, h * 0.42, 0], [1, h * 0.75, 1.15], 0x3a3432, [0, rnd() * 3, 0.1]); p.rock([-0.7, 0.4, 1], [0.7, 0.6, 0.6], 0x3a3432, [rnd(), rnd(), 0]);
    for (const w of [-1, 1]) for (let i = 0; i < 2; i++) p.box([0.93 - i * 0.12, h * 0.42 + 0.28 * i, 0.24 * w], [0.09, 0.8, 0.11], 0xc8b8a4, [0.12 * w, 0, 0.28]); // two grooves, side by side
    p.oval(0, 0, 2, 2, CHAR, 0.8, 0, 2, 12);
  },
  emberring(p, _s, rnd) {
    p.oval(0, 0, 5, 5, 0x0c0908, 0.95, 0, 4, 18, 0, 0.1);
    for (let i = 0; i < 9; i++) { const a = 0.75 + i * 0.6, h = 1.8 + 1.8 * rnd(); p.cone([Math.cos(a) * 3.3, h / 2 - 0.2, Math.sin(a) * 3.3], 0.65, h, 0x1e1917, [Math.sin(a) * -0.25, 0, Math.cos(a) * 0.25]); }
    for (let i = 0; i < 22; i++) { const a = rnd() * 6.28, d = rnd() * 2.3; p.rock([Math.cos(a) * d, 0.08, Math.sin(a) * d], [0.16, 0.1, 0.16], rnd() < 0.5 ? 0xff5a14 : 0x2a1a14, [rnd(), rnd(), 0], rnd() < 0.6 ? 0.9 : 0); }
    p.rock([-3, 1.1, 0], [1.2, 1.9, 1.3], 0x1e1917); // the last stone has horns
    for (const w of [-1, 1]) { p.stick([-2.9, 2.6, 0.6 * w], [-2.6, 3.3, 1.5 * w], 0.26, 0.17, 0x2e2620); p.stick([-2.6, 3.3, 1.5 * w], [-2.1, 4.3, 1.2 * w], 0.17, 0.03, 0x2e2620); }
  },
  xtree(p, _s, rnd) { // two trees bent over and crossed, a third laid through them
    for (const w of [-1, 1]) { p.stick([0, -0.2, 2.1 * w], [0.1 * w, 3.1, 0.15 * w], 0.24, 0.18, BARK); p.stick([0.1 * w, 3.1, 0.15 * w], [0.2 * w, 5.6, -1.9 * w], 0.18, 0.06, BARK); for (let i = 0; i < 4; i++) p.cone([0.2 * w, 4.6 + i * 0.35, -1.1 * w - i * 0.28 * w], 0.6 - i * 0.1, 0.7, 0x3a5230, [0.7 * w, 0, 0]); }
    p.stick([0, 2.5, -2.4], [0.2, 2.9, 2.6], 0.13, 0.08, 0x6a5238); for (let i = 0; i < 3; i++) p.hoop([0.05, 2.9 + i * 0.13, 0], [0.32, 0.32, 0.5], 0x9a7a4a, [Math.PI / 2, rnd(), 0]);
  },
  cairn(p, s, rnd) { let y = 0; for (let i = 0; i < 5 + Math.round(s.near * 2); i++) { const r = 0.78 * 0.83 ** i; p.rock([0.08 * (rnd() - 0.5), y + r * 0.42, 0.08 * (rnd() - 0.5)], [r, r * 0.52, r * 0.9], i % 2 ? 0x8e897e : STONE, [0, rnd() * 3, 0]); y += r * 0.86; } },
  leanto(p, _s, rnd, id) {
    const big = id === "sasquatch" ? 1.35 : 0.9;
    p.stick([-0.6, 2.6 * big, -2.3 * big], [-0.6, 2.7 * big, 2.3 * big], 0.18, 0.15, BARK);
    for (const w of [-1, 1]) p.stick([-0.3, -0.2, 2.2 * w * big], [-0.6, 3.1 * big, 2.1 * w * big], 0.2, 0.15, BARK);
    for (let i = 0; i < 17; i++) { const z = (-2.2 + i * 0.275) * big; p.stick([-3 * big, 0, z + 0.3 * (rnd() - 0.5)], [-0.4, (2.7 + 0.5 * rnd()) * big, z], 0.13, 0.06, i % 3 ? 0x5a4630 : 0x3e5a34); }
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = 1.4 * Math.sqrt(rnd()) * big; p.stick([-0.9 + Math.cos(a) * d, 0.08, Math.sin(a) * d], [-0.9 + Math.cos(a + 1) * d, 0.2 + 0.2 * rnd(), Math.sin(a + 1) * d], 0.07, 0.03, i % 2 ? 0x4a6238 : 0x7a5c38); }
    if (id === "rougarou") { tornShirt(p, 0, 2, -1, 0xb04038); tornShirt(p, 0, 2, 1, 0xd8d4c8); skull(p, 0.7, 0.2, 0.7, 1.2); } else skull(p, 1, 0.2, 0.9, 1.6, true);
  },
  chimney(p) { // a chimney with no house, and hoofprints up it
    for (let i = 0; i < 9; i++) { const w = i < 3 ? 1.7 : 1.05; for (let j = 0; j < 3; j++) p.box([0, 0.27 + i * 0.52, (j - 1) * (w / 3) + (i % 2 ? 0.05 : -0.05)], [i < 3 ? 1.1 : 0.85, 0.48, w / 3 - 0.03], [0x8a4a38, 0x7a4030, 0x96564a][(i + j) % 3]!); }
    p.box([0.5, 0.55, 0], [0.2, 0.9, 0.85], 0x0a0807);
    for (let i = 0; i < 7; i++) for (const w of [-1, 1]) p.box([i < 1 ? 0.6 : 0.46, 1.75 + i * 0.44, (i % 2 ? 0.2 : -0.2) + 0.065 * w], [0.05, 0.24, 0.085], 0x120d0b, [0.12 * w, 0, 0]);
    p.oval(0, 0, 2.6, 2.2, 0x2a2420, 0.7, 0, 3, 14);
  },
  cradle(p, _s, rnd) { // what is left of a kitchen: a hearth, two walls' stubs, a cradle on its side
    p.oval(0, 0, 5, 5, CHAR, 0.9, 0, 4, 18, 0, 0.1);
    for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) p.box([-2.4, 0.27 + i * 0.5, (j - 1) * 0.6], [1, 0.47, 0.57], [0x7a4030, 0x5e3026, 0x8a4a38][(i + j) % 3]!);
    p.box([-1.92, 0.7, 0], [0.2, 1.2, 1.1], 0x0a0605); p.box([-1.85, 0.3, 0], [0.12, 0.3, 0.8], 0xff5a14, undefined, 0.8);
    for (let i = 0; i < 9; i++) p.stick([-2 + i * 0.55, 0, i % 2 ? 2.8 : -2.8], [-2 + i * 0.55 + 0.2 * rnd(), 0.8 + 2 * rnd() * (1 - i / 10), i % 2 ? 2.8 : -2.8], 0.14, 0.08, CHAR);
    p.box([0.7, 0.35, 0.6], [1.1, 0.08, 0.6], WOOD, [1.2, 0.3, 0]); for (const w of [-1, 1]) { p.box([0.7 + 0.55 * w, 0.42, 0.6], [0.07, 0.8, 0.7], WOOD, [0.5, 0.3, 0]); p.hoop([0.7 + 0.5 * w, 0.2, 0.75], [0.42, 0.42, 0.5], WOOD, [0, 1.6, 0]); }
    p.box([1.2, 0.08, 0.2], [0.8, 0.06, 0.5], 0xb8b0a0, [0, 0.7, 0]);
  },
  burntpine(p, s, rnd) {
    const h = 5 + 3 * rnd(); p.stick([0, -0.2, 0], [0.3 * rnd(), h, 0.3 * rnd()], 0.3, 0.07, CHAR);
    for (let i = 0; i < 8; i++) { const a = i * 2.4, y = 1.6 + (i / 8) * (h - 2), l = 1.3 * (1 - i / 11); p.stick([0, y, 0], [Math.cos(a) * l, y + 0.15 - 0.4 * rnd(), Math.sin(a) * l], 0.07, 0.02, 0x241d19); }
    if (s.ring > 0) for (let i = 0; i < 3; i++) p.box([Math.cos(i * 2) * 0.24, 0.7 + i * 0.6, Math.sin(i * 2) * 0.24], [0.08, 0.26, 0.08], 0xff5a14, undefined, 0.75);
    p.oval(0, 0, 1.8, 1.8, CHAR, 0.75, 0, 2, 12);
  },
  star(p, s, rnd) { // a seven-pointed star painted on a barn board, to keep it off
    for (const w of [-1, 1]) p.post([0, 1.1, 0.75 * w], 0.09, 0.08, 2.5, WOOD);
    for (let i = 0; i < 4; i++) p.box([0.05, 1 + i * 0.44, 0], [0.08, 0.41, 2], i % 2 ? 0x8a2a22 : 0x962f26, [0, 0, 0.02 * (rnd() - 0.5)]);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; p.cone([0.13, 1.66 + Math.cos(a) * 0.46, Math.sin(a) * 0.46], 0.15, 0.6, 0xf6eed6, [a, 0, 0]); }
    p.ball([0.13, 1.66, 0], [0.04, 0.3, 0.3], 0xf6eed6); p.hoop([0.12, 1.66, 0], [0.84, 0.84, 0.4], 0xe8c040, [0, Math.PI / 2, 0]);
    if (s.ring > 0) for (let i = 0; i < 1 + s.ring * 2; i++) { const y = 1 + rnd() * 1.3, z = 1.6 * (rnd() - 0.5); p.ball([0.12, y, z], [0.05, 0.13, 0.1], 0x0a0807); p.box([0.12, y - 0.25, z], [0.03, 0.34, 0.03], 0x0a0807); }
  },
  ironfeather(p, _s, rnd) { // steel feathers, stuck in where they fell
    for (let i = 0; i < 4; i++) { const x = i * 0.55 - 0.8, z = rnd() * 1.4 - 0.7, l = 0.35 * (rnd() - 0.5); p.stick([x, -0.1, z], [x + l, 2 - 0.25 * i, z], 0.035, 0.02, 0xc8d4dc); for (let j = 0; j < 6; j++) for (const w of [-1, 1]) p.box([x + l * (0.35 + j * 0.1), 0.65 + j * 0.23 - i * 0.05, z + w * 0.15], [0.03, 0.09, 0.32 - j * 0.03], j % 2 ? 0x8ea0ac : 0xb4c4ce, [-0.7 * w, 0, 0]); }
  },
  ironnest(p, _s, rnd) {
    for (let i = 0; i < 60; i++) { const a = rnd() * 6.28, r = 2 + 0.7 * rnd(), y = 0.1 + 0.9 * rnd(); p.stick([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a + 0.7) * r, y + 0.4 * (rnd() - 0.4), Math.sin(a + 0.7) * r], 0.06, 0.05, [RUST, IRON, 0x74503c, 0x9aa8b0][i % 4]!); }
    p.post([0.3, 0.75, -0.6], 0.5, 0.5, 1.1, WOOD, [0, 0, 1.2]); for (const x of [0, 0.65]) p.hoop([x, 0.62 + x * 0.35, -0.6], [0.52, 0.52, 0.5], IRON, [0, 1.57, 0.36]);
    p.hoop([-1.4, 1.5, 1], [0.7, 0.7, 0.8], IRON, [0.3, 0.6, 0]); p.ball([-0.3, 0.45, 0.6], [0.42, 0.55, 0.42], 0x9ab4c0); skull(p, 1.5, 1.1, 1.4, 1.2, true);
  },
  ring(p, _s, rnd) { // grass pressed flat and scorched in a ring
    for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283; p.oval(Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0.46, 0.34, i % 2 ? 0x15140c : 0x26240f, 0.9, 0.55, 1, 8, a); }
    p.oval(0, 0, 2.2, 2.2, 0xc8c04a, 0.5, 0.15, 3, 16); for (let i = 0; i < 9; i++) { const a = rnd() * 6.28; p.stick([Math.cos(a) * 3, 0.02, Math.sin(a) * 3], [Math.cos(a + 0.5) * 3.7, 0.14, Math.sin(a + 0.5) * 3.7], 0.03, 0.01, 0xb0a840); }
  },
  orb(p, _s, rnd) {
    p.oval(0, 0, 5.4, 5.4, 0x16150a, 0.95, 0, 5, 20); p.oval(0, 0, 2.6, 2.6, 0xff9a30, 0.55, 0, 3, 16);
    p.ball([0, 1.7, 0], [1.35, 1.35, 1.35], 0xff8a28, undefined, 0.85); p.hoop([0, 1.7, 0], [1.75, 1.75, 1.2], 0x4a5458, [1.35, 0, 0]); p.hoop([0, 1.7, 0], [1.75, 1.75, 1.2], 0x4a5458, [0.3, 0.9, 0]);
    for (let i = 0; i < 3; i++) p.stick([Math.cos(i * 2.1) * 1.2, 1, Math.sin(i * 2.1) * 1.2], [Math.cos(i * 2.1) * 2.1, 0, Math.sin(i * 2.1) * 2.1], 0.1, 0.07, 0x4a5458);
    for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, d = 3.4 + rnd(); p.stick([Math.cos(a) * d, 0, Math.sin(a) * d], [Math.cos(a) * (d + 0.8), 0.4, Math.sin(a) * (d + 0.8)], 0.05, 0.02, 0x3a3418); }
  },
  vent(p, s, rnd) {
    const r = s.ring === 3 ? 1.9 : 0.55 + 0.4 * s.near; pebbles(p, 9, r, 0xc8c0ae, rnd, r * 0.42); p.oval(0, 0, r * 2.6, r * 2.6, 0xe0d8c4, 0.75, 0, 3, 14, 0, 0.1); p.oval(0, 0, r * 0.85, r * 0.85, 0x3a2c22, 1, 1, 1, 12);
    if (s.ring === 3) for (let i = 0; i < 6; i++) pebbleVent(p, Math.cos(i * 1.05) * 3.9, Math.sin(i * 1.05) * 3.9, rnd);
  },
  kettle(p) { // an old camp kettle over cold stones, and no camp
    pebbles(p, 8, 0.75, STONE, () => 0.5, 0.24); p.oval(0, 0, 1.2, 1.2, CHAR, 0.85, 0, 2, 12);
    for (let i = 0; i < 3; i++) p.stick([Math.cos(i * 2.1) * 1.15, 0, Math.sin(i * 2.1) * 1.15], [0, 2.3, 0], 0.055, 0.045, WOOD);
    p.stick([0, 2.2, 0], [0, 1.4, 0], 0.015, 0.015, DARK); p.ball([0, 0.92, 0], [0.42, 0.38, 0.42], 0x2f6f8a); p.post([0, 1.28, 0], 0.2, 0.14, 0.09, 0x24586e); p.stick([0.34, 0.9, 0], [0.74, 1.22, 0], 0.09, 0.05, 0x2f6f8a); p.hoop([0, 1.25, 0], [0.32, 0.32, 0.3], DARK, [0, 1.57, 0]);
  },
  corn(p, s, rnd) {
    for (let i = 0; i < 26; i++) { const x = (i % 6) * 0.6 - 1.5, z = Math.floor(i / 6) * 0.65 - 1.4, flat = Math.hypot(x, z) < 1 + s.near, h = 2.1 + 0.5 * rnd(), a = rnd() * 6.28, lx = flat ? Math.cos(a) * 1.7 : 0.15, lz = flat ? Math.sin(a) * 1.7 : 0.1, ty = flat ? 0.25 : h; p.stick([x, 0, z], [x + lx, ty, z + lz], 0.045, 0.03, 0xc2a452); if (!flat) { p.box([x + 0.12, h * 0.55, z], [0.6, 0.05, 0.1], 0xa89a48, [0, a, 0.7]); p.box([x - 0.1, h * 0.75, z], [0.55, 0.05, 0.1], 0xb8a650, [0, a + 2, 0.7]); p.post([x + 0.1, h * 0.65, z + 0.08], 0.06, 0.04, 0.3, 0xe8b830); } }
  },
  fence(p, _s, rnd) { rail(p, -3.4, -1.1, false, rnd); rail(p, -1.1, 1.4, true, rnd); rail(p, 1.4, 3.6, false, rnd); },
  splinters(p, s, rnd) {
    const n = s.ring === 3 ? 90 : 26, w = s.ring === 3 ? 4 : 1.8; p.oval(0, 0, w * 1.1, w * 1.1, 0xd8b070, 0.6, 0, 3, 14, 0, 0.12);
    for (let i = 0; i < n; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * w, l = 0.4 + 0.9 * rnd(); p.cone([Math.cos(a) * d, 0.12 + 0.3 * rnd(), Math.sin(a) * d], 0.07, l, i % 3 ? 0xf0cc90 : 0xc89858, [rnd() * 3, rnd() * 3, rnd() * 3]); }
    if (s.ring === 3) { p.post([-1.2, 1.3, 0], 1.5, 1.15, 3, BARK); p.ball([0.05, 1.3, 0], [0.5, 0.75, 0.65], 0x120d0a); for (let i = 0; i < 9; i++) { const a = i * 0.7; p.cone([-1.2 + Math.cos(a) * 0.9, 3.2, Math.sin(a) * 0.9], 0.35, 1.1 + rnd(), 0xf0cc90, [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2]); } }
  },
  wall(p, s, rnd) { // a field wall going nowhere, with long pale handprints on it
    const den = s.ring === 3; for (const row of den ? [0, 1, 2, 3] : [0]) { const a = den ? 1.1 + row * 1.35 : 0, cx = den ? Math.cos(a) * 3 : 0, cz = den ? Math.sin(a) * 3 : 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 6 - i; j++) { const u = (j - (5 - i) / 2) * 0.62; p.rock([cx - Math.sin(a) * u, 0.24 + i * 0.4, cz + Math.cos(a) * u], [0.36, 0.25, 0.36], [0x8e897e, STONE, 0x6e6a62][(i + j) % 3]!, [0, rnd() * 3, 0]); } if (!den) for (const z of [-0.6, 0.45]) paleHand(p, 0.42, 0.55, z); }
    if (den) { p.oval(0, 0, 2.6, 2.6, 0x0c0a0a, 0.7, 0, 3, 14); skull(p, 0.6, 0.2, 0, 1.1); }
  },
  stack(p, _s, rnd) { for (const [x, z, n] of [[0, 0, 7], [0.9, 0.6, 5], [0.5, -0.9, 4]] as const) for (let i = 0; i < n; i++) p.rock([x + 0.05 * (rnd() - 0.5), 0.13 + i * 0.25, z], [0.27 - i * 0.022, 0.13, 0.25 - i * 0.02], i % 2 ? 0xa39e92 : STONE, [0, rnd() * 3, 0]); },
  icepool(p, s, rnd) {
    const r = s.ring === 3 ? 4.2 : 1.5; p.oval(0, 0, r * 1.5, r * 1.5, 0xf4fafc, 0.9, 0, 4, 16, 0, 0.12); p.oval(0, 0, r, r, 0xa8d4e8, 0.95, 0.9, 3, 16); p.oval(0.3, 0.2, r * 0.3, r * 0.27, 0x0c2436, 1, 1, 1, 12);
    for (let i = 0; i < 9; i++) p.cone([Math.cos(i * 0.7) * r * 1.1, 0.4, Math.sin(i * 0.7) * r * 1.1], 0.2, 0.8 + rnd(), 0xc8e8f6, [0.3 * (rnd() - 0.5), 0, 0.3 * (rnd() - 0.5)], 0.12);
    if (s.ring === 3) for (let i = 0; i < 5; i++) p.ball([Math.cos(i * 1.3 + 0.4) * 1.9, 0.12, Math.sin(i * 1.3 + 0.4) * 1.9], [0.2, 0.14, 0.2], 0xf6f0e4);
  },
  rod(p) { p.stick([0, -0.1, 0], [1.1, 3, 0.2], 0.045, 0.015, 0xb87838); p.stick([1.1, 3, 0.2], [1.6, 0.1, 0.4], 0.018, 0.018, 0xe8f6ff); for (let i = 0; i < 6; i++) p.cone([1.14 + i * 0.08, 2.5 - i * 0.42, 0.22 + i * 0.03], 0.06, 0.34, 0xc8e8f6, [Math.PI, 0, 0], 0.15); p.box([-0.7, 0.2, 0.5], [0.7, 0.4, 0.42], 0x3a6a4a); p.oval(0.8, 0.2, 1.9, 1.7, 0xf4fafc, 0.9, 0, 3, 14, 0, 0.12); },
  tonic(p) { // hair tonic, four bottles, and what it did
    p.box([0, 0.24, 0], [0.8, 0.46, 1.3], WOOD); for (let i = 0; i < 4; i++) { const z = -0.45 + i * 0.3; p.post([0, 0.66, z], 0.12, 0.12, 0.42, 0x8a4a14, i === 3 ? [1.2, 0, 0] : undefined, 0.12); p.post([0, 0.93, z], 0.05, 0.05, 0.16, 0xe8e0cc); p.box([0.12, 0.66, z], [0.02, 0.22, 0.17], 0xf6eed6); }
    for (let i = 0; i < 5; i++) p.ball([0.9 + 0.3 * Math.cos(i * 1.3), 0.12, 0.5 * Math.sin(i * 1.3)], [0.24, 0.16, 0.22], 0xf6f0e4); p.oval(0.6, 0, 1.6, 1.5, 0xf4fafc, 0.85, 0, 3, 14, 0, 0.12);
  },
  frost(p, _s, rnd) { p.oval(0, 0, 3, 2.7, 0xf4fafc, 0.95, 0, 4, 16, 0, 0.15); for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, d = 1.8 * rnd(); p.cone([Math.cos(a) * d, 0.25, Math.sin(a) * d], 0.1, 0.5 + 0.5 * rnd(), 0xc8e8f6, [0.5 * (rnd() - 0.5), 0, 0.5 * (rnd() - 0.5)], 0.12); } },
  bridge(p, s, rnd) {
    const k = s.ring === 3 ? 1.2 : 1; for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; for (const x of [-0.65, 0, 0.65]) p.box([x * k, Math.sin(a) * 1.55 * k, Math.cos(a) * 1.9 * k], [0.62 * k, 0.5, 0.68 * k], i % 2 ? STONE : 0x6e6a62, [-a + Math.PI / 2, 0, 0]); }
    for (const w of [-1, 1]) p.box([0, 0.5, 2.5 * w * k], [2 * k, 1, 0.9], STONE); water(p, 0.4, 0, 1.5 * k); reeds(p, 8, 2.4, rnd);
    if (s.ring === 3) { p.stick([1.4, 0, 0.3], [1.7, 1.3, 0.5], 0.05, 0.04, 0xc8d0d8); p.ball([1.72, 1.4, 0.52], [0.14, 0.14, 0.14], 0x9af0ff, undefined, 1); }
  },
  lily(p, _s, rnd) { water(p, 0, 0, 1.4); for (let i = 0; i < 6; i++) { const a = i * 1.1 + rnd(), d = 0.4 + 0.8 * rnd(); p.oval(Math.cos(a) * d, Math.sin(a) * d, 0.36, 0.34, 0x4a8a3a, 1, 1, 1, 10); if (i % 3 === 0) { p.cone([Math.cos(a) * d, 0.14, Math.sin(a) * d], 0.14, 0.22, 0xf4e4ee, [Math.PI, 0, 0]); } } },
  ledge(p, _s, rnd) { // a rock overhang with a black mouth, and what it ate
    p.rock([-1.4, 1.1, 0], [2.4, 1.8, 3], 0x5e5a52, [0, 0.4, 0]); p.rock([-0.2, 2.6, 0], [2.4, 0.7, 2.9], 0x6e6a60, [0, 0.9, -0.12]); p.rock([0.4, 0.7, 2.2], [1, 1.1, 0.9], 0x5e5a52, [0.3, 1, 0]); p.rock([0.4, 0.6, -2.2], [1, 1, 0.9], 0x5e5a52, [0.3, 2, 0]);
    p.ball([0.62, 0.95, 0], [0.8, 0.95, 1.4], 0x060505); p.oval(1.6, 0, 2.8, 2.6, 0x1a1410, 0.8, 0, 3, 14); skull(p, 1.9, 0.18, 0.7, 1.2, true); skull(p, 1.6, 0.18, -0.9, 1);
    for (let i = 0; i < 9; i++) p.stick([1.4 + rnd() * 1.4, 0.07, rnd() * 2.8 - 1.4], [1.4 + rnd() * 1.4, 0.12, rnd() * 2.8 - 1.4], 0.05, 0.04, BONE);
    rake(p, 2.5, 1.35, 6, 0.1);
  },
  bones(p, s, rnd) {
    const n = s.ring === 3 ? 3 : 1; for (let j = 0; j < n; j++) { const ox = j * 1.5 - (n - 1) * 0.7, oz = j % 2 ? 1.2 : 0; p.stick([ox - 0.9, 0.3, oz], [ox + 0.7, 0.3, oz], 0.06, 0.05, BONE); for (let i = 0; i < 5; i++) for (const w of [-1, 1]) { const x = ox - 0.6 + i * 0.25; p.stick([x, 0.32, oz], [x + 0.05, 0.62, oz + 0.32 * w], 0.035, 0.03, BONE); p.stick([x + 0.05, 0.62, oz + 0.32 * w], [x + 0.08, 0.1, oz + 0.46 * w], 0.03, 0.015, BONE); } skull(p, ox + 1.05, 0.26, oz, 1.25, true); }
    p.oval(0, 0, 1.7 * n ** 0.5, 1.3 * n ** 0.5, 0x3a1410, 0.7, 0, 2, 12); for (let i = 0; i < 3; i++) p.stick([rnd() * 2 - 1, 0.05, 1 + rnd() * 0.4], [rnd() * 2 - 1, 0.07, 1 + rnd() * 0.4], 0.045, 0.04, BONE);
  },
  feather(p, _s, rnd) { const h = 2.2; p.stick([0, -0.1, 0], [0.5, h, 0.1], 0.04, 0.015, 0xe0d8c8); for (let j = 0; j < 9; j++) for (const w of [-1, 1]) p.box([0.12 + j * 0.044, 0.5 + j * 0.19, 0.17 * w], [0.025, 0.13, 0.4 - Math.abs(j - 3) * 0.035], j % 3 ? 0x2a2426 : 0x4a4042, [-0.7 * w, 0, 0]); for (let i = 0; i < 4; i++) p.oval(rnd() * 2 - 1, rnd() * 2 - 1, 0.22, 0.16, 0xf0ece0, 0.9, 0.7, 1, 8); },
  nest(p, _s, rnd) { for (let i = 0; i < 70; i++) { const a = rnd() * 6.28, r = 1.9 + 0.6 * rnd(), y = 0.1 + 0.8 * rnd(); p.stick([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a + 0.7) * r, y + 0.4 * (rnd() - 0.4), Math.sin(a + 0.7) * r], 0.07, 0.03, i % 3 ? 0x5a4630 : 0x7a6244); } for (let i = 0; i < 3; i++) p.ball([Math.cos(i * 2.1) * 0.6, 0.5, Math.sin(i * 2.1) * 0.6], [0.36, 0.48, 0.36], 0xd8d0b0); skull(p, 1.5, 1, 1.2, 1.3, true); },
  hole(p, s, rnd) { const r = s.ring === 3 ? 1.7 : 0.7; p.ball([-r * 0.9, 0, 0], [r * 1.5, r * 0.75, r * 1.5], 0x6a4a30); p.oval(r * 0.4, 0, r * 1.9, r * 1.6, 0x4a321e, 0.9, 0, 2, 12, 0, 0.12); p.ball([r * 0.35, r * 0.22, 0], [r * 0.45, r * 0.42, r * 0.75], 0x070504); for (let i = 0; i < 7; i++) p.rock([r * (0.8 + rnd()), 0.08, r * (rnd() * 2 - 1)], [0.13, 0.1, 0.13], 0x7a5a3a, [rnd(), rnd(), 0]); if (s.ring === 3) { skull(p, 2.4, 0.2, 1, 1.3, true); skull(p, 2.1, 0.2, -1.2, 1.1, true); } },
  mound(p, s, rnd) { for (let i = 0; i < 6; i++) p.ball([i * 0.9 - 2.4, 0, 0.5 * Math.sin(i * 1.3)], [0.7, 0.34 + 0.25 * s.near, 0.5 + 0.2 * rnd()], i % 2 ? 0x6a4a30 : 0x5a3e28); p.oval(0, 0, 3.2, 1.3, 0x4a321e, 0.75, 0, 2, 12); },
  boulder(p, s, rnd) { const r = 0.9 + 0.6 * s.near; p.rock([0, r * 0.7, 0], [r, r * 0.85, r], STONE, [rnd() * 3, rnd() * 3, 0]); for (let i = 0; i < 5; i++) p.oval(-r * 1.6 - i * 0.75, 0, 0.6, r * 0.7, 0x3a2a1c, 0.8, 0.4, 1, 9); if (s.ring === 3) for (const [x, z] of [[1.8, 1.8], [-1, 2.2], [0.3, -2.4]] as const) p.rock([x, 0.8, z], [1.2, 1.3, 1.1], 0x6e6a62, [rnd() * 3, rnd() * 3, 0]); },
};
function pebbleVent(p: Pile, x: number, z: number, rnd: () => number) { for (let i = 0; i < 6; i++) p.rock([x + Math.cos(i) * 0.45, 0.1, z + Math.sin(i) * 0.45], [0.2, 0.15, 0.2], 0xc8c0ae, [rnd() * 3, 0, 0]); p.oval(x, z, 0.36, 0.36, 0x3a2c22, 1, 1, 1, 10); }
function paleHand(p: Pile, x: number, y: number, z: number) { p.box([x, y, z], [0.05, 0.24, 0.2], 0xf2e8dc, undefined, 0.15); for (let i = 0; i < 4; i++) p.box([x, y + 0.36, z - 0.13 + i * 0.088], [0.045, 0.52, 0.045], 0xf2e8dc, [(i - 1.5) * -0.14, 0, 0], 0.15); }

/** The small ones are made bigger than life, so they read from the path. */
const BIG: Partial<Record<Thing, number>> = { boat: 1.7, beads: 1.4, tonic: 1.6, kettle: 1.4, horn: 1.6, goat: 1.25, feather: 1.5, ironfeather: 1.25, boots: 1.25, stack: 1.3 };
/** Stands spot `s` of `creature`'s land on ground `y`. */
export function make(p: Pile, s: Spot, y: number, creature: string) {
  p.stand(s.x, y, s.z, s.yaw, s.size * (BIG[s.thing] ?? 1));
  MAKE[s.thing](p, s, mulberry32((Math.round(s.x * 7) * 31 + Math.round(s.z * 11)) >>> 0), creature);
}

const INK = 0x17100b;
type Foot = (p: Pile, o: Print, i: number) => void;
/** A pad and its toes in front, `toes` across a fan; `claws` adds the points. */
const paw = (p: Pile, pad: number, toes: number, reach: number, toe: number, claws: boolean, a = 0.88) => {
  p.oval(-0.02, 0, pad, pad * 1.12, INK, a, a * 0.8);
  for (let i = 0; i < toes; i++) { const u = (i - (toes - 1) / 2) * (1.9 / toes), x = Math.cos(u) * reach, z = Math.sin(u) * reach * 1.15; p.oval(x, z, toe * 1.35, toe, INK, a, a * 0.8, 1, 7, u); if (claws) p.oval(Math.cos(u) * (reach + toe * 2.3), Math.sin(u) * (reach + toe * 2.3) * 1.15, toe * 1.1, toe * 0.35, INK, a, a, 1, 5, u); }
};
const human = (p: Pile, l: number, a = 0.85) => { p.oval(-0.3 * l, 0, 0.2 * l, 0.15 * l, INK, a); p.oval(0.02 * l, 0.01, 0.3 * l, 0.115 * l, INK, a * 0.8); p.oval(0.27 * l, 0, 0.17 * l, 0.2 * l, INK, a); for (let i = 0; i < 5; i++) p.oval((0.5 - i * 0.03) * l, (0.15 - i * 0.075) * l, (0.075 - i * 0.008) * l, (0.05 - i * 0.005) * l, INK, a, a, 1, 7); };
const FOOT: Record<Track, Foot> = {
  six: (p) => paw(p, 0.24, 6, 0.42, 0.095, false),
  cat: (p) => paw(p, 0.26, 4, 0.42, 0.12, false),
  wolf: (p) => paw(p, 0.21, 4, 0.4, 0.1, true),
  // it starts as a man's bare foot and is a paw by the end
  turning: (p, o) => (o.near < 0.35 ? human(p, 0.8) : o.near < 0.6 ? (human(p, 1), paw(p, 0.1, 4, 0.66, 0.05, true)) : paw(p, 0.25, 4, 0.46, 0.115, true)),
  hoof: (p) => { for (const w of [-1, 1]) { p.oval(0.02, 0.105 * w, 0.24, 0.085, INK, 0.92, 0.8, 1, 8, 0.12 * w); p.oval(-0.32, 0.12 * w, 0.05, 0.045, INK, 0.8); } },
  foot: (p) => human(p, 1.35, 0.9),
  web: (p) => { for (let i = -1; i < 2; i++) { p.oval(0.24, i * 0.17, 0.26, 0.05, INK, 0.9, 0.9, 1, 7, i * 0.55); p.oval(0.46, i * 0.3, 0.07, 0.06, INK, 0.9); } p.oval(0.2, 0, 0.26, 0.26, 0x2a3a34, 0.6, 0.4); p.oval(-0.08, 0, 0.13, 0.1, INK, 0.9); },
  claw: (p) => { for (let i = -1; i < 2; i++) p.oval(Math.cos(i * 0.6) * 0.28, Math.sin(i * 0.6) * 0.28, 0.3, 0.05, INK, 0.9, 0.9, 1, 7, i * 0.6); p.oval(-0.22, 0, 0.18, 0.045, INK, 0.9); },
  stub: (p) => { p.oval(0, 0, 0.17, 0.15, INK, 0.9); for (let i = -1; i < 2; i++) p.oval(0.2, i * 0.09, 0.05, 0.04, INK, 0.9, 0.9, 1, 6); },
  hand: (p) => { p.oval(0, 0, 0.17, 0.14, 0xe8dccc, 0.6); for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 0.3; p.oval(Math.cos(u) * 0.4, Math.sin(u) * 0.4, 0.28, 0.035, 0xe8dccc, 0.6, 0.6, 1, 7, u); } },
  drag: (p, _o, i) => { p.oval(0, 0, 0.85, 0.46, 0x241a12, 0.72, 0.35, 1, 10); p.oval(0.1, 0.1, 0.5, 0.14, 0x8aa4ac, 0.38, 0); if (i % 2) for (const w of [-1, 1]) p.oval(0, 0.62 * w, 0.8, 0.09, 0x4a3828, 0.6, 0.2); },
  skid: (p) => { for (const w of [-1, 1]) { p.oval(0, 0.95 * w, 0.8, 0.17, INK, 0.9, 0.75, 1, 8); p.oval(0.1, 0.95 * w, 0.5, 0.05, 0x7a5a9a, 0.5, 0.1); } },
};
/** How much bigger a deep print is drawn: the small feet would be lost in the litter. */
const DEEP: Partial<Record<Track, number>> = { stub: 2, hoof: 1.5, foot: 1, drag: 1, skid: 1 };
/** Lays one track. */
export function track(p: Pile, o: Print, i: number, kind: Track) {
  const size = o.deep ? DEEP[kind] ?? 1.25 : 1;
  p.stand(o.x, 0, o.z, o.yaw, size);
  if (o.deep) p.oval(0.05, 0, 0.85 / size ** 0.5, 0.7 / size ** 0.5, 0xd9c79c, 0.75, 0, 2, 12);
  FOOT[kind](p, o, i);
}
