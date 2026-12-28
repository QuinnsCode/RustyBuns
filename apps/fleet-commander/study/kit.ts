// The design study's parts bin: armour laid plate by plate with real bevels and gaps, machinery in the gaps, drives,
// guns, radiators, lit ports. Everything is in metres in the hull's frame (x to the nose, y up, z to starboard).
// Every vertex carries where it is on its own plate, so the paint (paint.ts) can wear at the plate's true edges.
import * as THREE from "three";

export type P = readonly [x: number, y: number, z: number];
export type Coat = "armour" | "dark" | "band" | "metal" | "radiator" | "burn" | "port" | "blind" | "lamp" | "drive" | "bay" | "sign" | "cream" | "brass" | "teak" | "leaf" | "window" | "pool" | "glass" | "frame" | "weld" | "mark" | "primer" | "haze" | "olive";
type Slot = { pos: number[]; nor: number[]; uv: number[]; rect: number[]; tone: number[] };

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: P) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: P): P => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** A point on a four-cornered face: `u` from a to b, `v` from a to d. */
export const on = (q: Quad, u: number, v: number): P => mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v);
export type Quad = readonly [P, P, P, P];
export const sub4 = (q: Quad, u0: number, u1: number, v0: number, v1: number): Quad => [on(q, u0, v0), on(q, u1, v0), on(q, u1, v1), on(q, u0, v1)];
const normalOf = (q: Quad): P => unit(cross(sub(q[2], q[0]), sub(q[3], q[1])));

export type Plating = {
  /** About how long and wide a plate is, metres. */ size: readonly [number, number];
  /** How far plates stand off the frame, thinnest and thickest. */ thick?: readonly [number, number];
  gap?: number; bevel?: number; coat?: Coat;
  /** The share of plates left off, showing the machinery under them. */ open?: number;
  /** The share painted in the band colour. */ band?: number;
};

export class Kit {
  readonly slots = new Map<Coat, Slot>();
  private m = new THREE.Matrix4();
  private flip = false;
  private n = new THREE.Matrix3();
  /** How cooked the metal laid from here on is, 0 to 1. */
  heat = 0;
  /** Metres to one unit of what is being built: a smaller ship drawn from the big one's lines still wears full-size plates and ports. */
  unit = 1;
  constructor(private seed = 7) {}
  /** The next chance, 0 to 1. */
  r(): number { this.seed = (this.seed + 0x6d2b79f5) | 0; let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  span(a: number, b: number) { return a + (b - a) * this.r(); }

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

  private slot(c: Coat): Slot { let s = this.slots.get(c); if (!s) this.slots.set(c, (s = { pos: [], nor: [], uv: [], rect: [], tone: [] })); return s; }
  private v = new THREE.Vector3();
  private put(s: Slot, p: P, n: P, uv: readonly [number, number], rect: readonly [number, number, number, number], tone: readonly [number, number]) {
    this.v.set(...p).applyMatrix4(this.m); s.pos.push(this.v.x, this.v.y, this.v.z);
    this.v.set(...n).applyMatrix3(this.n).normalize(); s.nor.push(this.v.x, this.v.y, this.v.z);
    s.uv.push(...uv); s.rect.push(...rect); s.tone.push(tone[0], tone[1], this.heat);
  }
  /** A flat face, corners counter-clockwise from outside. `edge`: all of it is an edge (a bevel). */
  quad(c: Coat, q: Quad, tone?: readonly [number, number], edge = false, uv0: readonly [number, number] = [0, 0], normals?: Quad) {
    const s = this.slot(c), n = normalOf(q), w = (len(sub(q[1], q[0])) + len(sub(q[2], q[3]))) / 2, h = (len(sub(q[3], q[0])) + len(sub(q[2], q[1]))) / 2;
    const t = tone ?? [this.r(), this.r()], W = edge ? 0 : w, H = edge ? 0 : h;
    const m = this.unit, cs = [[0, 0], [w * m, 0], [w * m, h * m], [0, h * m]] as const;
    for (const i of this.flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { const [u, v] = cs[i]!; this.put(s, q[i]!, normals ? normals[i]! : n, [u + uv0[0] * m, v + uv0[1] * m], [edge ? 0 : u, edge ? 0 : v, W * m, H * m], t); }
  }

  /** One plate: a slab on `q`, standing `h` off it, its edges bevelled. */
  plate(c: Coat, q: Quad, h: number, bevel: number, uv0: readonly [number, number] = [0, 0]) {
    const n = normalOf(q), t = [this.r(), this.r()] as const, w = Math.max(1, len(sub(q[1], q[0]))), d = Math.max(1, len(sub(q[3], q[0])));
    const bu = Math.min(0.3, bevel / w), bv = Math.min(0.3, bevel / d);
    const top = each(sub4(q, bu, 1 - bu, bv, 1 - bv), (p) => add(p, n, h)), rim = each(q, (p) => add(p, n, h - bevel * 0.8));
    this.quad(c, top, t, false, uv0);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(c, [rim[i]!, rim[j]!, top[j]!, top[i]!], t, true, uv0); this.quad(c, [q[i]!, q[j]!, rim[j]!, rim[i]!], t, true, uv0); }
  }

  /** Armour over a face, laid the way a yard lays it: long strakes along the ship, each cut into plates that don't line
   *  up with the next strake's, most flush, a few standing proud, a few left off. */
  plates(q: Quad, o: Plating) {
    const { coat = "armour", open = 0.02, band = 0 } = o, g = 1 / this.unit, many = (p: readonly [number, number]) => [p[0] * g, p[1] * g] as const;
    const size = many(o.size), thick = many(o.thick ?? [3, 9]), gap = (o.gap ?? 0.7) * g, bevel = (o.bevel ?? 1) * g;
    this.quad("dark", q);
    const W = Math.max(len(sub(q[1], q[0])), len(sub(q[2], q[3]))), H = Math.max(len(sub(q[3], q[0])), len(sub(q[2], q[1])));
    if (W < 2 || H < 2) return;
    const rows = Math.max(1, Math.round(H / size[1])), wide = Array.from({ length: rows }, () => this.span(0.7, 1.3)), all = wide.reduce((x, y) => x + y, 0);
    let v = 0;
    for (const w of wide) {
      const v0 = v, v1 = (v += w / all); let u = 0;
      const stand = this.r() < 0.22 ? 0.75 : 0.3;
      while (u < 1) {
        let u1 = u + (size[0] / W) * this.span(0.6, 2.1); if (1 - u1 < (size[0] / W) * 0.5) u1 = 1;
        const lay = (a0: number, a1: number, b0: number, b1: number) => {
          const gu = Math.min(0.2 * (a1 - a0), gap / W), gv = Math.min(0.2 * (b1 - b0), gap / H), cell = sub4(q, a0 + gu, a1 - gu, b0 + gv, b1 - gv);
          if (this.r() < open) { this.works(cell, 0.6, thick[1] * 1.2); return; }
          const h = thick[0] + (thick[1] - thick[0]) * (this.r() < 0.12 ? 1 : stand + this.r() * 0.08);
          this.plate(this.r() < band ? "band" : coat, cell, h, bevel, [a0 * W, b0 * H]);
          if (this.r() < 0.3 && (a1 - a0) * W > 12 * g && (b1 - b0) * H > 9 * g) this.fittings(cell, h);
        };
        const k = this.r(), m = (v0 + v1) / 2;
        if (k < 0.14) { lay(u, u1, v0, m); lay(u, u1, m, v1); } else if (k < 0.24) { const h = (u + u1) / 2; lay(u, h, v0, m); lay(h, u1, v0, m); lay(u, u1, m, v1); } else lay(u, u1, v0, v1);
        u = u1;
      }
    }
  }

  /** A slab of armour standing `h` proud of a face, its sides sloped by `slope`: a second skin over the first. */
  slab(q: Quad, h: number, slope: number, o: Plating) {
    const f = this.frame(q), su = Math.min(0.3, slope / f.w), sv = Math.min(0.35, slope / f.h), top = each(sub4(q, su, 1 - su, sv, 1 - sv), (p) => add(p, f.n, h)), side = { ...o, size: [o.size[0], h * this.unit] as const, thick: [1, 3] as const, open: 0, bevel: 0.6 };
    this.plates(top, o); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.plates([q[i]!, q[j]!, top[j]!, top[i]!], side); }
  }

  /** A well sunk `deep` into a face with machinery on its floor. The face round it is the caller's. */
  well(q: Quad, deep: number, dense = 0.85) {
    const f = this.frame(q), floor = each(q, (p) => add(p, f.n, -deep)); this.works(floor, dense, deep * 0.85);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad("dark", [q[j]!, q[i]!, floor[i]!, floor[j]!]); }
    return floor;
  }

  /** The odds and ends a plate carries: a hatch, a vent row, a sensor stub, a tie-down. */
  private fittings(q: Quad, h: number) {
    const f = this.frame(q), n = this.r() < 0.5 ? 1 : 3, w = Math.min(f.w, f.h);
    if (this.r() < 0.14) { const i = 2 + Math.floor(this.r() * 6); this.sign(q, i, [19, 10, 7, 9, 9, 10][i - 2]!, this.span(1.6, 3), this.span(0.08, 0.4), this.span(0.15, 0.6), h * this.unit + 0.15); return; }
    for (let i = 0; i < n; i++) {
      const c = add(on(q, this.span(0.2, 0.8), this.span(0.2, 0.8)), f.n, h), k = this.r();
      if (k < 0.4) this.box("armour", c, f, [this.span(2, w * 0.12), this.span(0.5, 1.4), this.span(1.5, w * 0.08)], 0.3);
      else if (k < 0.75) for (let j = 0; j < 5; j++) this.box("dark", add(c, f.u, j * 2.2), f, [0.7, 0.7, Math.min(6, w * 0.12)]);
      else this.tube("metal", c, add(c, f.n, this.span(3, 9)), 0.45, 0.25, 6);
    }
  }

  frame(q: Quad) { const u = unit(sub(q[1], q[0])), n = normalOf(q), v = unit(cross(n, u)); return { u, n, v, w: len(sub(q[1], q[0])), h: len(sub(q[3], q[0])) }; }

  /** Machinery over a face: boxes, tanks, ducts and pipe runs, `dense` 0 to 1, up to `tall` metres. */
  works(q: Quad, dense: number, tall: number, coat: Coat = "dark") {
    this.quad("dark", q);
    const f = this.frame(q), step = Math.max(4 / this.unit, Math.min(14 / this.unit, tall * 1.3)), nu = Math.max(1, Math.round(f.w / step)), nv = Math.max(1, Math.round(f.h / step));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      if (this.r() > 0.35 + dense * 0.65) continue;
      const c = on(q, (i + this.span(0.25, 0.75)) / nu, (j + this.span(0.25, 0.75)) / nv), k = this.r(), h = tall * this.span(0.12, 0.55) * (this.r() < 0.12 ? 1.8 : 1), c0: Coat = this.r() < 0.22 ? "metal" : this.r() < 0.3 ? "armour" : coat;
      if (k < 0.55) { this.box(c0, c, f, [step * this.span(0.14, 0.48), h, step * this.span(0.14, 0.48)], 0.5); if (this.r() < 0.5) this.box(coat, add(c, f.n, h), f, [step * 0.12, h * 0.4, step * 0.2], 0.3); }
      else if (k < 0.75) { const l = step * this.span(0.3, 0.7); this.tube(c0, add(add(c, f.u, -l), f.n, h * 0.6), add(add(c, f.u, l), f.n, h * 0.6), h * 0.5, h * 0.5, 10, true); }
      else if (k < 0.9) for (let p = 0; p < 4; p++) { const s = add(add(c, f.v, p * 1.7), f.n, 1 + p * 0.3), l = step * this.span(0.7, 1.5); this.tube("metal", add(s, f.u, -l), add(s, f.u, l), 0.6, 0.6, 6); }
      else this.tube(c0, c, add(c, f.n, h), step * 0.18, step * 0.14, 12, true);
    }
  }

  /** A box standing on `c`: half its length and width, its full height. */
  box(coat: Coat, c: P, f: { u: P; n: P; v: P }, [l, h, w]: readonly [number, number, number], bevel = 0) {
    const at = (a: number, b: number, s: number, y: number): P => add(add(add(c, f.u, a * s * l), f.v, b * s * w), f.n, y);
    const k = bevel ? 1 - Math.min(0.4, bevel / Math.min(l, w)) : 1, y1 = bevel ? h - Math.min(bevel, h * 0.4) : h, t = [this.r(), this.r()] as const;
    // u × v = -n here, so the corners go round the other way to face out.
    const ring = (s: number, y: number): Quad => [at(-1, 1, s, y), at(1, 1, s, y), at(1, -1, s, y), at(-1, -1, s, y)];
    const a = ring(1, 0), b = ring(1, y1), d = ring(k, h);
    const face = (q: Quad, edge = false) => this.quad(coat, facing(q, c, f.n, h), t, edge);
    face(d);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face([a[i]!, a[j]!, b[j]!, b[i]!]); if (bevel) face([b[i]!, b[j]!, d[j]!, d[i]!], true); }
  }
  /** An upright box by its middle and full sizes, axis-aligned. */
  block(coat: Coat, x: number, y: number, z: number, l: number, h: number, w: number, bevel = 0) { this.box(coat, [x, y - h / 2, z], { u: [1, 0, 0], n: [0, 1, 0], v: [0, 0, -1] }, [l / 2, h, w / 2], bevel); }

  /** A round bar or cone from `a` to `b`. */
  tube(coat: Coat, a: P, b: P, r0: number, r1: number, seg = 16, caps = false) { this.lathe(coat, a, sub(b, a), [[0, r0], [len(sub(b, a)), r1]], seg, false, caps); }
  /** A turned shape about an axis: `[along, radius]` points. `inside`: seen from within. */
  lathe(coat: Coat, o: P, axis: P, profile: readonly (readonly [number, number])[], seg = 40, inside = false, caps = false) {
    const w = unit(axis), u = unit(cross(w, Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(w, u), t = [this.r(), this.r()] as const;
    const dir = (i: number): P => { const a = (i / seg) * Math.PI * 2; return add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], v, Math.sin(a)); };
    for (let k = 0; k + 1 < profile.length; k++) {
      const [x0, r0] = profile[k]!, [x1, r1] = profile[k + 1]!, slope = (r0 - r1) / (Math.hypot(x1 - x0, r1 - r0) || 1), run = (x1 - x0) / (Math.hypot(x1 - x0, r1 - r0) || 1);
      for (let i = 0; i < seg; i++) {
        const d0 = dir(i), d1 = dir(i + 1), p = (x: number, r: number, d: P) => add(add(o, w, x), d, r), nn = (d: P): P => { const n = unit(add([d[0] * run, d[1] * run, d[2] * run], w, slope)); return inside ? [-n[0], -n[1], -n[2]] : n; };
        const q: Quad = [p(x0, r0, d0), p(x0, r0, d1), p(x1, r1, d1), p(x1, r1, d0)], n: Quad = [nn(d0), nn(d1), nn(d1), nn(d0)];
        if (inside) this.quad(coat, [q[0], q[3], q[2], q[1]], t, false, [x0, i], [n[0], n[3], n[2], n[1]]); else this.quad(coat, q, t, false, [x0, i], n);
      }
    }
    if (caps) for (const [[x, r], s] of [[profile[0]!, -1], [profile.at(-1)!, 1]] as const) for (let i = 0; i < seg; i++) {
      const c = add(o, w, x), a = add(c, dir(i), r), b = add(c, dir(i + 1), r); this.quad(coat, s > 0 ? [c, a, b, b] : [c, b, a, a], t, false, [0, 0], each([w, w, w, w], (n) => (s > 0 ? n : [-n[0], -n[1], -n[2]])));
    }
  }

  /** A hull skinned over ribs: `dress` says how each face between ribs is finished. Ribs go stern to nose, points clockwise seen from the nose. */
  hull(ribs: readonly (readonly P[])[], dress: (q: Quad, along: number, around: number) => void, ends = true) {
    for (let i = 0; i + 1 < ribs.length; i++) { const a = ribs[i]!, b = ribs[i + 1]!; for (let j = 0; j < a.length; j++) { const k = (j + 1) % a.length; dress([a[j]!, b[j]!, b[k]!, a[k]!], i, j); } }
    if (!ends) return;
    for (const [rib, s] of [[ribs[0]!, -1], [ribs.at(-1)!, 1]] as const) { const c = rib.reduce<P>((m, p) => add(m, p, 1 / rib.length), [0, 0, 0]); rib.forEach((p, i) => { const q = rib[(i + 1) % rib.length]!; this.quad("dark", s < 0 ? [c, p, q, q] : [c, q, p, p]); }); }
  }

  /** A stencil laid on a face: `row` of SIGNS, `tall` metres high, its near-left corner at (u, v), `up` above the frame. */
  sign(q: Quad, row: number, chars: number, tall: number, u: number, v: number, up: number) {
    const f = this.frame(q), g = 1 / this.unit, h = tall * g, w = Math.min(8, chars * 0.62) * h, c = add(on(q, u, v), f.n, up * g), s = this.slot("sign"), n = f.n, end = Math.min(1, w / h / 8), [t0, t1] = this.flip ? [end, 0] : [0, end];
    const p: P[] = [c, add(c, f.u, w), add(add(c, f.u, w), f.v, h), add(c, f.v, h)], t = [[t0, 1 - (row + 1) / 10], [t1, 1 - (row + 1) / 10], [t1, 1 - row / 10], [t0, 1 - row / 10]] as const;
    for (const i of this.flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) this.put(s, p[i]!, n, t[i]!, [0, 0, 0, 0], [0, 0]);
  }

  /** Rows of ports on a face: small, a few metres each, some lit, the rest dark glass. */
  ports(q: Quad, rows: number, pitch: number, lit = 0.5, size: readonly [number, number] = [2.6, 1.5]) {
    pitch /= this.unit; size = [size[0] / this.unit, size[1] / this.unit];
    const f = this.frame(q), n = Math.floor(f.w / pitch);
    for (let j = 0; j < rows; j++) { let run = 0; for (let i = 0; i < n; i++) {
      if (run <= 0) run = this.r() < 0.35 ? -this.span(2, 9) : this.span(2, 14); if (run < 0) { run++; continue; } run--;
      const c = add(on(q, (i + 0.5) / n, (j + 0.5) / rows), f.n, 0.35), a = add(c, f.u, -size[0] / 2), b = add(c, f.u, size[0] / 2), up = size[1] / 2;
      this.quad(this.r() < lit ? "port" : "blind", [add(a, f.v, -up), add(b, f.v, -up), add(b, f.v, up), add(a, f.v, up)]);
    } }
  }

  /** The dressed geometries, one a coat. */
  geometry(): Map<Coat, THREE.BufferGeometry> {
    return new Map([...this.slots].map(([c, s]) => {
      const g = new THREE.BufferGeometry(), a = (n: string, d: number[], k: number) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(d), k));
      a("position", s.pos, 3); a("normal", s.nor, 3); a("uv", s.uv, 2); a("aRect", s.rect, 4); a("aTone", s.tone, 3);
      return [c, g];
    }));
  }
}

/** The face turned to look away from the middle of the box it belongs to. */
function facing(q: Quad, foot: P, up: P, h: number): Quad {
  const mid = add(foot, up, h / 2), c = mix(mix(q[0], q[2], 0.5), mix(q[1], q[3], 0.5), 0.5), n = normalOf(q), d = sub(c, mid);
  return n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0 ? [q[3], q[2], q[1], q[0]] : q;
}

/** The face turned to look away from `p` (or toward it), its first edge still its first edge. */
export function away(q: Quad, p: P, toward = false): Quad {
  const n = normalOf(q), c = mix(mix(q[0], q[2], 0.5), mix(q[1], q[3], 0.5), 0.5), d = sub(c, p), out = n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0;
  return out === toward ? [q[1], q[0], q[3], q[2]] : q;
}
/** A face moved along its own normal. */
/** Each corner of a face, changed the same way. */
export const each = (q: Quad, f: (p: P) => P): Quad => [f(q[0]), f(q[1]), f(q[2]), f(q[3])];
export const push = (q: Quad, h: number): Quad => { const n = normalOf(q); return each(q, (p) => add(p, n, h)); };
