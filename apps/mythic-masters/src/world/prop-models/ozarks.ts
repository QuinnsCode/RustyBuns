// Region 8, the Ozarks and the southern plains: a grist mill, a wooden oil derrick, a storm cellar, a hay wagon, an
// armadillo and a covey of bobwhite.
import { jug, sack } from "./hollows.ts";
import { P } from "./paint.ts";
import type { Kit } from "./kit.ts";

/** A red grist mill on a stone foot, its overshot wheel still turning, a flume running down to it from the hill. */
export function gristMill(k: Kit) {
  k.apron(7.4, P.earth, 0.15, 1.15);
  // Field stone to the first floor.
  for (let q = 0; q < 4; q++) k.at(0, 0, 0, { ry: (q * Math.PI) / 2 }, () => { const w = q % 2 ? 6.6 : 8.6, d = q % 2 ? 4.3 : 3.3, rows = k.d === 0 ? 5 : k.d === 1 ? 3 : 1, n = k.d === 0 ? 8 : k.d === 1 ? 4 : 1; for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) k.box(w / n - 0.04, 3.4 / rows - 0.04, 0.7, -w / 2 + ((i + 0.5 + (n > 1 && r % 2 ? 0.2 : -0.1)) * w) / n, -0.4 + (3.4 / rows) * (r + 0.5), d - 0.35 + k.roll(-0.05, 0.05), (r + i) % 4 ? P.stone : P.slab, { b: 0.09 }); });
  k.shed(8.4, 6.4, 4.8, 3, P.red, { gable: 3, ragged: 0.03 }); k.roof(8.4, 6.4, 7.75, 3.1, P.grey, { rows: 9, over: 0.5, missing: 0.05 });
  for (const s of [1, -1]) for (const z of [-3.2, 3.2]) k.box(0.24, 4.9, 0.24, s * 4.2, 5.4, z, P.cream);
  for (const x of [-2.6, 0, 2.6]) k.window(0.95, 1.3, x, 6.2, 3.26, P.cream);
  k.boards(1.5, 2.5, -0.75, 0.1, 3.38, P.green, { n: 4 }); k.box(1.9, 0.24, 0.3, 0, 2.7, 3.42, P.oak);
  k.at(4.24, 0, 0, { ry: Math.PI / 2 }, () => { k.window(0.95, 1.3, -1.6, 5.4, 0, P.cream); k.window(0.95, 1.3, 1.6, 5.4, 0, P.cream); k.boards(1.2, 1.7, -0.6, 7.6, 0.06, P.green, { n: 3 }); k.beam([0, 10, -0.2], [0, 10, 1.7], 0.22, P.oak); k.log([0, 9.9, 1.5], [0, 7.4, 1.5], 0.035, P.rope, { seg: 4 }); sack(k, 0, 6.8, 1.5, 0.42); });
  // The wheel on the west side: buckets round two rims, wet and mossed.
  const n = k.d === 0 ? 20 : k.d === 1 ? 12 : 8;
  k.at(-1.2, 3.7, 4.95, {}, () => {
    k.spin(0, 0, -0.5, () => {
      for (const z of [-0.65, 0.65]) k.at(0, 0, z, {}, () => { k.lathe([[2.95, -0.09], [3.35, -0.09], [3.35, 0.09], [2.95, 0.09], [2.95, -0.09]], 0, 0, 0, P.dark, { rx: Math.PI / 2, seg: 28 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; k.beam([0, 0, 0], [Math.cos(a) * 3, Math.sin(a) * 3, 0], 0.2, P.oak, 0.14); } });
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; k.at(Math.cos(a) * 3.12, Math.sin(a) * 3.12, 0, { rz: a + 0.5 }, () => k.box(0.6, 0.08, 1.25, 0, 0, 0, i % 3 ? P.grey : P.moss, { b: 0.015 })); }
    });
    k.log([0, 0, -1.7], [0, 0, 1.3], 0.26, P.iron, { seg: 9 }); for (const s of [1, -1]) k.beam([s * 1.3, -4, 1.25], [0, 0.1, 1.25], 0.28, P.oak);
  });
  // The flume, on trestles, and the water it still carries.
  for (const s of [0.55, -0.55]) k.box(9.4, 0.6, 0.1, -5.6, 7.55, 4.95 + s, P.oak, { rz: -0.02 }); k.box(9.4, 0.1, 1.1, -5.6, 7.28, 4.95, P.oak, { rz: -0.02 }); k.box(9.2, 0.06, 0.95, -5.6, 7.62, 4.95, 0x6fb0b8, { b: 0, rz: -0.02 });
  for (const x of [-9.6, -6.6, -4.9]) { for (const s of [1, -1]) k.beam([x, -0.8, 4.95 + s * 0.95], [x, 7.25, 4.95 + s * 0.5], 0.2, P.oak); k.mid(() => k.beam([x, 1.2, 4.2], [x, 5.6, 5.6], 0.12, P.grey)); }
  k.sheet([[-0.9, 7.6, 5.4], [-0.9, 7.6, 4.5], [-0.35, 7.05, 4.5], [-0.35, 7.05, 5.4]], 0xa5d2d4, 0.06);
  // A millstone by the door, and sacks.
  k.mid(() => { k.at(2.3, 0.85, 4.1, { rx: -0.2 }, () => { k.lathe([[0.16, -0.14], [0.85, -0.14], [0.88, 0], [0.85, 0.14], [0.16, 0.14], [0.16, -0.14]], 0, 0, 0, P.stone, { rx: Math.PI / 2, seg: 20 }); k.fine(() => { for (let i = 0; i < 10; i++) { const a = i * 0.628; k.beam([Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.145], [Math.cos(a + 0.25) * 0.8, Math.sin(a + 0.25) * 0.8, 0.145], 0.03, P.slab); } }); }); sack(k, 3.5, 0.1, 4, 0.55); sack(k, 4.1, 0.1, 3.7, 0.5); sack(k, 3.8, 0.75, 3.8, 0.5); });
}

/** A wooden oil derrick, 26 m: four long legs laced with girts, a crown block, the walking beam and a shed that has given up. */
export function derrick(k: Kit) {
  k.apron(6.6, P.tar, 0.1);
  k.legs(3.5, 0.95, 0, 24, 7, 0.36, P.oak, P.grey);
  k.box(7.4, 0.35, 7.4, 0, 0.7, 0, P.dark); k.fine(() => k.at(0, 0.9, 0, { rx: -Math.PI / 2 }, () => k.boards(7.3, 7.3, -3.65, -3.65, 0, P.plank, { n: 14, ragged: 0.25 })));
  k.box(3, 0.3, 3, 0, 24.1, 0, P.oak); k.mid(() => { for (let q = 0; q < 4; q++) k.at(0, 24.2, 0, { ry: (q * Math.PI) / 2 }, () => { k.beam([-1.4, 0.9, 1.4], [1.4, 0.9, 1.4], 0.08, P.oak); for (const x of [-1.4, 0]) k.beam([x, 0, 1.4], [x, 0.95, 1.4], 0.09, P.oak); }); });
  k.wheel(0.75, 0, 25, 0, P.rust, P.iron, 6, 0.2); for (const s of [1, -1]) k.beam([0, 24.2, s * 0.4], [0, 25.3, s * 0.4], 0.24, P.dark);
  k.log([0.74, 25, 0], [0.3, 1, 0], 0.05, P.iron, { seg: 5 }); k.lathe([[0.09, 0], [0.2, 0.3], [0.2, 2.4], [0.09, 2.7]], 0.3, 1.7, 0, P.iron, { seg: 9 });
  k.mid(() => { for (let i = 0; i < 26; i++) { const y = 1.4 + i * 0.88, r = 3.5 - (2.55 * y) / 24; k.log([-0.28, y, r + 0.06], [0.28, y, r + 0.06], 0.035, P.plank, { seg: 4 }); } for (const s of [0.3, -0.3]) k.beam([s, 0.8, 3.45], [s, 24, 1.02], 0.08, P.oak); });
  // The walking beam on its samson post, and the bull wheel.
  k.beam([-4.2, -0.3, 0.6], [-4.6, 4.2, 0], 0.4, P.dark); k.beam([-5.6, -0.3, -0.6], [-4.8, 4.2, 0], 0.4, P.dark); k.at(-4.7, 4.45, 0, { rz: 0.14 }, () => k.box(9.4, 0.62, 0.5, 0.4, 0, 0, P.oak, { b: 0.08 }));
  k.at(-7.6, 1.9, 0.9, {}, () => k.wheel(1.8, 0, 0, 0, P.oak, P.rust, 8, 0.2)); k.beam([-8.6, 3.6, 0.1], [-7.6, 1.9, 0.7], 0.2, P.oak);
  k.at(-8.6, 0, -2.7, { ry: 0.1 }, () => { k.shed(4.4, 3.2, 2.5, 0, P.grey, { gable: 1.1, ragged: 0.3 }); k.at(0, 0, 0, { rz: -0.05 }, () => k.roof(4.4, 3.2, 2.5, 1.2, P.rust, { tin: true })); k.boards(1, 1.9, -0.5, 0, 1.68, P.dark, { n: 3 }); });
  // The tank it filled once.
  k.at(5.7, 0, 3.4, {}, () => { k.lathe([[1.55, 0], [1.5, 2.6], [1.2, 2.75], [0, 2.95]], 0, 0, 0, P.grey, { seg: 20 }); for (const y of [0.35, 1.2, 2.1]) k.lathe([[1.54, 0], [1.6, 0.02], [1.6, 0.1], [1.54, 0.12]], 0, y, 0, P.rust, { seg: 20 }); }); k.tube([[0.3, 0.9, 0.2], [2.4, 0.5, 1.4], [4.4, 0.4, 2.6]], 0.09, P.rust, { seg: 6 });
}

/** A storm cellar: a turf mound, a stone face, double doors, one thrown open on a stair and a light. */
export function stormCellar(k: Kit) {
  k.top = [0x7c9440, 0.8];
  k.lathe([[3.1, -0.4], [2.9, 0.15], [2.3, 0.95], [1.3, 1.5], [0.4, 1.68], [0, 1.7]], -0.1, 0, -0.5, P.earth, { seg: 20 });
  k.top = [P.moss, 0.3];
  for (const s of [1, -1]) { const n = k.d === 0 ? 4 : 2; for (let r = 0; r < n; r++) for (let i = 0; i < 2; i++) k.box(0.62, 1.55 / n, 0.42, s * (1.15 + i * 0.6), (1.5 / n) * (r + 0.5) * (1 - i * 0.25), 1.5 + k.roll(-0.05, 0.05), r % 2 ? P.stone : P.slab, { b: 0.07 }); k.at(s * 0.98, 0.62, 2.1, { rx: 0.62 }, () => k.box(0.3, 0.3, 2.1, 0, 0, 0, P.stone, { b: 0.06 })); }
  k.top = [0xffffff, 0];
  // The doors lie on the slope.
  k.at(0, 0.7, 2.05, { rx: 0.62 }, () => {
    k.box(1.7, 0.05, 1.95, 0, -0.06, 0, 0x0b0806, { b: 0 });
    k.at(-0.43, 0.06, 0, { rx: Math.PI / 2 }, () => { k.boards(0.84, 1.95, -0.42, -0.98, 0, P.green, { n: 4 }); });
    k.mid(() => { for (const z of [-0.6, 0.6]) k.box(0.76, 0.05, 0.13, -0.43, 0.12, z, P.iron); k.tube([[-0.12, 0.13, 0.12], [-0.12, 0.22, 0], [-0.12, 0.13, -0.12]], 0.02, P.iron); });
    k.at(0.86, 0.05, 0, { rz: -0.62 }, () => k.at(0.02, 0, 0, { rx: Math.PI / 2 }, () => k.at(0, 0, 0, { ry: -1.57 }, () => { k.boards(0.84, 1.95, 0, -0.98, 0, P.green, { n: 4 }); k.mid(() => { for (const z of [-0.6, 0.6]) k.box(0.76, 0.13, 0.05, 0.42, z, 0.06, P.iron); }); })));
    k.lit(() => k.box(0.7, 0.03, 1.5, 0.42, -0.02, 0.1, 0xc87a2c, { b: 0 }), 0.7);
    k.mid(() => { for (let i = 0; i < 4; i++) k.box(0.74, 0.05, 0.16, 0.42, 0.0, -0.7 + i * 0.46, P.dark); });
  });
  k.tube([[-0.9, 1.4, -0.9], [-0.9, 2.2, -0.9], [-0.9, 2.45, -0.75], [-0.9, 2.4, -0.55]], 0.11, P.tin, { seg: 9 });
  k.mid(() => {
    jug(k, 1.75, 0.08, 2.5, 0.9); jug(k, 2.15, 0.08, 2.2, 0.75); k.box(0.7, 0.4, 0.45, -1.8, 0.25, 2.4, P.plank, { ry: 0.3 }); for (let i = 0; i < 4; i++) k.lathe([[0.08, 0], [0.085, 0.17], [0.065, 0.2], [0.07, 0.24], [0, 0.24]], -1.98 + i * 0.13, 0.45, 2.35 + (i % 2) * 0.12, [P.red, P.yellow, P.leaf, P.copper][i]!, { seg: 8 });
    const n = k.d === 0 ? 26 : 8; for (let i = 0; i < n; i++) { const a = k.roll(2.4, 7), r = k.roll(1.2, 2.7), y = 1.65 - (r / 3) ** 2 * 1.5; k.at(Math.cos(a) * r - 0.1, y, Math.sin(a) * r - 0.5, { ry: k.roll(0, 6) }, () => { k.sheet([[0.03, 0, 0], [0.1, 0.34, 0.02], [-0.03, 0, 0]], P.moss, 0.012); k.sheet([[0, 0, 0.03], [-0.06, 0.28, 0.1], [0, 0, -0.03]], 0x93a94c, 0.012); if (i % 4 === 0) k.ball(0.055, 0.045, 0.055, 0.1, 0.35, 0.02, i % 8 ? P.yellow : P.white, { seg: 6 }); }); }
  });
}

/** A hay wagon loaded past sense: a flat rack on iron-shod wheels, loose hay over the ladders, a fork, a hat. */
export function hayWagon(k: Kit) {
  k.apron(3.1, P.earth, 0.08, 1.15);
  for (const [x, r] of [[-1.3, 0.62], [1.35, 0.56]] as const) { k.beam([x, r, -0.95], [x, r, 0.95], 0.15, P.dark); for (const s of [1, -1]) k.wheel(r, x, r, s * 0.95, P.red, P.iron, 10, 0.12); k.beam([x, r, -0.6], [x, 1.05, -0.6], 0.13, P.dark); k.beam([x, r, 0.6], [x, 1.05, 0.6], 0.13, P.dark); }
  for (const s of [0.5, -0.5]) k.beam([-2.1, 1.05, s], [2.2, 1.05, s], 0.16, P.oak); k.at(0, 1.18, 0, { rx: -Math.PI / 2 }, () => k.boards(4.4, 2.1, -2.2, -1.05, 0, P.plank, { n: 10, th: 0.08, ragged: 0.12 }));
  for (const s of [1, -1]) { for (const z of [-0.8, 0, 0.8]) k.beam([s * 2.1, 1.2, z], [s * 2.45, 2.9, z], 0.09, P.oak); for (const y of [1.7, 2.2, 2.7]) k.beam([s * (2.1 + (y - 1.2) * 0.205), y, -0.95], [s * (2.1 + (y - 1.2) * 0.205), y, 0.95], 0.08, P.oak); }
  // The load: soft heaps, then straws standing off them.
  for (const [x, y, z, a, b, c] of [[0, 1.75, 0, 2.05, 0.75, 1.2], [-0.8, 2.35, 0.1, 1.2, 0.75, 1], [0.8, 2.3, -0.1, 1.25, 0.8, 1.05], [0.1, 2.9, 0, 1.25, 0.6, 0.8]] as const) k.ball(a, b, c, x, y, z, y > 2.5 ? 0xe8c66c : P.hay, { seg: 15 });
  k.mid(() => { const n = k.d === 0 ? 420 : 90; for (let i = 0; i < n; i++) { const a = k.roll(0, 6.28), v = k.roll(0, 1), y = 1.35 + v * 1.9, r = Math.sqrt(Math.max(0.05, 1 - v * v * 0.8)), x = Math.cos(a) * 2.05 * r, z = Math.sin(a) * 1.18 * r, L = k.roll(0.3, 0.75), b = a + k.roll(-1, 1), w = k.d === 0 ? 0.045 : 0.1; k.sheet([[x * 0.97 - w * Math.sin(a), y, z * 0.97 + w * Math.cos(a)], [x + Math.cos(b) * L * 0.5, y - L * k.roll(0.4, 0.95), z + Math.sin(b) * L * 0.5], [x * 0.97 + w * Math.sin(a), y + 0.05, z * 0.97 - w * Math.cos(a)]], [0xeed07c, 0xb98f3c, 0xd9b155][i % 3]!, 0.012); } });
  k.beam([2.2, 0.75, 0], [3.9, 0.15, 0.2], 0.11, P.oak);
  k.at(-0.4, 2.6, 0.85, { rx: 0.5, rz: 0.2 }, () => { k.log([0, 0, 0], [0, 1.7, 0], 0.03, P.sawn, { seg: 5 }); for (const x of [-0.1, 0, 0.1]) k.tube([[0, 0.02, 0], [x, -0.12, 0.02], [x, -0.5, 0]], [0.016, 0.014, 0.004], P.iron, { seg: 4 }); });
  k.mid(() => { k.at(0.65, 3.42, 0.25, { rz: -0.15, rx: 0.2 }, () => { k.lathe([[0.34, 0.02], [0.36, 0], [0.18, 0.03], [0.17, 0.17], [0.1, 0.21], [0, 0.18]], 0, 0, 0, 0xf0d890, { seg: 15 }); k.lathe([[0.18, 0], [0.19, 0.02], [0.18, 0.05]], 0, 0.04, 0, P.red, { seg: 13 }); }); k.ball(0.5, 0.16, 0.42, -2.2, 0.08, 1.6, P.hay, { seg: 9 }); });
}

/** A nine-banded armadillo: a leather helmet with ears. When you surprise it, it jumps straight up. */
export function armadillo(k: Kit) {
  const s0 = 0x9a8470, dk = 0x77644f, skin = 0xc9a48c;
  k.ball(0.29, 0.17, 0.165, 0, 0.23, 0, s0); k.ball(0.25, 0.09, 0.13, 0, 0.13, 0, skin); k.ball(0.17, 0.165, 0.17, 0.13, 0.24, 0, s0); k.ball(0.18, 0.17, 0.175, -0.15, 0.24, 0, s0);
  const n = k.d === 0 ? 9 : 5; for (let i = 0; i < n; i++) { const x = 0.13 - (i / (n - 1)) * 0.27; k.at(x, 0.24, 0, {}, () => k.lathe([[0.155, -0.011], [0.187, 0], [0.155, 0.011]], 0, 0, 0, i % 2 ? dk : s0, { rz: Math.PI / 2, seg: 16 })); }
  k.fine(() => { for (let i = 0; i < 30; i++) { const f = i % 2 ? 1 : -1, a = k.roll(-1.2, 1.2), u = k.roll(0.2, 0.9); k.ball(0.016, 0.016, 0.016, f * (0.14 + u * 0.12) + (f > 0 ? 0 : -0.02), 0.24 + Math.cos(a) * 0.17 * (1.12 - u * 0.45), Math.sin(a) * 0.172 * (1.1 - u * 0.45), dk, { seg: 5 }); } });
  k.limb("head", [0.27, 0.22, 0], 0, () => {
    k.tube([[0.25, 0.22, 0], [0.37, 0.2, 0], [0.48, 0.145, 0], [0.56, 0.11, 0]], [0.09, 0.075, 0.04, 0.024], skin, { seg: 9, steps: 10 }); k.ball(0.1, 0.055, 0.065, 0.36, 0.24, 0, dk); k.ball(0.02, 0.02, 0.022, 0.572, 0.108, 0, 0xb87a72, { seg: 6 });
    for (const s of [1, -1]) k.tube([[0.29, 0.27, s * 0.035], [0.265, 0.36, s * 0.055], [0.25, 0.43, s * 0.06]], [0.022, 0.036, 0.008], skin, { seg: 6, flat: 0.5 }); k.eyes(0.02, 0.405, 0.225, 0.052, 0x1e1712);
  });
  k.limb("tail", [-0.27, 0.18, 0], 0, () => { k.tube([[-0.28, 0.2, 0], [-0.42, 0.12, 0], [-0.62, 0.05, 0.04], [-0.76, 0.05, 0.1]], [0.055, 0.04, 0.022, 0.006], dk, { seg: 7, steps: 10 }); });
  for (const s of [1, -1]) for (const [x, o] of [[0.16, s > 0 ? 0 : 0.5], [-0.17, s > 0 ? 0.5 : 0]] as const) k.limb("leg", [x, 0.14, s * 0.1], o, () => { k.tube([[x, 0.15, s * 0.1], [x + 0.01, 0.07, s * 0.11], [x + 0.02, 0.025, s * 0.11]], [0.05, 0.036, 0.03], skin, { seg: 6 }); for (const z of [-0.022, 0, 0.022]) k.tube([[x + 0.03, 0.025, s * 0.11 + z], [x + 0.09, 0.006, s * 0.11 + z]], [0.013, 0.003], P.cream, { seg: 4, steps: 1 }); });
}

/** A covey of bobwhite, five round birds in a huddle, facing out. They all go at once. */
export function quail(k: Kit) {
  const b = 0x96603a, d = 0x4a3222;
  for (const [i, a] of [0, 1.3, 2.5, 3.8, 5].entries()) k.at(Math.cos(a) * 0.32 + 0.05, 0, Math.sin(a) * 0.32, { ry: -a * 0.35, s: 1.15 + (i % 2) * 0.15 }, () => {
    const o = i * 0.17, c = i % 2 ? P.cream : P.white;
    k.ball(0.14, 0.12, 0.11, 0, 0.15, 0, b, { rz: 0.25, seg: 10 }); k.ball(0.09, 0.085, 0.09, 0.06, 0.13, 0, P.cream, { seg: 8 }); k.ball(0.07, 0.066, 0.06, 0.12, 0.27, 0, d, { seg: 9 }); k.ball(0.052, 0.018, 0.063, 0.135, 0.288, 0, c, { seg: 7 }); k.ball(0.042, 0.03, 0.05, 0.145, 0.235, 0, c, { seg: 7 });
    k.tube([[0.175, 0.268, 0], [0.205, 0.255, 0]], [0.016, 0.004], P.tar, { seg: 5 }); k.mid(() => k.eyes(0.014, 0.153, 0.273, 0.047, 0x1c130c));
    k.fine(() => { for (let q = 0; q < 9; q++) k.ball(0.022, 0.008, 0.011, 0.04 - k.roll(0, 0.15), 0.225 + k.roll(-0.03, 0.03), k.roll(-0.07, 0.07), q % 2 ? d : P.cream, { seg: 5 }); });
    for (const s of [1, -1]) { k.limb("wing", [0.02, 0.19, s * 0.07], o, () => { k.ball(0.095, 0.022, 0.085, -0.02, 0.185, s * 0.14, b, { seg: 8 }); k.sheet([[0.04, 0.19, s * 0.15], [-0.08, 0.18, s * 0.2], [-0.02, 0.18, s * 0.27], [0.05, 0.185, s * 0.23]], d, 0.014); }); k.mid(() => k.leg([0, 0.07, s * 0.035], [0, 0.04, s * 0.035], [0.01, 0.005, s * 0.035], 0.01, 0xc78a4a, s > 0 ? 0 : 0.5)); }
    k.sheet([[-0.1, 0.17, 0.03], [-0.2, 0.12, 0.03], [-0.2, 0.12, -0.03], [-0.1, 0.17, -0.03]], d, 0.014);
  });
}
