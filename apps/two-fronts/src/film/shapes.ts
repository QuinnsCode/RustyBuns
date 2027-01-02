// Shapes the film's armour and hulls are cut from: a slab with rounded corners and enough points on it to be bent,
// tubes, ribbed sleeves, bolts and buckles.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type P3 = readonly [number, number, number];
/** A slab `w` by `h` by `d`, corners rounded by `r`. `bend` moves each point of it, told where it is from -1 to 1 along each side. */
export function slab(w: number, h: number, d: number, r = 0.02, bend?: (p: THREE.Vector3, u: number, v: number, t: number) => void, n = 9) {
  const g = new THREE.BoxGeometry(2, 2, 2, n, n, n), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3(), i3 = new THREE.Vector3(), H = new THREE.Vector3(w / 2, h / 2, d / 2);
  r = Math.min(r, H.x * 0.98, H.y * 0.98, H.z * 0.98);
  // Points crowd to the edges, where the rounding is: the first and last rows are the corner's.
  const at = (u: number, half: number) => { const a = Math.abs(u), row = 1 - 2 / n, two = 1 - 4 / n, k = a > row + 1e-4 ? 1 : a > two + 1e-4 ? (half - r * 0.3) / half : a / Math.max(two, 1e-3) * ((half - r) / half); return Math.sign(u) * k * half; };
  const uvw: P3[] = [];
  for (let i = 0; i < p.count; i++) {
    v.set(at(p.getX(i), H.x), at(p.getY(i), H.y), at(p.getZ(i), H.z));
    i3.set(THREE.MathUtils.clamp(v.x, r - H.x, H.x - r), THREE.MathUtils.clamp(v.y, r - H.y, H.y - r), THREE.MathUtils.clamp(v.z, r - H.z, H.z - r));
    const off = v.clone().sub(i3), l = off.length();
    if (l > 1e-6) v.copy(i3).addScaledVector(off, r / l);
    uvw.push([v.x / H.x, v.y / H.y, v.z / H.z]);
    bend?.(v, v.x / H.x, v.y / H.y, v.z / H.z);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return smooth(g);
}
/** Welds a shape and works its normals out again. */
export function smooth(g: THREE.BufferGeometry) {
  g.deleteAttribute("uv"), g.deleteAttribute("normal");
  const m = mergeVertices(g, 1e-5);
  m.computeVertexNormals();
  return m;
}
export const tube = (pts: readonly P3[], r: number, seg = 24, round = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, round);
/** A hose with rings to it. */
export function hose(pts: readonly P3[], r: number, rings: number, round = 14) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, rings * 6, r, round), p = g.attributes.position as THREE.BufferAttribute, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= rings * 6; i++) { curve.getPointAt(i / (rings * 6), c); const k = 1 + 0.16 * Math.sign(Math.sin((i / 6) * Math.PI * 2)) * Math.abs(Math.sin((i / 6) * Math.PI * 2)) ** 0.5; for (let j = 0; j <= round; j++) { const n = i * (round + 1) + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c), p.setXYZ(n, v.x, v.y, v.z); } }
  g.computeVertexNormals();
  return g;
}
/** Turned on a lathe, from [radius, height] pairs. */
export const turned = (pts: readonly (readonly [number, number])[], seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/** A padded sleeve hanging down from its joint: folds of thick cloth, deeper towards the ends. */
export function sleeve(a: number, b: number, len: number, folds: number) {
  const pts: [number, number][] = [[1e-4, b * -0.3 - len], [b * 0.8, b * -0.2 - len]];
  for (let i = 0; i <= folds * 6; i++) { const k = i / (folds * 6); pts.push([(b + (a - b) * k) * (1 + 0.07 * Math.sin(k * folds * Math.PI * 2)), -len + k * len]); }
  pts.push([a * 0.8, a * 0.5], [1e-4, a * 0.7]);
  return turned(pts, 22);
}
/** Hex bolts, sat on a surface at each place, facing the way given. */
export function bolts(at: readonly P3[], way: P3, r = 0.011) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...way).normalize());
  return mergeGeometries(at.map((p) => new THREE.CylinderGeometry(r * 0.85, r, r * 0.9, 6).applyQuaternion(q).translate(...p)));
}
/** The same flat outline, extruded and bevelled. */
export function cut(pts: readonly (readonly [number, number])[], deep: number, bevel = 0.004) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -deep / 2);
}
export const BOLT = [[0.05, 0.12], [-0.06, 0.0], [-0.004, 0.0], [-0.05, -0.12], [0.06, 0.018], [0.006, 0.018]] as const;
