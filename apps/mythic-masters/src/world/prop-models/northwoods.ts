// Region 3, the Great North Woods: a log jammer, a rollway of pine, a loaded logging sled, a river driver's bateau, a gray
// jay and a snowshoe hare.
import { barrel } from "./pines.ts";
import { P } from "./paint.ts";
import type { Kit, V3 } from "./kit.ts";

const PINE = 0x7a5a42;
/** A log lying along x, its ends sawn. */
const lay = (k: Kit, len: number, r: number, x: number, y: number, z: number, hex: number = PINE) => k.log([x - len / 2, y, z], [x + len / 2, y + k.roll(-0.05, 0.05), z + k.roll(-0.06, 0.06)], r, hex, { r1: r * 0.88, end: P.sawn, seg: 11 });

/** A horse jammer: the tall A-frame that swung logs onto sleds, on its own runners, a log still in its tongs. */
export function logJammer(k: Kit) {
  k.apron(6.6, P.needles, 0.12);
  for (const z of [-2.1, 2.1]) { const Z = z * 1.2; k.log([-5, 0.5, Z], [5, 0.5, Z], 0.62, P.bark, { end: P.sawn, seg: 12 }); for (const s of [1, -1]) k.log([s * 4.8, 0.5, Z], [s * 6.6, 2.1, Z], 0.62, P.bark, { r1: 0.46, end: P.sawn, seg: 12 }); }
  for (const x of [-3, -1, 1, 3]) k.log([x, 0.98, -3.2], [x, 0.98, 3.2], 0.32, P.bark, { end: P.sawn });
  k.at(0, 1.26, 0, { rx: -Math.PI / 2 }, () => k.boards(7, 4.4, -3.5, -2.2, 0, P.plank, { n: 9, lie: true, th: 0.12, ragged: 0.2 }));
  // The A-frame leans out over the landing; a gin pole and guys hold it back.
  const tip: V3 = [6.4, 17, 0];
  for (const s of [1, -1]) k.log([2.6, 1.1, s * 2.3], [tip[0], tip[1], s * 0.34], 0.5, PINE, { r1: 0.33, end: P.sawn, seg: 11 });
  for (const u of [0.22, 0.45, 0.68]) k.log([2.6 + 3.8 * u, 1.1 + 15.9 * u, -2.3 * (1 - u) - 0.35], [2.6 + 3.8 * u, 1.1 + 15.9 * u, 2.3 * (1 - u) + 0.35], 0.25, P.oak, { end: P.sawn, seg: 8 });
  k.log([-2.8, 1.1, 0], [-0.4, 11.4, 0], 0.4, PINE, { r1: 0.27, end: P.sawn });
  for (const [a, b] of [[tip, [-0.4, 11.2, 0]], [[-0.4, 11.2, 0], [-4.2, 0.9, 1.6]], [[-0.4, 11.2, 0], [-4.2, 0.9, -1.6]]] as const) k.log(a, b, 0.16, P.rope, { seg: 5 });
  k.log([tip[0], 17.1, -0.7], [tip[0], 17.1, 0.7], 0.2, P.iron, { seg: 9 });
  k.at(tip[0], 16.5, 0, {}, () => { k.wheel(0.75, 0, 0, 0, P.red, P.iron, 6, 0.24); });
  k.log([6.95, 16.4, 0], [6.95, 7.9, 0], 0.15, P.rope, { seg: 6 }); k.log([5.85, 16.3, 0], [-1.8, 2.9, 0], 0.15, P.rope, { seg: 6 });
  // The tongs and the log they never put down.
  k.at(6.95, 7.1, 0, { rz: 0.07 }, () => { k.at(0, 0.95, 0, { rx: Math.PI / 2 }, () => k.lathe([[0.2, -0.07], [0.33, 0], [0.2, 0.07], [0.2, -0.07]], 0, 0, 0, P.iron, { seg: 12 })); for (const s of [1, -1]) k.tube([[0, 0.8, -s * 0.15], [0, 0.35, s * 1.15], [0, -0.75, s * 1.45], [0, -1.55, s * 0.85]], [0.16, 0.2, 0.19, 0.07], P.iron, { seg: 7, steps: 12 }); k.at(0, -1.05, 0, { ry: 0.6 }, () => k.log([-4.4, 0, 0], [4.4, 0, 0], 1.02, 0x94714f, { r1: 0.9, end: 0xf0cd94, seg: 15 })); });
  // The drum, its crank, and a lantern on a hook.
  k.log([-1.8, 2.75, -1.35], [-1.8, 2.75, 1.35], 0.75, P.oak, { end: P.sawn, seg: 13 }); for (const z of [-0.66, -0.33, 0, 0.33, 0.66]) k.at(-1.8, 2.75, z * 1.25, { rx: Math.PI / 2 }, () => k.lathe([[1.02, -0.2], [1.18, 0], [1.02, 0.2]], 0, 0, 0, P.rope, { seg: 15 }));
  for (const s of [1, -1]) { k.beam([-3, 1.2, s * 1.3], [-1.8, 3.2, s * 1.3], 0.34, P.oak); k.beam([-0.6, 1.2, s * 1.3], [-1.8, 3.2, s * 1.3], 0.34, P.oak); }
  k.at(-1.8, 2.75, 1.85, {}, () => k.wheel(1.45, 0, 0, 0, P.iron, P.red, 6, 0.18));
  k.lit(() => k.ball(0.16, 0.22, 0.16, 2.2, 3.4, 2.5, P.lamp, { seg: 8 })); k.beam([2.4, 1.2, 2.5], [2.4, 3.9, 2.5], 0.12, P.oak);
  k.mid(() => { barrel(k, -3, 1.3, 1.5, 0.44); lay(k, 5, 0.42, -1, 0.4, 4.4); lay(k, 5, 0.38, -0.6, 0.38, 5.2); lay(k, 4.6, 0.4, -0.9, 1.05, 4.8); });
}

/** A rollway: a winter's cut of white pine decked by the river, higher than a cabin, one stake from letting go. */
export function rollway(k: Kit) {
  k.apron(9.5, P.needles, 0.1, 1.15);
  const R = 0.78, rows = 6;
  for (const x of [-4.5, 4.5]) k.log([x, 0.3, -7.6], [x, 0.3, 7.2], 0.34, P.oak, { end: P.sawn });
  for (let r = 0; r < rows; r++) for (let i = 0; i < 8 - r; i++) {
    const s = k.roll(0.82, 1.08);
    lay(k, 14.5 + k.roll(-1.6, 1.6), R * s, k.roll(-0.6, 0.6), 1.3 + r * R * 1.72, -5.6 + i * R * 2.02 + r * R * 1.01, r === rows - 1 || i % 3 === 0 ? P.bark : PINE);
  }
  // Two that rolled, and the stakes that hold the rest.
  k.at(1.4, 0.75, 9, { ry: 0.22 }, () => lay(k, 11, 0.74, 0, 0, 0)); k.at(-2, 0.7, 11, { ry: -0.35 }, () => lay(k, 9, 0.66, 0, 0, 0));
  for (const x of [-4.9, 0.2, 4.9]) { k.log([x, -0.6, 7.5], [x, 4.4, 6.9], 0.24, P.oak, { end: P.sawn }); k.beam([x, -0.2, 9.1], [x, 2.7, 7.2], 0.22, P.grey); }
  // The owner's mark struck in each end is a plain star; a scaler's ladder leans on the face.
  k.mid(() => {
    for (const s of [0.3, -0.3]) k.log([3.1 + s, 0, 8.4], [3.1 + s, 6.8, 5.2], 0.08, P.oak, { seg: 6 });
    for (let i = 0; i < 9; i++) k.log([2.75, 0.6 + i * 0.7, 8.12 - i * 0.33], [3.45, 0.6 + i * 0.7, 8.12 - i * 0.33], 0.05, P.plank, { seg: 5 });
    for (let i = 0; i < 3; i++) k.at(-3 + i * 0.7, 0, 8.4 + i * 0.12, { rx: -0.25, rz: (i - 1) * 0.12 }, () => { k.log([0, 0, 0], [0, 2.3, 0], 0.05, P.sawn, { seg: 6 }); k.tube([[0, 0.5, 0], [0.22, 0.42, 0.05], [0.24, 0.16, 0.05]], [0.035, 0.03, 0.01], P.iron, { seg: 5 }); });
  });
}

/** A logging sled, loaded to sway: two pairs of runners, chained pine, a jam pike and somebody's red mackinaw. */
export function logSled(k: Kit) {
  k.apron(3.4, P.needles, 0.08, 1.2);
  for (const bx of [-1.45, 1.55]) {
    for (const z of [-0.95, 0.95]) {
      k.tube([[bx - 1.4, 0.26, z], [bx, 0.24, z], [bx + 0.85, 0.27, z], [bx + 1.4, 0.55, z], [bx + 1.55, 1.05, z]], [0.2, 0.2, 0.2, 0.18, 0.11], P.red, { seg: 8, steps: 14 }); k.mid(() => k.tube([[bx - 1.48, 0.07, z], [bx, 0.05, z], [bx + 0.9, 0.07, z], [bx + 1.55, 0.44, z], [bx + 1.76, 1.02, z]], 0.075, P.iron, { seg: 6, steps: 14 }));
      for (const x of [-0.5, 0.4]) k.beam([bx + x, 0.3, z], [bx + x, 0.72, z * 0.92], 0.26, P.dark);
    }
    k.box(0.62, 0.4, 3.3, bx, 0.8, 0, P.oak, { b: 0.07 }); for (const s of [1, -1]) k.box(0.68, 0.46, 0.16, bx, 0.8, s * 1.42, P.iron, { b: 0.03 });
    for (const s of [1, -1]) k.beam([bx, 0.9, s * 1.55], [bx, 1.95, s * 1.72], 0.2, P.oak);
  }
  k.beam([-1.4, 0.55, 0], [1.4, 0.55, 0], 0.17, P.dark); k.beam([2.4, 0.5, 0], [3.9, 0.3, 0.1], 0.13, P.oak);
  const R = 0.42; let n = 0;
  for (const [row, count] of [[0, 3], [1, 4], [2, 3], [3, 2]] as const) for (let i = 0; i < count; i++) lay(k, 5 + k.roll(-0.5, 0.5), R * k.roll(0.86, 1.05), k.roll(-0.25, 0.25), 1.36 + row * R * 1.68, (i - (count - 1) / 2) * R * 2.02, [PINE, 0x8d6c4e, P.bark, 0x6f5644][n++ % 4]!);
  for (const x of [-1.45, 1.55]) { // chain right round the load, link by link
    const wrap = [[0.9, 1.45], [2.05, 1.78], [2.85, 1.38], [3.55, 0.72], [3.68, 0], [3.55, -0.72], [2.85, -1.38], [2.05, -1.78], [0.9, -1.45]] as const, links = k.d === 0 ? 6 : k.d === 1 ? 3 : 1;
    for (let i = 0; i + 1 < wrap.length; i++) for (let j = 0; j < links; j++) { const [y0, z0] = wrap[i]!, [y1, z1] = wrap[i + 1]!, u = j / links, v = (j + 1.25) / links, o = j % 2 ? 0.05 : -0.05; k.log([x + o, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u], [x - o, y0 + (y1 - y0) * v, z0 + (z1 - z0) * v], 0.07, P.iron, { seg: 5 }); }
  }
  k.mid(() => {
    k.log([-0.2, 0, 2.1], [0.5, 3.1, 1.2], 0.05, P.sawn, { seg: 6 }); k.cyl(0.05, 0.005, 0.35, 0.5, 3.08, 1.2, P.iron, { seg: 5 });
    // The mackinaw, thrown over the top log, in checks.
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) k.at(-0.55 + i * 0.27, 3.62, 0, { rx: s * 0.75 }, () => k.box(0.26, 0.06, 0.62, 0, 0.06, s * 0.36, i % 2 ? P.tar : P.red, { b: 0.02 }));
  });
}

/** A river driver's bateau hauled out on trestles: a long red double-ender, flared and raked, poles and caulked boots beside. */
export function bateau(k: Kit) {
  k.apron(3.7, P.needles, 0.08, 1.15);
  for (const x of [-1.9, 1.7]) { for (const s of [1, -1]) k.beam([x + 0.35, 0, s * 0.95], [x - 0.05, 0.98, s * 0.4], 0.14, P.oak); for (const s of [1, -1]) k.beam([x - 0.4, 0, s * 0.95], [x + 0.05, 0.98, s * 0.4], 0.14, P.oak); k.log([x, 0.95, -0.95], [x, 0.95, 0.95], 0.13, P.bark, { end: P.sawn }); }
  // The hull: ribs of the same section, narrower and higher toward each end, planked between.
  const N = k.d === 0 ? 14 : k.d === 1 ? 8 : 5, st = (i: number) => { const u = (i / N) * 2 - 1, f = 1 - Math.abs(u) ** 2.4, e = Math.abs(u) ** 2; return { x: u * (3.1 + 0.35), lo: 1.12 + e * 0.95, hi: 1.88 + e * 0.95, b: 0.5 * f, w: 0.95 * f + 0.02 }; };
  for (let i = 0; i < N; i++) {
    const a = st(i), b = st(i + 1);
    for (const s of [1, -1]) {
      const at = (q: ReturnType<typeof st>, v: number): V3 => [q.x * (0.9 + 0.1 * v), q.lo + (q.hi - q.lo) * v, s * (q.b + (q.w - q.b) * v)];
      const rows = k.d === 0 ? 3 : 1;
      for (let r = 0; r < rows; r++) { const v0 = r / rows, v1 = (r + 1) / rows; k.sheet([at(a, v0), at(b, v0), at(b, v1), at(a, v1)], r === rows - 1 && rows > 1 ? P.cream : P.red, 0.06); }
      k.beam(at(a, 1), at(b, 1), 0.09, P.oak);
    }
    k.sheet([[a.x * 0.9, a.lo, a.b], [b.x * 0.9, b.lo, b.b], [b.x * 0.9, b.lo, -b.b], [a.x * 0.9, a.lo, -a.b]], P.dark, 0.06);
    if (i && i % 3 === 0) k.box(0.26, 0.06, a.w * 1.8, a.x, a.hi - 0.18, 0, P.plank);
  }
  k.mid(() => {
    for (let i = 0; i < 3; i++) k.log([-2.7 + i * 0.15, 0.1, 1.5 + i * 0.2], [2.8 - i * 0.3, 0.12 + i * 0.03, 1.7 + i * 0.12], 0.045, P.sawn, { seg: 6 });
    for (const s of [1, -1]) k.log([-1.7, 2.02, s * 0.35], [1.9, 2.12, s * 0.5], 0.045, P.sawn, { seg: 6 });
    for (const s of [0, 0.3]) k.at(0.3 + s, 0.08, -1.75 - s * 0.4, { ry: 0.4 + s }, () => { k.box(0.38, 0.12, 0.16, 0.06, 0.05, 0, P.dark); k.cyl(0.1, 0.12, 0.42, -0.07, 0.08, 0, P.dark, { seg: 8 }); k.fine(() => k.cyl(0.125, 0.125, 0.07, -0.07, 0.46, 0, P.red, { seg: 8 })); });
    k.tube([[2.9, 2.6, 0.1], [2.95, 1.7, 0.5], [3.1, 0.3, 0.7], [3.4, 0.1, 1.1], [2.9, 0.1, 1.35], [3.1, 0.12, 0.9]], 0.035, P.rope, { seg: 5 });
  });
}

/** A gray jay, the camp robber: a soft grey puff with a dark cap that follows you from stump to stump. */
export function grayJay(k: Kit) {
  const g = 0x7d868f, d = 0x4a525c, w = 0xeceae2;
  k.at(0, 0, 0, { s: 1.35 }, () => {
    // A long soft body; white face and throat, the dark only a hood on the back of its head.
    const coat = (x: number, y: number, z: number) => { const nape = x * 0.75 - (y - 0.4) * 0.45; if (x + y > 0.44) return nape < 0.085 && y > 0.375 ? 0x343a42 : w; return y - x * 0.6 > 0.275 - Math.abs(z) * 0.25 ? g : 0xb9b9b3; };
    k.flesh([{ a: [-0.15, 0.225, 0], b: [0.03, 0.27, 0], r: 0.07, r1: 0.115 }, { a: [0.03, 0.27, 0], b: [0.1, 0.35, 0], r: 0.11, r1: 0.085 }, { a: [0.135, 0.405, 0], r: 0.085 }, { a: [0.18, 0.392, 0], r: 0.05 }], coat, 0.0155, 0.02);
    k.tube([[0.215, 0.395, 0], [0.275, 0.378, 0]], [0.022, 0.004], 0x23252a, { seg: 6 }); k.eyes(0.018, 0.182, 0.417, 0.058, 0x241c16);
    k.limb("tail", [-0.18, 0.22, 0], 0, () => { for (const z of [-0.036, 0.036, 0]) k.sheet([[-0.14, 0.25, z * 0.6 + 0.024], [-0.47, 0.13, z * 1.3 + 0.026], [-0.5, 0.12, z * 1.3], [-0.47, 0.13, z * 1.3 - 0.026], [-0.14, 0.25, z * 0.6 - 0.024]], z ? d : g, 0.014); });
    for (const s of [1, -1]) k.smallWing(s, [0.06, 0.315, 0.085], 0.34, 0.19, g, d);
    for (const s of [1, -1]) k.leg([-0.01, 0.17, s * 0.045], [-0.03, 0.09, s * 0.045], [0, 0.01, s * 0.045], 0.011, 0x2b2b2e, 0, () => { for (const a of [-0.5, 0, 0.5, Math.PI]) k.tube([[0, 0.005, 0], [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05]], [0.008, 0.004], 0x2b2b2e, { seg: 3, steps: 1 }); });
  });
}

/** A snowshoe hare caught between coats, brown on top and white below, on feet two sizes too big. */
export function hare(k: Kit) {
  const b = 0x96704f, w = 0xeee6d8;
  const fur = (x: number, y: number, z: number) => (x < -0.4 || y < 0.19 ? w : y < 0.225 ? 0xd8c8b4 : y < 0.26 ? 0xb99c80 : y > 0.5 - Math.abs(z) * 0.5 ? 0x80593a : b);
  k.flesh([{ a: [-0.24, 0.33, 0], b: [-0.08, 0.39, 0], r: 0.17, r1: 0.17 }, { a: [-0.08, 0.38, 0], b: [0.13, 0.34, 0], r: 0.155, r1: 0.105 }, { a: [0.13, 0.35, 0], b: [0.19, 0.42, 0], r: 0.1, r1: 0.075 }, { a: [-0.44, 0.27, 0], r: 0.06 }], fur, 0.024, 0.035);
  k.limb("head", [0.18, 0.42, 0], 0, () => {
    k.flesh([{ a: [0.17, 0.43, 0], b: [0.25, 0.51, 0], r: 0.08, r1: 0.1 }, { a: [0.25, 0.505, 0], b: [0.36, 0.475, 0], r: 0.1, r1: 0.062 }], (x, y, z) => (y < 0.425 ? w : Math.hypot(x - 0.3, y - 0.535) < 0.045 && Math.abs(z) > 0.05 ? 0xe2cfb4 : x > 0.385 ? 0xb99c80 : b), 0.016, 0.022);
    k.ball(0.02, 0.016, 0.024, 0.42, 0.488, 0, 0xc27a72, { seg: 6 });
    for (const s of [1, -1]) { k.tube([[0.215, 0.57, s * 0.045], [0.175, 0.67, s * 0.07], [0.135, 0.765, s * 0.08]], [0.036, 0.054, 0.013], (x, y) => (y > 0.728 ? 0x2b2220 : b), { seg: 8, steps: 9, flat: 0.5 }); k.tube([[0.232, 0.61, s * 0.055], [0.198, 0.67, s * 0.088], [0.17, 0.725, s * 0.09]], [0.012, 0.03, 0.006], 0xd9a08c, { seg: 5, flat: 0.5 }); }
    k.eyes(0.03, 0.3, 0.535, 0.078, 0x3a2416);
  });
  for (const s of [1, -1]) {
    k.limb("leg", [-0.18, 0.26, s * 0.12], 0.45, () => { k.flesh([{ a: [-0.24, 0.28, s * 0.12], b: [-0.05, 0.25, s * 0.165], r: 0.135, r1: 0.085 }, { a: [-0.05, 0.24, s * 0.165], b: [-0.24, 0.08, s * 0.17], r: 0.06, r1: 0.05 }, { a: [-0.24, 0.05, s * 0.17], b: [0.2, 0.05, s * 0.22], r: 0.06, r1: 0.1, sy: 0.5 }], (_x, y) => (y < 0.11 ? w : y < 0.15 ? 0xc9b196 : b), 0.024, 0.02); k.fine(() => { for (const z of [-0.022, 0.022]) k.box(0.06, 0.035, 0.006, 0.285, 0.055, s * 0.22 + z * 1.4, 0xc9b8a4, { b: 0 }); }); });
    k.limb("leg", [0.14, 0.24, s * 0.08], 0, () => { k.tube([[0.12, 0.3, s * 0.07], [0.16, 0.15, s * 0.08], [0.18, 0.05, s * 0.08]], [0.07, 0.042, 0.036], (_x, y) => (y < 0.12 ? w : b), { seg: 8 }); k.ball(0.07, 0.034, 0.042, 0.205, 0.034, s * 0.08, w, { seg: 8 }); });
  }
}
