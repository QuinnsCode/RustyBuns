// What the model scripts here share on top of @rustybuns/models: a list of polygons each painted with a material slot,
// Perlin noise for the wobble in rock and ridges, and the step from polygons to a part with creased normals (smooth across
// gentle bends, sharp at hard ones, like Blender's auto smooth). Everything is in the game's frame: y up, nose toward +z.
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { part, type Palette, type Piece } from "@rustybuns/models";

export type V3 = [number, number, number];
/** A face: its corners in order (counter-clockwise seen from outside) and the slot it is painted with. */
export type Poly = { pts: V3[]; slot: string };

/** A face's centre (the mean of its corners) and its unit normal (Newell's method, so a bent quad still gets one). */
export function faceOf(pts: V3[]): { c: THREE.Vector3; n: THREE.Vector3 } {
  const c = new THREE.Vector3(), n = new THREE.Vector3();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    c.x += p[0]; c.y += p[1]; c.z += p[2];
    n.x += (p[1] - q[1]) * (p[2] + q[2]);
    n.y += (p[2] - q[2]) * (p[0] + q[0]);
    n.z += (p[0] - q[0]) * (p[1] + q[1]);
  });
  return { c: c.divideScalar(pts.length), n: n.normalize() };
}

/** Paint every face by what `pick` says of its centre and normal. */
export function paint(polys: Poly[], pick: (c: THREE.Vector3, n: THREE.Vector3) => string) {
  for (const p of polys) { const { c, n } = faceOf(p.pts); p.slot = pick(c, n); }
  return polys;
}

/** Signed volume of closed faces: positive when they face out. */
function volume(polys: Poly[]) {
  let v = 0;
  for (const { pts } of polys) for (let i = 1; i + 1 < pts.length; i++) {
    const [a, b, c] = [pts[0]!, pts[i]!, pts[i + 1]!];
    v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return v;
}

/** Turn a closed solid's faces outward, whichever way they were wound. */
export function outward(polys: Poly[]) {
  if (volume(polys) < 0) for (const p of polys) p.pts.reverse();
  return polys;
}

/** Faces between two rows of points, row a to row b, wound so a row running +x with b further along +z faces up. */
export function strip(a: V3[], b: V3[], slot: string, closed = false): Poly[] {
  const out: Poly[] = [];
  for (let i = 0; i < (closed ? a.length : a.length - 1); i++) {
    const k = (i + 1) % a.length;
    out.push({ pts: [a[i]!, b[i]!, b[k]!, a[k]!], slot });
  }
  return out;
}

/** A heightfield `height(x, z)` sampled on the grid xs by zs, facing up. Cells whose four corners are all at or below
 * `floor` (flat ground past the foot) are left out, and one flat quad a little under them stands in for them all, so
 * the triangles go where the shape is and the model keeps its whole footprint. */
export function field(height: (x: number, z: number) => number, xs: number[], zs: number[], slot: string, floor = -Infinity): Poly[] {
  const grid = zs.map((z) => xs.map((x): V3 => [x, height(x, z), z]));
  const [x0, x1, z0, z1, y] = [xs[0]!, xs.at(-1)!, zs[0]!, zs.at(-1)!, floor - 0.002];
  const out: Poly[] = Number.isFinite(floor) ? [{ pts: [[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], slot }] : [];
  for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    const pts = [grid[j]![i]!, grid[j + 1]![i]!, grid[j + 1]![i + 1]!, grid[j]![i + 1]!];
    if (pts.every((p) => p[1] <= floor)) continue;
    out.push({ pts, slot });
  }
  return out;
}

/** n + 1 evenly spaced steps from a to b. */
export const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** Triangles a list of faces makes. */
export const triangleCount = (polys: Poly[]) => polys.reduce((n, p) => n + p.pts.length - 2, 0);

/** Every corner moved by `f`. Corners shared by faces are shared arrays, so each moves once if `f` returns a new one. */
export function transform(polys: Poly[], f: (p: V3) => V3) {
  const seen = new Map<V3, V3>();
  for (const poly of polys) poly.pts = poly.pts.map((p) => seen.get(p) ?? (seen.set(p, f(p)), seen.get(p)!));
  return polys;
}

/** Faces to one object called `name`, a mesh per slot, normals smooth across bends gentler than `smooth` degrees. */
export function toPart(name: string, polys: Poly[], palette: Palette, smooth: number): THREE.Group {
  const pos: number[] = [], slots: string[] = [];
  for (const { pts, slot } of polys) for (let i = 1; i + 1 < pts.length; i++) {
    pos.push(...pts[0]!, ...pts[i]!, ...pts[i + 1]!);
    slots.push(slot);
  }
  const all = toCreasedNormals(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)), (smooth * Math.PI) / 180);
  const P = all.attributes.position!.array, N = all.attributes.normal!.array;
  const pieces: Piece[] = [...new Set(slots)].map((slot) => {
    const p: number[] = [], n: number[] = [];
    slots.forEach((s, t) => { if (s === slot) for (let k = t * 9; k < t * 9 + 9; k++) { p.push(P[k]!); n.push(N[k]!); } });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
    return { geo, slot };
  });
  return part(name, pieces, palette);
}

/** Pieces made with @rustybuns/models' shapes, as faces, so they join the rest and get the same creased normals. */
export function fromPiece({ geo, slot }: Piece): Poly[] {
  const p = geo.attributes.position!.array, out: Poly[] = [];
  for (let k = 0; k < p.length; k += 9) out.push({ pts: [[p[k]!, p[k + 1]!, p[k + 2]!], [p[k + 3]!, p[k + 4]!, p[k + 5]!], [p[k + 6]!, p[k + 7]!, p[k + 8]!]], slot });
  return out;
}

/** A palette of plain matt colours from hex codes. */
export const matt = (hexes: Record<string, string>, rough = 0.95): Palette => Object.fromEntries(Object.entries(hexes).map(([k, hex]) => [k, [hex, rough, 0]]));

/** A seeded stream of numbers in 0..1, so the same file comes out every run. */
export function stream(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

/** Gradient (Perlin) noise in 3D, about -1..1, the same for the same seed. */
export function perlin(seed = 1) {
  const rand = stream(seed), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j]!, p[i]!]; }
  const perm = [...p, ...p];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (t: number, a: number, b: number) => a + t * (b - a);
  const grad = (h: number, x: number, y: number, z: number) => {
    const g = h & 15, u = g < 8 ? x : y, v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return ((g & 1) ? -u : u) + ((g & 2) ? -v : v);
  };
  return (x: number, y: number, z: number) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X]! + Y, AA = perm[A]! + Z, AB = perm[A + 1]! + Z, B = perm[X + 1]! + Y, BA = perm[B]! + Z, BB = perm[B + 1]! + Z;
    return lerp(w,
      lerp(v, lerp(u, grad(perm[AA]!, x, y, z), grad(perm[BA]!, x - 1, y, z)), lerp(u, grad(perm[AB]!, x, y - 1, z), grad(perm[BB]!, x - 1, y - 1, z))),
      lerp(v, lerp(u, grad(perm[AA + 1]!, x, y, z - 1), grad(perm[BA + 1]!, x - 1, y, z - 1)), lerp(u, grad(perm[AB + 1]!, x, y - 1, z - 1), grad(perm[BB + 1]!, x - 1, y - 1, z - 1))));
  };
}

export const smoothstep = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
