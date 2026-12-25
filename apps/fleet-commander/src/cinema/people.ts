// The people on the bridge, sculpted for the shots that see them from behind, waist up, a third of the picture each. A
// body here is a distance field (how far is this point from the cloth?), so a neck runs into a shoulder and a sleeve
// into its armhole the way they do on a person, and folds are pushed into the same field; its surface becomes one mesh,
// with straps, boards, cuffs and a few thousand hairs added to it. One mesh and one draw call a person.
// They stand at the origin facing the window, -z: +x is their right hand and +z their back.
import * as THREE from "three";
import type { Person, Uniform } from "../story/wardrobe.ts";

export type V3 = readonly [number, number, number];
type Field = (x: number, y: number, z: number) => number;
export type Pose = "clasped" | "hang" | "slate" | "seated";

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;
const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const step = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const bump = (x: number, at: number, wide: number) => exp(-(((x - at) / wide) ** 2));
const smin = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const hash = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
/** Smooth noise, -1 to 1. */
function noise(x: number, y: number, z: number) {
  const i = floor(x), j = floor(y), k = floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
  const row = (q: number, r: number) => { const s = hash(i, q, r); return s + (hash(i + 1, q, r) - s) * u; };
  const lo = row(j, k), hi = row(j, k + 1), p = lo + (row(j + 1, k) - lo) * v, q = hi + (row(j + 1, k + 1) - hi) * v;
  return (p + (q - p) * w) * 2 - 1;
}
/** Round hills with sharp valleys between them, 0 to 1: how pressed cloth folds. */
const crease = (x: number) => sqrt(abs(sin(x)));
export const seeded = (seed: number) => { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** What a surface is: how much it is cloth, skin, hair or metal, and how rough. `glow` makes it a lamp. */
export interface Stuff { color: THREE.Color; cloth?: number; skin?: number; hair?: number; metal?: number; rough?: number; glow?: number; /** Turns with the head. */ head?: boolean; /** Light comes through it. */ thin?: number; ao?: number; arm?: boolean }
type Paint = (p: V3, n: V3) => Stuff;

/** A mesh being made: everything in it is one draw call. */
export class Clay {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private mat: number[] = []; private misc: number[] = []; private rest: number[] = []; private tan: number[] = [];
  private index: number[] = [];
  /** `k`: the person's scale. Shapes are drawn for somebody 1.8 m tall. */
  constructor(private k = 1) {}
  get tris() { return this.index.length / 3; }
  get count() { return this.pos.length / 3; }
  vertex(p: V3, n: V3, s: Stuff, tan: readonly [number, number, number, number] = [0, 0, 0, 0]) {
    const k = this.k;
    this.pos.push(p[0] * k, p[1] * k, p[2] * k); this.nor.push(n[0], n[1], n[2]); this.col.push(s.color.r, s.color.g, s.color.b);
    this.mat.push(s.cloth ?? 0, s.skin ?? 0, s.hair ?? 0, s.metal ?? 0);
    this.misc.push(s.glow ? -s.glow : s.rough ?? 0.8, s.ao ?? 1, s.head ? step(1.5, 1.61, p[1]) : 0, s.thin ?? 0);
    this.rest.push(p[0], p[1], p[2], s.arm ? 1 : 0); this.tan.push(...tan);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) { this.index.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.index.push(a, b, c, a, c, d); }

  /** The surface where `f` is nought, inside the box `lo` to `hi`, in cells `cell` wide. Only cells near it are asked.
   *  `dark`: what shades it, when that is more than itself. */
  sculpt(f: Field, lo: V3, hi: V3, cell: number, paint: Paint, dark: Field = f) {
    const B = 4, nx = (Math.ceil((hi[0] - lo[0]) / cell / B) + 1) * B, ny = (Math.ceil((hi[1] - lo[1]) / cell / B) + 1) * B, nz = (Math.ceil((hi[2] - lo[2]) / cell / B) + 1) * B;
    const g = new Float32Array(nx * ny * nz), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), near = cell * B * 1.3 + 0.012;
    const live: number[] = [], m = (B - 1) / 2;
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const d = f(lo[0] + (i + m) * cell, lo[1] + (j + m) * cell, lo[2] + (k + m) * cell), far = abs(d) > near;
      if (!far) live.push(i, j, k);
      for (let c = k; c < k + B; c++) for (let b = j; b < j + B; b++) for (let a = i; a < i + B; a++) g[at(a, b, c)] = far ? d : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
    }
    const cells = new Map<number, number>(), pts: number[] = [], first = this.count;
    const vert = (i: number, j: number, k: number): number => {
      const key = at(i, j, k), had = cells.get(key);
      if (had !== undefined) return had;
      let x = 0, y = 0, z = 0, n = 0;
      const v = (a: number, b: number, c: number) => g[at(i + a, j + b, k + c)]!;
      const edge = (a: number, b: number, ax: number, ay: number, az: number, axis: number) => { if (a < 0 === b < 0) return; const t = a / (a - b); x += ax + (axis === 0 ? t : 0); y += ay + (axis === 1 ? t : 0); z += az + (axis === 2 ? t : 0); n++; };
      for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) { edge(v(0, b, c), v(1, b, c), 0, b, c, 0); edge(v(b, 0, c), v(b, 1, c), b, 0, c, 1); edge(v(b, c, 0), v(b, c, 1), b, c, 0, 2); }
      const q = n || 1, id = pts.length / 3;
      pts.push(lo[0] + (i + x / q) * cell, lo[1] + (j + y / q) * cell, lo[2] + (k + z / q) * cell); cells.set(key, id);
      return id;
    };
    const quads: number[] = [], face = (a: boolean, p: number, q: number, r: number, s: number) => { if (a) quads.push(p, q, r, s); else quads.push(s, r, q, p); };
    for (let n = 0; n < live.length; n += 3) for (let k = live[n + 2]!; k < live[n + 2]! + B; k++) for (let j = live[n + 1]!; j < live[n + 1]! + B; j++) for (let i = live[n]!; i < live[n]! + B; i++) {
      if (i < 1 || j < 1 || k < 1 || i > nx - 2 || j > ny - 2 || k > nz - 2) continue;
      const a = g[at(i, j, k)]! < 0;
      if (a !== g[at(i + 1, j, k)]! < 0) face(a, vert(i, j - 1, k - 1), vert(i, j, k - 1), vert(i, j, k), vert(i, j - 1, k));
      if (a !== g[at(i, j + 1, k)]! < 0) face(a, vert(i - 1, j, k - 1), vert(i - 1, j, k), vert(i, j, k), vert(i, j, k - 1));
      if (a !== g[at(i, j, k + 1)]! < 0) face(a, vert(i - 1, j - 1, k), vert(i, j - 1, k), vert(i, j, k), vert(i - 1, j, k));
    }
    const nor = new Float32Array(pts.length), P = (i: number): V3 => [pts[i * 3]!, pts[i * 3 + 1]!, pts[i * 3 + 2]!];
    for (let q = 0; q < quads.length; q += 4) { const n = cross(sub(P(quads[q + 2]!), P(quads[q]!)), sub(P(quads[q + 3]!), P(quads[q + 1]!))); for (let i = 0; i < 4; i++) { const o = quads[q + i]! * 3; nor[o]! += n[0]; nor[o + 1]! += n[1]; nor[o + 2]! += n[2]; } }
    for (let i = 0; i < pts.length / 3; i++) {
      const p = P(i), n = unit([nor[i * 3]!, nor[i * 3 + 1]!, nor[i * 3 + 2]!]), s = paint(p, n);
      // How shut in it is: where the field grows slower than the step away from it, something is in the way.
      let shut = 0; for (const [d, w] of [[0.014, 0.9], [0.04, 0.7], [0.1, 0.45]] as const) shut += w * clamp(1 - dark(p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d) / d);
      this.vertex(p, n, { ...s, ao: (s.ao ?? 1) * clamp(1.08 - shut * 0.62, 0.08, 1) });
    }
    // Nobody is ever seen from in front, so what faces the window is not drawn.
    for (let q = 0; q < quads.length; q += 4) if ([0, 1, 2, 3].some((i) => { const o = quads[q + i]! * 3, z = nor[o + 2]!; return z > -0.7 * hypot(nor[o]!, nor[o + 1]!, z); })) this.quad(first + quads[q]!, first + quads[q + 1]!, first + quads[q + 2]!, first + quads[q + 3]!);
  }

  /** Rings of points joined up; normals come from the neighbours. `shut` joins a ring's last point to its first. */
  loft(rings: readonly (readonly V3[])[], paint: Stuff | Paint, shut = true, flip = false) {
    const n = rings[0]!.length, first = this.count, m = rings.length;
    for (let r = 0; r < m; r++) for (let i = 0; i < n; i++) {
      const ring = rings[r]!, a = ring[shut ? (i + 1) % n : min(n - 1, i + 1)]!, b = ring[shut ? (i + n - 1) % n : max(0, i - 1)]!, p = ring[i]!;
      const d = cross(sub(a, b), sub(rings[min(m - 1, r + 1)]![i]!, rings[max(0, r - 1)]![i]!)), q = unit(flip ? [-d[0], -d[1], -d[2]] : d);
      this.vertex(p, q, typeof paint === "function" ? paint(p, q) : paint);
    }
    for (let r = 0; r + 1 < m; r++) for (let i = 0; i < (shut ? n : n - 1); i++) { const a = first + r * n + i, b = first + r * n + ((i + 1) % n); if (flip) this.quad(a, a + n, b + n, b); else this.quad(a, b, b + n, a + n); }
  }
  /** Round the line from `a` to `b`: how far along (metres from a) and how far out, in turn. */
  turned(a: V3, b: V3, profile: readonly (readonly [number, number])[], paint: Stuff | Paint, sides = 20, flat = 1) {
    const d = unit(sub(b, a)), u = unit(cross(d, abs(d[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])), w = cross(d, u);
    this.loft(profile.map(([s, r]) => Array.from({ length: sides }, (_, i) => { const h = (i / sides) * PI * 2; return add(add(add(a, d, s), u, cos(h) * r), w, sin(h) * r * flat); })), paint);
  }
  ball(at: V3, r: number, paint: Stuff, sides = 10) { this.turned(add(at, [0, 0, -r]), add(at, [0, 0, r]), Array.from({ length: 6 }, (_, i) => { const h = (i / 5) * PI; return [r - r * cos(h), max(1e-5, r * sin(h))] as const; }), paint, sides); }
  /** A strap laid on a surface: points with the way out of it, how wide and how thick. */
  strap(path: readonly { p: V3; n: V3; w: number }[], thick: number, paint: Stuff) {
    const rows = [[-1, -0.003], [-1, thick * 0.6], [-0.93, thick], [0.93, thick], [1, thick * 0.6], [1, -0.003]] as const;
    const at = (i: number, [u, h]: readonly [number, number]): V3 => { const { p, n, w } = path[i]!, t = unit(sub(path[min(path.length - 1, i + 1)]!.p, path[max(0, i - 1)]!.p)); return add(add(p, unit(cross(n, t)), u * w * 0.5), n, h); };
    // Its flats and its edges shade apart, so each run along it is its own strip.
    for (let r = 0; r + 1 < rows.length; r++) this.loft([path.map((_, i) => at(i, rows[r]!)), path.map((_, i) => at(i, rows[r + 1]!))], paint, false, false);
    for (const [i, j] of [[0, 1], [path.length - 1, path.length - 2]] as const) { const n = unit(sub(path[i]!.p, path[j]!.p)), v = rows.map((row) => this.vertex(at(i, row), n, paint)); for (let k = 1; k + 1 < v.length; k++) this.tri(v[0]!, v[k]!, v[k + 1]!); }
  }
  /** A box with its edges taken off; `turn` in radians about x, y and z. */
  box(at: V3, size: V3, paint: Stuff, edge = 0.006, turn: V3 = [0, 0, 0]) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)), h = size.map((s) => s / 2), e = min(edge, ...h.map((x) => x * 0.9)), v = new THREE.Vector3();
    const put = (p: V3): V3 => { v.set(...p).applyMatrix4(m); return [v.x + at[0], v.y + at[1], v.z + at[2]]; };
    const flat = (pts: V3[], out: V3) => {
      let q = pts.map(put), c = cross(sub(q[1]!, q[0]!), sub(q[2]!, q[0]!)); const o = sub(put(out), at);
      if (c[0] * o[0] + c[1] * o[1] + c[2] * o[2] < 0) { q = q.reverse(); c = [-c[0], -c[1], -c[2]]; }
      const n = unit(c), i = q.map((p) => this.vertex(p, n, paint)); for (let k = 1; k + 1 < i.length; k++) this.tri(i[0]!, i[k]!, i[k + 1]!);
    };
    const pt = (a: number, x: number, y: number, z: number): V3 => { const p: [number, number, number] = [0, 0, 0]; p[a] = x; p[(a + 1) % 3] = y; p[(a + 2) % 3] = z; return p; };
    for (let a = 0; a < 3; a++) {
      const A = h[a]!, B = h[(a + 1) % 3]!, C = h[(a + 2) % 3]!;
      for (const s of [-1, 1]) {
        flat([pt(a, s * A, e - B, e - C), pt(a, s * A, B - e, e - C), pt(a, s * A, B - e, C - e), pt(a, s * A, e - B, C - e)], pt(a, s, 0, 0));
        if (e > 0) for (const r of [-1, 1]) flat([pt(a, s * A, r * (B - e), e - C), pt(a, s * A, r * (B - e), C - e), pt(a, s * (A - e), r * B, C - e), pt(a, s * (A - e), r * B, e - C)], pt(a, s, r, 0));
      }
    }
  }
  /** Points along the middle of a hair, root to tip. It turns to the camera as it is drawn, so its edge is never lost. */
  hair(line: readonly V3[], n: V3, wide: number, paint: Stuff) {
    let a = -1, b = -1;
    line.forEach((p, i) => {
      const t = unit(sub(line[min(line.length - 1, i + 1)]!, line[max(0, i - 1)]!)), w = wide * (1 - (i / (line.length - 1)) ** 2 * 0.9), c = this.vertex(p, n, paint, [...t, w]), d = this.vertex(p, n, paint, [...t, -w]);
      if (i) this.quad(a, b, d, c);
      a = c; b = d;
    });
  }
  point(i: number): { p: V3; n: V3 } { const k = this.k, q = i * 3; return { p: [this.pos[q]! / k, this.pos[q + 1]! / k, this.pos[q + 2]! / k], n: [this.nor[q]!, this.nor[q + 1]!, this.nor[q + 2]!] }; }
  get corners(): readonly number[] { return this.index; }
  geometry() {
    const g = new THREE.BufferGeometry(), put = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), n));
    put("position", this.pos, 3); put("normal", this.nor, 3); put("tint", this.col, 3); put("mat", this.mat, 4); put("misc", this.misc, 4); put("rest", this.rest, 4); put("tang", this.tan, 4);
    g.setIndex(this.index);
    return g;
  }
}

// ---- the body

interface Frame { wide: number; deep: number; belly: number; across: number; arm: number; neck: number }
const FRAMES: { [k in Person["body"]["build"]]: Frame } = {
  leanTall: { wide: 0.96, deep: 0.94, belly: 0, across: 0.97, arm: 0.93, neck: 0.93 },
  slimUpright: { wide: 1, deep: 1, belly: 0, across: 1, arm: 1, neck: 1 },
  compactWiry: { wide: 0.97, deep: 0.97, belly: 0, across: 0.98, arm: 0.97, neck: 1 },
  broadBurly: { wide: 1.12, deep: 1.12, belly: 0.01, across: 1.1, arm: 1.16, neck: 1.16 },
  heavySet: { wide: 1.2, deep: 1.26, belly: 0.05, across: 1.08, arm: 1.2, neck: 1.2 },
};
/** Round a tailored tunic, over the clothes beneath: height, half its width, and how far to the front and to the back. */
const TUNIC = [[1.56, 0.066, 0.056, 0.07], [1.52, 0.085, 0.066, 0.084], [1.47, 0.135, 0.086, 0.104], [1.41, 0.172, 0.108, 0.12], [1.34, 0.184, 0.122, 0.127], [1.25, 0.177, 0.122, 0.121], [1.16, 0.163, 0.114, 0.109], [1.08, 0.156, 0.11, 0.103], [1, 0.165, 0.112, 0.112], [0.92, 0.186, 0.124, 0.134], [0.82, 0.202, 0.136, 0.144], [0.6, 0.194, 0.13, 0.134], [0, 0.2, 0.13, 0.14]] as const;
const COAT = [...TUNIC.slice(0, 8), [1.02, 0.166, 0.114, 0.112], [0.92, 0.194, 0.13, 0.142], [0.78, 0.214, 0.148, 0.164], [0.55, 0.238, 0.17, 0.19], [0.2, 0.268, 0.2, 0.225], [0, 0.28, 0.21, 0.235]] as const;
/** Those numbers every centimetre, with the corners between them taken off. */
function girths(keys: readonly (readonly [number, number, number, number])[]) {
  const n = 170, at = (y: number, c: 1 | 2 | 3) => { const i = keys.findIndex((k) => k[0] <= y); if (i < 1) return keys[i < 0 ? keys.length - 1 : 0]![c]; const a = keys[i]!, b = keys[i - 1]!; return mix(a[c], b[c], (y - a[0]) / (b[0] - a[0])); };
  const col = (c: 1 | 2 | 3) => Float32Array.from({ length: n }, (_, i) => { let s = 0; for (let k = -4; k <= 4; k++) s += at(i / 100 + k * 0.01, c); return s / 9; }), t = [col(1), col(2), col(3)] as const;
  return (y: number, c: 0 | 1 | 2) => { const u = clamp(y * 100, 0, n - 1.001), i = floor(u); return mix(t[c][i]!, t[c][i + 1]!, u - i); };
}

/** One arm: shoulder, elbow, wrist, and the way the hand goes from there. */
interface Arm { s: V3; e: V3; w: V3; hand: V3; /** The way the back of the hand faces. */ back: V3; /** How far the fingers have closed. */ curl: number }
function arms(pose: Pose, across: number, fat: number): [Arm, Arm] {
  const x = 0.186 * across, s = (k: number): V3 => [k * x, 1.45, 0.01], out = fat * 0.05;
  const hang = (k: number, b = 0): Arm => ({ s: s(k), e: [k * (x + 0.05 + out), 1.152, 0.036 + b], w: [k * (x + 0.046 + out), 0.91, -0.03 + b], hand: [k * -0.1, -1, -0.16], back: [k, -0.1, 0.18], curl: 0.75 });
  // The right arm is first, and its hand lies in the left one's palm.
  if (pose === "clasped") return [
    { s: s(1), e: [x + 0.082 + out, 1.18, 0.105], w: [0.092, 1.004, 0.186 + out], hand: [-1, -0.32, 0.12], back: [0.05, 0.1, -1], curl: 0.5 },
    { s: s(-1), e: [-(x + 0.088 + out), 1.172, 0.1], w: [-0.085, 0.985, 0.168 + out], hand: [1, -0.42, 0.06], back: [-0.05, 0.1, -1], curl: 0.35 }];
  if (pose === "slate") return [hang(1, 0.012), { s: s(-1), e: [-(x + 0.075 + out), 1.165, 0.04], w: [-(x - 0.02), 1.12, -0.2], hand: [0.75, 0.2, -0.6], back: [-0.3, -1, 0], curl: 0.6 }];
  if (pose === "seated") return [
    { s: s(1), e: [x + 0.07, 1.19, -0.09], w: [x - 0.03, 1.15, -0.33], hand: [-0.2, -0.05, -1], back: [0, 1, 0], curl: 0.4 },
    { s: s(-1), e: [-(x + 0.08), 1.18, -0.07], w: [-(x - 0.02), 1.16, -0.31], hand: [0.2, -0.05, -1], back: [0, 1, 0], curl: 0.4 }];
  return [hang(1), hang(-1, 0.01)];
}
/** How far from a limb that narrows from `r` to `q`. */
const limb = (a: V3, b: V3, r: number, q: number): Field => {
  const [ax, ay, az] = a, [dx, dy, dz] = sub(b, a), l = dx * dx + dy * dy + dz * dz || 1e-9;
  return (x, y, z) => { const u = x - ax, v = y - ay, w = z - az, h = clamp((u * dx + v * dy + w * dz) / l), i = u - dx * h, j = v - dy * h, k = w - dz * h; return sqrt(i * i + j * j + k * k) - (r + (q - r) * h); };
};
const egg = (c: V3, r: V3): Field => (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = sqrt(a * a + b * b + d * d), m = sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2); return m < 1e-6 ? -min(...r) : (k * (k - 1)) / m; };
const melt = (fs: readonly Field[], k: number): Field => (x, y, z) => { let d = 9; for (const f of fs) d = smin(d, f(x, y, z), k); return d; };

/** A hand: a palm of four bones, four fingers of three, and a thumb. `side` is 1 for the right one. */
function hand(a: Arm, side: number, k: number): { f: Field; mid: V3 } {
  const go = unit(a.hand), back = unit(sub(a.back, [go[0] * (a.back[0] * go[0] + a.back[1] * go[1] + a.back[2] * go[2]), go[1] * (a.back[0] * go[0] + a.back[1] * go[1] + a.back[2] * go[2]), go[2] * (a.back[0] * go[0] + a.back[1] * go[1] + a.back[2] * go[2])]));
  const c = cross(go, back), thumb: V3 = [c[0] * side, c[1] * side, c[2] * side];
  const palm: Field[] = [], fingers: Field[] = [], at = (along: number, over: number, up: number) => add(add(add(a.w, go, along * k), thumb, over * k), back, up * k);
  palm.push(limb(a.w, at(0.03, 0, 0), 0.027 * k, 0.025 * k));
  [0.031, 0.011, -0.01, -0.029].forEach((o, i) => {
    const knuckle = at(0.093 - abs(i - 1) * 0.005, o, 0.004), long = ([0.95, 1.05, 0.98, 0.78][i] ?? 1) * k;
    palm.push(limb(at(0.022, o * 0.62, 0), knuckle, 0.016 * k, 0.0125 * k));
    let p = knuckle, bend = a.curl * (0.35 + i * 0.1);
    [0.044, 0.028, 0.022].forEach((l, j) => { const d = unit(add(add([go[0] * cos(bend), go[1] * cos(bend), go[2] * cos(bend)], back, -sin(bend)), thumb, -o * 1.2)), q = add(p, d, l * long); fingers.push(limb(p, q, (0.0104 - j * 0.0008) * k, (0.0098 - j * 0.0009) * k)); p = q; bend += a.curl * (0.95 - j * 0.15); });
  });
  const t0 = at(0.02, 0.024, -0.008), t1 = at(0.06, 0.047, -0.018), t2 = at(0.088, 0.047, -0.03), t3 = at(0.108, 0.038, -0.038);
  const ball = [limb(t0, t1, 0.018 * k, 0.0135 * k), limb(t1, t2, 0.0125 * k, 0.011 * k), limb(t2, t3, 0.011 * k, 0.009 * k)];
  const p = melt(palm, 0.016), t = melt(ball, 0.008);
  return { mid: at(0.07, 0, -0.01), f: (x, y, z) => { let d = smin(p(x, y, z), t(x, y, z), 0.014); let g = 9; for (const f of fingers) g = min(g, f(x, y, z)); return smin(d, g, 0.007); } };
}

/** Head, neck and jaw, without hair or ears. */
function skull(neck: number): Field {
  const n = 0.056 * neck, flesh = melt([egg([0, 1.712, 0.012], [0.0735, 0.087, 0.0935]), egg([0, 1.632, -0.034], [0.055, 0.058, 0.058])], 0.05);
  const bones = melt([limb([0, 1.578, -0.074], [0, 1.584, -0.07], 0.02, 0.02), limb([0.051, 1.63, -0.006], [0.028, 1.585, -0.058], 0.015, 0.014), limb([-0.051, 1.63, -0.006], [-0.028, 1.585, -0.058], 0.015, 0.014), egg([0, 1.712, -0.074], [0.054, 0.016, 0.018]), limb([0.052, 1.672, -0.05], [0.036, 1.668, -0.066], 0.013, 0.014), limb([-0.052, 1.672, -0.05], [-0.036, 1.668, -0.066], 0.013, 0.014), limb([0, 1.7, -0.088], [0, 1.664, -0.106], 0.008, 0.011)], 0.02);
  const throat = limb([0, 1.44, 0.03], [0, 1.65, 0.01], n * 1.12, n * 0.95), cord = melt([limb([0.02, 1.47, 0.07], [0.017, 1.65, 0.062], 0.02, 0.014), limb([-0.02, 1.47, 0.07], [-0.017, 1.65, 0.062], 0.02, 0.014)], 0.016);
  // Nothing of it goes below the collar's seam.
  return (x, y, z) => y < 1.5 ? max(1.505 - y, 0.004) : smin(smin(flesh(x, y, z), bones(x, y, z), 0.024), smin(throat(x, y, z), cord(x, y, z) + (1 - neck) * 0.02, 0.02), 0.03);
}
const EAR: V3 = [0.0705, 1.674, 0.006];
/** A right ear: a rim, the bowl inside it and a lobe, standing off the head at the back. */
const ear: Field = (() => {
  const ring: Field[] = [], at = (h: number, r: number): V3 => { const u = cos(h) * 0.0145 * r, v = sin(h) * (h > 0 ? 0.0255 : 0.024) * r; return [EAR[0] + 0.007 + u * 0.42, EAR[1] + v + u * 0.18, EAR[2] + u * 0.92 - v * 0.04]; };
  for (let i = 0; i < 22; i++) ring.push(limb(at(-1.1 + i * 0.193, 1), at(-1.1 + (i + 1) * 0.193, 1), 0.0034, 0.0034));
  const rim: Field = (x, y, z) => { let d = 9; for (const f of ring) d = min(d, f(x, y, z)); return d; }, lobe = limb([EAR[0] + 0.004, EAR[1] - 0.024, EAR[2] - 0.003], [EAR[0] + 0.005, EAR[1] - 0.031, EAR[2] - 0.004], 0.0068, 0.0062), inner = limb(at(-0.7, 0.55), at(1.7, 0.6), 0.004, 0.0036), root = limb([EAR[0] - 0.004, EAR[1] - 0.015, EAR[2] - 0.004], [EAR[0] - 0.004, EAR[1] + 0.014, EAR[2] - 0.002], 0.0085, 0.0085);
  const plate: Field = (x, y, z) => { const u = (z - EAR[2]) * 0.92 + (x - EAR[0] - 0.007) * 0.42, w = (x - EAR[0] - 0.007) * 0.92 - (z - EAR[2]) * 0.42, v = y - EAR[1]; return max(abs(w + 0.002) - 0.0018, (hypot(u / 0.0145, v / 0.025) - 1) * 0.0145); };
  return (x, y, z) => smin(smin(rim(x, y, z), smin(plate(x, y, z), inner(x, y, z), 0.004), 0.005), smin(lobe(x, y, z), root(x, y, z), 0.008), 0.006);
})();

type Hair = Person["body"]["hair"];
/** How thick the hair is there: none below the hairline, a clipped nape, more on top. */
function scalp(style: Hair, cropped: boolean, cap: boolean) {
  return (x: number, y: number, z: number) => {
    if (style === "bald") return 0;
    const ax = abs(x), line = z > 0 ? 1.612 + 0.035 * step(0.025, 0.066, ax) : mix(1.668, 1.612 + 0.035 * step(0.025, 0.066, ax), step(-0.03, 0, z)), brow = step(-0.052, -0.03, z - (y - 1.7) * 0.55);
    const over = step(0.028, 0.042, hypot((y - EAR[1] - 0.004) * 0.85, z - EAR[2] + 0.002) + (ax < 0.05 ? 1 : 0)), on = step(line, line + 0.022, y) * brow * over;
    const top = step(1.66, 1.775, y), thick = style === "curly" ? 0.014 + 0.018 * top : style === "long" ? 0.013 + 0.006 * top : cropped ? 0.0035 + 0.005 * top : 0.0035 + 0.017 * top;
    return on * (cap ? min(thick, 0.008) : thick);
  };
}

export interface Look { person: Person; uniform: Uniform; band?: string | undefined; pose: Pose; /** 1 is full detail; more is coarser. */ coarse?: number }
export interface Figure { geometry: THREE.BufferGeometry; tris: number; height: number; ms: number }

/** Somebody in their uniform. */
export function sculpt({ person, uniform: u, band, pose, coarse = 1 }: Look): Figure {
  const t0 = performance.now(), body = person.body, height = body.height ?? 1.8, k = height / 1.8, F = FRAMES[body.build], bust = body.bust ?? 0, frame = body.frame ?? 0;
  const B: Frame = { ...F, across: F.across * (1 + 0.05 * frame - 0.05 * bust), wide: F.wide * (1 - 0.03 * bust) }, fat = B.belly * 10;
  const clay = new Clay(k), rnd = seeded(body.seed * 7919 + 13), seed = body.seed * 1.37;
  const kit = u.id.split(".")[2] ?? "", rim = u.side === "rim", great = u.coat, padded = kit === "crew" || kit === "armor", bloused = kit === "recruit" || kit === "crew", rolled = kit === "recruit";
  const cap = body.hat === "cap" || (kit === "flag" && body.build === "heavySet"), hood = body.hat === "hood", helmet = body.hat === "helmet", cropped = /crew cut|buzz|cropped/.test(person.look), grey = /temples/.test(person.look), beard = /beard/.test(person.look);
  const tint = (c: string, m = 1) => new THREE.Color(c).multiplyScalar(m), wool = tint(u.body), leather: Stuff = { color: new THREE.Color(0x0c0b0c), rough: 0.42 }, brass: Stuff = { color: new THREE.Color(rim ? 0xa8772c : kit === "flag" ? 0xd8d4c8 : 0x9aa0a8), metal: 1, rough: 0.3 }, mark: Stuff = { color: tint(u.mark, 0.8), cloth: 0.5, rough: 0.7 };
  const skin = tint(body.skin), girth = girths(great ? COAT : TUNIC), [right, left] = arms(pose, B.across, fat), both = [[right, 1], [left, -1]] as const;
  const thick = (great ? 0.007 : 0) + (padded ? 0.012 : 0) + (rim ? 0.004 : 0), hem = pose === "seated" ? 0.8 : great ? 0.24 : bloused ? 0.9 : 0.83, waist = 1.075;

  // The torso under the arms, cloth and all.
  const yokes = both.map(([, s]) => limb([s * 0.045 * B.neck, 1.502, 0.026], [s * 0.192 * B.across, 1.466, 0.012], 0.036 * B.neck, 0.044 * (0.5 + 0.5 * B.arm)));
  const blades = both.map(([, s]) => egg([s * 0.082 * B.wide, 1.355, 0.078 * B.deep], [0.062, 0.088, 0.046]));
  const torso: Field = (x, y, z) => {
    const w = girth(y, 0) * B.wide + thick, f = girth(y, 1) * B.deep + thick + B.belly * bump(y, 1.08, 0.16) + bust * 0.03 * bump(y, 1.3, 0.06), b = girth(y, 2) * B.deep + thick, d = z > 0 ? b : f, p = x / w, q = z / d, l = sqrt(p * p + q * q), g = sqrt((p / w) ** 2 + (q / d) ** 2);
    let o = g < 1e-6 ? -min(w, d) : (l * (l - 1)) / g;
    if (y > 1.2) { o = smin(smin(o, yokes[0]!(x, y, z), 0.045), yokes[1]!(x, y, z), 0.045); if (z > 0) o = smin(smin(o, blades[0]!(x, y, z), 0.05), blades[1]!(x, y, z), 0.05); }
    // Its top is the seam the collar stands on.
    o = max(o, y - 1.505 - 0.25 * z);
    if (o > 0.05 || o < -0.05) return max(o, hem - y);
    const back = step(-0.02, 0.05, z), ax = abs(x), n = noise(x * 9 + seed, y * 9, z * 9);
    o += 0.005 * exp(-((x / 0.022) ** 2)) * back * step(1.1, 1.2, y) * step(1.47, 1.4, y);
    // Cloth pulled in at the belt gathers above it, and is dragged from the armholes towards the spine.
    const loose = bloused || rim ? 2.5 : padded ? 1.8 : 1.8;
    o -= loose * 0.0045 * bump(y, waist + 0.055, 0.045) * crease((y * 1 + x * 0.22 * Math.sign(x) + n * 0.016) * 74) * (0.55 + 0.45 * noise(x * 14, y * 5 + seed, 3));
    o -= loose * 0.0042 * step(0.05, 0.13, ax) * bump(y, 1.31, 0.075) * crease((ax * 0.75 - (y - 1.2) * 0.8 + n * 0.016) * 56) * (0.6 + 0.4 * noise(x * 11, y * 11 + seed, 7));
    o -= loose * 0.0035 * n + 0.004 * noise(x * 21, y * 15 + seed, z * 21);
    // The long drag from each shoulder blade down to the belt.
    o -= loose * 0.0026 * back * step(1.1, 1.18, y) * step(1.38, 1.25, y) * crease((ax * 1 + (y - 1.1) * 0.42 + n * 0.03) * 36) * step(-0.35, 0.3, noise(x * 8 + 5, y * 4, seed));
    if (bloused) o -= 0.02 * bump(y, waist + 0.05, 0.05) * (0.7 + 0.3 * sin(atan2(x, z) * 9 + n * 3));
    if (y < waist) {
      const down = step(waist - 0.02, 0.4, y), h = atan2(x / w, z / d);
      if (great) o -= 0.026 * down * (crease(h * 3.5 + n * 0.5 + 1.1) - 0.6);
      // The vent: one side of the skirt laps the other.
      if (z > 0) o += (great ? 0.008 : 0.004) * step(0.95, 0.86, y) * (step(-0.004, 0.003, x) * step(0.05, 0.01, x) + 0.6 * exp(-((x / 0.006) ** 2)));
    }
    return max(o, hem - y);
  };
  // Each sleeve, with its creases at the elbow and the long twist of cloth above it.
  const sleeves = both.map(([a, side]): Field => {
    const pad = thick * 0.7, m = B.arm, r = 0.0565 * m + pad, e = 0.0465 * m + pad, w = 0.0405 * m + pad, up = limb(a.s, a.e, r, e), bend = unit(sub(lerp(a.s, a.w, 0.5), a.e)), end = rolled ? lerp(a.e, a.w, 0.12) : a.w, fore = limb(a.e, end, e, rolled ? e * 0.98 : w), d1 = unit(sub(a.e, a.s)), d2 = unit(sub(a.w, a.e)), l1 = hypot(...sub(a.e, a.s)), u1 = unit(cross(d1, bend)), v1 = cross(u1, d1), cut = rolled ? 0.045 : hypot(...sub(a.w, a.e)) - 0.004;
    return (x, y, z) => {
      let o = smin(up(x, y, z), fore(x, y, z), 0.022);
      if (o > 0.05 || o < -0.045) return o;
      const qx = x - a.e[0], qy = y - a.e[1], qz = z - a.e[2], s1 = qx * d1[0] + qy * d1[1] + qz * d1[2], s2 = qx * d2[0] + qy * d2[1] + qz * d2[2], s = s2 > max(0, s1 * 0.4) ? s2 : min(0, s1), inn = (qx * bend[0] + qy * bend[1] + qz * bend[2]) / 0.05;
      const h = atan2(qx * u1[0] + qy * u1[1] + qz * u1[2], qx * v1[0] + qy * v1[1] + qz * v1[2]), n = noise(x * 13 + seed * side, y * 13, z * 13), loose = rim || bloused ? 2.3 : 1.7;
      o -= loose * 0.0075 * bump(s, 0, 0.075) * (0.35 + 0.65 * step(-0.6, 0.7, inn)) * crease(s * 88 + abs(sin(h)) * 1.6 + n * 1.8);
      o -= loose * 0.004 * step(-l1 - 0.01, -l1 + 0.07, s) * step(0.02, -0.06, s) * crease(s * 30 + h * 1 + n * 1.2);
      if (!rolled) o -= loose * 0.0045 * step(0.05, 0.12, s) * crease(s * 52 - h * 0.5 + n * 1.8) * step(cut, cut - 0.07, s);
      return max(o - 0.005 * n, s2 - cut);
    };
  });
  const cloak: Field = (x, y, z) => { const t = torso(x, y, z), a = min(sleeves[0]!(x, y, z), sleeves[1]!(x, y, z)); return smin(t, a, 0.006 + 0.05 * step(1.32, 1.43, y)); };
  const reach = max(right.e[0], -left.e[0]) + 0.1, vest = padded ? tint("#c9cfd8", 0.75) : null, patch = kit === "engineer" ? tint(u.body, 0.62) : null, cell = 0.0127 * coarse;
  clay.sculpt(cloak, [-reach, hem - 0.02, -0.36 - B.belly * 1.5], [reach, 1.58, 0.33], cell, ([x, y, z]) => {
    const a = min(sleeves[0]!(x, y, z), sleeves[1]!(x, y, z)), arm = a < torso(x, y, z) + 0.004, c = vest && !arm ? vest : patch && y > 1.405 + 0.1 * max(0, abs(x) - 0.17) ? patch : wool;
    return { color: c, cloth: 1, rough: 0.86, arm };
  });
  if (pose !== "seated") {
    // Trousers, and the boots under a long coat.
    const legs = melt(both.flatMap(([, s]) => [limb([s * 0.084 * B.wide, 0.9, 0.008], [s * 0.1, 0.5, 0.0], 0.082 * B.arm, 0.062), limb([s * 0.1, 0.5, 0], [s * 0.105, 0.09, 0.02], 0.062, 0.05)]), 0.012), cut = great ? 0.42 : 0.96, dark = tint(u.body, great ? 0.3 : kit === "recruit" || kit === "engineer" ? 0.8 : 0.6);
    clay.sculpt((x, y, z) => { const d = legs(x, y, z); return max(d > 0.04 ? d : d - 0.006 * crease((y + noise(x * 9, y * 9, z * 9) * 0.03) * 40) * (bump(y, 0.5, 0.12) + 0.3), y - cut); }, [-0.22, 0.02, -0.16], [0.22, cut + 0.02, 0.18], 0.016 * coarse, () => ({ color: dark, cloth: 1, rough: 0.86 }));
  }

  // Head: the hair is part of the same surface, and single hairs stand on it.
  const bare = skull(B.neck), hairy = scalp(body.hair, cropped, cap), long = body.hair === "long", locks = body.hair === "curly";
  const tail = long ? melt([egg([0, 1.665, 0.06], [0.076, 0.07, 0.056]), egg([0, 1.6, 0.066], [0.066, 0.07, 0.036])], 0.03) : null;
  const head: Field = (x, y, z) => { const d = bare(x, y, z); if (d > 0.07 || d < -0.05) return d; const h = hairy(x, y, z); let o = d - h; if (h > 0.001) o -= (h * 0.3 + 0.001) * noise(x * 60 + seed, y * 26, z * 60) + (locks ? 0.006 * noise(x * 85, y * 85, z * 85) : 0); return tail ? smin(o, tail(x, y, z) + 0.004 * crease(x * 160 + 3 * noise(x * 20, y * 9, z * 20)), 0.012) : o; };
  const tone = new THREE.Color(body.hairColor), white = new THREE.Color(0x9a9890), scalpAt = clay.corners.length, shade = new THREE.Color();
  const isHair = ([x, y, z]: V3) => (tail && tail(x, y, z) < 0.012 ? 1 : step(0.0012, 0.0032, hairy(x, y, z)));
  clay.sculpt(head, [-0.105, 1.45, -0.135], [0.105, 1.83, 0.145], 0.0078 * coarse, (p) => { const h = isHair(p); return { color: skin.clone().lerp(shade.copy(tone).multiplyScalar(0.55), h), skin: 1 - h, hair: h, rough: 0.55, head: true }; }, (x, y, z) => min(head(x, y, z), y < 1.56 ? torso(x, y, z) : 9));
  const scalpTo = clay.corners.length;
  if (!long || pose !== "seated") for (const s of [1, -1]) clay.sculpt((x, y, z) => ear(x * s, y, z), [s > 0 ? 0.058 : -0.108, 1.63, -0.025], [s > 0 ? 0.108 : -0.058, 1.715, 0.045], 0.0031 * coarse, () => ({ color: skin, skin: 1, rough: 0.5, head: true, thin: 1 }), (x, y, z) => min(ear(x * s, y, z), bare(x, y, z)));
  if (body.hair !== "bald" && !helmet && !hood) {
    const corners = clay.corners.slice(scalpAt, scalpTo), pick: number[] = [];
    for (let i = 0; i < corners.length; i += 3) { const { p, n } = clay.point(corners[i]!); if (n[2] > -0.75 && (!cap || p[1] < 1.72) && isHair(p) > 0.4) pick.push(i); }
    const most = pick.length ? floor((coarse > 1.3 ? 800 : locks ? 2700 : 3300) * (cap ? 0.45 : 1)) : 0;
    for (let h = 0; h < most; h++) {
      const c = pick[floor(rnd() * pick.length)]!, a = clay.point(corners[c]!), b = clay.point(corners[c + 1]!), d = clay.point(corners[c + 2]!), r = rnd(), q = rnd() * (1 - r), p = add(add(a.p, sub(b.p, a.p), r), sub(d.p, a.p), q), n = unit(add(add(a.n, b.n), d.n));
      // It grows away from the crown: down the back, back over the ears, forward on top.
      const from: V3 = [p[0] - 0.012, (p[1] - 1.79) * 1.15, p[2] - 0.05], flow = add(from, [(rnd() - 0.5) * 0.05, -0.012, (rnd() - 0.5) * 0.04]), into = flow[0] * n[0] + flow[1] * n[1] + flow[2] * n[2], along = unit(add(flow, n, -into));
      const top = step(1.655, 1.77, p[1]), len = (long ? 0.05 : locks ? 0.03 : cropped ? 0.005 + 0.007 * top : 0.0055 + 0.017 * top) * (0.7 + 0.6 * rnd()), lift = (locks ? 0.9 : cropped ? 0.7 : 0.2) * (0.6 + 0.8 * rnd()), parts = cropped || top < 0.2 ? 2 : 3, line: V3[] = [add(p, n, -0.0015)];
      let dir = unit(add(along, n, lift)); const turn = unit(cross(n, along)), spin = rnd() * 6.28;
      for (let i = 1; i <= parts; i++) { line.push(add(line[i - 1]!, dir, len / parts)); dir = locks ? unit(add(add(along, n, 0.5 * cos(spin + i * 2)), turn, 1.2 * sin(spin + i * 2))) : unit(add(dir, n, -lift * 0.75 / parts)); }
      const old = grey ? step(0.06, 0.03, hypot(p[1] - 1.68, p[2] - 0.01)) * step(0.05, 0.062, abs(p[0])) * 0.8 : 0, color = tone.clone().lerp(white, rnd() < old ? 0.8 : 0).multiplyScalar(0.7 + 0.7 * rnd());
      clay.hair(line, n, (cropped ? 0.00065 : 0.00088) * (coarse > 1.3 ? 2 : 1), { color, hair: 1, rough: 0.4, head: true });
    }
  }
  if (beard) for (let h = 0; h < 900; h++) { const s = rnd() < 0.5 ? 1 : -1, q = rnd(), p = lerp([s * 0.066, 1.645, -0.012], [s * 0.034, 1.575, -0.075], q), j: V3 = add(p, [s * 0.004, (rnd() - 0.6) * 0.03, (rnd() - 0.5) * 0.02]), n = unit([s, -0.4, -0.3]), l = 0.008 + 0.01 * rnd(); clay.hair([j, add(j, unit(add(n, [0, -0.9, 0])), l), add(j, unit(add(n, [0, -1.8, 0])), l * 1.8)], n, 0.0009, { color: tone.clone().multiplyScalar(0.7 + 0.6 * rnd()), hair: 1, rough: 0.5, head: true }); }

  // Hands: black gloves, or bare ones for whoever does the work.
  const gloved = !rolled && kit !== "engineer" && kit !== "officer", palms = both.map(([a, s]) => hand(a, s, (gloved ? 1.05 : 0.98) * (0.6 + 0.4 * B.arm)));
  const glove: Stuff = gloved ? { ...leather, arm: true } : { color: skin, skin: 1, rough: 0.55, arm: true };
  if (pose !== "seated" || coarse < 1.3) both.forEach(([a], i) => {
    const { f, mid } = palms[i]!, r = 0.125, other = palms[1 - i]!.f, wrist = rolled ? limb(lerp(a.e, a.w, 0.05), a.w, 0.041 * B.arm, 0.026 * B.arm) : limb(lerp(a.w, a.e, 0.2), a.w, 0.034, 0.029);
    const lo: V3 = rolled ? [min(mid[0], a.e[0]) - r, min(mid[1], a.e[1]) - r, min(mid[2], a.e[2]) - r] : sub(mid, [r, r, r]), hi: V3 = rolled ? [max(mid[0], a.e[0]) + r, max(mid[1], a.e[1]) + r, max(mid[2], a.e[2]) + r] : add(mid, [r, r, r]);
    clay.sculpt((x, y, z) => smin(f(x, y, z), wrist(x, y, z), 0.014), lo, hi, 0.0059 * coarse, () => glove, (x, y, z) => min(f(x, y, z), other(x, y, z), cloak(x, y, z)));
  });

  // From here on it is what is sewn to them. `lay` finds the cloth under a point, coming in along a line.
  const lay = (f: Field, from: V3, way: V3): { p: V3; n: V3 } => { let p = from; for (let i = 0; i < 48; i++) { const d = f(...p); if (d < 0.0006) break; p = add(p, way, d * 0.8); } const e = 0.006, n = unit([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]); return { p, n }; };
  const round = (h: number, y: number) => lay(torso, [sin(h) * 0.45, y, cos(h) * 0.45], [-sin(h), 0, -cos(h)]);
  const girdle = (y: number, from: number, to: number, wide: number, deep: number, paint: Stuff, dip = 0) => { const n = Math.ceil((abs(to - from) * 14) / coarse); clay.strap(Array.from({ length: n + 1 }, (_, i) => { const q = i / n, s = round(mix(from, to, q), y + dip * (2 * q - 1) ** 2), end = min(q, 1 - q) * n; return { ...s, n: unit([s.n[0], 0, s.n[2]]), w: wide * (end < 0.5 && abs(to - from) < 6 ? 0.72 : 1) }; }), deep, paint); };
  // The standing collar, open at the throat; it leans in to the neck.
  const tall = hood ? 0.03 : kit === "blackwing" || kit === "state" ? 0.074 : great ? 0.058 : rolled ? 0.034 : 0.046, nk = B.neck, turn = (r: number, y: number, back: number): V3[] => Array.from({ length: 37 }, (_, i) => { const h = mix(-2.95, 2.95, i / 36); return [sin(h) * r * 0.98, y + 0.026 * cos(h) + (cos(h) < -0.7 ? -0.004 : 0), 0.02 + cos(h) * r * back]; });
  const foot = 1.497, brim = foot + tall + 0.012, cr = 0.079 * nk, ct = (great ? 0.0705 : 0.073) * nk + (rolled ? 0.004 : 0), wall = great ? 0.0055 : 0.004;
  clay.loft([turn(cr + 0.012, foot - 0.012, 1), turn(cr + 0.002, foot + 0.004, 1), turn(mix(cr, ct, 0.5), foot + tall * 0.5, 0.99), turn(ct + 0.001, brim - 0.003, 0.97), turn(ct - wall * 0.35, brim, 0.97), turn(ct - wall, brim - 0.003, 0.97), turn(ct - wall, foot + 0.01, 0.97)], (p) => ({ color: wool, cloth: 1, rough: 0.86, ao: p[1] > brim ? 1 : 0.8 }), false);
  if (kit === "flag" || kit === "state") clay.loft([turn(ct + 0.0022, brim - 0.0065, 0.975), turn(ct + 0.0034, brim - 0.004, 0.975), turn(ct + 0.001, brim - 0.0015, 0.975)], mark, false);
  if (rolled || kit === "engineer") clay.loft([turn(ct + 0.001, brim - 0.002, 0.97), turn(ct + 0.007, brim, 0.99), turn(ct + 0.014, brim - 0.012, 1.02), turn(ct + 0.019, brim - 0.034, 1.06), turn(ct + 0.015, brim - 0.037, 1.05)], { color: wool, cloth: 1, rough: 0.86 }, false);

  const board = (wide: number, deep: number, paint: Stuff, pip?: Stuff) => { for (const s of [1, -1]) {
    // Stiff, so it bridges the dip in the shoulder.
    const top = (q: number): V3 => { const x = s * mix(0.1 * nk, 0.212 * B.across + (B.arm - 1) * 0.05, q); return lay(cloak, [x, 1.7, mix(0.024, 0.01, q)], [0, -1, 0]).p; }, a = top(0), z = top(1), m = top(0.55), rise = clamp(m[1] - mix(a[1], z[1], 0.55), 0, 0.012);
    const path = Array.from({ length: 11 }, (_, i) => { const q = i / 10, p = lerp(a, z, q); if (deep < 0.007) { const l = lay(cloak, [p[0], 1.7, p[2]], [0, -1, 0]); return { ...l, w: wide * (q < 0.12 ? 0.55 + q * 3.7 : 1) }; } return { p: add(p, [0, 0.001 + rise * 4 * q * (1 - q), 0]), n: unit([s * mix(0.25, 0.62, q), 1, 0.16]), w: wide * (q < 0.12 ? 0.55 + q * 3.7 : 1) }; });
    clay.strap(path, deep, paint);
    if (pip) { const b = path[2]!; clay.ball(add(b.p, b.n, deep), 0.0065, pip); for (const j of [6, 7, 8]) { const a = path[j]!; clay.strap([-1, 0, 1].map((v) => ({ p: add(add(a.p, [s * (v === 0 ? -0.006 : 0), 0, v * wide * 0.36]), a.n, deep), n: a.n, w: 0.005 })), 0.0016, { color: wool, cloth: 0.6 }); } }
  } };
  if (kit === "flag" || kit === "state") board(0.056, 0.0075, kit === "flag" ? { ...mark, color: tint(u.mark, 0.62) } : { ...brass, color: tint(u.mark) }, brass);
  else if (kit === "blackwing") board(0.034, 0.005, { color: tint(u.body, 1.7), cloth: 1, rough: 0.7 }, undefined);
  else if (!rim && !padded) board(0.036, 0.005, { color: tint(u.body, 0.8), cloth: 1 });
  else if (kit === "mate" || kit === "captain") board(0.095, 0.012, kit === "mate" ? { ...brass, color: new THREE.Color(0x4c4a48) } : { color: tint(u.mark, 0.6), cloth: 1 });

  const button = (h: number, y: number, r = 0.0085) => { const s = round(h, y); clay.ball(add(s.p, s.n, 0.007), r, brass); };
  if (great) {
    girdle(waist, -0.95, 0.95, 0.05, 0.006, { color: wool, cloth: 1, rough: 0.86 }, 0.006); for (const h of [-0.86, 0.86]) button(h, waist + 0.004); for (const h of [-0.2, 0.2]) button(h, waist - 0.075, 0.0075);
  } else if (rolled || kit === "crew" || kit === "engineer") {
    const web: Stuff = kit === "engineer" ? { color: new THREE.Color(0x2a1d12), rough: 0.62, ao: 0.45 } : { color: tint("#565a50", 0.5), cloth: 1, rough: 0.9, ao: 0.6 }, pack = (h: number, w: number, t: number, d: number, y = waist - 0.045) => { const s = round(h, y); clay.box(add(s.p, s.n, d * 0.5 + 0.004), [w, t, d], web, 0.008, [0, atan2(s.n[0], s.n[2]), 0]); clay.box(add(add(s.p, s.n, d * 0.55 + 0.004), [0, t * 0.24, 0]), [w * 1.04, t * 0.5, d * 1.02], web, 0.008, [0, atan2(s.n[0], s.n[2]), 0]); };
    girdle(waist - 0.012, -PI, PI, kit === "engineer" ? 0.045 : 0.052, 0.006, web);
    if (kit === "engineer") {
      pack(-0.75, 0.075, 0.1, 0.034); pack(0.2, 0.06, 0.07, 0.026); pack(0.95, 0.05, 0.13, 0.03, waist - 0.07);
      // The harness: two straps that cross at the back, and the ring they meet in.
      for (const s of [1, -1]) clay.strap(Array.from({ length: 15 }, (_, i) => { const q = i / 14, y = mix(waist + 0.012, 1.47, q), l = lay(torso, [s * mix(0.105, -0.092, q), y, 0.4], [0, 0, -1]); return { ...l, w: 0.036 }; }), 0.0045, web);
      const c = lay(torso, [0.006, 1.265, 0.4], [0, 0, -1]); clay.turned(add(c.p, c.n, 0.002), add(c.p, c.n, 0.02), [[0, 0.001], [0.007, 0.022], [0.011, 0.019], [0.011, 0.001]], { ...web, ao: 0.7 });
    } else { const s = round(0.62, waist - 0.075); const c = add(s.p, s.n, 0.04); clay.turned(add(c, [0, -0.085, 0]), add(c, [0, 0.1, 0]), [[0, 0.001], [0.004, 0.04], [0.02, 0.048], [0.12, 0.048], [0.142, 0.036], [0.15, 0.017], [0.158, 0.017], [0.16, 0.021], [0.178, 0.021], [0.18, 0.001]], { color: tint("#4a5040", 0.7), cloth: 0.7, rough: 0.8 }, 18, 0.62); pack(-0.7, 0.07, 0.085, 0.03); }
  } else if (!rim && !padded) girdle(waist - 0.01, -PI, PI, 0.04, 0.005, leather);
  if (kit === "captain" || kit === "mate" || kit === "welder") girdle(waist - 0.02, -PI, PI, 0.05, 0.007, { color: new THREE.Color(0x2a1a10), rough: 0.55 });

  both.forEach(([a, s]) => {
    const l = hypot(...sub(a.w, a.e)), r = 0.0415 * B.arm + thick * 0.7, at = (q: number) => add(a.e, unit(sub(a.w, a.e)), q), cuff: Stuff = { color: wool, cloth: 1, rough: 0.86, arm: true };
    if (rolled) clay.turned(a.e, a.w, [[0.012, 0.05 * B.arm], [0.018, 0.0585 * B.arm], [0.034, 0.0605 * B.arm], [0.036, 0.0565 * B.arm], [0.04, 0.0605 * B.arm], [0.058, 0.0595 * B.arm], [0.065, 0.054 * B.arm], [0.062, 0.042 * B.arm], [0.03, 0.036 * B.arm]].map(([q, w]) => [q!, w! + 0.004] as const), cuff, 24);
    else if (pose !== "seated") {
      const deep = great ? 0.1 : 0.05;
      clay.turned(a.e, a.w, [[l - deep - 0.002, r + 0.003], [l - deep, r + 0.0095], [l - deep + 0.006, r + 0.011], [l - 0.006, r + 0.0065], [l, r + 0.004], [l - 0.002, r - 0.005], [l - 0.03, r - 0.008]], cuff, 26);
      const line = band && kit === "officer" ? { ...mark, color: tint(band, 0.7) } : kit === "flag" || kit === "command" || kit === "state" ? mark : null;
      if (line) clay.turned(a.e, a.w, [[l - deep - 0.004, r + 0.007], [l - deep - 0.003, r + 0.0125], [l - deep + (band ? 0.012 : 0.004), r + 0.0125], [l - deep + (band ? 0.013 : 0.005), r + 0.009]], { ...line, arm: true }, 26);
      if (gloved) clay.turned(at(l - 0.012), add(a.w, a.hand, 0.05), [[0, r * 0.72], [0.012, r * 0.8], [0.026, r * 0.74], [0.05, 0.026]], glove, 20);
    }
    if (rim && s < 0) { const q = lerp(a.s, a.e, 0.5), w = 0.0555 * B.arm + thick + 0.006; clay.turned(q, a.e, [[0, w - 0.008], [0.001, w], [0.055, w - 0.002], [0.056, w - 0.01]], { ...mark, arm: true }, 26); }
    if (padded || kit === "flight") { const q = lerp(a.s, a.e, 0.42), w = 0.0565 * B.arm + thick; clay.turned(q, a.e, [[0, w - 0.008], [0.001, w + 0.004], [0.06, w + 0.002], [0.061, w - 0.01]], { ...mark, arm: true }, 26); }
  });

  if (cap) {
    // A peaked cap, raked up at the front.
    const ring = (r: number, y: number, z = 0): V3[] => Array.from({ length: 40 }, (_, i) => { const h = (i / 40) * PI * 2, c = cos(h) * 0.106 * r; return [sin(h) * 0.0865 * r, y - c * (0.12 + 0.2 * step(1.735, 1.8, y)) + 0.0015 * noise(sin(h) * 4, y * 40, c * 40), 0.008 + z + c]; }), cloth: Stuff = { color: wool, cloth: 1, rough: 0.86, head: true };
    clay.loft([ring(0.97, 1.712), ring(1.012, 1.713), ring(1.018, 1.73), ring(1.012, 1.754)], { color: kit === "flag" ? tint(u.body, 0.35) : wool, cloth: 1, rough: 0.9, head: true });
    clay.loft([ring(1.014, 1.7535), ring(1.03, 1.7555), ring(1.014, 1.758)], { ...mark, head: true });
    clay.loft([ring(1.012, 1.757), ring(1.07, 1.768, 0.002), ring(1.18, 1.787, 0.002), ring(1.215, 1.797, 0.001), ring(1.19, 1.8045), ring(1.05, 1.8075), ring(0.7, 1.8055), ring(0.3, 1.804), ring(0.02, 1.804)], cloth);
    const peak = (r: number, y: number, z: number): V3[] => Array.from({ length: 17 }, (_, i) => { const h = PI + mix(-1.15, 1.15, i / 16); return [sin(h) * 0.088 * r, y - 0.004 * cos(h * 2), 0.008 + cos(h) * 0.108 * r + z]; });
    clay.loft([peak(1, 1.726, 0), peak(1.12, 1.717, -0.022), peak(1.16, 1.706, -0.042), peak(1.14, 1.704, -0.041), peak(1, 1.72, 0)], { color: new THREE.Color(0x08080a), rough: 0.2, head: true }, false);
  }
  if (helmet || hood) {
    const shell: Field = helmet ? egg([0, 1.7, 0.005], [0.118, 0.142, 0.135]) : melt([egg([0, 1.7, 0.024], [0.112, 0.128, 0.13]), egg([0, 1.57, 0.045], [0.13, 0.075, 0.105])], 0.05);
    clay.sculpt((x, y, z) => { const d = shell(x, y, z); return max(d > 0.04 || helmet ? d : d - 0.006 * crease(y * 60 + 3 * noise(x * 9, y * 9, z * 9)), -d - 0.008, helmet ? 1.575 - y : -z - 0.06); }, [-0.16, 1.48, -0.16], [0.16, 1.86, 0.18], 0.0058 * coarse, () => (helmet ? { color: wool, rough: 0.35, head: true } : { color: tint(u.body, 0.7), cloth: 1, rough: 0.9, head: true }));
  }
  if (kit === "officer") {
    // The headset: a thin band over the crown and a pad on the right ear.
    const arc = Array.from({ length: 19 }, (_, i) => { const h = mix(-1.65, 1.65, i / 18), l = lay(head, [sin(h) * 0.2, 1.69 + cos(h) * 0.2, 0.004], [-sin(h), -cos(h), 0]); return { p: add(l.p, l.n, 0.002), n: l.n, w: 0.012 }; }), black: Stuff = { color: new THREE.Color(0x101114), rough: 0.4, head: true };
    clay.strap(arc, 0.004, black); clay.turned([0.078, 1.676, 0.004], [0.11, 1.678, 0.006], [[0, 0.02], [0.006, 0.025], [0.02, 0.023], [0.024, 0.014], [0.024, 0.001]], black, 18); clay.ball([0.103, 1.69, 0.012], 0.0022, { color: new THREE.Color(0x5ad0ff), glow: 1.4, head: true }, 6);
  }
  if (pose === "slate") clay.box([-0.06, 1.17, -0.27], [0.19, 0.012, 0.26], { color: new THREE.Color(0x14161a), rough: 0.35, metal: 0.4 }, 0.004, [0.5, 0.25, 0.1]);
  return { geometry: clay.geometry(), tris: clay.tris, height, ms: performance.now() - t0 };
}

// ---- the light

/** Everything the bridge's light depends on, one set for the people and the set round them. Places and directions are
 *  the bridge's own (the window is at -z); `turn` takes them out to the world the sky is in. */
export const lights = () => { const nothing: { value: THREE.CubeTexture | null } = { value: null }; return {
  uSky: nothing, uTurn: { value: new THREE.Matrix3() }, uEye: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 0, -1) }, uSunTint: { value: new THREE.Color(0, 0, 0) },
  /** Where the world below is, from the ship, and how big. */
  uWorld: { value: new THREE.Vector4(0, 0, 0, 0) }, uLand: { value: new THREE.Color() }, uAir: { value: new THREE.Color() },
  /** What is bursting outside, all of it as one light. */
  uFlashAt: { value: new THREE.Vector3(0, 0, -1) }, uFlash: { value: new THREE.Color(0, 0, 0) },
  uAlarm: { value: 0 }, uT: { value: 0 },
  /** Where the sill and the head of the window are in this shot. */
  uGap: { value: new THREE.Vector2(GLASS.sill, GLASS.head) },
}; };
export type Lights = ReturnType<typeof lights>;
/** The window: how far ahead its glass is, where its sill and head are, and how far out its posts stand. */
export const GLASS = { z: -3.3, sill: 0.66, head: 2.62, post: 3.75 };

const VERTEX = `
attribute vec3 tint; attribute vec4 mat, misc, rest, tang;
uniform mat4 uPlace; uniform vec4 uPose; uniform vec3 uEye; uniform float uBreath;
varying vec3 vP, vN, vTint, vT; varying vec4 vMat, vMisc, vRest;
void main(){
  vec3 p = position, n = normal, t = tang.xyz; float h = misc.z;
  p += n * uBreath * .0035 * exp(-pow((rest.y - 1.34) / .11, 2.)) * (1. - rest.w);
  if (h > 0.) {
    float a = uPose.x * h, b = uPose.y * h, r = uPose.z * h; vec3 o = vec3(0., rest.y > 0. ? position.y / rest.y * 1.57 : 1.57, .015);
    mat3 m = mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a)) * mat3(1., 0., 0., 0., cos(b), sin(b), 0., -sin(b), cos(b)) * mat3(cos(r), sin(r), 0., -sin(r), cos(r), 0., 0., 0., 1.);
    p = m * (p - o) + o; n = m * n; t = m * t;
  }
  // The weight goes from one leg to the other: hips across, shoulders less.
  p.x += uPose.w * smoothstep(.1, .95, rest.y) * (1. - .45 * smoothstep(1., 1.5, rest.y));
  vec4 q = uPlace * vec4(p, 1.);
  vN = mat3(uPlace) * n; vT = mat3(uPlace) * t;
  if (tang.w != 0.) q.xyz += normalize(cross(vT, uEye - q.xyz) + 1e-5) * tang.w;
  vP = q.xyz; vTint = tint; vMat = mat; vMisc = misc; vRest = rest;
  gl_Position = projectionMatrix * modelViewMatrix * q;
}`;
const FRAGMENT = `
uniform samplerCube uSky; uniform mat3 uTurn; uniform vec3 uEye, uSun, uSunTint, uLand, uAir, uFlashAt, uFlash; uniform vec4 uWorld; uniform vec2 uGap; uniform float uAlarm, uT, uShade, uFill; uniform vec3 uGlowAt, uGlow;
varying vec3 vP, vN, vTint, vT; varying vec4 vMat, vMisc, vRest;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
// How open the window is that way: nought behind the wall or a post, soft by \`s\`.
float open(vec3 p, vec3 d, float s){
  if (p.z < ${(GLASS.z + 0.02).toFixed(2)}) return 1.; if (d.z > -.01) return 0.;
  float t = (${GLASS.z.toFixed(2)} - p.z) / d.z, w = s * t + .015; vec2 q = p.xy + d.xy * t; float x = abs(q.x);
  return smoothstep(-w, w, q.y - uGap.x) * smoothstep(-w, w, uGap.y - q.y) * smoothstep(-w, w, abs(x - ${GLASS.post.toFixed(2)}) - .1) * smoothstep(6.4 + w, 6.4 - w, x);
}
// What is out there that way: the sky, and the lit side of the world below.
vec3 outside(vec3 d, float s){
  vec3 w = uTurn * d, c = min(textureLod(uSky, w, 2. + s * 9.).rgb, vec3(3.)) * 1.5 + vec3(.012, .02, .034);
  if (uWorld.w > 0.) { float b = dot(uWorld.xyz, d), h = (b * b - dot(uWorld.xyz, uWorld.xyz)) / (uWorld.w * uWorld.w) + 1., k = smoothstep(-s - .02, s + .02, h) * step(0., b); if (k > 0.) { vec3 n = normalize(d * (b - sqrt(max(h, 0.)) * uWorld.w) - uWorld.xyz); c = mix(c, mix(uLand, uAir, .45) * (.02 + .9 * smoothstep(-.15, .8, dot(n, uSun))), k); } }
  return c;
}
void main(){
  if (vMisc.x < 0.) { gl_FragColor = vec4(vTint * -vMisc.x, 1.); return; }
  vec3 V = normalize(uEye - vP), N = normalize(vN), base = vTint; if (vMat.z < .5 && dot(N, V) < 0. && !gl_FrontFacing) N = -N;
  float ao = vMisc.y, rough = vMisc.x, cloth = vMat.x, hair = vMat.z, px = length(fwidth(vRest.xyz));
  if (cloth > .3) {
    // Seams, sewn in: down the spine, the two that shape the back, the yoke and the armholes. Cloth dips to a stitched line.
    vec3 r = vRest.xyz; float ax = abs(r.x), torso = 1. - vRest.w, back = smoothstep(0., .04, r.z) * torso, line = .0016 + px * .6;
    float side = ax - (.066 + .055 * smoothstep(1.08, 1.4, r.y) + .035 * smoothstep(1.05, .85, r.y)), hole = ax - .176 - .02 * smoothstep(1.4, 1.5, r.y);
    float s = back * exp(-pow(r.x / line, 2.)); s = max(s, back * step(r.y, 1.4) * exp(-pow(side / line, 2.))); s = max(s, smoothstep(1.24, 1.28, r.y) * exp(-pow(hole / line, 2.)));
    float grad = back * exp(-pow(r.x / .007, 2.)) * r.x / .007; N = normalize(N + uPlaceX * grad * -.35 * cloth);
    float pucker = vn(vec3(r.x * 40., r.y * 260., r.z * 40.)) * exp(-pow(min(ax, abs(side)) / .012, 2.)) * back;
    // Felted wool: a twill close to, a mottle further off.
    float far = smoothstep(.0011, .0004, px); vec3 g = r * 900.; float twill = sin((r.x + r.y) * 2600.) * far, felt = vn(r * 380.) - .5, mot = vn(r * 34.) - .5;
    N = normalize(N + (vec3(vn(g), vn(g + 7.), vn(g + 13.)) - .5) * .34 * cloth * smoothstep(.003, .0008, px) + (vec3(vn(r * 70.), vn(r * 70. + 9.), vn(r * 70. + 17.)) - .5) * .16 * cloth);
    base *= 1. + .16 * felt + .18 * mot + .12 * twill - .25 * pucker; ao *= 1. - .6 * s;
  } else if (vMat.y > .5) { vec3 g = vRest.xyz * 700.; N = normalize(N + (vec3(vn(g), vn(g + 7.), vn(g + 13.)) - .5) * .22); base *= .9 + .25 * vn(vRest.xyz * 60.); }
  else if (vMat.w > .3 || hair < .5) base *= .82 + .36 * vn(vP * 23.) * vn(vP * vec3(3., 90., 90.));
  float nv = clamp(dot(N, V), 0., 1.), edge = 1. - nv; vec3 lit = vec3(0.), shine = vec3(0.), R = reflect(-V, N);
  // The window is the light: five places on it, each as bright as what is seen through it.
  for (int i = 0; i < 5; i++) {
    vec3 at = i == 0 ? vec3(-2., 1.7, 0.) : i == 1 ? vec3(0., 1.6, 0.) : i == 2 ? vec3(2., 1.7, 0.) : i == 3 ? vec3(-.8, 2.4, 0.) : vec3(.8, .85, 0.); at.z = ${GLASS.z.toFixed(2)};
    vec3 l = at - vP; float d = length(l); l /= d; float w = max((dot(N, l) + .18) / 1.18, 0.) * 2.4 / (d * d + 2.); if (vP.z < ${GLASS.z.toFixed(2)}) w = max(-N.z, 0.) * .3;
    lit += outside(l, .3) * w;
  }
  lit *= ao;
  float sun = max(dot(N, uSun) + .06, 0.) * open(vP + N * .02, uSun, .006); lit += uSunTint * sun * ao * .8;
  float fl = open(vP, uFlashAt, .04); lit += uFlash * (max(dot(N, uFlashAt) + .15, 0.) * ao) * fl;
  // Along an edge the light behind them comes round: polish throws it, and the nap of wool catches it.
  float f0 = mix(.04, .7, vMat.w), fres = f0 + (1. - f0) * pow(edge, 5.); vec3 past = open(vP, R, .08 + rough * .35) * outside(R, .05 + rough * .4), behind = open(vP, -V, .12) * outside(-V, .2);
  shine += past * fres * mix(vec3(1.), base * 1.3, vMat.w) * (1. - rough * .55) * (1. - cloth * .6);
  shine += past * cloth * (base * 1.2 + .09) * pow(edge, 2.3) * 2.2;
  shine += uSunTint * open(vP, uSun, .01) * pow(max(dot(normalize(uSun + V), N), 0.), mix(60., 8., rough)) * .25 * fres * 3.;
  shine += uFlash * fl * pow(edge, 3.) * max(dot(-V, uFlashAt), 0.) * (.1 + base * .6);
  if (hair > .01) {
    vec3 T = normalize(vT + 1e-4), l = normalize(vec3(0., 1.9, ${GLASS.z.toFixed(2)}) - vP); float st = length(vT) > .1 ? 1. : 0., tl = dot(T, l), tv = dot(T, V), k = max(sqrt(max(0., (1. - tl * tl) * (1. - tv * tv))) - tl * tv, 0.);
    shine = mix(shine, outside(l, .3) * (pow(k, 22.) * .5 + .02) * st * ao + behind * (base * 2.2 + .05) * pow(edge, 1.7) * (.35 + st * 1.5) + uFlash * fl * base * pow(edge, 2.) * 2., hair); lit *= mix(1., .5, hair);
  }
  if (vMisc.w > .5) shine += behind * vec3(.42, .17, .1) * .14 + (uFlash * fl + uSunTint * open(vP, uSun, .02)) * vec3(.4, .12, .07) * .1;
  if (vMat.y > .5) lit += vec3(.5, .16, .1) * lit * .35;
  // The deck is never quite dark: a cold line down the side of whoever stands in it, however black the sky.
  shine += vec3(.034, .05, .075) * pow(edge, 2.4) * min(1., cloth + hair + vMat.y) * (.12 + .88 * smoothstep(-.1, .8, N.x + N.y * .45)) * (.4 + .6 * ao);
  // The instruments ahead and below, the deck's own dim lamps, and the red one.
  vec3 g = uGlowAt - vP; float gd = dot(g, g); lit += uGlow * max(dot(N, normalize(g)) + .2, 0.) / (gd + .25) * ao;
  lit += (vec3(.014, .02, .032) * (.55 + .45 * N.y) + vec3(.03, .034, .04) * pow(max(dot(N, normalize(vec3(.8, .45, .35))), 0.), 1.5)) * ao * uFill;
  vec3 a = vec3(.6, 2.75, .9) - vP; float ad = length(a); lit += vec3(1., .055, .02) * uAlarm * max(dot(N, a / ad) + .1, 0.) / (ad * ad + 2.2) * ao;
  shine += vec3(1., .055, .02) * uAlarm * pow(edge, 3.) * .02;
  // Whoever is kept dark keeps the line of light round them.
  shine *= .3 + .7 * ao;
  gl_FragColor = vec4(base * lit * mix(1., .35, vMat.w) * uShade + shine * mix(1., uShade, .45), 1.);
}`.replaceAll("uPlaceX", "vec3(1., 0., 0.)");

/** The one shader the bridge is drawn with. `place` is where the thing stands and `shade` how much light it is allowed. */
export function material(shared: Lights, shade = 1, fill = 1) {
  const own = { uPlace: { value: new THREE.Matrix4() }, uPose: { value: new THREE.Vector4(0, 0, 0, 0) }, uBreath: { value: 0 }, uShade: { value: shade }, uFill: { value: fill }, uGlowAt: { value: new THREE.Vector3(0, 0.95, -0.9) }, uGlow: { value: new THREE.Color(0, 0, 0) } };
  return { own, material: new THREE.ShaderMaterial({ uniforms: { ...shared, ...own }, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }) };
}
