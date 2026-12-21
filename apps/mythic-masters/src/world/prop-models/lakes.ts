// Region 5, the Great Lakes and Lake Champlain: a lighthouse, a wreck's ribs, an ice shanty, a bell buoy ashore, a gull and
// a piping plover.
import { P } from "./paint.ts";
import type { Kit, V3 } from "./kit.ts";

/** A lighthouse, 26 m, banded red and white, its gallery and lamp, the keeper's oil house at its foot. */
export function lighthouse(k: Kit) {
  k.apron(6.4, P.sand, 0.2);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28; k.rock(k.roll(0.7, 1.15), Math.cos(a) * 4.5, 0.2, Math.sin(a) * 4.5, i % 3 ? P.stone : P.slab); }
  k.lathe([[3.9, 0], [3.9, 0.9], [3.6, 1.05]], 0, 0, 0, P.stone, { seg: 18 });
  const R = (y: number) => 3.2 - 1.25 * Math.pow(y / 19, 0.75);
  for (let b = 0; b < 5; b++) { const y0 = 1 + b * 3.7, y1 = y0 + 3.7; k.lathe([[R(y0), 0], [R((y0 + y1) / 2), 1.85], [R(y1), 3.7]], 0, y0, 0, b % 2 ? P.red : P.white, { seg: 22 }); }
  for (const [y, a] of [[4.6, 0.4], [9.8, 1.3], [15, 0.2]] as const) k.at(Math.sin(a) * R(y) * 0.985, y, Math.cos(a) * R(y) * 0.985, { ry: a }, () => k.window(0.6, 1, 0, 0, 0, P.stone));
  // The door and its steps.
  k.at(0, 0, R(2), { }, () => { k.box(1.7, 2.8, 0.5, 0, 2, 0.1, P.stone, { b: 0.08 }); k.box(1.1, 2.2, 0.2, 0, 1.95, 0.35, P.green, { b: 0.03 }); k.fine(() => k.ball(0.06, 0.06, 0.06, 0.38, 1.9, 0.48, P.brass)); for (let i = 0; i < 3; i++) k.box(1.9, 0.3, 0.45, 0, 0.75 - i * 0.28, 0.6 + i * 0.4, P.slab, { b: 0.04 }); });
  // The gallery on brackets, its rail, the lantern room and the cap.
  k.lathe([[1.95, 0], [2.15, 0.35], [2.85, 0.75], [2.85, 1], [1.6, 1]], 0, 19.4, 0, P.stone, { seg: 20 });
  k.mid(() => { const n = k.d === 0 ? 16 : 8; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; k.beam([Math.cos(a) * 2.7, 20.3, Math.sin(a) * 2.7], [Math.cos(a) * 2.7, 21.4, Math.sin(a) * 2.7], 0.07, P.iron); } for (const y of [20.85, 21.4]) k.lathe([[2.66, 0], [2.74, 0], [2.74, 0.08], [2.66, 0.08]], 0, y, 0, P.iron, { seg: 20 }); });
  k.lathe([[1.55, 0], [1.55, 0.8], [1.45, 0.85]], 0, 20.4, 0, P.red, { seg: 12 });
  k.lit(() => k.cyl(1.3, 1.3, 2, 0, 21.2, 0, 0xffe3a0, { seg: 10 }), 1);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; k.beam([Math.cos(a) * 1.4, 21.2, Math.sin(a) * 1.4], [Math.cos(a) * 1.4, 23.2, Math.sin(a) * 1.4], 0.1, P.iron); }
  k.lathe([[1.85, 0], [1.8, 0.14], [1.1, 0.95], [0.3, 1.45], [0.34, 1.6], [0.3, 1.9], [0, 2]], 0, 23.15, 0, P.red, { seg: 14 }); k.cyl(0.05, 0.02, 1.3, 0, 25.1, 0, P.iron, { seg: 5 });
  k.at(5.4, 0, -2, { ry: 0.5 }, () => { k.shed(2.4, 2.8, 2.2, 0, P.white, { gable: 0.8 }); k.roof(2.4, 2.8, 2.15, 0.95, P.red); k.box(0.8, 1.6, 0.1, 0, 0.8, 1.45, P.green); });
}

/** A schooner's bones: a keel in the sand, ribs standing out of it, some planking left, her mast and a snapped spar. */
export function shipwreck(k: Kit) {
  k.apron(8.4, P.sand, 0.3, 1.6);
  k.at(0, 0.1, 0, { rx: 0.16 }, () => {
    k.beam([-12.4, 0.35, 0], [10.6, 0.35, 0], 0.7, P.dark, 0.6);
    const n = k.d === 0 ? 17 : k.d === 1 ? 13 : 9, rib = (u: number, v: number, s: number): V3 => { const f = Math.sqrt(Math.max(0, 1 - u * u * 0.96)), a = v * 1.72; return [u * 11.2 + (u > 0 ? v * 1.2 * u : v * 0.8 * u), 0.3 + (1 - Math.cos(a)) * 3.7 + Math.abs(u) ** 3 * 1.5, s * (Math.sin(a) * 3.6 * f + 0.15)]; };
    for (let i = 0; i < n; i++) for (const s of [1, -1]) {
      const u = -0.97 + (i / (n - 1)) * 1.94, tall = s > 0 ? k.roll(0.72, 1) : k.roll(0.4, 0.8);
      const pts = [0, 0.34, 0.68, 1].map((v) => rib(u, v * tall, s)); k.tube(pts, [0.27, 0.24, 0.2, 0.13], i % 3 ? P.grey : P.dark, { seg: 5, steps: 8 });
    }
    // Planks still fast on one quarter, sprung at the ends.
    const rows = k.d === 2 ? 2 : 6;
    for (let r = 0; r < rows; r++) { const v = 0.18 + (r / rows) * 0.62, u0 = -0.86 + r * 0.045, u1 = 0.32 - r * 0.09 + (r % 2) * 0.2; for (let i = 0; i < 5; i++) { const a = u0 + ((u1 - u0) * i) / 5, b = u0 + ((u1 - u0) * (i + 1)) / 5, h = 0.4 / rows; const o = (p: V3): V3 => [p[0], p[1] - 0.05, p[2] + 0.18]; k.sheet([o(rib(a, v, 1)), o(rib(b, v, 1)), o(rib(b, v + h, 1)), o(rib(a, v + h, 1))], r === rows - 1 ? P.teal : P.grey, 0.12); } }
    // Stem and stern posts.
    k.tube([[10.4, 0.4, 0], [12.2, 2.7, 0], [13.2, 6, 0]], [0.45, 0.38, 0.28], P.dark, { seg: 6 }); k.tube([[13, 5.6, 0], [15.4, 6.9, 0.1], [17.2, 7.5, 0.2]], [0.28, 0.2, 0.09], P.oak, { seg: 6 });
    k.box(0.6, 5, 0.7, -12.2, 2.6, 0, P.dark, { rz: 0.12 }); k.box(1.5, 2.6, 0.18, -13.1, 1.7, 0.1, P.rust, { rz: 0.1 });
    // Her mast, leaning, with a yard and shreds of canvas.
    k.log([2.2, 0.4, 0], [4.3, 11.4, -1.6], 0.36, P.oak, { r1: 0.22, end: P.sawn }); k.log([2.2, 8.7, -3.8], [5.6, 9.5, 1.6], 0.14, P.oak, { seg: 7 });
    k.sheet([[2.9, 8.75, -2.6], [4.6, 9.15, -0.1], [4.5, 7.6, 0], [4, 8.2, -0.8], [3.6, 6.6, -1.2], [2.8, 7.4, -2.3]], P.canvas, 0.04);
    k.mid(() => { for (const [x, z] of [[9.8, 0], [-3, 3.2], [-4, -2]] as const) k.log([4.2, 10.9, -1.55], [x, x > 5 ? 3 : 2.4, z], 0.045, P.rope, { seg: 4 }); });
  });
  k.mid(() => { k.at(-7, 0.4, 6, { rx: 0.5, ry: 0.7 }, () => { k.log([-0.9, 0, 0], [0.9, 0, 0], 0.12, P.oak); k.log([0, 0.3, 0], [0, -2.1, 0], 0.11, P.rust); k.tube([[-1, -1.3, 0], [-0.6, -2, 0], [0, -2.2, 0], [0.6, -2, 0], [1, -1.3, 0]], [0.05, 0.12, 0.14, 0.12, 0.05], P.rust, { seg: 6 }); k.at(0, 0.5, 0, {}, () => k.lathe([[0.2, -0.05], [0.28, 0], [0.2, 0.05]], 0, 0, 0, P.rust, { rx: Math.PI / 2, seg: 10 })); }); for (let i = 0; i < 6; i++) k.box(k.roll(1.2, 2.6), 0.1, 0.32, k.roll(-6, 9), 0.36, k.roll(4.3, 7), P.grey, { ry: k.roll(0, 3) }); });
}

/** An ice-fishing shanty still out in the wrong season: patched boards, a crooked pipe, tip-up flags, a bucket to sit on. */
export function iceShanty(k: Kit) {
  k.apron(2.8, P.sand, 0.08);
  for (const z of [-0.85, 0.85]) { k.box(3.1, 0.2, 0.18, 0, 0.18, z, P.oak); k.at(1.6, 0.2, z, { rz: 0.5 }, () => k.box(0.6, 0.18, 0.18, 0.2, 0.02, 0, P.oak)); }
  k.shed(2.3, 2, 2.05, 0.28, P.teal, { ragged: 0.03 });
  for (const x of [-1.15, 1.15]) for (const z of [-1, 1]) k.box(0.14, 2.15, 0.14, x, 1.35, z, P.cream);
  k.at(0, 2.35, 0, { rz: -0.13 }, () => { k.box(2.9, 0.09, 2.7, 0, 0.12, 0, P.dark); k.mid(() => { for (let i = 0; i < 4; i++) k.box(0.7, 0.06, 2.8, -1.08 + i * 0.72, 0.19 + (i % 2) * 0.02, 0, i === 2 ? P.rust : P.tin, { b: 0.01 }); }); });
  k.at(-0.45, 0.3, 1.05, {}, () => { k.boards(0.85, 1.72, -0.42, 0, 0, P.red, { n: 3 }); k.box(0.8, 0.12, 0.05, 0, 0.45, 0.05, P.cream); k.box(0.8, 0.12, 0.05, 0, 1.3, 0.05, P.cream); k.fine(() => k.tube([[0.28, 0.95, 0.05], [0.33, 0.9, 0.12], [0.28, 0.8, 0.05]], 0.02, P.iron)); });
  k.window(0.48, 0.48, 0.6, 1.5, 1.04, P.cream); k.at(1.18, 0, 0, { ry: Math.PI / 2 }, () => k.window(0.55, 0.5, 0, 1.5, 0, P.cream));
  k.tube([[0.7, 2.3, -0.5], [0.7, 2.95, -0.5], [0.85, 3.2, -0.5], [0.85, 3.6, -0.5]], 0.09, P.iron, { seg: 8 }); k.cyl(0.2, 0.03, 0.18, 0.85, 3.62, -0.5, P.rust, { seg: 9 });
  k.mid(() => {
    for (const [x, z, a] of [[2.1, 1.6, 0.3], [1.6, 2.3, 1.2]] as const) k.at(x, 0.1, z, { ry: a }, () => { k.beam([-0.4, 0.05, 0], [0.4, 0.05, 0], 0.06, P.oak); k.beam([0, 0.05, -0.35], [0, 0.05, 0.35], 0.06, P.oak); k.beam([0, 0, 0], [0.12, 0.85, 0], 0.035, P.tin); k.sheet([[0.12, 0.85, 0], [0.09, 0.6, 0], [0.42, 0.68, 0.06]], P.red, 0.02); });
    k.lathe([[0.19, 0], [0.24, 0.42], [0.26, 0.42], [0.26, 0.46], [0.21, 0.46], [0.17, 0.06], [0, 0.06]], -1.75, 0.08, 1.3, P.tin, { seg: 12 });
    k.at(-1.25, 0.1, -0.2, { rz: 0.14 }, () => { k.log([0, 0, 0], [0, 1.6, 0], 0.03, P.iron, { seg: 5 }); k.tube([[0, 1.6, 0], [0, 1.8, 0.16], [0, 1.95, -0.05], [0, 2.1, 0]], 0.03, P.iron, { seg: 5 }); });
    // A string of perch.
    k.log([-1.2, 1.9, 1.15], [-1.95, 1.75, 1.35], 0.02, P.rope, { seg: 4 }); k.beam([-1.95, 0, 1.35], [-1.95, 1.9, 1.35], 0.08, P.oak); for (let i = 0; i < 3; i++) k.at(-1.4 - i * 0.18, 1.62 - i * 0.04, 1.21 + i * 0.05, {}, () => { k.ball(0.055, 0.15, 0.035, 0, 0, 0, i % 2 ? P.yellow : 0x9a9a3c, { seg: 7 }); k.sheet([[0, -0.13, 0], [0.07, -0.25, 0], [-0.07, -0.25, 0]], P.rust, 0.015); });
  });
}

/** A bell buoy thrown up the beach, leaning in its chain. It still rings when the wind is right. */
export function bellBuoy(k: Kit) {
  k.apron(2.9, P.sand);
  k.at(0, 0.45, 0, { rz: -0.24, rx: 0.1 }, () => {
    k.lathe([[0.3, -0.5], [1, -0.2], [1.3, 0.15], [1.35, 0.55], [1.2, 0.8], [0.5, 0.9]], 0, 0, 0, P.red, { seg: 20 }); k.lathe([[1.33, 0], [1.44, 0.04], [1.44, 0.16], [1.33, 0.2]], 0, 0.28, 0, P.tar, { seg: 20 });
    k.fine(() => { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; k.ball(0.04, 0.04, 0.04, Math.cos(a) * 1.16, 0.84, Math.sin(a) * 1.16, P.iron, { seg: 5 }); } for (let i = 0; i < 16; i++) { const a = k.roll(0, 6.28); k.cyl(0.05, 0.02, 0.05, Math.cos(a) * 1.2, k.roll(-0.1, 0.1), Math.sin(a) * 1.2, P.cream, { seg: 5 }); } });
    k.legs(0.62, 0.28, 0.85, 3.6, 2, 0.1, P.red, P.rust);
    k.lathe([[0.42, 0], [0.4, 0.06], [0.3, 0.2], [0.24, 0.42], [0.14, 0.52], [0, 0.55]], 0, 1.85, 0, P.brass, { seg: 16, rz: 0.24 }); k.log([0, 2.4, 0], [0, 2.9, 0], 0.04, P.iron, { seg: 5 });
    k.mid(() => { for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28; k.log([Math.cos(a) * 0.3, 2.35, Math.sin(a) * 0.3], [Math.cos(a) * 0.55, 1.85, Math.sin(a) * 0.55], 0.025, P.iron, { seg: 5 }); k.ball(0.08, 0.08, 0.08, Math.cos(a) * 0.55, 1.82, Math.sin(a) * 0.55, P.iron, { seg: 7 }); } });
    k.cyl(0.42, 0.42, 0.1, 0, 3.6, 0, P.red); k.cyl(0.2, 0.2, 0.12, 0, 3.7, 0, P.iron); k.lit(() => k.lathe([[0.16, 0], [0.18, 0.15], [0.14, 0.32], [0, 0.38]], 0, 3.82, 0, P.lamp, { seg: 10 })); k.mid(() => { for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28; k.tube([[Math.cos(a) * 0.22, 3.75, Math.sin(a) * 0.22], [Math.cos(a) * 0.24, 4.05, Math.sin(a) * 0.24], [0, 4.3, 0]], 0.018, P.iron, { seg: 4 }); } });
  });
  // Chain: link after link, up the sand.
  k.mid(() => { const n = k.d === 0 ? 13 : 7; for (let i = 0; i < n; i++) { const u = i / n; k.at(0.7 + u * 2.6, 0.17, 0.9 + Math.sin(u * 5) * 0.6, { ry: -u, rx: i % 2 ? 1.5 : 0.2 }, () => k.lathe([[0.1, -0.03], [0.17, 0], [0.1, 0.03]], 0, 0, 0, P.rust, { seg: 9 })); } });
  for (const [x, z, r] of [[-1.6, 1.5, 0.45], [-2.1, 0.7, 0.3], [1.2, -1.7, 0.5]] as const) k.rock(r, x, 0.1, z, P.stone);
  k.mid(() => k.tube([[-2.4, 0.2, -1.4], [-1.2, 0.3, -1.9], [0.3, 0.22, -2.3], [0.9, 0.5, -2.6]], [0.13, 0.15, 0.11, 0.03], P.grey, { seg: 6 }));
}

/** A herring gull standing on one opinion. It leaves with your lunch. */
export function gull(k: Kit) {
  const w = P.white, g = 0x9fb0bd;
  k.at(0, 0, 0, { s: 1.25 }, () => {
    k.ball(0.27, 0.15, 0.145, -0.02, 0.36, 0, w, { rz: 0.12 }); k.ball(0.23, 0.1, 0.14, -0.06, 0.4, 0, g, { rz: 0.12 });
    k.tube([[0.16, 0.42, 0], [0.24, 0.53, 0], [0.26, 0.6, 0]], [0.12, 0.085, 0.08], w, { seg: 9 }); k.ball(0.1, 0.082, 0.078, 0.285, 0.63, 0, w);
    k.tube([[0.37, 0.625, 0], [0.45, 0.62, 0], [0.505, 0.585, 0]], [0.034, 0.028, 0.006], P.yellow, { seg: 7 }); k.ball(0.013, 0.013, 0.02, 0.47, 0.597, 0, P.red, { seg: 5 }); k.eyes(0.021, 0.325, 0.655, 0.054, 0xf0d87a);
    k.limb("tail", [-0.26, 0.36, 0], 0, () => k.sheet([[-0.24, 0.39, 0.07], [-0.46, 0.35, 0.1], [-0.47, 0.345, -0.1], [-0.24, 0.39, -0.07]], w, 0.02));
    for (const s of [1, -1]) k.limb("wing", [0.08, 0.42, s * 0.1], 0, () => { k.tube([[0.1, 0.42, s * 0.1], [0.16, 0.44, s * 0.4], [0.02, 0.43, s * 0.82]], [0.045, 0.04, 0.012], g, { seg: 6 }); const n = k.d === 0 ? 8 : 4; for (let i = 0; i < n; i++) { const u = i / (n - 1), z = 0.1 + u * 0.66, W = 0.78 / n; k.sheet([[0.13 - u * u * 0.08, 0.43, s * z], [-0.15 + u * 0.06, 0.41, s * (z + u * 0.2)], [-0.14 + u * 0.06, 0.41, s * (z + W + u * 0.22)], [0.13 - u * u * 0.08, 0.435, s * (z + W)]], u > 0.8 ? P.tar : g, 0.016); } });
    for (const s of [1, -1]) k.leg([-0.02, 0.24, s * 0.06], [-0.03, 0.13, s * 0.06], [0.01, 0.015, s * 0.06], 0.017, 0xe0958a, s > 0 ? 0 : 0.5, () => k.sheet([[-0.02, 0.008, 0], [0.1, 0.005, 0.055], [0.115, 0.005, 0], [0.1, 0.005, -0.055]], 0xe0958a, 0.012));
  });
}

/** A piping plover: a sand-coloured ball on orange pins, one black collar. It runs ahead of you, stops, and runs again. */
export function plover(k: Kit) {
  const sand = 0xcdb58e, o = 0xee8a2c;
  k.at(0, 0, 0, { s: 1.7 }, () => {
    // Sand above, white below, one flat black band at the throat and one across the brow.
    const coat = (x: number, y: number, z: number) => {
      const up = y - x * 0.85; // up the neck
      if (Math.abs(x * 0.62 + y * 0.78 - 0.302) < 0.0105 && y < 0.325) return P.tar;
      if (x * 0.62 + y * 0.78 > 0.302) { if (x > 0.136 && x < 0.158 && y > 0.352) return P.tar; return (x > 0.15 && y > 0.335) || y < 0.31 || (x > 0.145 && y < 0.325) ? P.white : sand; }
      return up > 0.2 - Math.abs(z) * 0.2 ? sand : P.white;
    };
    k.flesh([{ a: [-0.09, 0.215, 0], b: [0.045, 0.215, 0], r: 0.068, r1: 0.098 }, { a: [0.045, 0.23, 0], b: [0.105, 0.31, 0], r: 0.085, r1: 0.062 }, { a: [0.12, 0.335, 0], r: 0.071 }], coat, 0.0125, 0.016);
    k.tube([[0.183, 0.33, 0], [0.232, 0.324, 0]], [0.017, 0.007], (x) => (x > 0.213 ? P.tar : o), { seg: 7, steps: 8 }); k.eyes(0.0185, 0.155, 0.348, 0.049, 0x1c1510);
    k.limb("tail", [-0.13, 0.22, 0], 0, () => { k.sheet([[-0.11, 0.25, 0.038], [-0.24, 0.23, 0.042], [-0.255, 0.226, 0], [-0.24, 0.23, -0.042], [-0.11, 0.25, -0.038]], sand, 0.014); k.sheet([[-0.2, 0.231, 0.034], [-0.27, 0.22, 0.03], [-0.28, 0.217, 0], [-0.27, 0.22, -0.03], [-0.2, 0.231, -0.034]], P.dark, 0.01); });
    for (const s of [1, -1]) k.smallWing(s, [0.05, 0.255, 0.075], 0.24, 0.15, 0xbfa57c, 0x7a6248);
    for (const s of [1, -1]) k.leg([0, 0.14, s * 0.04], [-0.015, 0.075, s * 0.04], [0.005, 0.008, s * 0.04], 0.011, o, s > 0 ? 0 : 0.5, () => { for (const a of [-0.5, 0, 0.5]) k.tube([[0, 0.004, 0], [Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04]], [0.008, 0.004], o, { seg: 3, steps: 1 }); });
  });
}
