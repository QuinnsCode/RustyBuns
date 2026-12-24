// What stands in the desert strip and nowhere else (#8289): its old cars, the pumps, the ribbed cactus, the drifts over
// the kerb, the mesas, and the roadside dinosaur where the road gives out. Drawn into the city's bags (city-view.ts).
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { shade, type Bag, type Bags } from "./city-view.ts";
import type { Plan, Thing } from "./cities.ts";

/** What a point of the strip is made of, for the shader that wears it (desert-look.ts). 0 is anything else. */
export const WEAR = { none: 0, asphalt: 1, plaster: 2, sand: 3, stone: 4, sign: 5, paint: 6, chrome: 7, rock: 8 } as const;
type V3 = readonly [number, number, number];
const TAU = Math.PI * 2, CHROME = 0xd4d8d8, RUBBER = 0x1b1a1a, SAND = 0xc89e72;
/** Draws with everything it adds made of `wear`. */
const of = (b: Bag, wear: number, draw: () => void) => { const was = b.wear; b.wear = wear; draw(); b.wear = was; };

// --- shapes -------------------------------------------------------------------------------------------------------------
/** A ring of a body, at `z`: half as wide as `w`, from `lo` up to `hi`. */
type Ring = readonly [z: number, w: number, lo: number, hi: number];
/** A pressed-steel body: an arch at every ring with a smooth skin from one to the next, closed at both ends. `sq`: 1 is round, less is squarer. */
function body(b: Bag, rings: readonly Ring[], color: number, sq = 0.45, vary = 0.02) {
  const n = 16, pos: number[] = [], idx: number[] = [], row = n + 1;
  for (const [z, w, lo, hi] of rings) for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI, c = Math.cos(a), s = Math.sin(a); pos.push(w * Math.sign(c) * Math.abs(c) ** sq, lo + (hi - lo) * Math.abs(s) ** sq, z); }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) { const p = i * row + k, q = p + row; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  for (const [i, front] of [[0, true], [rings.length - 1, false]] as const) { const [z, , lo] = rings[i]!, c = pos.length / 3; pos.push(0, lo, z); for (let k = 0; k <= n; k++) { const o = (i * row + k) * 3; pos.push(pos[o]!, pos[o + 1]!, pos[o + 2]!); } for (let k = 0; k < n; k++) idx.push(c, ...(front ? [c + k + 2, c + k + 1] : [c + k + 1, c + k + 2])); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
  b.add(g, color, vary);
}
const ball = (b: Bag, [x, y, z]: V3, [sx, sy, sz]: V3, color: number, vary = 0.02) => b.add(new THREE.SphereGeometry(1, 14, 10).scale(sx, sy, sz).translate(x, y, z), color, vary);
function quad(b: Bag, p: V3, q: V3, r: V3, s: V3) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...p, ...q, ...r, ...p, ...r, ...s]), 3)); g.computeVertexNormals(); b.add(g, 0xffffff, 0); }

// --- the cars -----------------------------------------------------------------------------------------------------------------
type Rect = readonly [z0: number, z1: number, w: number, y: number];
/** Glass all round between the belt line and the roof, a seat and a wheel inside it, and the roof on its posts. */
function cabin(g: Bags, lo: Rect, hi: Rect, roof: number, seat: number, split: boolean, benches: number) {
  const s = g.solid, at = ([z0, z1, w, y]: Rect, end: 0 | 1, k: number): V3 => [k * w, y, end ? z1 : z0], up = (end: 0 | 1, k: number): V3 => at(hi, end, k), dn = (end: 0 | 1, k: number): V3 => at(lo, end, k);
  for (const e of [0, 1] as const) quad(g.glass, dn(e, -1), dn(e, 1), up(e, 1), up(e, -1));
  for (const k of [-1, 1]) quad(g.glass, dn(0, k), dn(1, k), up(1, k), up(0, k));
  of(s, WEAR.chrome, () => {
    for (const e of [0, 1] as const) { for (const k of [-1, 1]) s.bar(dn(e, k), up(e, k), 0.026, CHROME, 6); s.bar(dn(e, -1), dn(e, 1), 0.02, CHROME, 5); }
    for (const k of [-1, 1]) { s.bar(dn(0, k), dn(1, k), 0.02, CHROME, 5); const u = 0.52, m = (r: Rect): V3 => [k * r[2], r[3], r[0] + (r[1] - r[0]) * u]; s.bar(m(lo), m(hi), 0.024, CHROME, 5); }
    if (split) s.bar([0, lo[3], lo[0]], [0, hi[3], hi[0]], 0.018, CHROME, 5);
  });
  of(s, WEAR.paint, () => body(s, [[hi[0] - 0.12, hi[2] * 0.86, hi[3] - 0.03, hi[3] + 0.02], [hi[0], hi[2] + 0.03, hi[3] - 0.04, hi[3] + 0.08], [(hi[0] + hi[1]) / 2, hi[2] + 0.05, hi[3] - 0.04, hi[3] + 0.13], [hi[1], hi[2] + 0.03, hi[3] - 0.04, hi[3] + 0.08], [hi[1] + 0.12, hi[2] * 0.86, hi[3] - 0.03, hi[3] + 0.02]], roof, 0.55));
  s.box(0, lo[3] + 0.04, lo[0] + 0.24, lo[2] * 1.7, 0.1, 0.26, shade(seat, 0.5));
  for (let i = 0; i < benches; i++) { const z = lo[0] + 0.95 + i * 0.78; s.box(0, lo[3] + 0.13, z, lo[2] * 1.62, 0.34, 0.15, seat); s.box(0, lo[3] + 0.3, z, lo[2] * 1.62, 0.04, 0.17, shade(seat, 1.5)); }
  s.add(new THREE.TorusGeometry(0.17, 0.014, 5, 16).rotateX(-0.5).translate(-0.34, lo[3] + 0.16, lo[0] + 0.5), 0xe8dcc0);
}
/** A wheel on side `k`: tyre, a white wall, a chrome cap. */
function wheel(s: Bag, k: number, x: number, z: number, r: number, white = true) {
  const disc = (at: number, rad: number, w: number, color: number) => s.add(new THREE.CylinderGeometry(rad, rad, w, 20).rotateZ(Math.PI / 2).translate(k * at, r, z), color, 0.03);
  disc(x - 0.09, r, 0.2, RUBBER); if (white) disc(x + 0.012, r * 0.76, 0.012, 0xd8ccb4); disc(x + 0.016, r * 0.55, 0.014, 0x4a2a26); of(s, WEAR.chrome, () => ball(s, [k * (x + 0.02), r, z], [0.05, r * 0.36, r * 0.36], CHROME));
}
function eye(g: Bags, x: number, y: number, z: number, r: number) { of(g.solid, WEAR.chrome, () => g.solid.add(new THREE.TorusGeometry(r, r * 0.2, 7, 18).translate(x, y, z), CHROME, 0)); ball(g.lamp, [x, y, z], [r * 0.92, r * 0.92, r * 0.45], 0xa8a184, 0); }
function bumper(s: Bag, z: number, w: number, y: number, bend: number) { of(s, WEAR.chrome, () => { s.bar([-w * 0.72, y, z], [w * 0.72, y, z], 0.065, CHROME, 9); for (const k of [-1, 1]) { s.bar([k * w * 0.72, y, z], [k * w, y, z + bend], 0.062, CHROME, 9); ball(s, [k * w, y, z + bend], [0.064, 0.064, 0.064], CHROME); ball(s, [k * w * 0.42, y + 0.02, z], [0.07, 0.13, 0.1], CHROME); } }); }

/** Long, low and finned: two colours with a chrome line between them. */
function finned(g: Bags, a: number, b: number) {
  const s = g.solid;
  of(s, WEAR.paint, () => {
    body(s, [[-2.74, 0.74, 0.44, 0.74], [-2.62, 0.88, 0.36, 0.86], [-2.1, 0.94, 0.3, 0.92], [-0.8, 0.96, 0.28, 0.95], [0.9, 0.97, 0.28, 0.95], [2.1, 0.95, 0.3, 0.93], [2.66, 0.87, 0.36, 0.86], [2.8, 0.74, 0.46, 0.76]], a, 0.36);
    for (const k of [-1, 1]) {
      const fin = new THREE.Shape([new THREE.Vector2(0.5, 0.84), new THREE.Vector2(2.94, 1.24), new THREE.Vector2(2.72, 0.74), new THREE.Vector2(1.4, 0.74)]);
      s.add(new THREE.ExtrudeGeometry(fin, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.035, bevelSegments: 2 }).rotateY(-Math.PI / 2).translate(k * 0.86 + 0.025, 0, 0), a, 0.02);
      s.box(k * 0.965, 0.5, 1.05, 0.02, 0.2, 2.6, b); s.add(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 20, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(k * 0.95, 0.36, -1.72), RUBBER); s.add(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 20, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(k * 0.95, 0.36, 1.66), RUBBER);
    }
  });
  for (const k of [-1, 1]) {
    of(s, WEAR.chrome, () => { s.box(k * 0.975, 0.66, 0.2, 0.025, 0.045, 4.5, CHROME, 0); s.bar([k * 0.86, 0.88, 0.5], [k * 0.86, 1.27, 2.92], 0.018, CHROME, 5); s.box(k * 0.985, 0.74, 0.1, 0.03, 0.03, 0.16, CHROME, 0); });
    for (const z of [-1.72, 1.66]) wheel(s, k, 0.96, z, 0.35);
    eye(g, k * 0.7, 0.68, -2.7, 0.11); eye(g, k * 0.45, 0.68, -2.74, 0.11);
    for (const x of [0.8, 0.92]) g.lamp.add(new THREE.ConeGeometry(0.05, 0.2, 10).rotateX(Math.PI / 2).translate(k * x, 0.95, 2.9), 0xc8281c, 0);
  }
  of(s, WEAR.chrome, () => { for (let i = 0; i < 3; i++) s.box(0, 0.47 + i * 0.065, -2.75, 1.35, 0.022, 0.05, CHROME, 0); for (let i = -7; i <= 7; i++) s.box(i * 0.09, 0.535, -2.74, 0.014, 0.17, 0.05, CHROME, 0); });
  bumper(s, -2.86, 0.92, 0.38, 0.24); bumper(s, 2.9, 0.92, 0.4, -0.24);
  cabin(g, [-0.92, 1.3, 0.84, 0.94], [-0.34, 0.92, 0.66, 1.4], b, 0xc8543e, false, 2);
}
/** Round in the back and the wings, a split windscreen: twenty years older than the rest of the street. */
function coupe(g: Bags, a: number) {
  const s = g.solid;
  of(s, WEAR.paint, () => {
    body(s, [[-2.3, 0.2, 0.5, 0.84], [-2.18, 0.36, 0.42, 0.98], [-1.5, 0.52, 0.38, 1.05], [-0.7, 0.76, 0.36, 1.06], [0.5, 0.82, 0.34, 1.06], [1.3, 0.74, 0.34, 1.02], [2, 0.52, 0.36, 0.84], [2.36, 0.24, 0.44, 0.6]], a, 0.6);
    for (const k of [-1, 1]) { ball(s, [k * 0.7, 0.46, -1.52], [0.27, 0.41, 0.8], a); ball(s, [k * 0.76, 0.46, 1.42], [0.25, 0.42, 0.78], a); s.box(k * 0.84, 0.33, 0, 0.26, 0.06, 1.7, shade(a, 0.5)); }
  });
  for (const k of [-1, 1]) { for (const z of [-1.55, 1.42]) wheel(s, k, 0.94, z, 0.36); eye(g, k * 0.68, 0.76, -2.14, 0.13); ball(g.lamp, [k * 0.72, 0.62, 2.12], [0.06, 0.09, 0.05], 0xc8281c, 0); of(s, WEAR.chrome, () => s.box(k * 0.83, 0.86, 0.1, 0.03, 0.03, 0.16, CHROME, 0)); }
  of(s, WEAR.chrome, () => { for (let i = -4; i <= 4; i++) s.bar([i * 0.05, 0.5, -2.36 + Math.abs(i) * 0.012], [i * 0.036, 0.88, -2.24 + Math.abs(i) * 0.012], 0.011, CHROME, 5); s.bar([0, 1.06, -2.1], [0, 1.09, -0.75], 0.016, CHROME, 5); ball(s, [0, 1.09, -2.05], [0.03, 0.05, 0.14], CHROME); });
  bumper(s, -2.5, 0.8, 0.4, 0.22); bumper(s, 2.52, 0.76, 0.4, -0.22);
  cabin(g, [-0.62, 1.42, 0.73, 1.03], [-0.24, 0.72, 0.55, 1.5], a, 0x8a5a3a, true, 1);
}
/** A farm pickup with whatever it was carrying still in it. `broken`: its bonnet up, a wheel off and a block under it. */
export function pickup(g: Bags, a: number, broken = false) {
  const s = g.solid, r = mulberry32(a);
  of(s, WEAR.paint, () => {
    if (broken) { body(s, [[-2.26, 0.4, 0.44, 0.74], [-1.4, 0.54, 0.4, 0.76], [-0.76, 0.72, 0.4, 0.78]], a, 0.5); s.add(new THREE.BoxGeometry(1, 0.05, 1.36).rotateX(1.02).translate(0, 1.6, -1.04), a); }
    else body(s, [[-2.32, 0.26, 0.5, 0.94], [-2.2, 0.4, 0.44, 1.06], [-1.3, 0.55, 0.4, 1.13], [-0.72, 0.74, 0.4, 1.14]], a, 0.5);
    body(s, [[-0.8, 0.74, 0.38, 1.12], [-0.7, 0.79, 0.36, 1.14], [0.5, 0.8, 0.36, 1.14], [0.58, 0.78, 0.36, 1.12]], a, 0.3);
    for (const k of [-1, 1]) { ball(s, [k * 0.72, 0.48, -1.6], [0.27, 0.42, 0.76], shade(a, 0.8)); ball(s, [k * 0.84, 0.48, 1.6], [0.2, 0.4, 0.62], shade(a, 0.8)); s.box(k * 0.88, 0.36, 0, 0.26, 0.05, 1.9, shade(a, 0.6)); s.box(k * 0.7, 0.86, 1.62, 0.05, 0.46, 2, a); s.box(k * 0.7, 1.1, 1.62, 0.09, 0.05, 2.02, a); }
    s.box(0, 0.86, 2.62, 1.42, 0.46, 0.05, a); s.box(0, 0.86, 0.64, 1.42, 0.46, 0.05, a);
  });
  for (let i = 0; i < 7; i++) s.box(-0.6 + i * 0.2, 0.66, 1.62, 0.18, 0.05, 1.95, 0x7a5a3a, 0.16);
  if (broken) { s.box(0, 0.86, -1.4, 0.44, 0.26, 0.74, 0x302c2a); s.cyl(0, 0.98, -1.4, 0.17, 0.17, 0.11, 0xb84a3a, 12); for (const k of [-1, 1]) for (let i = 0; i < 3; i++) s.bar([k * 0.2, 0.98, -1.62 + i * 0.2], [k * 0.36, 0.8, -1.62 + i * 0.2], 0.03, 0x6a5a50); s.box(0.86, 0.15, -1.6, 0.34, 0.3, 0.3, 0x7a5636); s.add(new THREE.TorusGeometry(0.26, 0.1, 7, 18).rotateX(Math.PI / 2).translate(1.45, 0.1, -1.3), RUBBER); }
  else { s.cyl(-0.3, 0.69, 1.15, 0.27, 0.27, 0.74, [0x3a6a7a, 0xa8482e][Math.floor(r() * 2)]!, 14); s.box(0.28, 0.86, 1.25, 0.5, 0.36, 0.5, 0xb08a58, 0.1, 0.2); s.add(new THREE.TorusGeometry(0.25, 0.1, 7, 18).rotateX(1.2).translate(0.1, 0.9, 2.1), RUBBER); }
  for (const k of [-1, 1]) { for (const z of [-1.6, 1.6]) if (!broken || k < 0 || z > 0) wheel(s, k, 0.95, z, 0.37, false); eye(g, k * 0.6, 0.88, -2.16, 0.13); ball(g.lamp, [k * 0.84, 0.72, 2.64], [0.05, 0.05, 0.03], 0xc8281c, 0); }
  of(s, WEAR.chrome, () => { for (let i = 0; i < 5; i++) s.box(0, 0.54 + i * 0.075, -2.33, 0.62 - i * 0.05, 0.026, 0.08, CHROME, 0); });
  bumper(s, -2.5, 0.88, 0.4, 0.14);
  cabin(g, [-0.66, 0.5, 0.75, 1.13], [-0.46, 0.42, 0.65, 1.62], shade(a, 0.9), 0x5a3a2a, true, 1);
}
const PAINT = [0x2f8f94, 0xc25a42, 0x8a9a62, 0xd8a24a, 0x5a7a9a, 0xb8483c] as const;
/** The strip's n-th car, facing -z. */
function car(g: Bags, n: number) { const a = PAINT[n % PAINT.length]!; if (n % 3 === 0) finned(g, a, 0xe8dcc4); else if (n % 3 === 1) pickup(g, a); else coupe(g, a); }

// --- what else stands about --------------------------------------------------------------------------------------------------------
/** A stem with ribs down it, rounded over at the top. */
function ribbed(b: Bag, x: number, y: number, z: number, r: number, h: number, color: number) {
  const g = new THREE.LatheGeometry([[0.86, 0], [1, 0.12], [1, 0.8], [0.9, 0.91], [0.62, 0.97], [0.01, 1]].map(([w, u]) => new THREE.Vector2(w! * r, u! * h)), 26), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.12 * Math.cos(a * 13); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
  g.computeVertexNormals(); b.add(g.translate(x, y, z), color, 0.05);
}
/** The strip's own things. False for one it draws as every other city does. `i` is its place in the plan, `r` its dice. */
export function desertThing(g: Bags, t: Thing, i: number, r: () => number): boolean {
  const s = g.solid;
  switch (t.kind) {
    case "cart": car(g, i); return true;
    case "cactus": {
      const c = shade(0x5c7a4a, 0.85 + r() * 0.3), tall = 2.6 + r() * 1.7; ribbed(s, 0, -0.2, 0, 0.29, tall, c);
      for (const k of r() < 0.75 ? [-1, 1] : [1]) { const y = 0.9 + r() * 0.9, out = 0.62 + r() * 0.2; s.add(new THREE.TorusGeometry(out * 0.55, 0.155, 9, 9, Math.PI / 2).rotateZ(-Math.PI / 2).scale(k, 1, 1).translate(k * out * 0.45, y + out * 0.55, 0), c, 0.04); ribbed(s, k * out, y + out * 0.5, 0, 0.17, 0.7 + r() * 0.8, c); }
      for (let j = 0; j < 4; j++) s.lump(Math.cos(j * 1.6) * 0.1, tall - 0.2, Math.sin(j * 1.6) * 0.1, 0.055, 0xf0c8c0);
      // and what grows at its foot
      for (let j = 0; j < 9; j++) { const a = (j / 9) * TAU; s.add(new THREE.ConeGeometry(0.045, 0.6, 4).rotateZ(-0.75).translate(0.26, 0.2, 0).rotateY(a).translate(0.75, 0, 0.5), 0x8a9a72, 0.14); }
      return true;
    }
    case "pump": {
      const c = i % 2 ? 0xc8432e : 0xe0d4b8;
      of(s, WEAR.stone, () => s.box(0, 0.08, 0, 0.9, 0.18, 1.1, 0xa89c88)); of(s, WEAR.paint, () => { s.add(new THREE.CylinderGeometry(0.27, 0.31, 1.45, 16).scale(1, 1, 0.8).translate(0, 0.88, 0), c); s.add(new THREE.CylinderGeometry(0.16, 0.27, 0.16, 16).scale(1, 1, 0.8).translate(0, 1.68, 0), c); });
      of(s, WEAR.chrome, () => { for (const y of [0.2, 0.86, 1.6]) s.add(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16).scale(1, 1, 0.82).translate(0, y, 0), CHROME); });
      for (const k of [-1, 1]) { s.box(k * 0.275, 1.27, 0, 0.03, 0.42, 0.28, 0xf0e8d4); s.box(k * 0.292, 1.33, 0, 0.012, 0.2, 0.018, 0xa82a20, 0, 0); }
      for (let j = 0; j < 7; j++) { const u = j / 7, w = (j + 1) / 7, y = (q: number) => 1.15 - Math.sin(q * Math.PI) * 0.75; s.bar([0.12, y(u), 0.24 + Math.sin(u * 3.1) * 0.2], [0.12 + 0.12 * w, y(w), 0.24 + Math.sin(w * 3.1) * 0.2], 0.022, RUBBER); }
      ball(g.lamp, [0, 1.98, 0], [0.2, 0.22, 0.12], 0xffe8c0, 0); return true;
    }
    case "barrier": {
      for (const x of [-1, 1]) for (const k of [-1, 1]) s.bar([x, 0, k * 0.34], [x, 1.05, 0], 0.045, 0x8a7a64);
      for (const [y, tilt] of [[0.92, 0.03], [0.55, i % 2 ? -0.13 : 0.02]] as const) for (let j = 0; j < 8; j++) s.add(new THREE.BoxGeometry(0.34, 0.22, 0.05).translate(-1.19 + j * 0.34, 0, 0).rotateZ(tilt).translate(0, y, 0), j % 2 ? 0xe0d4c0 : 0xb8402c, 0.08);
      ball(g.lamp, [-1, 1.2, 0], [0.1, 0.12, 0.07], 0xff9a2a, 0); return true;
    }
    case "dino": dinosaur(g); return true;
    default: return false;
  }
}
/** A concrete dinosaur, as tall as the big sign's legs, put up to make people stop: painted once, lit up like a motel. */
function dinosaur(g: Bags) {
  const s = g.solid, SKIN = 0x4f9a86, BELLY = 0xd8c08a;
  // nose to tail: height, how far along, how thick
  const line: V3[] = [[10.55, -6.9, 0.16], [10.75, -6.4, 0.42], [10.9, -5.8, 0.5], [10.3, -5.25, 0.42], [8.4, -4.7, 0.46], [6.3, -3.9, 0.62], [4.6, -2.7, 1.02], [3.75, -1.2, 1.55], [3.6, 0.6, 1.72], [3.2, 2.4, 1.36], [2.4, 4.2, 0.8], [1.5, 6.2, 0.42], [0.95, 8.2, 0.2], [0.9, 9.6, 0.05]];
  const path = new THREE.CatmullRomCurve3(line.map(([y, z]) => new THREE.Vector3(0, y, z)), false, "centripetal"), n = 64, seg = 16, pos: number[] = [], idx: number[] = [], low: number[] = [], top: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = path.getPoint(u), t = path.getTangent(u), f = u * (line.length - 1), a = line[Math.floor(f)]!, b = line[Math.min(line.length - 1, Math.floor(f) + 1)]!, w = f - Math.floor(f), k = w * w * (3 - 2 * w), r = a[2] + (b[2] - a[2]) * k, nx = -t.z, nz = t.y; // the way that is up out of its back
    const uy = nx < 0 ? -nx : nx, uz = nx < 0 ? -nz : nz;
    for (let j = 0; j < seg; j++) { const q = (j / seg) * TAU, c = Math.cos(q), d = Math.sin(q); pos.push(c * r * 0.88, p.y + uy * d * r, p.z + uz * d * r); }
    top.push([0, p.y + uy * (r + 0.07), p.z + uz * (r + 0.07)]);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg; (j >= seg / 2 + 1 && j < seg - 2 ? low : idx).push(a, c, b, b, c, d); }
  const skin = (list: number[], color: number) => { const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); q.setIndex([...idx, ...low]); q.computeVertexNormals(); q.setIndex(list); s.add(q, color, 0.02); };
  of(s, WEAR.plaster, () => {
    skin(idx, SKIN); skin(low, BELLY);
    for (const x of [-1, 1]) for (const [z, r] of [[-1.5, 0.52], [2, 0.6]] as const) { s.add(new THREE.CylinderGeometry(r * 1.15, r * 0.82, 3.1, 14).translate(x * 0.98, 1.5, z), SKIN, 0.02); s.add(new THREE.CylinderGeometry(r * 0.86, r * 1.06, 0.5, 14).translate(x * 0.98, 0.25, z), SKIN, 0.02); for (let j = -1; j <= 1; j++) ball(s, [x * 0.98 + j * 0.24, 0.12, z - r * 0.98], [0.11, 0.12, 0.1], BELLY); }
  });
  of(s, WEAR.stone, () => { s.add(new THREE.CylinderGeometry(4.4, 4.6, 0.16, 28).scale(0.62, 1, 1).translate(0, 0.02, 0.2), 0xb8a890, 0); for (let j = 0; j < 26; j++) { const a = (j / 26) * TAU; s.lump(Math.cos(a) * 2.95, 0.1, 0.2 + Math.sin(a) * 4.8, 0.24, 0xe8dcc8, 0.75); } });
  // a grin, an eye each side, and tubes along its back
  for (const k of [-1, 1]) { ball(s, [k * 0.38, 11.02, -6.02], [0.1, 0.14, 0.14], 0xf4ecd8); ball(s, [k * 0.455, 11.03, -6.08], [0.04, 0.08, 0.08], 0x1c1a18); s.bar([k * 0.36, 10.5, -6.15], [k * 0.16, 10.44, -6.86], 0.03, 0x5a2a24); }
  for (let i = 3; i < n - 2; i++) for (const k of [-1, 1]) { const a = top[i]!, b = top[i + 1]!; g.lamp.bar([k * 0.07, a[1], a[2]], [k * 0.07, b[1], b[2]], 0.04, k > 0 ? 0xff4a8a : 0x3ae0e0, 5); }
  for (let j = 0; j < 14; j++) { const a = (j / 14) * TAU; g.lamp.lump(Math.cos(a) * 2.75, 0.32, 0.2 + Math.sin(a) * 4.45, 0.09, [0xffc040, 0xff6a5a, 0x7ae0d0][j % 3]!, 1, 1, 0); }
}

// --- the ground and the edge of it ----------------------------------------------------------------------------------------------------
/** One mesa: a slope of rubble, then cliffs in beds of red and tan, fluted all round. */
function mesa(b: Bag, x: number, z: number, h: number, w: number, r: () => number) {
  const K = 30, rough = Array.from({ length: K }, () => r()), side = Array.from({ length: K }, (_, k) => 0.8 + 0.2 * Math.sin(k * 0.42 + x) + 0.1 * Math.sin(k * 1.05 + z) + rough[k]! * 0.11);
  const beds: [u: number, out: number, color: number][] = [[-0.05, 1.75, 0xb8734a], [0.2, 1.38, 0xb06844], [0.4, 1.09, 0xa85a3a], [0.41, 1.02, 0xc07850], [0.6, 0.98, 0xa04e34], [0.62, 0.93, 0xcc8a5e], [0.8, 0.91, 0xb05c3c], [0.82, 0.87, 0xa24c34], [1, 0.84, 0xd09a6c]];
  const at = (j: number, k: number): V3 => { const [u, out] = beds[j]!, i = k % K, a = (i / K) * TAU, q = w * out * (u > 0.39 ? side[i]! * (1 + 0.05 * (rough[(i * 7 + j) % K]! - 0.5)) : 0.5 + side[i]! * 0.5); return [x + Math.cos(a) * q, h * u * (u > 0.9 ? 0.96 + 0.05 * rough[i]! : 1), z + Math.sin(a) * q]; };
  for (let j = 0; j < beds.length - 1; j++) { const pos: number[] = []; for (let k = 0; k < K; k++) { const a = at(j, k), c = at(j, k + 1), d = at(j + 1, k), e = at(j + 1, k + 1); pos.push(...a, ...d, ...c, ...c, ...d, ...e); if (j === beds.length - 2) pos.push(...d, x, h, z, ...e); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.computeVertexNormals(); b.add(g, beds[j]![2], 0.02); }
}
/** What the wind has done to the street, the road's last yards, and the mesas over the roofs and in the gap at the end of it. */
export function desertEdge(g: Bags, p: Plan) {
  const s = g.solid, low = g.small, r = mulberry32(6289), drift = (x: number, z: number, w: number, tall: number, along: number) => low.add(new THREE.SphereGeometry(1, 14, 5, 0, TAU, 0, Math.PI / 2).scale(w, tall, w * along).rotateY((r() - 0.5) * 0.5).translate(x, -0.015, z), SAND, 0.05);
  of(low, WEAR.sand, () => {
    for (const k of [-1, 1]) for (let z = -90; z < 0; z += 1.5 + r() * 2.8) drift(k * (6.75 + r() * 0.75), z, 0.5 + r() * 0.95, 0.09 + r() * 0.1, 1.5 + r() * 1.5);
    for (const b of p.buildings) for (const side of [-1, 1]) if (b.face === "e" || b.face === "w") { const out = b.face === "e" ? 1 : -1; drift(b.x + out * b.d / 2, b.z + side * (b.w / 2 - 0.4), 0.9 + r() * 0.7, 0.3 + r() * 0.25, 1.2); drift(b.x + (r() - 0.5) * b.d, b.z + side * b.w / 2, 1.2 + r(), 0.4 + r() * 0.3, 0.6); }
    for (let i = 0; i < 16; i++) drift((r() - 0.5) * 24, -96 - r() * 20, 1 + r() * 1.8, 0.05 + r() * 0.08, 0.6 + r());
    // dunes past the walls, where nobody walks
    for (let i = 0; i < 46; i++) { const a = r() * TAU, q = 62 + r() * 80; drift(Math.cos(a) * q, -50 + Math.sin(a) * q * 1.25, 7 + r() * 12, 0.7 + r() * 1.7, 0.5 + r() * 0.5); }
  });
  of(s, WEAR.asphalt, () => {
    // the road breaks up, and what is left of it goes on without the town
    for (let i = 0; i < 34; i++) { const u = r(); s.box((r() - 0.5) * 12, 0.012 - r() * 0.01, -92.6 - u * u * 17, 0.7 + r() * 1.7, 0.03, 0.6 + r() * 1.3, 0x55524f, 0.1, (r() - 0.5) * 0.7); }
    for (let i = 0; i < 26; i++) s.box((r() - 0.5) * 3.5, -0.03, -121 - i * 3.6, 2 + r() * 4, 0.03, 1.5 + r() * 2.4, 0x5c5854, 0.1, (r() - 0.5) * 0.3);
  });
  of(s, WEAR.rock, () => {
    for (const [x, z, h, w] of [[-62, -262, 62, 32], [58, -318, 84, 44], [-6, -372, 70, 9], [-20, -385, 58, 7], [-176, -96, 74, 40], [186, -72, 82, 46], [-205, -196, 60, 44], [168, -204, 66, 30], [-190, 40, 66, 42], [180, 70, 58, 36], [20, 190, 60, 50], [-90, 170, 48, 30]] as const) mesa(s, x, z, h, w, r);
  });
}
