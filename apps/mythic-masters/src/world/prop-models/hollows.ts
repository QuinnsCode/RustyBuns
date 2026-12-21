// Region 2, the Appalachian hollows: a coal tipple, a rail trestle, a still, a mine mouth, salamanders and a wild turkey.
import { barrel } from "./pines.ts";
import { P } from "./paint.ts";
import type { Kit } from "./kit.ts";

/** A coal tipple: a tall tin-and-timber breaker on stilts, its long conveyor climbing out of the hill, a car under the chute. */
export function tipple(k: Kit) {
  k.apron(9.5, P.coal, 0.12, 1.5);
  for (const x of [-3.6, 0, 3.6]) for (const z of [-2.6, 2.6]) { k.beam([x * 1.12, -0.6, z * 1.18], [x, 8, z], 0.44, P.dark); k.box(1.1, 0.7, 1.1, x * 1.12, 0.05, z * 1.18, P.stone, { b: 0.1 }); }
  k.mid(() => { for (const z of [-2.6, 2.6]) for (const x of [-3.6, 0]) { k.beam([x, 1, z * 1.1], [x + 3.6, 7.4, z], 0.2, P.oak); k.beam([x + 3.6, 1, z * 1.1], [x, 7.4, z], 0.2, P.oak); } for (const x of [-3.6, 0, 3.6]) k.beam([x, 4.4, -2.8], [x, 4.4, 2.8], 0.24, P.oak); });
  k.box(8.6, 0.5, 6.6, 0, 8, 0, P.dark);
  k.shed(8, 6, 6, 8.2, P.grey, { gable: 1.9, ragged: 0.25 });
  k.roof(8, 6, 14.1, 2, P.rust, { tin: true });
  // The headhouse on its shoulder.
  k.at(-1.8, 15, 0, {}, () => { k.shed(3.6, 3.4, 3.2, 0, P.grey, { gable: 1.1, ragged: 0.2 }); k.roof(3.6, 3.4, 3.1, 1.2, P.rust, { tin: true }); k.window(0.9, 0.9, 0, 1.9, 1.74, P.dark); });
  for (const x of [-2.6, 0, 2.6]) k.window(1, 1.2, x, 11.6, 3.05, P.dark);
  k.at(0, 0, 0, { ry: Math.PI }, () => { for (const x of [-2.2, 1.8]) k.window(1, 1.2, x, 11.6, 3.05, P.dark); });
  // The conveyor: a covered way on bents, from the hill to the headhouse.
  const a = [15.5, 1.2, 0] as const, b = [3.6, 11.8, 0] as const, len = Math.hypot(a[0] - b[0], b[1] - a[1]), tilt = -Math.atan2(b[1] - a[1], a[0] - b[0]);
  k.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, { rz: tilt }, () => {
    for (const s of [1, -1]) k.at(0, 0, 0, { ry: s > 0 ? 0 : Math.PI }, () => k.boards(len, 1.7, -len / 2, 0, 1.05, P.grey, { n: 22, ragged: 0.2 }));
    k.box(len, 0.3, 2.3, 0, -0.1, 0, P.dark); k.roof(len, 2.2, 1.65, 0.7, P.rust, { tin: true, over: 0.2 });
  });
  for (const u of [0.25, 0.6]) { const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u; for (const s of [1, -1]) k.beam([x, -0.6, s * 1.9], [x, y, s * 0.9], 0.3, P.dark); k.beam([x, y * 0.5, -1.5], [x, y * 0.5, 1.5], 0.2, P.oak); }
  // Chutes, and a hopper car on its bit of track.
  for (const x of [-2, 2]) k.at(x, 7.2, 1.2, { rx: 0.55 }, () => k.box(1.5, 3.4, 0.9, 0, -0.6, 0, P.iron, { b: 0.08 }));
  k.mid(() => { for (let i = 0; i < 13; i++) k.box(0.34, 0.2, 2.7, -7 + i * 1.15, 0.12, 0.9, P.dark, { b: 0.03 }); });
  for (const z of [0.15, 1.65]) k.box(15, 0.18, 0.12, -0.2, 0.32, z, P.rust, { b: 0.02 });
  k.at(-1.6, 0.4, 0.9, {}, () => {
    for (const s of [1, -1]) k.boards(4.6, 1.5, -2.3, 0.7, s * 1.02, P.red, { n: 5, lie: true, th: 0.09 });
    for (const s of [1, -1]) k.box(0.12, 1.5, 2, s * 2.3, 1.45, 0, P.red); k.box(4.5, 0.2, 1.9, 0, 0.7, 0, P.iron);
    k.ball(2.1, 0.75, 0.9, 0, 2.1, 0, P.coal, { seg: 9 }); k.fine(() => { for (let i = 0; i < 16; i++) k.rock(k.roll(0.14, 0.3), k.roll(-1.8, 1.8), 2.5 + k.roll(-0.1, 0.2), k.roll(-0.6, 0.6), P.coal); });
    for (const x of [-1.5, 1.5]) for (const z of [0.8, -0.8]) k.wheel(0.42, x, 0.34, z, P.iron, P.rust, 6, 0.14);
  });
  for (let i = 0; i < 9; i++) k.rock(k.roll(0.4, 0.9), 5.8 + k.roll(-1.5, 1.5), 0.2, 3.9 + k.roll(-1.2, 1.2), P.coal);
}

/** A timber rail trestle striding over nothing: six bents, the middle ones tallest, and a gap where the deck has gone. */
export function trestle(k: Kit) {
  const n = 7, L = 33, top = 12;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + 1 + (i * (L - 2)) / (n - 1), broken = i === 5;
    k.box(1.2, 0.8, 8.4, x, 0, 0, P.stone, { b: 0.12 });
    for (const s of [1, -1]) { k.beam([x, -0.5, s * 3.7], [x, top - 0.4, s * 1.35], 0.42, P.dark); k.beam([x, -0.5, s * 1.3], [x, top - 0.4, s * 0.55], 0.38, P.dark); }
    for (const y of [3.4, 6.6, 9.6]) k.beam([x, y, -3.7 + (y / top) * 2.3], [x, y, 3.7 - (y / top) * 2.3], 0.3, P.oak);
    k.mid(() => { k.beam([x + 0.24, 0.6, -3.5], [x + 0.24, 6.4, 2.4], 0.18, P.grey); k.beam([x - 0.24, 0.6, 3.5], [x - 0.24, 6.4, -2.4], 0.18, P.grey); k.beam([x + 0.24, 6.7, -2.4], [x + 0.24, 11.2, 1.5], 0.16, P.grey); });
    k.box(0.5, 0.5, 4.4, x, top - 0.2, 0, P.dark);
    if (i + 1 < n) {
      const x1 = x + (L - 2) / (n - 1);
      k.mid(() => { for (const s of [1, -1]) k.beam([x, 6.6, s * 2.45], [x1, 6.6, s * 2.45], 0.22, P.oak); });
      if (broken) { k.beam([x, top, 0.85], [x + 3.2, top - 1.6, 1.1], 0.36, P.dark); continue; }
      for (const s of [1, -1]) k.beam([x - 0.2, top + 0.25, s * 0.85], [x1 + 0.2, top + 0.25, s * 0.85], 0.42, P.dark);
    }
  }
  // Ties and rails, the rails run on bare across the gap.
  const ties = k.d === 0 ? 34 : k.d === 1 ? 17 : 0;
  for (let i = 0; i < ties; i++) { const x = -L / 2 + (i / ties) * L; if (x > 9.9 && x < 14.6) continue; k.box(0.32, 0.22, 3.3 + k.roll(-0.2, 0.2), x, top + 0.58, k.roll(-0.08, 0.08), P.oak, { b: 0.03, ry: k.roll(-0.04, 0.04) }); }
  if (k.d === 2) k.box(L - 6, 0.25, 3.2, -3, top + 0.56, 0, P.oak);
  for (const s of [1, -1]) k.tube([[-L / 2, top + 0.78, s * 0.72], [0, top + 0.78, s * 0.72], [9.6, top + 0.78, s * 0.72], [12.2, top + 0.5, s * 0.76], [14.8, top + 0.78, s * 0.72], [L / 2, top + 0.78, s * 0.72]], 0.09, P.rust, { seg: 4, steps: 22 });
  // A lantern someone still fills, on the last sound bent.
  k.box(0.14, 1.6, 0.14, 9, top + 1.4, 1.5, P.oak); k.lit(() => k.ball(0.17, 0.22, 0.17, 9, top + 2.05, 1.8, P.lamp, { seg: 8 })); k.mid(() => k.cyl(0.24, 0.05, 0.2, 9, top + 2.24, 1.8, P.iron, { seg: 8 }));
}

/** A moonshine still at work: a copper pot on a stone fire, the cap and its arm, a thump keg, the worm in its barrel, jugs. */
export function still(k: Kit) {
  k.apron(2.9, P.earth);
  const n = k.d === 0 ? 12 : k.d === 1 ? 8 : 5;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) { const a = 0.45 + ((i + row * 0.5) / n) * 5.4; k.rock(0.36, Math.cos(a) * 0.98, 0.25 + row * 0.42, Math.sin(a) * 0.98, row ? P.stone : P.slab, { sy: 0.68 }); }
  k.lit(() => { k.ball(0.62, 0.26, 0.62, 0, 0.32, 0, P.ember, { seg: 9 }); k.fine(() => { for (let i = 0; i < 4; i++) k.cyl(0.16, 0.01, 0.6, k.roll(-0.3, 0.6), 0.3, k.roll(-0.25, 0.25), P.yellow, { seg: 5, rz: k.roll(-0.2, 0.2) }); }); });
  k.log([1.7, 0.18, -0.35], [0.4, 0.3, -0.1], 0.13, P.bark, { end: P.sawn, seg: 7 }); k.log([1.75, 0.16, 0.3], [0.4, 0.3, 0.12], 0.12, P.bark, { end: P.sawn, seg: 7 });
  k.lathe([[0.6, 0], [0.92, 0.16], [1, 0.55], [0.92, 1], [0.6, 1.3], [0.36, 1.42], [0.34, 1.55], [0.48, 1.72], [0.46, 1.98], [0.24, 2.16], [0.1, 2.2]], 0, 0.72, 0, P.copper, { seg: 22 });
  k.mid(() => { for (const [r, y] of [[1.0, 1.24], [0.4, 2.2]] as const) k.lathe([[r, 0], [r + 0.035, 0.02], [r + 0.035, 0.07], [r, 0.09]], 0, y, 0, P.brass, { seg: 22 }); });
  k.fine(() => { for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; k.ball(0.028, 0.028, 0.028, Math.cos(a) * 1.03, 1.29, Math.sin(a) * 1.03, P.brass, { seg: 5 }); } });
  k.tube([[0, 2.85, 0], [-0.3, 3.12, 0.1], [-1, 2.75, 0.35], [-1.6, 1.95, 0.55], [-1.62, 1.45, 0.55]], [0.13, 0.12, 0.09, 0.07, 0.06], P.copper, { seg: 8, steps: 16 });
  barrel(k, -1.62, 0.35, 0.55, 0.42); k.box(1.1, 0.35, 1.1, -1.62, 0.18, 0.55, P.stone, { b: 0.08 });
  k.tube([[-1.62, 1.35, 0.7], [-1.9, 1.75, 1.1], [-2, 1.7, 1.7], [-1.9, 1.45, 1.95]], 0.055, P.copper, { seg: 7, steps: 12 });
  barrel(k, -1.8, 0, 2.1, 0.66, P.grey, 0x7fa6a8);
  k.mid(() => {
    k.tube([[-1.15, 0.45, 2.3], [-0.85, 0.42, 2.42], [-0.78, 0.36, 2.44]], 0.04, P.copper, { seg: 6 });
    k.tube(Array.from({ length: 14 }, (_, i) => { const a = i * 0.8; return [-1.8 + Math.cos(a) * 0.36, 1.42 + i * 0.022, 2.1 + Math.sin(a) * 0.36] as const; }), 0.04, P.copper, { seg: 5, steps: 26 });
    jug(k, -0.72, 0, 2.5, 0.9); jug(k, 0.1, 0, 2.55, 1); jug(k, 0.55, 0, 2.15, 0.85);
    for (let i = 0; i < 5; i++) k.log([1.6, 0.16 + (i > 2 ? 0.28 : 0), -1.9 + (i % 3) * 0.32 + (i > 2 ? 0.16 : 0)], [2.7, 0.16 + (i > 2 ? 0.28 : 0), -1.7 + (i % 3) * 0.32 + (i > 2 ? 0.16 : 0)], 0.15, P.bark, { end: P.sawn, seg: 8 });
    sack(k, 0.9, 0, -2, 0.55); sack(k, 0.15, 0, -2.1, 0.5);
  });
}
/** A stoneware jug with a cob in its neck. */
export function jug(k: Kit, x: number, y: number, z: number, s = 1) {
  k.at(x, y, z, { s, ry: k.roll(0, 6) }, () => {
    k.lathe([[0.19, 0], [0.21, 0.05], [0.21, 0.26]], 0, 0, 0, P.cream, { seg: 12 }); k.lathe([[0.21, 0.26], [0.17, 0.38], [0.07, 0.45], [0.06, 0.52], [0.075, 0.54], [0, 0.54]], 0, 0, 0, P.cedar, { seg: 12 });
    k.cyl(0.05, 0.035, 0.12, 0, 0.52, 0, P.hay, { seg: 6 }); k.fine(() => k.tube([[0.06, 0.49, 0], [0.18, 0.46, 0], [0.18, 0.33, 0]], 0.02, P.cedar, { seg: 5 }));
  });
}
/** A sack, tied at the neck. */
export function sack(k: Kit, x: number, y: number, z: number, s = 0.5) {
  k.at(x, y, z, { s: s / 0.5, ry: k.roll(0, 6) }, () => { k.lathe([[0.3, 0], [0.38, 0.12], [0.36, 0.4], [0.2, 0.62], [0.09, 0.68], [0.16, 0.8], [0.12, 0.8]], 0, 0, 0, P.canvas, { seg: 11 }); k.mid(() => k.lathe([[0.1, 0], [0.13, 0.03], [0.1, 0.06]], 0, 0.65, 0, P.rope, { seg: 8 })); });
}

/** A mine mouth in a bank of rock: square-set timbers, dark behind them, a coal cart on rails that come out and stop. */
export function mineCart(k: Kit) {
  k.apron(3.6, P.earth);
  k.top = [P.moss, 0.6];
  for (const [x, y, z, r] of [[-2.7, 1.1, -1.7, 1.5], [-2.5, 2.6, -2.2, 1.35], [2.7, 1, -1.8, 1.55], [2.4, 2.7, -2.3, 1.3], [0, 3.7, -2.4, 1.7], [-1.3, 3.5, -1.9, 1.05], [1.4, 3.4, -1.9, 1.1], [0, 1.6, -3.9, 2.4]] as const) k.rock(r, x, y, z, P.slab, { sy: 0.9 });
  k.top = [P.moss, 0];
  k.box(2.7, 2.7, 0.5, 0, 1.3, -1.75, 0x050404, { b: 0 });
  for (const s of [1, -1]) k.beam([s * 1.62, -0.3, -1.05], [s * 1.35, 2.75, -1.05], 0.34, P.oak);
  k.beam([-1.95, 2.9, -1.05], [1.95, 2.96, -1.05], 0.38, P.oak);
  k.mid(() => { k.beam([-1.6, 2.1, -1], [-0.9, 2.8, -1], 0.2, P.grey); k.beam([1.6, 2.1, -1], [0.9, 2.8, -1], 0.2, P.grey); k.box(1.5, 0.42, 0.08, 0, 3.28, -0.95, P.cream, { rz: -0.07 }); k.fine(() => { for (let i = 0; i < 5; i++) k.box(0.13, 0.2, 0.03, -0.5 + i * 0.25, 3.28 - (i - 2) * 0.017, -0.89, P.tar, { b: 0 }); }); });
  k.at(1.15, 2.35, -0.7, {}, () => { k.lit(() => k.ball(0.12, 0.16, 0.12, 0, 0, 0, P.lamp, { seg: 8 })); k.cyl(0.17, 0.04, 0.14, 0, 0.14, 0, P.iron, { seg: 8 }); k.cyl(0.15, 0.15, 0.08, 0, -0.2, 0, P.iron, { seg: 8 }); });
  k.mid(() => { for (let i = 0; i < 7; i++) k.box(1.7, 0.14, 0.24, k.roll(-0.05, 0.05), 0.14, -1.1 + i * 0.68, P.dark, { b: 0.03, ry: k.roll(-0.06, 0.06) }); });
  for (const s of [1, -1]) k.tube([[s * 0.52, 0.28, -1.8], [s * 0.52, 0.28, 1.6], [s * 0.5, 0.32, 3], [s * 0.62, 0.55, 3.7]], 0.05, P.rust, { seg: 5 });
  k.at(0, 0.32, 1.1, { ry: 0.02 }, () => {
    for (const s of [1, -1]) { k.at(0, 0, 0, { ry: Math.PI / 2 }, () => k.at(0, 0, s * 0.6, { rx: s * 0.14 }, () => k.boards(1.9, 0.95, -0.95, 0.32, 0, P.oak, { n: 4, lie: true, th: 0.08 }))); k.at(0, 0, s * 0.96, {}, () => k.boards(1.24, 0.95, -0.62, 0.32, 0, P.oak, { n: 4, lie: true, th: 0.08 })); for (const x of [-0.62, 0.62]) k.box(0.1, 1.05, 0.1, x, 0.8, s * 0.98, P.iron); }
    k.box(1.2, 0.12, 1.9, 0, 0.32, 0, P.iron); k.ball(0.58, 0.4, 0.88, 0, 1.2, 0, P.coal, { seg: 9 });
    k.mid(() => { for (let i = 0; i < (k.d === 0 ? 14 : 5); i++) k.rock(k.roll(0.12, 0.23), k.roll(-0.42, 0.42), 1.5 + k.roll(-0.08, 0.1), k.roll(-0.65, 0.65), P.coal); });
    for (const z of [-0.55, 0.55]) for (const s of [1, -1]) k.at(s * 0.52, 0.24, z, { ry: Math.PI / 2 }, () => k.wheel(0.26, 0, 0, 0, P.iron, P.rust, 6, 0.1));
  });
  k.mid(() => { k.log([2, 0, 0.7], [1.75, 1.5, -0.6], 0.045, P.oak, { seg: 5 }); k.tube([[1.4, 1.35, -0.75], [1.76, 1.52, -0.6], [2.15, 1.32, -0.45]], [0.015, 0.05, 0.015], P.iron, { seg: 5 }); });
}

/** Three red salamanders on a wet stone. They slide under it when you lean in. */
export function salamanders(k: Kit) {
  k.top = [0x5d7a45, 0.75];
  k.lathe([[0.74, -0.12], [0.78, 0.04], [0.72, 0.13], [0.55, 0.19], [0, 0.205]], 0, 0, 0, 0x59646a, { seg: 13 }); k.rock(0.2, 0.62, 0.03, 0.42, 0x66706f, { sy: 0.55 }); k.rock(0.17, -0.6, 0.03, -0.42, 0x59646a, { sy: 0.6 });
  k.mid(() => { for (let i = 0; i < 12; i++) { const a = 2.2 + i * 0.36, r = k.roll(0.55, 0.74); k.ball(k.roll(0.05, 0.1), k.roll(0.03, 0.055), k.roll(0.05, 0.09), Math.cos(a) * r, 0.17 - (r - 0.55) * 0.3, Math.sin(a) * r, i % 2 ? P.moss : 0x86a34c, { seg: 7 }); } });
  k.top = [0xffffff, 0];
  for (const [x, z, ry, s, c] of [[0.12, 0.34, 0.12, 1.4, 0xd8402a], [-0.2, -0.3, 0.95, 1.15, 0xee7a2a]] as const) k.limb("head", [x * 0.4, -0.12, z * 0.4], 0, () => k.at(x, 0.19, z, { ry, s }, () => {
    const hide = (X: number, Y: number, Z: number) => (Y < 0.028 ? 0xf0a06a : Math.sin(X * 95 + 1) * Math.sin(Z * 105 + X * 40) > 0.5 && Y > 0.05 ? 0x2a1416 : c);
    // A fat S of a body that thins into the tail, a flat round head, four splayed legs.
    k.flesh([{ a: [0.2, 0.055, 0.03], b: [0.06, 0.06, -0.025], r: 0.05, r1: 0.062 }, { a: [0.06, 0.06, -0.025], b: [-0.1, 0.058, 0.02], r: 0.062, r1: 0.055 }, { a: [-0.1, 0.058, 0.02], b: [-0.24, 0.045, 0.075], r: 0.05, r1: 0.036 }, { a: [-0.24, 0.045, 0.075], b: [-0.37, 0.034, 0.03], r: 0.036, r1: 0.024 }, { a: [-0.37, 0.034, 0.03], b: [-0.46, 0.026, -0.07], r: 0.024, r1: 0.009 },
      { a: [0.285, 0.06, 0.05], b: [0.33, 0.056, 0.055], r: 0.062, r1: 0.05, sy: 0.72 }], hide, 0.013, 0.012);
    for (const [lx, lz, sw] of [[0.15, 1, 0.05], [0.15, -1, 0.03], [-0.11, 1, -0.05], [-0.11, -1, -0.03]] as const) {
      const fx = lx + sw, fz = lz * 0.15;
      k.tube([[lx, 0.052, lz * 0.03], [lx + sw * 0.7, 0.058, lz * 0.1], [fx, 0.014, fz]], [0.03, 0.023, 0.019], c, { seg: 7, steps: 5 });
      k.mid(() => { for (const a of [-0.8, -0.1, 0.6]) k.tube([[fx, 0.012, fz], [fx + Math.cos(a) * 0.045, 0.005, fz + lz * 0.018 + Math.sin(a) * 0.03]], [0.013, 0.007], c, { seg: 4, steps: 1 }); });
    }
    k.at(0, 0, 0.052, {}, () => k.eyes(0.0145, 0.322, 0.082, 0.043, 0xd9a52c));
  }));
}

/** A wild turkey tom: bronze barrel of a body, a fan of a tail, a blue head with a red wattle, all bluster until you come. */
export function turkey(k: Kit) {
  const bronze = 0x5c3d28, sheen = 0x7a5a2c, dark = 0x38281f;
  k.ball(0.36, 0.3, 0.27, 0, 0.62, 0, bronze, { rz: 0.15 }); k.ball(0.24, 0.25, 0.22, 0.2, 0.66, 0, dark);
  k.fine(() => { for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const a = -1.2 + (i / 8) * 2.4, x = 0.3 - r * 0.15; k.at(x, 0.66, 0, { rx: a }, () => k.ball(0.075, 0.03, 0.045, 0, 0.26 + (r > 0 && r < 3 ? 0.03 : 0), 0, r % 2 ? sheen : bronze, { seg: 6, rz: 0.3 })); } });
  // The fan: two rows of feathers, barred, with a pale edge.
  k.limb("tail", [-0.28, 0.66, 0], 0, () => { const n = k.d === 0 ? 15 : 9; for (let i = 0; i < n; i++) { const a = -1.35 + (i / (n - 1)) * 2.7, c = Math.cos(a), s = Math.sin(a), w = 1.9 / n; const p = (r: number, o: number) => [-0.3 - r * 0.2, 0.66 + Math.cos(a + o) * r, Math.sin(a + o) * r] as const; k.sheet([p(0.1, 0), p(0.52, -w * 0.45), p(0.6, 0), p(0.52, w * 0.45)], i % 2 ? bronze : sheen, 0.02); k.sheet([p(0.51, -w * 0.45), p(0.555, -w * 0.4), [-0.3 - 0.63 * 0.2, 0.66 + c * 0.625, s * 0.625], p(0.555, w * 0.4), p(0.51, w * 0.45)], P.cream, 0.026); } });
  for (const s of [1, -1]) k.limb("wing", [0.1, 0.74, s * 0.22], 0, () => { k.ball(0.26, 0.17, 0.05, -0.04, 0.62, s * 0.29, dark, { rz: 0.35 }); const n = k.d === 0 ? 6 : 3; for (let i = 0; i < n; i++) k.sheet([[0.02 - i * 0.05, 0.62, s * 0.31], [-0.16 - i * 0.05, 0.36 + i * 0.015, s * 0.34], [-0.21 - i * 0.05, 0.38 + i * 0.015, s * 0.33], [-0.05 - i * 0.05, 0.63, s * 0.3]], i % 2 ? P.cream : dark, 0.02); });
  for (const s of [1, -1]) k.leg([0, 0.4, s * 0.12], [-0.04, 0.22, s * 0.12], [0.03, 0.02, s * 0.12], 0.032, 0xc07a5a, s > 0 ? 0 : 0.5, () => { for (const a of [-0.55, 0, 0.55, Math.PI]) k.tube([[0, 0.01, 0], [Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13]], [0.022, 0.01], 0xc07a5a, { seg: 4, steps: 1 }); });
  k.limb("head", [0.3, 0.8, 0], 0, () => {
    k.tube([[0.3, 0.76, 0], [0.42, 0.9, 0], [0.4, 1.05, 0], [0.46, 1.13, 0]], [0.13, 0.07, 0.052, 0.06], 0xb8433a, { seg: 8, steps: 9 }); k.ball(0.09, 0.075, 0.065, 0.5, 1.16, 0, 0x6d9fc0);
    k.tube([[0.56, 1.17, 0], [0.63, 1.15, 0], [0.655, 1.12, 0]], [0.03, 0.02, 0.004], P.yellow, { seg: 6 }); k.tube([[0.55, 1.19, 0.01], [0.62, 1.16, 0.045], [0.615, 1.05, 0.05]], [0.016, 0.022, 0.014], 0xc8382c, { seg: 6 });
    k.ball(0.035, 0.065, 0.025, 0.485, 1.06, 0, 0xd0392c); k.ball(0.03, 0.05, 0.025, 0.46, 0.98, 0.01, 0xd0392c); k.eyes(0.022, 0.522, 1.185, 0.046, 0x7a4a24);
  });
  k.tube([[0.34, 0.6, 0], [0.42, 0.5, 0], [0.42, 0.36, 0]], [0.02, 0.024, 0.006], P.tar, { seg: 5 });
}
