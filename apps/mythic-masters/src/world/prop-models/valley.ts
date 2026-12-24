// Region 9, the Valley of Mexico: the round pyramid of Cuicuilco under its lava, a stone warrior of Tula, a painted
// trajinera on a reach of canal, a fir hung with monarchs, and the axolotl. Each at the size the real one is.
import * as THREE from "three";
import { clamp01 } from "@rustybuns/util";
import { CANAL_WATER } from "../canal.ts";
import { P } from "./paint.ts";
import type { Kit, V3 } from "./kit.ts";

const TAU = Math.PI * 2;
/** Slow lumps round a circle, -1 to 1. */
const wave = (a: number, s: number) => Math.sin(a * 3 + s) * 0.5 + Math.sin(a * 7 + s * 2.3) * 0.3 + Math.sin(a * 13 + s * 4.1) * 0.2;
/** Triangles in one go: `at(u, v)` for a grid of `nu` by `nv`, wound to face the way `at` turns. */
function net(k: Kit, nu: number, nv: number, at: (u: number, v: number) => V3, paint: number | ((x: number, y: number, z: number) => number)) {
  const pos: number[] = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = at(i / nu, j / nv), b = at((i + 1) / nu, j / nv), c = at((i + 1) / nu, (j + 1) / nv), d = at(i / nu, (j + 1) / nv);
    if (Math.max(a[1], b[1], c[1], d[1]) > -3) pos.push(...a, ...b, ...c, ...a, ...c, ...d); // nothing that is all under the ground
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  k.add(g, paint, 0.02);
}

// --- Cuicuilco ------------------------------------------------------------------------------------------------------------
/** The four rings: how far out each one's foot and lip are, and how high its lip is. */
const RINGS = [[55, 50, 5.4], [44, 39.5, 10.6], [33, 29, 15.4], [22, 18.5, 19.6]] as const;
/** How far up the lava stands at `a` round it (0 the front, where the ramp is): over the second ring behind, over the first at the sides, none where the front was dug out. */
const lavaUp = (a: number) => { const back = (1 - Math.cos(a)) / 2; return back < 0.07 ? 0 : Math.max(0, back ** 0.75 * 12.5 + wave(a, 1.7) * 1.4 - 1.6); };

/** The round pyramid of Cuicuilco, 110 m across: four rings of field stone, a ramp up the front, and Xitle's lava over its back. */
export function cuicuilco(k: Kit) {
  const n = [112, 60, 34][k.d]!, stone = [0x8d8474, 0x9b917e, 0x7e7768, 0xa59a84], moss = 0x75804a;
  const shade = (x: number, y: number, z: number) => { const v = Math.sin(Math.round(x * 0.9) * 12.9 + Math.round(y * 1.6) * 78.2 + Math.round(z * 0.9) * 37.7) * 437.5; return stone[Math.floor((v - Math.floor(v)) * 4)]!; };
  const ring = (r: number, y: number, s: number) => (u: number): V3 => { const a = u * TAU, R = r * (1 + wave(a, s) * 0.012); return [Math.sin(a) * R, y + wave(a, s + 2) * 0.16, Math.cos(a) * R]; };
  let inner = 0;
  RINGS.forEach(([foot, lip, top], i) => {
    const y0 = i ? RINGS[i - 1]![2] : -4.5, f = i ? foot : foot + 3.5, next = RINGS[i + 1]?.[0] ?? 0, a = ring(f, y0, i), b = ring(lip, top, i + 3), c = ring(next, top + (next ? 0.1 : 0.7), i + 1);
    const rows = [3, 2, 1][k.d]!;
    net(k, n, rows, (u, v) => { const p = a(u), q = b(u), belly = Math.sin(v * Math.PI) * 0.35; return [p[0] + (q[0] - p[0]) * (v - belly * 0.1), p[1] + (q[1] - p[1]) * v, p[2] + (q[2] - p[2]) * (v - belly * 0.1)]; }, shade);
    net(k, n, next ? 1 : [3, 2, 1][k.d]!, (u, v) => { const p = b(u), q = c(u); return [p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v, p[2] + (q[2] - p[2]) * v]; }, (x, _y, z) => (wave(x * 0.13 + z * 0.09, i) > -0.15 ? moss : 0x9a8d68));
    // Boulders along the lip and down the face: what makes it stone, not a cake.
    k.mid(() => {
      const m = Math.round((lip * TAU) / (k.d === 0 ? 2.5 : 7));
      for (let j = 0; j < m; j++) { const w = (j + k.roll(0.1, 0.9)) / m, q = b(w), up = lavaUp(w * TAU); if (top < up) continue; k.rock(k.roll(0.55, 1), q[0], q[1] - 0.15, q[2], stone[j % 4]!, { cut: 0, sy: 0.62 }); }
    });
    k.fine(() => {
      const m = Math.round(foot * 2.6);
      for (let j = 0; j < m; j++) { const w = k.roll(), v = k.roll(0.08, 0.9), p = a(w), q = b(w); const y = p[1] + (q[1] - p[1]) * v; if (y < lavaUp(w * TAU) || y < -0.4) continue; k.rock(k.roll(0.45, 0.95), p[0] + (q[0] - p[0]) * v, y, p[2] + (q[2] - p[2]) * v, stone[j % 4]!, { cut: 0, sy: 0.7 }); }
    });
    inner = lip;
  });
  // The ramp up the front, stones either side, and the altar on top under a palm roof.
  const steps = [44, 18, 5][k.d]!, z0 = 63, z1 = inner - 2, top = RINGS[3]![2] + 0.3;
  for (let i = 0; i < steps; i++) { const u = (i + 0.5) / steps, z = z0 + (z1 - z0) * u, y = top * u + 0.1; k.box(9 - u * 2.4, 3.4, (z0 - z1) / steps + 0.1, 0, y - 1.55, z, i % 2 ? 0xa89c84 : 0x9b8f79, { b: 0.08 }); }
  k.mid(() => { const m = k.d === 0 ? 34 : 14; for (let i = 0; i < m; i++) for (const s of [1, -1]) { const u = (i + 0.5) / m; k.rock(k.roll(0.7, 1.05), s * (4.8 - u * 1.2), top * u + 0.45, z0 + (z1 - z0) * u, stone[(i + (s > 0 ? 1 : 0)) % 4]!, { cut: 0, sy: 0.7 }); } });
  k.lathe([[4.6, 0], [4.4, 0.9], [3.6, 0.95], [3.5, 1.5], [0, 1.6]], 0, RINGS[3]![2] + 0.5, 0, 0xa8553c, { seg: 26 });
  // Xitle's lava: black rope and broken crust, up over the back and round both sides.
  const nu = [120, 64, 34][k.d]!, nv = [11, 6, 4][k.d]!;
  const lava = (u: number, v: number): V3 => {
    const a = u * TAU, h = lavaUp(a), r = 76 + wave(a, 0.6) * 5 - v * (76 - 24 - (1 - Math.min(1, h / 9)) * 27), fold = k.d < 2 ? Math.sin(r * 1.5 + wave(a, 5) * 7) * 0.32 + Math.sin(a * 41 + r * 0.7) * 0.22 : 0;
    const crown = Math.min(1, v * 3.4) ** 0.7, y = h < 0.4 ? -4 : -4 * (1 - crown) + (h + 0.5) * crown + fold * crown;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  net(k, nu, nv, lava, (x, y, z) => { const v = Math.sin(Math.round(x * 0.7) * 12.9 + Math.round(z * 0.7) * 78.2 + Math.round(y)) * 437.5, f = v - Math.floor(v); return f > 0.86 ? 0x6b6f4a : f > 0.5 ? 0x46424a : 0x37343b; });
  k.mid(() => { const m = k.d === 0 ? 170 : 40; for (let i = 0; i < m; i++) { const u = k.roll(0.12, 0.88), v = k.roll(0.1, 0.8), p = lava(u, v); if (p[1] > 0) k.rock(k.roll(0.6, 1.9), p[0], p[1] + 0.1, p[2], i % 3 ? 0x3b383f : 0x4c484f, { cut: 0, sy: 0.6, sx: 1.2 }); } });
}

// --- Tula -----------------------------------------------------------------------------------------------------------------
/** One of Tula's warriors, 4.6 m in four drums of basalt: feathers, ear flares, the butterfly on the chest, a dart thrower at the side. */
export function toltecWarrior(k: Kit) {
  const s = 0x8f897d, hi = 0xa39c8d, lo = 0x716b61, red = 0x96604c, ochre = 0xa88e5c;
  k.top = [0xa9a68a, 0.25];
  k.apron(1.5, 0xa08c66, 0.06);
  k.box(1.7, 0.34, 1.45, 0, 0.05, 0, lo, { b: 0.05 });
  // Sandalled feet, the legs one block with a groove between, and bands at ankle and knee.
  for (const x of [-0.29, 0.29]) {
    k.box(0.48, 0.24, 0.95, x, 0.32, 0.1, s, { b: 0.07 }); k.mid(() => { k.box(0.5, 0.09, 0.3, x, 0.44, 0.3, hi, { b: 0.03 }); k.box(0.16, 0.14, 0.1, x, 0.5, 0.42, red, { b: 0.03 }); });
    k.fine(() => { for (let t = -2; t <= 2; t++) k.box(0.075, 0.1, 0.12, x + t * 0.088, 0.27, 0.6, hi, { b: 0.025 }); });
    k.lathe([[0.3, 0.38], [0.29, 0.7], [0.33, 1.05], [0.31, 1.35], [0.35, 1.62]], x, 0, 0, s, { seg: 14 });
    for (const [y, r, c] of [[0.6, 0.325, hi], [1.24, 0.36, red], [1.34, 0.35, hi]] as const) k.lathe([[r - 0.06, 0], [r, 0.02], [r, 0.08], [r - 0.06, 0.1]], x, y, 0, c, { seg: 14 });
    k.fine(() => { for (let i = -2; i <= 2; i++) k.box(0.06, 0.16, 0.05, x + i * 0.1, 1.14, 0.33 - Math.abs(i) * 0.025, hi, { b: 0.015 }); });
  }
  k.box(0.62, 1.2, 0.36, 0, 1, -0.05, lo, { b: 0.04 });
  // The kilt, its knotted apron hanging in front, and the great disc at the back of the belt.
  k.lathe([[0.6, 1.5], [0.69, 1.52], [0.66, 1.9], [0.62, 2.14]], 0, 0, 0, s, { seg: 22 });
  k.mid(() => { k.sheet([[-0.26, 2.08, 0.68], [0, 1.28, 0.78], [0.26, 2.08, 0.68]], hi, 0.1); k.sheet([[-0.14, 2, 0.75], [0, 1.5, 0.81], [0.14, 2, 0.75]], red, 0.05); });
  k.lathe([[0.6, 2.08], [0.72, 2.1], [0.72, 2.27], [0.6, 2.29]], 0, 0, 0, hi, { seg: 22 });
  k.at(0, 2.2, -0.68, { rx: -Math.PI / 2 }, () => { k.lathe([[0.4, 0], [0.4, 0.1], [0.3, 0.12], [0.29, 0.07], [0.14, 0.08], [0.12, 0.14], [0, 0.15]], 0, 0, 0, hi, { seg: 18 }); k.fine(() => { for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.box(0.06, 0.05, 0.13, Math.cos(a) * 0.35, 0.11, Math.sin(a) * 0.35, red, { ry: -a + Math.PI / 2, b: 0.015 }); } }); });
  // The trunk, arms flat down the sides, the hands closed on a dart thrower and a sheaf of darts.
  k.lathe([[0.6, 2.25], [0.63, 2.6], [0.68, 3.0], [0.62, 3.22], [0.36, 3.34]], 0, 0, 0, s, { seg: 22 });
  for (const x of [1, -1]) {
    k.tube([[x * 0.6, 3.14, 0], [x * 0.77, 2.95, 0.02], [x * 0.78, 2.5, 0.05], [x * 0.75, 2.12, 0.14], [x * 0.75, 1.82, 0.2]], [0.17, 0.2, 0.17, 0.15, 0.13], s, { seg: 10, steps: 10 });
    k.box(0.26, 0.28, 0.32, x * 0.77, 1.76, 0.22, hi, { b: 0.08 });
    k.mid(() => { k.lathe([[0.19, 0], [0.2, 0.02], [0.2, 0.1], [0.18, 0.12]], x * 0.775, 2.6, 0.04, red, { seg: 12 }); k.lathe([[0.16, 0], [0.18, 0.02], [0.18, 0.14], [0.16, 0.16]], x * 0.75, 1.96, 0.17, hi, { seg: 12 }); });
    k.fine(() => { for (let i = 0; i < 4; i++) k.box(0.06, 0.055, 0.08, x * 0.77 + 0.01, 1.66 + i * 0.066, 0.4, s, { b: 0.02 }); });
  }
  k.beam([-0.77, 1.1, 0.3], [-0.77, 2.05, 0.24], 0.11, ochre); k.mid(() => { k.box(0.16, 0.12, 0.2, -0.77, 1.12, 0.34, hi); for (const o of [-0.06, 0, 0.06]) k.beam([0.77 + o, 1.12, 0.26], [0.77 + o, 2.02, 0.26 + o * 0.5], 0.055, ochre); });
  // The butterfly on the chest: two broad wings, stepped at the edge, and a jewel between.
  k.at(0, 2.76, 0.6, { rx: -0.05 }, () => {
    for (const x of [1, -1]) {
      k.sheet([[x * 0.04, -0.2, 0.06], [x * 0.3, -0.28, 0.03], [x * 0.52, -0.08, -0.12], [x * 0.55, 0.2, -0.14], [x * 0.3, 0.3, 0.02], [x * 0.04, 0.18, 0.07]].map(([a, b, c]) => [a!, b!, c!] as V3), hi, 0.12);
      k.mid(() => { k.sheet([[x * 0.1, -0.12, 0.14], [x * 0.28, -0.19, 0.12], [x * 0.44, -0.04, 0.02], [x * 0.44, 0.13, 0.01], [x * 0.28, 0.2, 0.1], [x * 0.1, 0.11, 0.14]].map(([a, b, c]) => [a!, b!, c!] as V3), red, 0.03); });
      k.fine(() => { for (const y of [-0.08, 0.03, 0.13]) k.box(0.26, 0.025, 0.03, x * 0.27, y, 0.13, hi, { b: 0.006, ry: x * 0.36 }); });
    }
    k.ball(0.09, 0.12, 0.07, 0, 0, 0.13, ochre, { seg: 9 });
  });
  k.mid(() => k.tube([[-0.5, 3.18, 0.32], [-0.26, 3.06, 0.56], [0, 3.02, 0.64], [0.26, 3.06, 0.56], [0.5, 3.18, 0.32]], 0.055, hi, { seg: 6, steps: 12 }));
  // The head: a long square face with hollow eyes, ear flares, a band of stars and a crown of upright feathers.
  k.box(0.74, 0.8, 0.7, 0, 3.62, 0, s, { b: 0.13 });
  k.box(0.13, 0.27, 0.13, 0, 3.6, 0.38, hi, { b: 0.05 }); k.box(0.6, 0.08, 0.12, 0, 3.8, 0.34, hi, { b: 0.03 });
  k.mid(() => {
    for (const x of [-0.18, 0.18]) { k.ball(0.105, 0.055, 0.05, x, 3.7, 0.335, 0x35312d, { seg: 9 }); k.box(0.17, 0.13, 0.08, x * 1.15, 3.5, 0.33, s, { b: 0.05 }); }
    k.box(0.32, 0.05, 0.08, 0, 3.415, 0.35, hi, { b: 0.02 }); k.box(0.26, 0.035, 0.06, 0, 3.375, 0.35, 0x35312d, { b: 0 }); k.box(0.28, 0.05, 0.08, 0, 3.335, 0.35, hi, { b: 0.02 });
  });
  for (const x of [1, -1]) k.box(0.13, 0.44, 0.26, x * 0.43, 3.58, 0.03, hi, { b: 0.04 });
  k.box(0.88, 0.2, 0.84, 0, 4.02, 0, hi, { b: 0.05 });
  k.fine(() => { for (let i = -2; i <= 2; i++) k.at(i * 0.165, 4.02, 0.425, { rz: Math.PI / 4 }, () => k.box(0.085, 0.085, 0.04, 0, 0, 0, red, { b: 0.01 })); });
  const plumes = [9, 5, 1][k.d]!;
  for (const [ry, z] of [[0, 0.33], [Math.PI, 0.33], [Math.PI / 2, 0.35], [-Math.PI / 2, 0.35]] as const) k.at(0, 4.12, 0, { ry }, () => { for (let i = 0; i < plumes; i++) { const w = 0.86 / plumes; k.box(w * 0.9, 0.46, 0.13, -0.43 + (i + 0.5) * w, 0.235, z, i % 2 ? s : hi, { b: 0.03, rx: 0.05 }); } });
  k.box(0.6, 0.42, 0.6, 0, 4.32, 0, lo, { b: 0.04 });
  // The joints of the four drums.
  k.mid(() => { for (const [y, r] of [[1.5, 0.695], [2.44, 0.63]] as const) k.lathe([[r - 0.05, 0], [r, 0.01], [r, 0.03], [r - 0.05, 0.04]], 0, y, 0, 0x4a463f, { seg: 22 }); });
}

// --- Xochimilco -----------------------------------------------------------------------------------------------------------
const HULL = 0x2f77a8, ROSE = 0xe2488a, GOLD = 0xf3bf36, LEAF = 0x3f8a4a, RED = 0xd23c30, TANGERINE = 0xf07c2a;

/** A reach of canal between two garden banks, and a trajinera on it: 11 m of flat boat, its table laid, its arch in paper flowers. */
export function trajinera(k: Kit) {
  const L = 8.2, D = 3.3, W = CANAL_WATER;
  // The bank: a lip of dark lake mud all round, falling away outside to whatever the ground does.
  const n = [56, 32, 20][k.d]!;
  const rim = (u: number, r: number, y: number): V3 => { const a = u * TAU, c = Math.cos(a), s = Math.sin(a), q = 1 / (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** 0.2, w = r + (r > 0 ? wave(a, r) * 0.12 : 0); return [c * q * (L + w), y, s * q * (D + w)]; };
  const prof = [[3.6, -1.8], [2, 0.05], [0.9, 0.4], [0.35, 0.42], [0, W - 0.12]] as const;
  net(k, n, prof.length - 1, (u, v) => { const p = prof[Math.round(v * (prof.length - 1))]!; return rim(1 - u, p[0], p[1] + (p[1] > 0.3 ? wave(u * TAU, 3) * 0.03 : 0)); }, (x, y, z) => (y > 0.33 ? (Math.sin(x * 2.1) + Math.sin(z * 3.3) > 0.2 ? 0x6f8240 : 0x5d7038) : y > -0.9 ? (Math.sin(x * 1.7 + z) > -0.2 ? 0x7d7c42 : 0x6d6f3c) : 0x6a5a40));
  // The water: green lake water, paler over the shelf by the near bank.
  net(k, [18, 9, 4][k.d]!, [12, 6, 2][k.d]!, (u, v) => [(u - 0.5) * 2 * (L + 0.28), W + (k.d < 2 ? Math.sin(u * 23 + v * 9) * 0.012 : 0), (0.5 - v) * 2 * (D + 0.28)], (x, _y, z) => (z > D - 1.1 ? (Math.sin(x * 1.3) > 0 ? 0xa9b487 : 0x9caa7c) : Math.sin(x * 0.9 + z * 1.7) > 0.5 ? 0x4d7a6c : 0x3f6a60));
  // Stakes and marigolds on the far bank: the chinampa's edge.
  k.mid(() => {
    const m = k.d === 0 ? 22 : 9;
    for (let i = 0; i < m; i++) { const x = -L + 0.6 + (i / (m - 1)) * (2 * L - 1.2); k.log([x, W - 0.4, -D - 0.12], [x + k.roll(-0.05, 0.05), k.roll(0.72, 1), -D - 0.16], 0.055, P.bark, { seg: 5, end: P.sawn }); }
    const f = k.d === 0 ? 46 : 16;
    for (let i = 0; i < f; i++) { const x = k.roll(-L, L), z = -D - k.roll(0.4, 0.95), y = 0.41; k.ball(0.16, 0.15, 0.16, x, y + 0.08, z, 0x4b7a35, { seg: 5 }); k.ball(0.11, 0.07, 0.11, x, y + 0.24, z, i % 3 ? TANGERINE : GOLD, { seg: 6 }); }
  });
  // Lily pads and reeds at the corners.
  k.mid(() => {
    for (const [x, z, r] of [[-7.1, 1.9, 0.26], [-6.6, 2.3, 0.2], [-7.4, 2.5, 0.18], [6.9, 2.1, 0.24], [7.3, 1.5, 0.19], [6.4, 2.5, 0.16]] as const) k.cyl(r, r, 0.02, x, W + 0.015, z, 0x5f9a4a, { seg: 9 });
    k.ball(0.09, 0.07, 0.09, -6.62, W + 0.08, 2.28, 0xf2d8ea, { seg: 7 });
    for (const [cx, cz] of [[-7.8, -2.6], [7.7, -2.7], [7.9, 2.7]] as const) for (let i = 0; i < (k.d === 0 ? 11 : 4); i++) { const x = cx + k.roll(-0.4, 0.4), z = cz + k.roll(-0.4, 0.4), h = k.roll(1.1, 1.9); k.tube([[x, W - 0.1, z], [x + k.roll(-0.05, 0.05), h * 0.6, z], [x + k.roll(-0.3, 0.3), h, z + k.roll(-0.2, 0.2)]], [0.03, 0.022, 0.006], 0x7a9048, { seg: 3, steps: 3 }); }
  });
  k.at(0.3, W - 0.1, -0.75, { ry: 0.03 }, () => boat(k));
}
/** The boat, lying along x with her arch at +x: 11 m by 2.2, floating at y = 0.1. */
function boat(k: Kit) {
  const N = k.d === 0 ? 14 : k.d === 1 ? 8 : 5, H = 1.1;
  const st = (i: number) => { const u = (i / N) * 2 - 1, e = clamp01((Math.abs(u) - 0.62) / 0.38); return { x: u * 5.5, y: e ** 1.6 * 0.5, w: H - e * 0.12 }; };
  for (let i = 0; i < N; i++) {
    const a = st(i), b = st(i + 1);
    for (const s of [1, -1]) {
      k.sheet([[a.x, a.y - 0.08, s * a.w * 0.93], [b.x, b.y - 0.08, s * b.w * 0.93], [b.x, 0.56 + b.y * 0.35, s * b.w], [a.x, 0.56 + a.y * 0.35, s * a.w]], HULL, 0.07);
      k.beam([a.x, 0.58 + a.y * 0.35, s * a.w], [b.x, 0.58 + b.y * 0.35, s * b.w], 0.11, GOLD);
      k.fine(() => { const x = (a.x + b.x) / 2; if (Math.abs(x) < 4.6) k.at(x, 0.32, s * (H + 0.0), { rx: s > 0 ? 0 : Math.PI }, () => { for (let q = 0; q < 4; q++) k.at(0, 0, 0.03, { rz: Math.PI / 4 + (q * Math.PI) / 2 }, () => k.box(0.13, 0.06, 0.03, 0.09, 0, 0, i % 2 ? ROSE : 0xf4ecd8, { b: 0 })); k.box(0.06, 0.06, 0.05, 0, 0, 0.035, GOLD, { b: 0 }); }); });
    }
    k.sheet([[a.x, a.y * 0.8 + 0.1, a.w * 0.95], [b.x, b.y * 0.8 + 0.1, b.w * 0.95], [b.x, b.y * 0.8 + 0.1, -b.w * 0.95], [a.x, a.y * 0.8 + 0.1, -a.w * 0.95]], P.plank, 0.06);
  }
  for (const s of [1, -1]) k.box(0.14, 0.24, 1.95, s * 5.48, 0.62, 0, RED, { b: 0.04 });
  // Posts, rail and a barrel canopy.
  const posts = k.d === 2 ? 2 : 5, top = 2.35;
  for (let i = 0; i < posts; i++) for (const s of [1, -1]) { const x = -3.7 + (i / (posts - 1)) * 7.2; k.log([x, 0.5, s * 1.02], [x, top, s * 1.02], 0.05, i % 2 ? GOLD : RED, { seg: 6 }); }
  for (const s of [1, -1]) k.beam([-4, top, s * 1.05], [3.8, top, s * 1.05], 0.1, RED);
  const ribs = [16, 8, 4][k.d]!, arc = [9, 6, 4][k.d]!, dome = (v: number): [number, number] => { const a = Math.PI * v; return [top + Math.sin(a) * 0.5, Math.cos(a) * 1.16]; };
  for (const out of [true, false]) net(k, ribs, arc, (u, v) => { const [y, z] = dome(out ? 1 - v : v); return [-4.1 + u * 8, y - (out ? 0 : 0.05), z]; }, out ? (x) => (Math.floor((x + 4.1) / 1.0) % 2 ? 0xf2e6c6 : TANGERINE) : 0xc9a878);
  k.fine(() => { for (const s of [1, -1]) for (let i = 0; i < 26; i++) { const x = -4 + (i / 25) * 7.8; k.sheet([[x - 0.13, top - 0.04, s * 1.12], [x + 0.13, top - 0.04, s * 1.12], [x, top - 0.27, s * 1.12]], [ROSE, LEAF, GOLD, HULL][i % 4]!, 0.02); } });
  // The arch over the bow: a painted board, ringed and written over in flowers.
  k.at(4.35, 0.55, 0, {}, () => {
    for (const s of [1, -1]) k.beam([0, 0, s * 1.08], [0, 1.75, s * 1.12], 0.15, RED);
    const m = [18, 10, 6][k.d]!, R = 1.2, face: V3[] = Array.from({ length: m + 1 }, (_, i) => { const a = (i / m) * Math.PI; return [0, 1.72 + Math.sin(a) * R * 0.95, Math.cos(a) * R] as V3; });
    k.sheet(face, GOLD, 0.12);
    k.box(0.16, 0.34, 2.36, 0, 1.6, 0, ROSE, { b: 0.05 });
    const hues = [ROSE, 0xf4ecd8, RED, TANGERINE, 0x8a4ab0], f = [25, 13, 7][k.d]!;
    for (let i = 0; i < f; i++) { const a = (i / (f - 1)) * Math.PI, r = 0.15 * (k.d === 0 ? 1 : k.d === 1 ? 1.5 : 2.2); k.at(0, 1.74 + Math.sin(a) * R, Math.cos(a) * R * 1.02, {}, () => { k.ball(r * 0.95, r, r, 0, 0, 0, hues[i % 5]!, { seg: 7 }); k.fine(() => { for (const s of [1, -1]) k.ball(0.05, 0.055, 0.055, s * 0.13, 0, 0, GOLD, { seg: 5 }); }); }); }
    // On both faces: a big flower, two smaller, and leaves.
    k.mid(() => { for (const s of [1, -1]) for (const [y, z, r, c] of [[2.22, 0, 0.3, RED], [2.02, 0.62, 0.19, ROSE], [2.02, -0.62, 0.19, ROSE]] as const) { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.ball(0.04, r * 0.42, r * 0.42, s * 0.08, y + Math.sin(a) * r * 0.6, z + Math.cos(a) * r * 0.6, c, { seg: 7 }); } k.ball(0.06, r * 0.36, r * 0.36, s * 0.1, y, z, 0xfff0b8, { seg: 7 }); for (const e of [1, -1]) k.ball(0.03, 0.06, 0.16, s * 0.08, y - r * 1.05, z + e * r * 0.75, LEAF, { seg: 6, rx: e * 0.5 }); } });
    k.fine(() => { for (let i = 0; i < 9; i++) for (const s of [1, -1]) k.box(0.03, 0.14, 0.14, s * 0.09, 1.6, -1 + i * 0.25, i % 2 ? GOLD : 0xf4ecd8, { rx: Math.PI / 4, b: 0 }); });
  });
  // The long table with its cloth and supper, and chairs down both sides.
  k.box(6.2, 0.07, 0.62, -0.5, 0.86, 0, 0xf4ecd8, { b: 0.02 }); k.box(6.1, 0.2, 0.6, -0.5, 0.74, 0, ROSE, { b: 0.02 });
  k.mid(() => {
    for (const x of [-3, -0.5, 2]) k.box(0.09, 0.62, 0.45, x, 0.42, 0, P.oak);
    const c = k.d === 0 ? 7 : 4;
    for (let i = 0; i < c; i++) for (const s of [1, -1]) { const x = -3.1 + (i / (c - 1)) * 5.2, h = [LEAF, RED, HULL, GOLD][(i + (s > 0 ? 1 : 0)) % 4]!; k.box(0.36, 0.05, 0.32, x, 0.55, s * 0.6, 0xd8b878, { b: 0.012 }); k.box(0.36, 0.42, 0.045, x, 0.86, s * 0.77, h, { b: 0.012 }); k.fine(() => { for (const e of [-0.15, 0.15]) { k.box(0.04, 0.5, 0.04, x + e, 0.32, s * 0.47, h, { b: 0 }); k.box(0.04, 0.5, 0.04, x + e, 0.32, s * 0.75, h, { b: 0 }); } }); }
    for (let i = 0; i < 5; i++) { const x = -2.8 + i * 1.15; k.cyl(0.13, 0.16, 0.05, x, 0.9, i % 2 ? 0.1 : -0.1, [0xb5523a, 0x4a7f9a][i % 2]!, { seg: 9 }); k.ball(0.1, 0.06, 0.1, x, 0.96, i % 2 ? 0.1 : -0.1, [0xe8a030, 0x8ab04a, 0xc84030][i % 3]!, { seg: 6 }); }
    k.lit(() => { for (const x of [-2.6, 0, 2.6]) k.ball(0.1, 0.13, 0.1, x, 2.18, 0, P.lamp, { seg: 7 }); });
    for (const x of [-2.6, 0, 2.6]) k.log([x, 2.3, 0], [x, 2.84, 0], 0.012, P.dark, { seg: 3 });
  });
  // The boatman's pole, laid along the roof edge and down over the stern.
  k.log([-5.7, 0.75, 0.75], [-1.4, 2.62, 1.2], 0.04, P.sawn, { seg: 6 });
}

/** An axolotl afloat, nose at +x: 40 cm, the wild one, mud-dark and flecked with gold, six red plumes of gill, a face that is pleased about it. */
export function axolotl(k: Kit) {
  const back = 0x4a4632, hide = (x: number, y: number, z: number) => { if (y < 0.012) return 0x8f8a66; const f = Math.sin(x * 210 + 2) * Math.sin(z * 190 + x * 60) * Math.sin(y * 160 + 1); return f > 0.42 ? 0xc0a24a : f < -0.4 ? 0x2c2a20 : back; };
  k.flesh([{ a: [0.07, 0.016, 0], b: [-0.06, 0.014, 0], r: 0.024, r1: 0.026, sy: 0.85 }, { a: [0.098, 0.018, 0], b: [0.148, 0.016, 0], r: 0.033, r1: 0.026, sy: 0.62, sz: 1.12 }], hide, 0.0058, 0.006);
  k.limb("tail", [-0.06, 0.014, 0], 0, () => {
    k.tube([[-0.055, 0.014, 0], [-0.12, 0.014, 0.012], [-0.18, 0.013, 0.004], [-0.232, 0.012, -0.018]], [0.022, 0.014, 0.008, 0.002], back, { seg: 7, steps: 9 });
    k.mid(() => { const c: V3[] = [[0.03, 0.034, 0], [-0.06, 0.05, 0], [-0.12, 0.052, 0.012], [-0.18, 0.04, 0.004], [-0.235, 0.012, -0.018]]; for (let i = 0; i + 1 < c.length; i++) { const a = c[i]!, b = c[i + 1]!; k.sheet([[a[0], 0.014, a[2]], [b[0], 0.012, b[2]], b, a], 0x6b6446, 0.004); } });
  });
  for (const s of [1, -1]) {
    for (const [x, sw] of [[0.062, 0.022], [-0.045, -0.02]] as const) k.limb("leg", [x, 0.01, s * 0.02], s > 0 ? 0 : 0.5, () => { k.tube([[x, 0.012, s * 0.018], [x + sw, 0.014, s * 0.044], [x + sw * 1.5, 0.006, s * 0.06]], [0.009, 0.007, 0.006], back, { seg: 5, steps: 4 }); k.fine(() => { for (const a of [-0.5, 0, 0.5, 1]) k.tube([[x + sw * 1.5, 0.006, s * 0.06], [x + sw * 1.5 + Math.sin(a) * 0.013, 0.004, s * (0.06 + Math.cos(a) * 0.014)]], [0.003, 0.0014], back, { seg: 3, steps: 1 }); }); });
    // Three plumes a side, swept up and back.
    for (const [i, up] of [[0, 0.034], [1, 0.024], [2, 0.01]] as const) {
      const a: V3 = [0.086 - i * 0.006, 0.024 - i * 0.004, s * 0.03], b: V3 = [0.07 - i * 0.012, 0.03 + up * 0.6, s * 0.054], c: V3 = [0.042 - i * 0.014, 0.03 + up, s * 0.07];
      k.tube([a, b, c], [0.0055, 0.004, 0.0012], 0x8e3a44, { seg: 4, steps: 4 });
      k.mid(() => { const m = k.d === 0 ? 9 : 4; for (let j = 1; j <= m; j++) { const u = j / (m + 0.5), x = a[0] + (c[0] - a[0]) * u, y = a[1] + (c[1] - a[1]) * u + Math.sin(u * Math.PI) * 0.004, z = a[2] + (c[2] - a[2]) * u, l = 0.02 * (1.1 - u * 0.6); for (const e of [1, -1]) k.sheet([[x + 0.003, y, z], [x - 0.004, y, z], [x - l * 0.6, y + e * l * 0.7, z + s * l * 0.35]], j % 2 ? 0xc24a58 : 0xa83c4c, 0.0015); } });
    }
    k.ball(0.0058, 0.0058, 0.0045, 0.142, 0.026, s * 0.026, 0x14100c, { seg: 7 });
    k.fine(() => { k.at(0.142, 0.026, s * 0.0262, { rx: s > 0 ? 0 : Math.PI }, () => k.add(new THREE.TorusGeometry(0.006, 0.0013, 4, 10), 0xc9a53c)); k.ball(0.0016, 0.0016, 0.0014, 0.1445, 0.0295, s * 0.0295, 0xffffff, { seg: 5 }); });
    k.fine(() => k.tube([[0.176, 0.015, 0], [0.166, 0.0125, s * 0.017], [0.146, 0.0145, s * 0.0285], [0.137, 0.018, s * 0.0305]], 0.0012, 0x1c1a14, { seg: 3, steps: 7 })); // the smile
  }
}

// --- Cerro Pelón ----------------------------------------------------------------------------------------------------------
/** An oyamel fir on the monarchs' mountain, its lower boughs bent under them: clusters by the hundred, wings shut, a few open to the sun. */
export function monarchFir(k: Kit) {
  const N0 = 0x3a5a40, N1 = 0x4a6c48, T = 11.5, wing = 0xe07a1e, pale = 0xe39a48, edge = 0x241812;
  k.apron(2.1, 0x7a5c3c, 0.1);
  k.log([0, -0.3, 0], [0.08, 6, 0.05], 0.3, 0x7d7468, { r1: 0.17, seg: 11 }); k.log([0.08, 6, 0.05], [0, T, 0], 0.17, 0x7d7468, { r1: 0.02, seg: 8 });
  k.mid(() => { for (let i = 0; i < 6; i++) { const a = i * 1.05; k.tube([[Math.cos(a) * 0.22, 0.35, Math.sin(a) * 0.22], [Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5]], [0.12, 0.03], 0x6b6156, { seg: 5, steps: 2 }); } });
  /** Butterflies packed over a hanging lump `r` across and `h` long whose top is at (x, y, z), like shingles. */
  const cluster = (x: number, y: number, z: number, r: number, h: number) => {
    const f = k.d === 2 ? 1 : 0.8;
    k.lathe([[0.02, -h], [r * 0.5 * f, -h * 0.86], [r * 0.92 * f, -h * 0.55], [r * 0.86 * f, -h * 0.22], [0.05, 0.02]], x, y, z, k.d === 2 ? 0xc87a30 : 0x9a5522, { seg: 9 });
    const m = k.d === 0 ? Math.round(r * h * 290) : k.d === 1 ? Math.round(r * h * 95) : 0, pos: number[] = [], s = k.d === 0 ? 1 : 1.8;
    for (let i = 0; i < m; i++) {
      const v = (i + 0.5) / m, a = i * 2.399963 + k.roll(-0.2, 0.2), R = r * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.22 + v * 0.74))) + 0.012, c = Math.cos(a), n = Math.sin(a), Y = y - v * h * 0.97 + 0.02, L = 0.15 * s * k.roll(0.85, 1.15), w = 0.062 * s, tilt = k.roll(-0.9, 0.9), out = k.roll(0.02, 0.085) * s;
      // A shut wing hanging from its feet: broad below, lying nearly flat on the ones behind.
      const p: V3 = [x + c * R, Y, z + n * R], q = (side: number, down: number, o: number): V3 => [p[0] + c * o - n * (side + tilt * down) , p[1] - down, p[2] + n * o + c * (side + tilt * down)];
      pos.push(...p, ...q(w * 0.9, L * 0.9, out), ...q(-w, L * 0.75, out), ...q(-w, L * 0.75, out), ...q(w * 0.9, L * 0.9, out), ...q(0, L * 1.15, out * 0.6));
    }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    let i = -1;
    k.add(g, () => { i++; const f = Math.floor(i / 6); return i % 6 === 5 && f % 2 ? edge : i % 6 === 0 ? 0x8a4a1c : f % 4 === 0 ? wing : f % 3 === 0 ? 0xf0c078 : f % 7 === 0 ? 0xc8641c : pale; }, 0.04);
  };
  /** One sunning itself, wings wide, lying on a surface that faces (nx, nz). */
  const open = (x: number, y: number, z: number, ry: number, rx: number) => k.at(x, y, z, { ry, rx, s: 1.25 }, () => { for (const s of [1, -1]) { k.sheet([[0, 0.02, 0], [s * 0.052, 0.036, 0.014], [s * 0.044, -0.004, 0.01], [0, -0.004, 0]], wing, 0.004); k.sheet([[0, 0, 0], [s * 0.04, -0.006, 0.01], [s * 0.026, -0.04, 0.008]], 0xd86c18, 0.004); k.sheet([[s * 0.05, 0.037, 0.015], [s * 0.058, 0.03, 0.016], [s * 0.046, -0.006, 0.012], [s * 0.042, -0.004, 0.012]], edge, 0.005); } k.box(0.008, 0.045, 0.008, 0, 0, 0.004, edge, { b: 0 }); });
  // Boughs in whorls: long and hung with monarchs below, plain and short above, to a spire.
  const rows = [14, 9, 6][k.d]!;
  for (let j = 0; j < rows; j++) {
    const u = j / (rows - 1), y = 2.5 + u * (T - 3.1), len = 3.1 * (1 - u) ** 0.8 + 0.35, m = Math.max(3, Math.round((k.d === 2 ? 5 : 7) - u * 2)), laden = y < 6.4;
    for (let i = 0; i < m; i++) {
      const a = (i / m) * TAU + j * 0.83 + k.roll(-0.15, 0.15), c = Math.cos(a), s = Math.sin(a), l = len * k.roll(0.82, 1.1), droop = laden ? 0.3 : 0.1;
      const on = (t: number): V3 => [c * l * t, y + l * (0.16 * t - (0.16 + droop) * t * t), s * l * t];
      k.mid(() => k.tube([on(0), on(0.5), on(1)], [0.055, 0.035, 0.01], 0x6b6156, { seg: 5, steps: 4 }));
      // Flat sprays either side of the bough, wider toward its middle.
      const twigs = [7, 4, 1][k.d]!;
      if (k.d === 2) { const w = l * 0.36, p = on(0.05), q = on(0.62), e = on(1.04); k.sheet([p, [q[0] - s * w, q[1] - 0.1, q[2] + c * w], e, [q[0] + s * w, q[1] - 0.1, q[2] - c * w]], i % 2 ? N0 : N1, 0.12); }
      else for (let t = 0; t < twigs; t++) for (const e of [1, -1]) {
        const v = 0.16 + (t / twigs) * 0.82, p = on(v), L = l * 0.36 * Math.sin(Math.PI * (0.22 + v * 0.7)) + 0.16, w = L * (k.d === 0 ? 0.27 : 0.42), dx = c * 0.62 - s * e * 0.78, dz = s * 0.62 + c * e * 0.78, px = -dz, pz = dx;
        k.sheet([p, [p[0] + dx * L * 0.5 + px * w, p[1] - 0.03, p[2] + dz * L * 0.5 + pz * w], [p[0] + dx * L, p[1] - 0.1 * L - 0.04, p[2] + dz * L], [p[0] + dx * L * 0.5 - px * w, p[1] - 0.03, p[2] + dz * L * 0.5 - pz * w]], t % 3 === 2 ? 0x5a7c50 : t % 2 ? N1 : N0, 0.035);
      }
      if (laden && (i + j) % 2 === 0) { const r = k.roll(0.24, 0.38), h = k.roll(0.9, 1.6), p = on(k.roll(0.8, 0.95)); cluster(p[0], p[1] + 0.03, p[2], r, Math.min(h, p[1] - 0.35)); k.mid(() => cluster(p[0] - c * 0.34 + s * 0.12, p[1] + 0.06, p[2] - s * 0.34 - c * 0.12, r * 0.8, Math.min(h * k.roll(0.4, 0.7), p[1] - 0.35))); }
      if (laden) k.fine(() => { for (let q = 0; q < 5; q++) { const p = on(k.roll(0.35, 1)), o = k.roll(-0.3, 0.3); open(p[0] - s * o, p[1] + 0.05, p[2] + c * o, k.roll(0, TAU), -Math.PI / 2 + k.roll(-0.3, 0.3)); } });
    }
  }
  k.fine(() => {
    for (let i = 0; i < 26; i++) { const a = k.roll(0, TAU), y = k.roll(0.7, 2.4), r = 0.3 - y * 0.02; open(Math.sin(a) * r, y, Math.cos(a) * r, a, k.roll(-0.1, 0.1)); }
    for (let i = 0; i < 12; i++) { const a = k.roll(0, TAU), r = k.roll(0.7, 1.9); open(Math.sin(a) * r, 0.12, Math.cos(a) * r, k.roll(0, TAU), -Math.PI / 2 + 0.1); }
  });
}
