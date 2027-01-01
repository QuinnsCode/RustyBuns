// The film ships' parts bin: armour cut and laid plate by plate with real bevels and gaps, a second skin over it, frames
// and machinery in the gaps, lit ports. All in metres in the hull's frame (x to the nose, y up, z to starboard).
// Every corner carries where it is on its own plate, how cooked it is and how deep in a crevice it sits, so the
// surface (surface.ts) wears at a plate's true edges and goes dark where light can't get in.
import * as THREE from "three";

export type P = readonly [x: number, y: number, z: number];
export type Quad = readonly [P, P, P, P];
/** What a face is made of. The first are solid, in the order surface.ts paints them; the rest are lit. */
export const SOLID = ["armour", "band", "dark", "metal", "radiator", "burn", "works", "frame", "weld", "primer", "haze", "olive"] as const;
export type Solid = (typeof SOLID)[number];
export const LIT = ["port", "lamp", "throat", "bay", "sign", "mark"] as const;
export type Lit = (typeof LIT)[number];
export type Coat = Solid | Lit;
type Four = readonly [number, number, number, number];

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: P) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: P): P => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** A point on a four-cornered face: `u` from a to b, `v` from a to d. */
export const on = (q: Quad, u: number, v: number): P => mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v);
export const sub4 = (q: Quad, u0: number, u1: number, v0: number, v1: number): Quad => [on(q, u0, v0), on(q, u1, v0), on(q, u1, v1), on(q, u0, v1)];
const normalOf = (q: Quad): P => unit(cross(sub(q[2], q[0]), sub(q[3], q[1])));
const each = (q: Quad, f: (p: P) => P): Quad => [f(q[0]), f(q[1]), f(q[2]), f(q[3])];
/** A face moved along its own normal. */
export const push = (q: Quad, h: number): Quad => { const n = normalOf(q); return each(q, (p) => add(p, n, h)); };
/** The face turned to look away from `p`, its first edge still its first edge. */
export function away(q: Quad, p: P): Quad {
  const n = normalOf(q), d = sub(on(q, 0.5, 0.5), p);
  return n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0 ? q : [q[1], q[0], q[3], q[2]];
}
/** The four edges of a face, each with the matching edge of another. */
const rims = (a: Quad, b: Quad): Quad[] => [[a[0], a[1], b[1], b[0]], [a[1], a[2], b[2], b[1]], [a[2], a[3], b[3], b[2]], [a[3], a[0], b[0], b[3]]];

type UV = readonly [number, number];
/** What is left of a shape on the inner side of a line `d` in from the edge a to b. */
function trim(shape: readonly UV[], a: UV, b: UV, d: number): UV[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, side = (p: UV) => (p[0] - a[0]) * nx + (p[1] - a[1]) * ny - d;
  return shape.flatMap((p, i): UV[] => { const q = shape[(i + 1) % shape.length]!, s = side(p), t = side(q), k = s / (s - t), cross: UV = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; return s >= 0 ? (t >= 0 ? [p] : [p, cross]) : t >= 0 ? [cross] : []; });
}
/** A shape with every edge moved `d` in, corner for corner. */
const shrink = (shape: readonly UV[], d: number): UV[] => shape.map((p, i) => {
  const a = shape[(i + shape.length - 1) % shape.length]!, b = shape[(i + 1) % shape.length]!, u = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, w = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, ux = (p[0] - a[0]) / u, uy = (p[1] - a[1]) / u, wx = (b[0] - p[0]) / w, wy = (b[1] - p[1]) / w, k = d / Math.max(0.35, 1 + ux * wx + uy * wy);
  return [p[0] + (-uy - wy) * k, p[1] + (ux + wx) * k];
});

/** Corners as they are laid, in arrays that grow. */
class Slot {
  n = 0; faces = 0;
  pos = new Float32Array(3 << 12); nor = new Int8Array(4 << 12); uv = new Float32Array(2 << 12); size = new Uint16Array(4 << 12); tone = new Uint8Array(4 << 12); idx = new Uint32Array(6 << 10);
  room(corners: number, tris: number) {
    if ((this.n + corners) * 3 > this.pos.length) { const grow = <T extends { set(from: ArrayLike<number>): void }>(a: ArrayLike<number>, b: T): T => { b.set(a); return b; }; const k = this.pos.length / 3 * 2; this.pos = grow(this.pos, new Float32Array(k * 3)); this.nor = grow(this.nor, new Int8Array(k * 4)); this.uv = grow(this.uv, new Float32Array(k * 2)); this.size = grow(this.size, new Uint16Array(k * 4)); this.tone = grow(this.tone, new Uint8Array(k * 4)); }
    if ((this.faces + tris) * 3 > this.idx.length) { const b = new Uint32Array(this.idx.length * 2); b.set(this.idx); this.idx = b; }
  }
}

export type Plating = {
  /** About how long and wide a plate is, metres. */ size: readonly [number, number];
  /** How far plates stand off the frame, thinnest and thickest. */ thick?: readonly [number, number];
  gap?: number; bevel?: number; coat?: Solid;
  /** The share of plates left off, showing the machinery under them. */ open?: number;
  /** The share painted in the band colour. */ band?: number;
  /** The share with a corner cut off. */ cut?: number;
};
type Laid = { /** Two chances, 0 to 1: its tone and its age. */ tone?: readonly [number, number]; /** All of it is an edge. */ edge?: boolean; /** How open to the sky each corner is, 0 to 1. */ ao?: Four | undefined; uv0?: readonly [number, number]; normals?: Quad; /** Where each corner is on the plate it is part of, in metres, and that plate's size. */ part?: { at: readonly (readonly [number, number])[]; w: number; h: number } };

export class Kit {
  readonly slots = new Map<"solid" | Lit, Slot>();
  private m = new THREE.Matrix4();
  private n = new THREE.Matrix3();
  private flip = false;
  /** Rolls, but lays nothing. */
  private mute = false;
  /** How cooked the metal laid from here on is, 0 to 1. */
  heat = 0;
  /** How open to the sky what is laid from here on is, 0 to 1. */
  sky = 1;
  /** Metres to one unit of what is being built: a smaller ship drawn from the big one's lines still wears full-size plates and ports. */
  unit = 1;
  /** Turned shapes come out as one sheet of metal, not worn along the edge of every facet: for ones that are painted. */
  seamless = false;
  readonly fine: boolean;
  /** `detail`: 2 is every bevel, fitting and pipe; 1 is the same ship from far off, plate for plate; 0 is her big faces and nothing else. */
  constructor(private seed = 7, readonly detail: 0 | 1 | 2 = 2) { this.fine = detail === 2; }
  /** The next chance, 0 to 1. */
  r(): number { this.seed = (this.seed + 0x6d2b79f5) | 0; let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  span(a: number, b: number) { return a + (b - a) * this.r(); }
  /** Small things that a far ship goes without: what they roll doesn't change what comes after. */
  small(f: () => void) { const was = this.seed; if (this.fine) f(); this.seed = was; this.r(); }

  /** Only near ships show what `f` lays, but a far one rolls the same dice for it, so every plate after it is the same plate on both. */
  near(f: () => void) { const was = this.mute; this.mute ||= !this.fine; f(); this.mute = was; }

  /** Builds `f` moved, turned or mirrored by `m`. */
  within(m: THREE.Matrix4, f: () => void) {
    const was = this.m, flipped = this.flip;
    this.m = was.clone().multiply(m); this.flip = this.m.determinant() < 0; this.n.getNormalMatrix(this.m);
    f();
    this.m = was; this.flip = flipped; this.n.getNormalMatrix(was);
  }
  /** Both sides: `f` to starboard, then its mirror to port. */
  both(f: (side: 1 | -1) => void) { f(1); this.within(new THREE.Matrix4().makeScale(1, 1, -1), () => f(-1)); }
  at(x: number, y: number, z: number, f: () => void, turn: readonly [number, number, number] = [0, 0, 0], scale = 1) {
    this.within(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(scale, scale, scale)), f);
  }
  /** Builds `f` with this much less sky over it. */
  under(k: number, f: () => void) { const was = this.sky; this.sky = was * k; f(); this.sky = was; }
  /** Builds `f` this hot. */
  hot(k: number, f: () => void) { const was = this.heat; this.heat = k; f(); this.heat = was; }

  private slot(c: "solid" | Lit): Slot { let s = this.slots.get(c); if (!s) this.slots.set(c, (s = new Slot())); return s; }
  private put(s: Slot, coat: number, p: P, n: P, u: number, v: number, w: number, h: number, a: number, b: number, sky: number) {
    const i = s.n++, m = this.m.elements, e = this.n.elements;
    s.pos[i * 3] = m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!; s.pos[i * 3 + 1] = m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!; s.pos[i * 3 + 2] = m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!;
    const x = e[0]! * n[0] + e[3]! * n[1] + e[6]! * n[2], y = e[1]! * n[0] + e[4]! * n[1] + e[7]! * n[2], z = e[2]! * n[0] + e[5]! * n[1] + e[8]! * n[2], l = 127 / (Math.hypot(x, y, z) || 1);
    s.nor[i * 4] = Math.round(x * l); s.nor[i * 4 + 1] = Math.round(y * l); s.nor[i * 4 + 2] = Math.round(z * l); 
    s.uv[i * 2] = u; s.uv[i * 2 + 1] = v; s.size[i * 4] = Math.min(65535, w * 100); s.size[i * 4 + 1] = Math.min(65535, h * 100); s.size[i * 4 + 2] = coat;
    s.tone[i * 4] = a * 255; s.tone[i * 4 + 1] = b * 255; s.tone[i * 4 + 2] = Math.min(1, this.heat) * 255; s.tone[i * 4 + 3] = Math.min(1, sky) * 255;
  }
  /** A flat face, corners counter-clockwise from outside. */
  quad(c: Coat, q: Quad, o: Laid = {}) {
    if (this.mute) { if (!o.tone) { this.r(); this.r(); } return; }
    const k = SOLID.indexOf(c as Solid), s = this.slot(k < 0 ? (c as Lit) : "solid"), n = normalOf(q), m = this.unit, w = ((len(sub(q[1], q[0])) + len(sub(q[2], q[3]))) / 2) * m, h = ((len(sub(q[3], q[0])) + len(sub(q[2], q[1]))) / 2) * m;
    const [a, b] = o.tone ?? [this.r(), this.r()], W = o.edge ? 0 : w, H = o.edge ? 0 : h, [u0, v0] = o.uv0 ?? [0, 0], at = s.n;
    s.room(4, 2);
    for (let i = 0; i < 4; i++) this.put(s, Math.max(0, k), q[i]!, o.normals ? o.normals[i]! : n, o.part ? o.part.at[i]![0] : (i === 1 || i === 2 ? w : 0) + u0 * m, o.part ? o.part.at[i]![1] : (i > 1 ? h : 0) + v0 * m, o.part?.w ?? W, o.part?.h ?? H, a, b, this.sky * (o.ao ? o.ao[i]! : 1));
    s.idx.set(this.flip ? [at, at + 2, at + 1, at, at + 3, at + 2] : [at, at + 1, at + 2, at, at + 2, at + 3], s.faces * 3); s.faces += 2;
  }

  /** One plate: a slab on `q` standing `h` off it, its edges bevelled. `cut`: which corners are cut off, and by how much. */
  plate(c: Solid, q: Quad, h: number, bevel: number, cut: Four = [0, 0, 0, 0], tone: readonly [number, number] = [this.r(), this.r()]) {
    const f = this.frame(q), n = f.n, w = Math.max(1e-3, f.w), d = Math.max(1e-3, f.h);
    // Only a plate that is near enough square at its corners can have one cut: a sliver can't.
    const far = len(sub(q[2], q[3])), deep = len(sub(q[2], q[1])), square = Math.min(w / far, far / w, d / deep, deep / d) > 0.6;
    if (!square || !this.fine || !cut.some(Boolean)) {
      const bu = Math.min(0.3, bevel / w), bv = Math.min(0.3, bevel / d), top = each(sub4(q, bu, 1 - bu, bv, 1 - bv), (p) => add(p, n, h));
      this.quad(c, top, { tone });
      if (!this.fine) { for (const r of rims(q, top)) this.quad(c, r, { tone, edge: true, ao: [0.55, 0.55, 1, 1] }); return; }
      const rim = each(q, (p) => add(p, n, h - bevel * 0.8));
      for (const r of rims(rim, top)) this.quad(c, r, { tone, edge: true });
      for (const r of rims(q, rim)) this.quad(c, r, { tone, edge: true, ao: [0.35, 0.35, 0.9, 0.9] });
      return;
    }
    // Eight corners, some of them in the same place: the top is laid as three strips so that it still knows how far in from its edge it is.
    const ring = (inset: number, up: number) => { const iu = inset / w, iv = inset / d, out: P[] = [], turn = (i: number): readonly [number, number, number, number] => [i === 0 || i === 3 ? iu : 1 - iu, i < 2 ? iv : 1 - iv, i === 0 || i === 3 ? 1 : -1, i < 2 ? 1 : -1];
      for (let i = 0; i < 4; i++) { const [u, v, su, sv] = turn(i), k = Math.max(0, cut[i]! - inset * 0.4), a = add(on(q, u + (su * k) / w, v), n, up), b = add(on(q, u, v + (sv * k) / d), n, up); out.push(...(i % 2 ? [a, b] : [b, a])); }
      return out; };
    const lo = ring(0, 0), hi = ring(0, h - bevel * 0.8), top = ring(bevel, h);
    // Corner 0 gives 0 (up its side) and 1 (along), corner 1 gives 2 and 3, corner 2 gives 4 and 5, corner 3 gives 6 and 7.
    const g = this.unit, where = (p: P) => { const e = sub(p, q[0]); return [dot(e, f.u) * g, dot(e, f.v) * g] as const; }, face = (...at: Four) => this.quad(c, [top[at[0]]!, top[at[1]]!, top[at[2]]!, top[at[3]]!], { tone, part: { at: at.map((i) => where(top[i]!)), w: w * g, h: d * g } });
    face(1, 2, 5, 6); face(0, 1, 6, 7); face(2, 3, 4, 5);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; this.quad(c, [hi[i]!, hi[j]!, top[j]!, top[i]!], { tone, edge: true }); this.quad(c, [lo[i]!, lo[j]!, hi[j]!, hi[i]!], { tone, edge: true, ao: [0.35, 0.35, 0.9, 0.9] }); }
  }

  /** One plate of any shape with its corners all outward: `shape` in metres along and across from the first corner of `q`. */
  private sheet(c: Solid, q: Quad, shape: readonly UV[], h: number, bevel: number, tone: readonly [number, number]) {
    const f = this.frame(q), g = this.unit, us = shape.map((p) => p[0]), vs = shape.map((p) => p[1]), u0 = Math.min(...us), v0 = Math.min(...vs), size = { w: (Math.max(...us) - u0) * g, h: (Math.max(...vs) - v0) * g }, n = shape.length;
    const at = (p: UV, up: number) => add(add(add(q[0], f.u, p[0]), f.v, p[1]), f.n, up), inner = shrink(shape, bevel), top = inner.map((p) => at(p, h)), rim = shape.map((p) => at(p, this.fine ? h - bevel * 0.8 : 0)), foot = shape.map((p) => at(p, 0));
    for (let i = 1; i + 1 < n; i += 2) { const k = [0, i, i + 1, Math.min(i + 2, n - 1)]; this.quad(c, [top[k[0]!]!, top[k[1]!]!, top[k[2]!]!, top[k[3]!]!], { tone, normals: [f.n, f.n, f.n, f.n], part: { at: k.map((j) => [(inner[j]![0] - u0) * g, (inner[j]![1] - v0) * g] as const), ...size } }); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(c, [rim[i]!, rim[j]!, top[j]!, top[i]!], { tone, edge: true, ao: this.fine ? undefined : [0.55, 0.55, 1, 1] }); if (this.fine) this.quad(c, [foot[i]!, foot[j]!, rim[j]!, rim[i]!], { tone, edge: true, ao: [0.35, 0.35, 0.9, 0.9] }); }
  }

  /** Armour over a face. It is cut the way a yard cuts it: the whole face halved and halved again, mostly across its long
   *  side, until each piece is one a crane can lift. Most lie flush; a few stand proud or are left off. On a face that
   *  narrows, the plates are still laid square to the ship and trimmed where the edge runs across them. */
  plates(q: Quad, o: Plating) {
    const { coat = "armour", open = 0.02, band = 0, cut = 0.16 } = o, g = 1 / this.unit, [lo, hi] = o.thick ?? [1.5, 4], gap = (o.gap ?? 0.7) * g, bevel = (o.bevel ?? 0.6) * g, f = this.frame(q);
    if (!this.detail) { this.quad(coat, push(q, (lo + (hi - lo) * 0.1) * g)); return; }
    this.quad("works", q, { ao: [0.3, 0.3, 0.3, 0.3] });
    const W = Math.max(f.w, len(sub(q[2], q[3]))), H = Math.max(f.h, len(sub(q[2], q[1]))), L = o.size[0] * g, B = o.size[1] * g;
    if (W * H < 4 * g * g) return;
    const flat = q.map((p): UV => { const d = sub(p, q[0]); return [dot(d, f.u), dot(d, f.v)]; }), bent = Math.max(...q.map((p) => Math.abs(dot(sub(p, q[0]), f.n)))), skew = Math.max(Math.abs(flat[3]![0]), Math.abs(flat[2]![0] - flat[1]![0])) / H + Math.abs(flat[2]![1] - flat[1]![1] - flat[3]![1]) / H;
    if (skew > 0.06 && bent < 2 * g && Math.min(f.w, f.h) > 1e-3) {
      const us = flat.map((p) => p[0]), vs = flat.map((p) => p[1]), a = Math.min(...us), b = Math.max(...us), c = Math.min(...vs), d = Math.max(...vs);
      const lay = (u0: number, u1: number, v0: number, v1: number) => {
        const up = (lo + (hi - lo) * (this.r() < 0.14 ? 0.7 + 0.3 * this.r() : this.r() * 0.22)) * g, tone = [this.r(), this.r()] as const, left = this.r() < open, painted = this.r() > 1 - band, corner = this.r() < cut ? Math.min(u1 - u0, v1 - v0) * this.span(0.14, 0.3) : 0, which = this.r() < 0.5, e = gap / 2;
        let shape: UV[] = [[u0 + e, v0 + e], [u1 - e, v0 + e], [u1 - e, v1 - e], [u0 + e, v1 - e]];
        if (corner) shape = which ? [[u0 + e, v0 + e], [u1 - e - corner, v0 + e], [u1 - e, v0 + e + corner], [u1 - e, v1 - e], [u0 + e, v1 - e]] : [[u0 + e, v0 + e], [u1 - e, v0 + e], [u1 - e, v1 - e], [u0 + e + corner, v1 - e], [u0 + e, v1 - e - corner]];
        for (let i = 0; i < 4 && shape.length; i++) { const p = flat[i]!, n = flat[(i + 1) % 4]!; if (Math.hypot(n[0] - p[0], n[1] - p[1]) > 1e-3) shape = trim(shape, p, n, e); }
        shape = shape.filter((p, i) => { const n = shape[(i + 1) % shape.length]!; return Math.hypot(n[0] - p[0], n[1] - p[1]) > bevel * 1.5; });
        const area = shape.reduce((s, p, i) => { const n = shape[(i + 1) % shape.length]!; return s + p[0] * n[1] - n[0] * p[1]; }, 0) / 2, round = shape.reduce((s, p, i) => { const n = shape[(i + 1) % shape.length]!; return s + Math.hypot(n[0] - p[0], n[1] - p[1]); }, 0);
        if (shape.length < 3 || (left && this.fine) || area < round * bevel * 1.2) return;
        this.sheet(painted ? "band" : coat, q, shape, up, bevel, tone); if (left) return;
        if (area > 200 * g * g && this.r() < 0.3) { const m = shape.reduce<[number, number]>((s, p) => [s[0] + p[0] / shape.length, s[1] + p[1] / shape.length], [0, 0]), r = Math.sqrt(area) * 0.25, at = (x: number, y: number) => add(add(q[0], f.u, m[0] + x), f.v, m[1] + y); this.small(() => this.fittings([at(-r, -r), at(r, -r), at(r, r), at(-r, r)], up)); }
      };
      const halve = (u0: number, u1: number, v0: number, v1: number, deep: number) => {
        const w = (u1 - u0) / L, h = (v1 - v0) / B, k = this.r();
        const free = deep > 1 && this.r() < 0.2 ? 2.1 : 1;
        if (deep > 14 || (w < 1.5 * free && h < 1.5 * free && (Math.max(w, h) < 0.95 || k < 0.5 || free > 1))) return lay(u0, u1, v0, v1);
        const at = k < 0.4 ? 0.5 : k < 0.7 ? 0.38 : 0.62; if (w > h * (0.8 + this.r() * 0.5)) { const m = u0 + (u1 - u0) * at; halve(u0, m, v0, v1, deep + 1); halve(m, u1, v0, v1, deep + 1); } else { const m = v0 + (v1 - v0) * at; halve(u0, u1, v0, m, deep + 1); halve(u0, u1, m, v1, deep + 1); }
      };
      halve(a, b, c, d, 0); return;
    }
    const lay = (u0: number, u1: number, v0: number, v1: number) => {
      const w = (u1 - u0) * W, h = (v1 - v0) * H, gu = Math.min(0.2 * (u1 - u0), gap / 2 / W), gv = Math.min(0.2 * (v1 - v0), gap / 2 / H), cell = sub4(q, u0 + gu, u1 - gu, v0 + gv, v1 - gv), k = this.r(), up = (lo + (hi - lo) * (this.r() < 0.14 ? 0.7 + 0.3 * this.r() : this.r() * 0.22)) * g, corner = this.r() < cut ? Math.min(w, h) * this.span(0.14, 0.3) : 0, which = Math.floor(this.r() * 6), tone = [this.r(), this.r()] as const;
      const left = k < open && Math.min(w, h) > 5 * g; if (left) this.near(() => this.under(0.6, () => this.works(cell, 0.8, hi * 1.3 * g))); if (left && this.fine) return;
      this.plate(k > 1 - band ? "band" : coat, cell, up, bevel, corner ? [which === 0 || which === 4 ? corner : 0, which === 1 || which === 4 ? corner : 0, which === 2 || which === 5 ? corner : 0, which === 3 || which === 5 ? corner : 0] : undefined, tone);
      if (!left && Math.min(w, h) > 9 * g && this.r() < 0.4) this.small(() => this.fittings(cell, up));
    };
    const halve = (u0: number, u1: number, v0: number, v1: number, deep: number) => {
      const w = ((u1 - u0) * W) / L, h = ((v1 - v0) * H) / B, k = this.r();
      // One in five is left as a great sweeping panel.
      const free = deep > 1 && this.r() < 0.2 ? 2.1 : 1;
      if (deep > 13 || (w < 1.5 * free && h < 1.5 * free && (Math.max(w, h) < 0.95 || k < 0.5 || free > 1))) return lay(u0, u1, v0, v1);
      // Never quite in half, and where a face is long, in thirds, so no seam runs right across the ship.
      const at = k < 0.4 ? 0.5 : k < 0.7 ? 0.38 : 0.62;
      if (w > h * (0.8 + this.r() * 0.5)) { const m = u0 + (u1 - u0) * at; halve(u0, m, v0, v1, deep + 1); halve(m, u1, v0, v1, deep + 1); } else { const m = v0 + (v1 - v0) * at; halve(u0, u1, v0, m, deep + 1); halve(u0, u1, m, v1, deep + 1); }
    };
    halve(0, 1, 0, 1, 0);
  }

  /** `plates` on a face that may be twisted: laid in pieces small enough that each is all but flat, or the backing shows through them. */
  lay(q: Quad, o: Plating) {
    const off = Math.abs(dot(sub(q[2], q[0]), unit(cross(sub(q[1], q[0]), sub(q[3], q[0]))))), cells = Math.min(200, Math.ceil((off * this.unit) / 0.8)); if (cells < 2) return this.plates(q, o);
    const l = len(sub(q[1], q[0])) + len(sub(q[2], q[3])), h = len(sub(q[3], q[0])) + len(sub(q[2], q[1])), nu = Math.min(cells, Math.max(1, Math.round(Math.sqrt((cells * l) / h)))), nv = Math.ceil(cells / nu);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) this.plates(sub4(q, i / nu, (i + 1) / nu, j / nv, (j + 1) / nv), o);
  }
  /** A slab of armour standing `h` proud of a face, its sides sloped by `slope`: a second skin over the first. */
  slab(q: Quad, h: number, slope: number, o: Plating) {
    const f = this.frame(q), su = Math.min(0.3, slope / f.w), sv = Math.min(0.35, slope / f.h), top = each(sub4(q, su, 1 - su, sv, 1 - sv), (p) => add(p, f.n, h)), side = { ...o, size: [o.size[0], h * this.unit * 1.4] as const, thick: [0.6, 1.4] as const, open: 0, bevel: 0.3, cut: 0 };
    this.plates(top, o); for (const r of rims(q, top)) this.plates(r, side);
  }

  /** A well sunk `deep` into a face, its walls going dark: gives back its floor. The face round it is the caller's. */
  well(q: Quad, deep: number): Quad {
    const f = this.frame(q), floor = each(q, (p) => add(p, f.n, -deep));
    for (const [a, b, c, d] of rims(q, floor)) this.quad("dark", [b, a, d, c], { ao: [0.9, 0.9, 0.35, 0.35] });
    return floor;
  }

  /** The odds and ends a plate carries: a hatch, a vent row, a sensor stub. */
  private fittings(q: Quad, h: number) {
    const f = this.frame(q), g = 1 / this.unit, n = this.r() < 0.6 ? 1 : 2, w = Math.min(f.w, f.h);
    for (let i = 0; i < n; i++) {
      const c = add(on(q, this.span(0.2, 0.8), this.span(0.2, 0.8)), f.n, h), k = this.r();
      if (k < 0.45) { const l = this.span(1.6, Math.min(6, w * this.unit * 0.16)) * g, b = l * this.span(0.5, 0.9); this.box("armour", c, f, [l, this.span(0.5, 1.1) * g, b], 0.25 * g); this.box("dark", add(c, f.u, l * 1.5), f, [l * 0.2, 0.5 * g, b * 0.7], 0.1 * g); }
      else if (k < 0.8) for (let j = 0; j < 6; j++) this.box("dark", add(c, f.u, j * 1.8 * g), f, [0.5 * g, 0.45 * g, Math.min(5 * g, w * 0.14)]);
      else { this.tube("metal", c, add(c, f.n, this.span(3, 7) * g), 0.35 * g, 0.18 * g, 6); this.box("dark", c, f, [1.1 * g, 0.7 * g, 1.1 * g], 0.2 * g); }
    }
  }

  frame(q: Quad) { const u = unit(sub(q[1], q[0])), n = normalOf(q), v = unit(cross(n, u)); return { u, n, v, w: len(sub(q[1], q[0])), h: len(sub(q[3], q[0])) }; }

  /** Machinery over a face, the way it is fitted in a ship: the face is divided by frames, and each bay between frames has
   *  one thing in it (a bank of tanks, a cooler, a pump, a cabinet) or nothing; pipes run through several. `dense`: how
   *  many bays are filled. `cell`: metres from frame to frame. */
  works(q: Quad, dense: number, tall: number, cell = 17) {
    const f = this.frame(q), g = 1 / this.unit, nu = Math.max(1, Math.round(f.w / (cell * 1.35 * g))), nv = Math.max(1, Math.round(f.h / (cell * g))), du = f.w / nu, dv = f.h / nv, b = Math.min(1.1 * g, dv * 0.07);
    this.quad("works", q, { ao: [0.45, 0.45, 0.45, 0.45] });
    if (!this.detail || f.w < 4 * g || f.h < 4 * g) return;
    this.small(() => {
      const foot = (u: number, v: number) => on(q, u, v), rib = tall * 0.5;
      for (let j = 0; j <= nv; j++) this.box("dark", foot(0.5, Math.min(0.997, Math.max(0.003, j / nv))), f, [f.w * 0.498, rib, b], b * 0.4);
      for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) this.box("dark", foot(Math.min(0.997, Math.max(0.003, i / nu)), (j + 0.5) / nv), f, [b, rib * 0.86, dv * 0.46], b * 0.4);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const c = foot((i + 0.5) / nu, (j + 0.5) / nv), l = du * 0.42, w = dv * 0.38, k = this.r(), h = tall * this.span(0.5, 0.95), at = (a: number, d: number, y: number) => add(add(add(c, f.u, a), f.v, d), f.n, y);
        if (this.r() > dense) { if (k < 0.4) this.plate("dark", sub4(q, (i + 0.12) / nu, (i + 0.88) / nu, (j + 0.14) / nv, (j + 0.86) / nv), tall * 0.12, 0.3 * g); continue; }
        if (k < 0.24) { const n = k < 0.12 ? 2 : 3, r = Math.min(w / n, tall * 0.4) * 0.9; for (let m = 0; m < n; m++) { const d = ((m + 0.5) / n - 0.5) * 2 * w; this.lathe("metal", at(-l * 0.92, d, r * 1.15), f.u, [[0, 0], [r * 0.35, r * 0.75], [r * 0.9, r], [l * 1.84 - r * 0.9, r], [l * 1.84 - r * 0.35, r * 0.75], [l * 1.84, 0]], 14); } for (const a of [-0.5, 0.5]) this.box("dark", at(a * l, 0, 0), f, [l * 0.07, r * 2.35, w], 0.2 * g); }
        else if (k < 0.42) { this.box("dark", c, f, [l, h * 0.55, w], 0.4 * g); for (let m = 0; m < 9; m++) this.box("metal", at(((m + 0.5) / 9 - 0.5) * 1.86 * l, 0, h * 0.55), f, [l * 0.03, h * 0.3, w * 0.9]); }
        else if (k < 0.6) { const r = Math.min(w * 0.75, l * 0.55, tall); this.lathe("dark", c, f.n, [[0, r * 1.15], [h * 0.16, r * 1.15], [h * 0.16, r], [h * 0.6, r * 0.96], [h * 0.8, r * 0.7], [h * 0.86, r * 0.3], [h, r * 0.26], [h, 0]], 18); this.tube("metal", at(r * 0.7, 0, h * 0.4), at(l * 1.25, 0, h * 0.4), r * 0.22, r * 0.22, 10); }
        else if (k < 0.84) { this.box("armour", at(-l * 0.3, 0, 0), f, [l * 0.62, h * 0.8, w * 0.92], 0.5 * g); this.box("dark", at(l * 0.62, -w * 0.4, 0), f, [l * 0.24, h * 0.55, w * 0.5], 0.4 * g); this.box("metal", at(l * 0.62, w * 0.5, 0), f, [l * 0.2, h * 0.34, w * 0.34], 0.3 * g); this.box("dark", at(-l * 0.3, 0, h * 0.8), f, [l * 0.4, tall * 0.05, w * 0.1]); }
        else for (let m = 0; m < 5; m++) { const d = ((m + 0.5) / 5 - 0.5) * 1.7 * w, r = w * 0.11; this.tube("metal", at(-du * 0.5, d, rib * 0.55), at(du * 0.5, d, rib * 0.55), r, r, 8); this.tube("dark", at(-l * 0.1, d, rib * 0.55), at(l * 0.1, d, rib * 0.55), r * 1.4, r * 1.4, 8, true); }
      }
      // Trunk lines over the frames, clamped at each.
      for (let n = Math.round(nv * dense * 0.7); n > 0; n--) { const j = (Math.floor(this.r() * nv) + this.span(0.15, 0.85)) / nv, a = Math.floor(this.r() * nu * 0.6), e = Math.min(nu, a + 2 + Math.floor(this.r() * nu * 0.6)), r = this.span(0.05, 0.1) * Math.min(dv, tall * 1.6), y = rib + r * 0.9; this.tube(this.r() < 0.6 ? "metal" : "dark", add(foot(a / nu, j), f.n, y), add(foot(e / nu, j), f.n, y), r, r, 9, true); for (let i = a; i <= e; i++) this.box("dark", add(foot(Math.min(0.995, Math.max(0.005, i / nu)), j), f.n, rib * 0.9), f, [r * 0.5, r * 2.2, r * 1.4]); }
    });
  }

  /** A box standing on `c`: half its length and width, its full height. */
  box(coat: Solid, c: P, f: { u: P; n: P; v: P }, [l, h, w]: readonly [number, number, number], bevel = 0) {
    if (!this.detail && Math.max(l, w, h / 2) * this.unit < 9) return;
    const at = (a: number, b: number, s: number, y: number): P => add(add(add(c, f.u, a * s * l), f.v, b * s * w), f.n, y), soft = bevel > 0 && this.fine;
    const k = soft ? 1 - Math.min(0.4, bevel / Math.min(l, w)) : 1, y1 = soft ? h - Math.min(bevel, h * 0.4) : h, tone = [this.r(), this.r()] as const, right = dot(cross(f.u, f.v), f.n) > 0;
    const ring = (s: number, y: number): Quad => (right ? [at(-1, -1, s, y), at(1, -1, s, y), at(1, 1, s, y), at(-1, 1, s, y)] : [at(-1, 1, s, y), at(1, 1, s, y), at(1, -1, s, y), at(-1, -1, s, y)]);
    const a = ring(1, 0), b = ring(1, y1), d = ring(k, h);
    this.quad(coat, d, { tone }); for (const r of rims(a, b)) this.quad(coat, r, { tone, ao: [0.4, 0.4, 0.95, 0.95] });
    if (soft) for (const r of rims(b, d)) this.quad(coat, r, { tone, edge: true });
  }
  /** An upright box by its middle and full sizes, axis-aligned. */
  block(coat: Solid, x: number, y: number, z: number, l: number, h: number, w: number, bevel = 0) { this.box(coat, [x, y - h / 2, z], { u: [1, 0, 0], n: [0, 1, 0], v: [0, 0, -1] }, [l / 2, h, w / 2], bevel); }

  /** A round bar or cone from `a` to `b`. */
  tube(coat: Solid, a: P, b: P, r0: number, r1: number, seg = 16, caps = false) { this.lathe(coat, a, sub(b, a), [[0, r0], [len(sub(b, a)), r1]], seg, { caps }); }
  /** A turned shape about an axis: `[along, radius]` points. `inside`: seen from within. `ao`: how open each point is. */
  lathe(coat: Coat, o: P, axis: P, profile: readonly (readonly [number, number])[], seg = 40, { inside = false, caps = false, ao }: { inside?: boolean; caps?: boolean; ao?: readonly number[] } = {}) {
    if (!this.detail) { if (inside || profile.every(([, r]) => r * this.unit < 14)) return; seg = 8; profile = [profile[0]!, profile[profile.length - 1]!]; }
    else if (!this.fine) seg = Math.max(6, Math.ceil(seg / 2));
    const w = unit(axis), u = unit(cross(w, Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(w, u), tone = [this.r(), this.r()] as const, g = this.unit;
    const dir = Array.from({ length: seg + 1 }, (_, i): P => { const a = (i / seg) * Math.PI * 2; return add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], v, Math.sin(a)); });
    for (let k = 0; k + 1 < profile.length; k++) {
      const [x0, r0] = profile[k]!, [x1, r1] = profile[k + 1]!, l = Math.hypot(x1 - x0, r1 - r0) || 1, slope = (r0 - r1) / l, run = (x1 - x0) / l, far = Math.max(r0, r1), s0 = ao?.[k] ?? 1, s1 = ao?.[k + 1] ?? 1;
      for (let i = 0; i < seg; i++) {
        const d0 = dir[i]!, d1 = dir[i + 1]!, p = (x: number, r: number, d: P) => add(add(o, w, x), d, r), nn = (d: P): P => { const n = unit(add([d[0] * run, d[1] * run, d[2] * run], w, slope)); return inside ? [-n[0], -n[1], -n[2]] : n; };
        const q: Quad = [p(x0, r0, d0), p(x0, r0, d1), p(x1, r1, d1), p(x1, r1, d0)], n: Quad = [nn(d0), nn(d1), nn(d1), nn(d0)], uv0 = [(i / seg) * 6.283 * far, x0] as const;
        if (inside) this.quad(coat, [q[0], q[3], q[2], q[1]], { tone, uv0: [x0 / g, (i / seg) * 6.283 * far], normals: [n[0], n[3], n[2], n[1]], ao: [s0, s1, s1, s0] }); else { const across = (6.283 * far * g) / seg, [u, v] = [uv0[0] * g + 300, x0 * g + 300]; this.quad(coat, q, { tone, uv0, normals: n, ao: [s0, s0, s1, s1], ...(this.seamless ? { part: { at: [[u, v], [u + across, v], [u + across, v + l * g], [u, v + l * g]], w: 655, h: 655 } } : {}) }); }
      }
    }
    if (caps) for (const [[x, r], s] of [[profile[0]!, -1], [profile[profile.length - 1]!, 1]] as const) { const n: P = s > 0 ? w : [-w[0], -w[1], -w[2]], c = add(o, w, x); for (let i = 0; i < seg; i++) { const a = add(c, dir[i]!, r), b = add(c, dir[i + 1]!, r); this.quad(coat, s > 0 ? [c, a, b, b] : [c, b, a, a], { tone, normals: [n, n, n, n] }); } }
  }

  /** A hull skinned over ribs: `dress` says how each face between ribs is finished. Ribs go stern to nose, points clockwise seen from the nose. */
  hull(ribs: readonly (readonly P[])[], dress: (q: Quad, along: number, around: number) => void, ends = true) {
    for (let i = 0; i + 1 < ribs.length; i++) { const a = ribs[i]!, b = ribs[i + 1]!; for (let j = 0; j < a.length; j++) { const k = (j + 1) % a.length; dress([a[j]!, b[j]!, b[k]!, a[k]!], i, j); } }
    if (!ends) return;
    for (const [rib, s] of [[ribs[0]!, -1], [ribs[ribs.length - 1]!, 1]] as const) { const c = rib.reduce<P>((m, p) => add(m, p, 1 / rib.length), [0, 0, 0]); rib.forEach((p, i) => { const q = rib[(i + 1) % rib.length]!; this.quad("dark", s < 0 ? [c, p, q, q] : [c, q, p, p]); }); }
  }

  /** A stencil laid on a face: `row` of surface.ts's SIGNS, `tall` metres high, its near-left corner at (u, v), `up` above the frame. */
  sign(q: Quad, row: number, chars: number, tall: number, u: number, v: number, up: number) {
    if (!this.detail) return;
    const f = this.frame(q), g = 1 / this.unit, h = tall * g, w = Math.min(8, chars * 0.62) * h, c = add(on(q, u, v), f.n, up * g), s = this.slot("sign"), end = Math.min(1, w / h / 8), [t0, t1] = this.flip ? [end, 0] : [0, end], at = s.n;
    const p: P[] = [c, add(c, f.u, w), add(add(c, f.u, w), f.v, h), add(c, f.v, h)], t = [[t0, 1 - (row + 1) / 10], [t1, 1 - (row + 1) / 10], [t1, 1 - row / 10], [t0, 1 - row / 10]] as const;
    s.room(4, 2); for (let i = 0; i < 4; i++) this.put(s, 0, p[i]!, f.n, t[i]![0], t[i]![1], 0, 0, 0.5, 0.5, this.sky);
    s.idx.set(this.flip ? [at, at + 2, at + 1, at, at + 3, at + 2] : [at, at + 1, at + 2, at, at + 2, at + 3], s.faces * 3); s.faces += 2;
  }

  /** Rows of ports on a face: one strip a row, the ports in it drawn by the surface, so that from far off a row is one steady line of light. */
  ports(q: Quad, rows: number, tall = 1.9) {
    if (!this.detail) return;
    const f = this.frame(q), h = Math.min(0.8 / rows, tall / this.unit / f.h);
    for (let j = 0; j < rows; j++) { const v = (j + 0.5) / rows; this.quad("port", push(sub4(q, 0, 1, v - h / 2, v + h / 2), 0.15 / this.unit)); }
  }
  /** A work lamp: a small lit box. Its middle goes with it, so that far off it can hold a pixel's width and just dim. */
  lamp(x: number, y: number, z: number, r: number) {
    if (!this.detail) return;
    const s = this.slot("lamp"), at = s.n, c = new THREE.Vector3(x, y, z).applyMatrix4(this.m), k = this.m.getMaxScaleOnAxis() * r;
    s.room(4, 2);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const i = s.n++; s.pos.set([c.x, c.y, c.z], i * 3); s.nor.set([0, 127, 0, 0], i * 4); s.uv.set([a, b], i * 2); s.size.set([k * 100, k * 100, 0, 0], i * 4); s.tone.set([this.r() * 255, 0, 0, 255], i * 4); }
    s.idx.set([at, at + 1, at + 2, at, at + 2, at + 3], s.faces * 3); s.faces += 2;
  }

  /** What has been laid: one geometry of everything solid, and one for each kind of light. */
  geometry(): Map<"solid" | Lit, THREE.BufferGeometry> {
    return new Map([...this.slots].map(([c, s]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(s.pos.slice(0, s.n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(s.nor.slice(0, s.n * 4), 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(s.uv.slice(0, s.n * 2), 2));
      g.setAttribute("aSize", new THREE.BufferAttribute(s.size.slice(0, s.n * 4), 4)); g.setAttribute("aTone", new THREE.BufferAttribute(s.tone.slice(0, s.n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(s.idx.slice(0, s.faces * 3), 1));
      return [c, g];
    }));
  }
}
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
