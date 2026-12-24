// Asteroids for the war stage: a few lumpy shapes, used many times over.
import * as THREE from "three";
import type { Vec } from "./fx.ts";
import { chance, type Rock } from "./staging.ts";

/** Smooth noise, 0 to 1. */
function lump(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (v: number) => v * v * (3 - 2 * v), u = e(x - i), v = e(y - j), w = e(z - k);
  const at = (a: number, b: number, c: number) => chance((i + a) * 0.731 + (j + b) * 1.377, (k + c) * 0.913), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
/** How far a rock's skin stands out along `d`, about 1: big lumps, smaller lumps, and round bites taken out of it. */
function skin(d: THREE.Vector3, seed: number): { r: number; bite: number } {
  let r = 1, bite = 0;
  for (let i = 0; i < 4; i++) {
    const f = 1.1 + i * 0.9, a = 0.15 / (1 + i * 1.4);
    r += a * Math.sin(d.x * f + chance(seed, i) * 6.3 + d.y * 1.3) * Math.cos(d.y * f * 1.1 + chance(seed, i + 9) * 6.3 - d.z) * Math.cos(d.z * f * 0.9 + chance(seed, i + 19) * 6.3) * 1.6;
  }
  for (let i = 0; i < 15; i++) {
    const u = chance(seed, i + 40) * 2 - 1, w = chance(seed, i + 60) * 6.283, s = Math.sqrt(1 - u * u), size = 0.12 + chance(seed, i + 80) ** 2 * 0.42;
    const k = Math.hypot(d.x - s * Math.cos(w), d.y - u, d.z - s * Math.sin(w)) / size;
    if (k < 1.25) { const dip = k < 1 ? -(1 - k * k) * size * 0.34 : Math.sin((1.25 - k) * 12.5) * size * 0.05; r += dip; bite = Math.max(bite, k < 1 ? 1 - k : 0); }
  }
  // Rough all over, down to small stones, so its edge is never a clean curve.
  for (const [f, a] of [[3.1, 0.09], [7.3, 0.04], [16, 0.018], [34, 0.008]] as const) r += (lump(d.x * f + seed * 9.1, d.y * f, d.z * f) - 0.5) * a * 2;
  return { r, bite };
}
/** A smashed rock's pieces at second `t`: thrown on ahead of the ship that did it, and out. `put` gets each. */
export const PIECES = 46;
export function piecesOf(r: Rock, t: number, put: (i: number, at: Vec, size: number, turn: number) => void) {
  const age = t - (r.gone ?? Infinity);
  for (let i = 0; i < PIECES; i++) {
    const u = chance(r.seed + i, 3) * 2 - 1, a = chance(r.seed + i, 5) * 6.283, s = Math.sqrt(1 - u * u), w: Vec = [s * Math.cos(a) * 0.7, u, s * Math.sin(a)], size = age < 0 ? 0 : r.r * (0.05 + chance(i, r.seed) ** 2.2 * 0.36), out = r.r * 0.5 * (0.3 + chance(i, 8)) + Math.max(0, age) * (9 + chance(i, 9) * 34) / (0.6 + size * 0.05);
    put(i, [r.at[0] + w[0] * out + Math.max(0, age) * (18 + chance(i, 7) * 26), r.at[1] + w[1] * out, r.at[2] + w[2] * out], size, i * 2.1 + age * (chance(i, 6) - 0.5) * 2.4);
  }
}

let made: THREE.BufferGeometry[] | null = null;
export function rockShapes(): readonly THREE.BufferGeometry[] {
  return (made ??= [0, 1, 2, 3, 4].map((seed) => {
    const g = new THREE.IcosahedronGeometry(1, 34), at = g.getAttribute("position"), v = new THREE.Vector3(), tint = new Float32Array(at.count * 3), normal = new Float32Array(at.count * 3), c = new THREE.Color();
    const long = [1, 0.62 + chance(seed, 1) * 0.3, 0.7 + chance(seed, 2) * 0.3] as const, a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3();
    const place = (d: THREE.Vector3, out: THREE.Vector3) => out.copy(d).multiplyScalar(skin(d, seed).r).multiply(up.set(...long));
    const d2 = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).normalize();
      // The way its skin faces, from two points a step away, so no seams show.
      a.set(v.y, v.z, -v.x).cross(v).normalize(); b.crossVectors(v, a);
      const { bite } = skin(v, seed); place(v, o);
      place(d2.copy(v).addScaledVector(a, 0.012).normalize(), p).sub(o); place(d2.copy(v).addScaledVector(b, 0.012).normalize(), q).sub(o);
      p.cross(q).normalize(); if (p.dot(v) < 0) p.negate();
      p.toArray(normal, i * 3); at.setXYZ(i, o.x, o.y, o.z);
      c.setHSL(0.06 + chance(seed, 5) * 0.03, 0.12, 0.2 + chance(seed, 6) * 0.06 - bite * 0.07).toArray(tint, i * 3);
    }
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3)); g.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    return g;
  }));
}
