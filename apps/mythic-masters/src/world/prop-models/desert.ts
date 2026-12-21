// Region 6, the Southwest desert: a wind pump and its tank, a balanced rock, a freight wagon, a dry gas pump, a roadrunner
// and a collared lizard.
import { BufferGeometry, Float32BufferAttribute } from "three";
import { barrel } from "./pines.ts";
import { P } from "./paint.ts";
import type { Kit } from "./kit.ts";

/** A wind pump, 16 m, still turning: a lattice tower, a wheel of tin blades, a stock tank that leaks a green patch. */
export function windPump(k: Kit) {
  k.apron(4.6, P.red_earth);
  k.legs(2, 0.35, 0, 12.6, 5, 0.2, P.oak, P.grey);
  k.box(1.5, 0.12, 1.5, 0, 11.4, 0, P.plank); k.log([0, 0.4, 0], [0, 12, 0], 0.05, P.iron, { seg: 5 });
  k.mid(() => { for (let i = 0; i < 17; i++) { const y = 0.6 + i * 0.62, r = 2 - (1.65 * y) / 12.6; k.log([r - 0.05, y, -0.22], [r - 0.05, y, 0.22], 0.03, P.iron, { seg: 4 }); } });
  // The head faces +z; the vane trails behind it.
  k.log([0, 12.7, -0.9], [0, 12.7, 0.95], 0.2, P.iron, { seg: 9 }); k.log([0, 12.7, -0.8], [0, 12.75, -3], 0.06, P.iron, { seg: 5 });
  k.sheet([[0, 12.75, -2.4], [0, 13.6, -4.6], [0, 12.75, -4.3], [0, 11.9, -4.6]], P.red, 0.05); k.fine(() => k.sheet([[0.04, 12.75, -3.1], [0.04, 13.15, -4.1], [0.04, 12.75, -3.95], [0.04, 12.35, -4.1]], P.cream, 0.03));
  k.spin(0, 12.7, 0.9, () => {
    const n = k.d === 0 ? 18 : k.d === 1 ? 12 : 8;
    for (let i = 0; i < n; i++) k.at(0, 12.7, 1, { rz: (i / n) * Math.PI * 2 }, () => { if (i === 5) return; k.at(0, 1.9, 0, { ry: 0.55 }, () => { const w = 0.52 * (18 / n) * 0.62; k.sheet([[-w * 0.45, -0.95, 0], [w * 0.45, -0.95, 0], [w, 0.78, 0], [w * 0.8, 0.9, 0], [-w * 0.8, 0.9, 0], [-w, 0.78, 0]], i % 5 ? P.tin : P.rust, 0.03); }); });
    k.at(0, 12.7, 1, {}, () => { for (const r of [1.05, 2.45]) k.lathe([[r - 0.03, -0.03], [r + 0.03, 0], [r - 0.03, 0.03]], 0, 0, 0, P.iron, { rx: Math.PI / 2, seg: 24 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; k.beam([0, 0, 0], [Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0], 0.06, P.iron); } k.log([0, 0, -0.1], [0, 0, 0.2], 0.24, P.rust, { seg: 10 }); });
  });
  // The tank: staves and hoops, water nearly to the lip, a pipe from the tower.
  k.at(4.1, 0, 0.6, {}, () => {
    const n = k.d === 0 ? 26 : k.d === 1 ? 14 : 0;
    k.lathe([[1.7, 0], [1.72, 1.55], [1.56, 1.55], [1.54, 1.38]], 0, 0, 0, P.grey, { seg: 24 }); k.cyl(1.56, 1.56, 0.02, 0, 1.34, 0, 0x4c8f96, { seg: 22 });
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; k.at(Math.cos(a) * 1.7, 0.8, Math.sin(a) * 1.7, { ry: -a }, () => k.box(0.1, 1.62 + k.roll(-0.04, 0.06), (10.4 / n) * 0.95, 0, 0, 0, P.grey, { b: 0.02 })); }
    for (const y of [0.3, 1.15]) k.lathe([[1.75, 0], [1.8, 0.02], [1.8, 0.09], [1.75, 0.11]], 0, y, 0, P.rust, { seg: 24 });
  });
  k.tube([[0, 0.6, 0], [0.9, 1.9, 0.1], [2.5, 2, 0.4], [3, 1.75, 0.5]], 0.07, P.rust, { seg: 6 });
  k.mid(() => { for (let i = 0; i < 9; i++) { const a = k.roll(-1.4, 1.9); k.at(4.1 + Math.cos(a) * 2.1, 0, 0.6 + Math.sin(a) * 2.1, { ry: k.roll(0, 6) }, () => { for (let j = 0; j < 5; j++) k.at(0, 0, 0, { ry: j * 1.25 }, () => k.sheet([[0.05, 0, 0.04], [0.16, 0.5, 0], [0.05, 0, -0.04]], j % 2 ? 0x8aa83c : P.moss, 0.015)); }); } });
}

/** One bed of sandstone, `H` thick, from `r` across at the foot to `r1` at the top: not a circle but a worn block, the same
 *  outline from bed to bed (`seed`), so a stack of them reads as one weathered rock. */
function stratum(k: Kit, r: number, r1: number, H: number, x: number, y: number, z: number, hex: number, seed: number) {
  const n = k.d === 0 ? 26 : k.d === 1 ? 15 : 9, pos: number[] = [];
  const out = (a: number) => 1 + 0.13 * Math.sin(a * 2 + seed) + 0.08 * Math.sin(a * 3 + seed * 2.1) + 0.045 * Math.sin(a * 7 + seed), wob = k.roll(-0.04, 0.04);
  const rs = [[r * 0.95, -0.1], [r, H * 0.22], [(r + r1) * 0.505, H * 0.6], [r1, H * 0.9], [r1 * 0.93, H + 0.04]].map(([q, h]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, R = q! * (out(a) + wob * Math.sin(a * 5)); return [x + Math.cos(a) * R, y + h!, z + Math.sin(a) * R] as const; }));
  for (let j = 0; j + 1 < rs.length; j++) for (let i = 0; i < n; i++) { const b = (i + 1) % n; pos.push(...rs[j]![i]!, ...rs[j + 1]![i]!, ...rs[j]![b]!, ...rs[j]![b]!, ...rs[j + 1]![i]!, ...rs[j + 1]![b]!); }
  for (let i = 0; i < n; i++) { const b = (i + 1) % n; pos.push(x, y + H + 0.04, z, ...rs.at(-1)![b]!, ...rs.at(-1)![i]!, x, y - 0.1, z, ...rs[0]![i]!, ...rs[0]![b]!); }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.add(g, hex, 0.05);
}

/** A balanced rock, 17 m: a banded sandstone neck the wind has nearly cut through, and a boulder that has not noticed. */
export function balancedRock(k: Kit) {
  const bands = [0xb5603a, 0xc97845, 0xa9522f, 0xd99a62, 0xb9653c, 0xe0ab74, 0xa84f2e] as const;
  // Layer on layer, each its own width, soft beds cut back and hard ones standing out.
  const col = (x: number, z: number, h: number, prof: (u: number) => number, n0: number, lean = 0) => {
    const rows = k.d === 0 ? n0 : k.d === 1 ? Math.ceil(n0 * 0.7) : Math.ceil(n0 * 0.45);
    for (let i = 0; i < rows; i++) { const u = i / rows, H = h / rows, r = prof(u) * (1 + 0.1 * Math.sin(i * 2.4 + x)), r1 = prof(u + 0.9 / rows) * (1 + 0.1 * Math.sin(i * 2.4 + x)) * 0.97; stratum(k, r, r1, H, x + lean * u, i * H, z, bands[(i + Math.round(Math.abs(x))) % bands.length]!, x); }
  };
  k.apron(7.6, P.red_earth, 0.3);
  k.top = [0xe8c08a, 0.45];
  col(0, 0, 10.4, (u) => 4.9 * (1 - u) ** 1.7 + 1.15 + 1.3 * Math.max(0, u - 0.82), 12, 0.6);
  // The boulder, wider than its neck is tall, tipped a little.
  k.at(0.75, 10.2, 0, { rz: -0.09 }, () => { let y = 0; for (const [r, r1, H, c] of [[1.9, 3.3, 0.7, 2], [3.5, 4.2, 0.85, 0], [4.3, 4.35, 0.75, 3], [4.25, 3.9, 1.0, 1], [3.7, 3.1, 0.8, 5], [2.9, 1.7, 0.75, 0]] as const) { stratum(k, r, r1, H, 0, y, 0, bands[c], 4); y += H; } });
  // Two smaller ones that did fall, and a stub.
  col(-5.4, 2.6, 4.6, (u) => 1.7 * (1 - u * 0.55), 6, -0.3); k.rock(1.1, -5.8, 5.1, 2.6, bands[1], { sy: 0.65, sx: 1.2 });
  for (const [x, z, r] of [[5.6, 2.4, 1.5], [4.2, 4.6, 0.9], [-2.4, 5.6, 1.1], [-6.4, -2, 1.2], [3, -5.4, 1.3], [6.9, 0.2, 0.7]] as const) k.rock(r, x, r * 0.3, z, bands[Math.round(r * 5) % 7]!, { sy: 0.7 });
}

/** A freight wagon that ran out of mules: a tilted box, one wheel off, ribs with the canvas half gone. */
export function freightWagon(k: Kit) {
  k.apron(3.2, P.red_earth, 0.1, 1.15);
  k.at(0, 0, 0, { rz: 0.07, rx: -0.09 }, () => {
    k.box(4, 0.16, 1.5, 0, 1.2, 0, P.oak); for (const s of [1, -1]) { k.boards(4, 0.95, -2, 1.25, s * 0.76, P.teal, { n: 3, lie: true, th: 0.07 }); for (const x of [-1.9, -0.65, 0.65, 1.9]) k.box(0.1, 1.05, 0.1, x, 1.72, s * 0.83, P.oak); }
    for (const x of [-2, 2]) k.at(x, 0, 0, { ry: Math.PI / 2 }, () => k.boards(1.5, x > 0 ? 0.7 : 0.95, -0.75, 1.25, 0, P.teal, { n: 3, lie: true, th: 0.07 }));
    k.beam([-1.7, 0.98, 0], [1.9, 0.98, 0], 0.18, P.dark);
    for (const [x, r] of [[-1.35, 0.82], [1.4, 0.68]] as const) { k.beam([x, r, -1.05], [x, r, 1.05], 0.17, P.dark); k.wheel(r, x, r, -1.08, P.oak, P.rust, 12, 0.13); if (x < 0) k.wheel(r, x, r, 1.08, P.oak, P.rust, 12, 0.13); }
    // Bows, and the cover hanging off three of them.
    const bow = (x: number, o = 0) => [[x, 2.1, 0.78], [x, 2.75, 0.8 + o], [x, 3.2, 0.42 + o], [x, 3.3, 0], [x, 3.2, -0.42 - o], [x, 2.75, -0.8 - o], [x, 2.1, -0.78]] as const;
    for (const x of [-1.8, -0.9, 0, 0.9, 1.8]) k.tube(bow(x), 0.04, P.oak, { seg: 5, steps: 14 });
    const A = bow(-1.95, 0.05), B = bow(-0.9, 0.04), C = bow(0.02, 0.06); for (let i = 0; i < 6; i++) { k.sheet([A[i]!, B[i]!, B[i + 1]!, A[i + 1]!], P.canvas, 0.035); if (i < 4) k.sheet([B[i]!, [C[i]![0] - (i === 3 ? 0.45 : 0), C[i]![1], C[i]![2]], [C[i + 1]![0] - (i === 3 ? 0.6 : i === 2 ? 0.2 : 0), C[i + 1]![1], C[i + 1]![2]], B[i + 1]!], P.canvas, 0.035); }
    k.sheet([[0.02, 2.75, 0.88], [0.4, 2.2, 1.0], [0.1, 1.7, 1.02], [-0.5, 1.9, 1.0], [-0.9, 2.1, 0.86]], P.canvas, 0.03);
  });
  k.at(1.9, 0.35, 1.8, { rx: -1.25, ry: 0.3 }, () => k.wheel(0.68, 0, 0, 0, P.oak, P.rust, 12, 0.13)); k.beam([2.1, 0.75, 0], [4, 0.15, 0.25], 0.12, P.oak);
  k.mid(() => { barrel(k, -2.7, 0, 1.2, 0.36); k.box(0.8, 0.55, 0.55, -2.5, 0.28, -1.4, P.plank, { ry: 0.4 }); k.box(0.84, 0.07, 0.59, -2.5, 0.42, -1.4, P.iron, { ry: 0.4 });
    // A cow skull that got the joke.
    k.at(2.9, 0.18, -1.3, { ry: -0.6, rz: -0.2 }, () => { k.ball(0.2, 0.13, 0.13, 0, 0.1, 0, P.cream); k.ball(0.2, 0.08, 0.08, 0.24, 0.05, 0, P.cream); for (const s of [1, -1]) { k.ball(0.045, 0.045, 0.03, 0.09, 0.14, s * 0.11, P.tar, { seg: 7 }); k.tube([[-0.05, 0.15, s * 0.1], [-0.08, 0.2, s * 0.36], [0.02, 0.36, s * 0.48]], [0.045, 0.035, 0.006], P.oak, { seg: 6 }); } }); });
}

/** A gravity gas pump gone dry by a road that moved: a tall red post, a glass cylinder, a hose, an oil can rack, a chair. */
export function gasPump(k: Kit) {
  k.apron(2.6, P.red_earth, 0.08);
  k.box(1.7, 0.3, 1.3, 0, 0.12, 0, P.stone, { b: 0.06 });
  k.lathe([[0.46, 0], [0.48, 0.12], [0.4, 0.2], [0.36, 0.3], [0.36, 1.45], [0.42, 1.55], [0.42, 1.68], [0.3, 1.74]], 0, 0.26, 0, P.red, { seg: 18 });
  k.box(0.5, 0.72, 0.06, 0, 1.05, 0.36, P.cream, { b: 0.02 }); k.fine(() => { k.log([0, 1.18, 0.38], [0, 1.18, 0.42], 0.17, P.tin, { end: P.white, seg: 14 }); k.beam([0, 1.18, 0.43], [0.08, 1.29, 0.43], 0.022, P.red); });
  k.lathe([[0.27, 0], [0.27, 0.95]], 0, 2, 0, 0xa9c9bd, { seg: 14 }); k.cyl(0.25, 0.25, 0.22, 0, 2, 0, 0xc98a3a, { seg: 14 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + 0.78; k.log([Math.cos(a) * 0.31, 1.98, Math.sin(a) * 0.31], [Math.cos(a) * 0.31, 2.98, Math.sin(a) * 0.31], 0.028, P.brass, { seg: 5 }); }
  k.lathe([[0.36, 0], [0.38, 0.06], [0.36, 0.14], [0.18, 0.24], [0.1, 0.3]], 0, 2.95, 0, P.red, { seg: 16 }); k.lit(() => k.ball(0.27, 0.27, 0.14, 0, 3.48, 0, P.cream, { seg: 14 }), 0.8); k.lathe([[0.25, -0.06], [0.3, 0], [0.25, 0.06]], 0, 3.48, 0, P.red, { rx: Math.PI / 2, seg: 16 });
  k.tube([[0.35, 1.75, 0], [0.62, 1.7, 0.12], [0.75, 0.9, 0.3], [0.62, 0.45, 0.35], [0.5, 0.8, 0.3], [0.45, 1.25, 0.25]], 0.04, P.tar, { seg: 6, steps: 20 }); k.tube([[0.45, 1.25, 0.25], [0.46, 1.45, 0.24], [0.56, 1.52, 0.26]], 0.03, P.brass, { seg: 6 });
  k.tube([[-0.4, 1.3, 0], [-0.62, 1.3, 0], [-0.66, 1.6, 0.02], [-0.7, 1.9, 0.02]], 0.035, P.iron, { seg: 6 });
  k.mid(() => {
    // The rack of oil bottles, the chair that saw the last car, a tumbleweed.
    k.at(-1.6, 0, -0.5, { ry: 0.5 }, () => { for (const [x, z] of [[-0.35, -0.2], [0.35, -0.2], [-0.35, 0.2], [0.35, 0.2]] as const) k.beam([x, 0, z], [x, 0.75, z], 0.04, P.iron); k.box(0.8, 0.04, 0.5, 0, 0.4, 0, P.rust); k.box(0.8, 0.04, 0.5, 0, 0.72, 0, P.rust); for (let i = 0; i < 6; i++) k.lathe([[0.075, 0], [0.08, 0.2], [0.03, 0.29], [0.03, 0.34], [0.045, 0.4]], -0.26 + (i % 3) * 0.26, 0.74, i > 2 ? 0.12 : -0.12, i % 2 ? 0x7a5a24 : P.verdigris, { seg: 8 }); });
    k.at(1.65, 0.05, -0.6, { ry: -0.7, rz: 0.05 }, () => { for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]] as const) k.beam([x, 0, z], [x * 0.9, x < 0 ? 1.1 : 0.48, z], 0.05, P.oak); k.box(0.52, 0.05, 0.52, 0, 0.5, 0, P.rope); for (const y of [0.75, 0.98]) k.box(0.05, 0.1, 0.44, -0.21, y, 0, P.oak); });
    for (let i = 0; i < (k.d === 0 ? 9 : 4); i++) k.at(1.3, 0.42, 1.5, { ry: i * 0.7, rx: i * 1.1 }, () => k.lathe([[0.38, -0.015], [0.41, 0], [0.38, 0.015]], 0, 0, 0, i % 2 ? P.hay : P.oak, { seg: 13 }));
  });
}

/** A roadrunner: a long streaked bird on fast legs, crest up, tail for a rudder. It keeps pace with you to prove it can. */
export function roadrunner(k: Kit) {
  const b = 0x7a5c40, d = 0x3b3029;
  k.at(0, 0, 0, { s: 1.35 }, () => {
    k.ball(0.23, 0.12, 0.115, 0, 0.36, 0, b, { rz: 0.1 }); k.ball(0.16, 0.09, 0.1, 0.05, 0.315, 0, P.cream, { rz: 0.1 });
    k.fine(() => { for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; k.ball(0.05, 0.011, 0.014, 0.12 - k.roll(0, 0.3), 0.42 + k.roll(-0.05, 0.03), s * k.roll(0.05, 0.1), i % 3 ? P.cream : d, { seg: 5, rz: 0.15 }); } });
    k.tube([[0.16, 0.4, 0], [0.27, 0.5, 0], [0.31, 0.6, 0]], [0.095, 0.06, 0.055], b, { seg: 8 }); k.ball(0.085, 0.062, 0.058, 0.35, 0.63, 0, b); k.tube([[0.42, 0.63, 0], [0.53, 0.625, 0], [0.595, 0.6, 0]], [0.026, 0.02, 0.004], d, { seg: 6 });
    for (let i = 0; i < 5; i++) k.sheet([[0.36 - i * 0.025, 0.675, 0.012], [0.27 - i * 0.05, 0.78 - i * 0.016, 0], [0.32 - i * 0.03, 0.675, -0.012]], d, 0.016);
    k.eyes(0.021, 0.378, 0.645, 0.041, 0xf0b93a); k.mid(() => { for (const s of [1, -1]) { k.ball(0.026, 0.012, 0.008, 0.335, 0.642, s * 0.057, 0x5c9fd0, { seg: 6 }); k.ball(0.018, 0.011, 0.008, 0.305, 0.64, s * 0.056, 0xe0602c, { seg: 6 }); } });
    k.limb("tail", [-0.2, 0.37, 0], 0, () => { for (let i = 0; i < 5; i++) { const z = (i - 2) * 0.03; k.sheet([[-0.18, 0.39, z], [-0.62, 0.53 + Math.abs(i - 2) * -0.02, z * 1.9 + 0.025], [-0.66, 0.54, z * 1.9], [-0.62, 0.53, z * 1.9 - 0.025]], i % 2 ? d : 0x4d4a3e, 0.016); } });
    for (const s of [1, -1]) k.limb("wing", [0.08, 0.41, s * 0.085], 0, () => { const n = k.d === 0 ? 6 : 3; k.ball(0.11, 0.04, 0.07, 0, 0.4, s * 0.12, b, { seg: 8 }); for (let i = 0; i < n; i++) { const u = i / (n - 1), z = 0.1 + u * 0.2; k.sheet([[0.08, 0.41, s * z], [-0.18 + u * 0.05, 0.39, s * (z + 0.05)], [-0.16 + u * 0.05, 0.39, s * (z + 0.1)], [0.08, 0.41, s * (z + 0.05)]], i % 2 ? P.cream : d, 0.014); } });
    for (const s of [1, -1]) k.leg([0, 0.27, s * 0.055], [-0.05, 0.14, s * 0.055], [0.02, 0.012, s * 0.055], 0.017, 0x8f9aa6, s > 0 ? 0 : 0.5, () => { for (const a of [-0.35, 0.35, 2.8, 3.5]) k.tube([[0, 0.006, 0], [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08]], [0.012, 0.005], 0x8f9aa6, { seg: 4, steps: 1 }); });
  });
}

/** A collared lizard: turquoise and gold with two black collars. It runs on its hind legs when it means it. */
export function lizard(k: Kit) {
  const t = 0x2f9c92, g = 0xe6b548;
  const hide = (x: number, y: number, z: number) => (x > 0.158 && x < 0.176 ? P.cream : x > 0.135 && x < 0.2 ? 0x16181a : y < 0.068 ? P.cream : x > 0.19 ? g : Math.sin(x * 75) * Math.sin(z * 85 + 1.5) > 0.62 ? P.cream : x < -0.35 && Math.sin(x * 40) > 0.6 ? 0x1f6d68 : t);
  k.at(0, 0, 0, { s: 2 }, () => {
    k.flesh([{ a: [0.17, 0.12, 0], b: [0.06, 0.105, 0], r: 0.046, r1: 0.062 }, { a: [0.06, 0.105, 0], b: [-0.1, 0.092, 0.01], r: 0.066, r1: 0.056 }, { a: [-0.1, 0.092, 0.01], b: [-0.3, 0.066, -0.03], r: 0.05, r1: 0.031 }], hide, 0.012, 0.012);
    k.limb("tail", [-0.28, 0.07, -0.03], 0, () => k.tube([[-0.27, 0.07, -0.022], [-0.45, 0.045, -0.02], [-0.65, 0.028, 0.06], [-0.86, 0.024, 0.04], [-1.02, 0.03, -0.06]], [0.035, 0.024, 0.016, 0.01, 0.003], hide, { seg: 9, steps: 30 }));
    k.limb("head", [0.17, 0.12, 0], 0, () => {
      // Wide at the jaw, blunt at the snout.
      k.flesh([{ a: [0.215, 0.14, 0], b: [0.325, 0.137, 0], r: 0.058, r1: 0.034 }, { a: [0.225, 0.132, 0.034], r: 0.042 }, { a: [0.225, 0.132, -0.034], r: 0.042 }], (x, y) => (Math.abs(y - 0.127) < 0.006 && x > 0.24 ? 0x6a4a20 : y < 0.115 ? P.cream : g), 0.0115, 0.012);
      k.eyes(0.02, 0.268, 0.172, 0.039, 0xb5582a);
    });
    for (const s of [1, -1]) {
      k.limb("leg", [0.11, 0.1, s * 0.05], s > 0 ? 0.5 : 0, () => { k.tube([[0.11, 0.1, s * 0.03], [0.075, 0.1, s * 0.12], [0.13, 0.05, s * 0.15], [0.15, 0.01, s * 0.155]], [0.036, 0.026, 0.02, 0.016], t, { seg: 8, steps: 9 }); for (const a of [-0.6, 0, 0.6]) k.tube([[0.15, 0.01, s * 0.155], [0.15 + Math.cos(a) * 0.06, 0.004, s * 0.155 + Math.sin(a) * 0.05]], [0.011, 0.004], g, { seg: 4, steps: 1 }); });
      k.limb("leg", [-0.1, 0.09, s * 0.045], s > 0 ? 0 : 0.5, () => { k.tube([[-0.11, 0.09, s * 0.02], [-0.04, 0.115, s * 0.13], [-0.1, 0.065, s * 0.175], [-0.13, 0.012, s * 0.175]], [0.05, 0.046, 0.026, 0.017], (x, y, z) => (Math.abs(z) > 0.15 ? g : t), { seg: 9, steps: 12 }); for (const a of [-0.55, -0.1, 0.4]) k.tube([[-0.13, 0.012, s * 0.175], [-0.13 + Math.cos(a) * 0.12, 0.004, s * 0.185 + Math.sin(a) * 0.08]], [0.012, 0.004], g, { seg: 4, steps: 1 }); });
    }
  });
}
