// Region 4, the Pacific Northwest: a rigged spar tree, a fallen giant nursing the next forest, a steam donkey, a
// springboard stump, a banana slug and a Douglas squirrel.
import { BufferGeometry, CircleGeometry, Float32BufferAttribute } from "three";
import { P } from "./paint.ts";
import type { Kit, V3 } from "./kit.ts";

const FIR = 0x6a4a36, FERN = 0x5d8f3c;
/** A sword fern: arching fronds from one crown. */
export function fern(k: Kit, x: number, y: number, z: number, s: number, hex = FERN) {
  const n = k.d === 0 ? 9 : k.d === 1 ? 6 : 4;
  k.at(x, y, z, { ry: k.roll(0, 6), s }, () => { for (let i = 0; i < n; i++) k.at(0, 0, 0, { ry: (i / n) * 6.28 + k.roll(-0.2, 0.2) }, () => { const h = k.roll(0.5, 0.8); k.sheet([[0, 0, 0], [0.35, h * 0.8, 0.13], [0.7, h, 0.1], [1.1, h * 0.55, 0], [0.7, h, -0.1], [0.35, h * 0.8, -0.13]], i % 2 ? hex : 0x477532, 0.02); }); });
}
/** A young conifer: a thin stem and drooping skirts. */
function sapling(k: Kit, x: number, y: number, z: number, h: number) {
  k.at(x, y, z, { ry: k.roll(0, 6) }, () => {
    k.log([0, -0.3, 0], [0, h, 0], h * 0.035, FIR, { r1: 0.02, seg: 6 });
    const n = k.d === 0 ? 6 : k.d === 1 ? 4 : 2;
    for (let i = 0; i < n; i++) { const u = i / n, r = h * 0.26 * (1 - u * 0.8); k.lathe([[r, 0], [r * 0.94, h * 0.04], [r * 0.35, (h * 0.95) / n], [0.02, (h * 1.35) / n]], 0, h * (0.2 + 0.74 * u), 0, i % 2 ? 0x3d6b3c : 0x4b7d42, { seg: 9, ry: i, rz: k.roll(-0.05, 0.05) }); }
  });
}

/** A spar tree: a fir limbed and topped at 36 m, hung with blocks and guyed out to stumps, a log swinging from its line. */
export function sparTree(k: Kit) {
  k.apron(4.4, P.earth, 0.2);
  k.top = [P.moss, 0.4];
  k.lathe([[3.7, -0.4], [2.9, 0.5], [2.4, 1.8], [2.22, 5], [1.88, 12]], 0, 0, 0, FIR, { seg: 16 }); k.lathe([[1.82, 11.8], [1.62, 16], [1.29, 28], [1.12, 35.6], [0.92, 36], [0, 36.05]], 0, 0, 0, 0xb98a5c, { seg: 16 }); // barked at the foot, peeled above by the climber's axe
  k.mid(() => { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; k.sheet([[Math.cos(a - 0.24) * 1.9, 11.7, Math.sin(a - 0.24) * 1.9], [Math.cos(a) * 1.85, 12.4 + (i % 3) * 0.7, Math.sin(a) * 1.85], [Math.cos(a + 0.24) * 1.9, 11.7, Math.sin(a + 0.24) * 1.9]], FIR, 0.08); } });
  k.mid(() => { let last: V3 | undefined; for (let i = 0; i <= 60; i++) { const y = 2 + i * 0.5, r = (y < 12 ? 2.4 - y * 0.043 : 1.88 - (y - 12) * 0.03) + 0.05, a = i * 0.9, p: V3 = [Math.cos(a) * r, y, Math.sin(a) * r]; if (last && k.d === 0) k.log(last, p, 0.05, P.rope, { seg: 4 }); last = p; } });
  k.mid(() => { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.3; k.tube([[Math.cos(a) * 0.9, 1.5, Math.sin(a) * 0.9], [Math.cos(a) * 1.6, 0.45, Math.sin(a) * 1.6], [Math.cos(a) * 2.7, -0.2, Math.sin(a) * 2.7]], [0.3, 0.42, 0.2], FIR, { seg: 6 }); } });
  // Bark ridges, and the scars of its limbs.
  k.fine(() => { for (let i = 0; i < 26; i++) { const a = k.roll(0, 6.28), y = k.roll(1.5, 27), r = y < 12 ? 2.4 - y * 0.043 : 1.9 - (y - 12) * 0.03; if (y > 12 && i % 3) continue; k.at(Math.cos(a) * r, y, Math.sin(a) * r, { ry: -a }, () => (i % 3 ? k.box(0.14, k.roll(1.6, 4), 0.2, 0, 0, 0, P.dark, { b: 0.04 }) : k.log([-0.1, 0, 0], [0.26, 0.05, 0], 0.15, FIR, { end: P.sawn, seg: 7 }))); } });
  // Three iron bands of guylines, and the high lead block.
  for (const [y, r, n] of [[34.2, 1.18, 5], [23, 1.47, 4]] as const) {
    k.lathe([[r, 0], [r + 0.16, 0.06], [r + 0.16, 0.8], [r, 0.86]], 0, y, 0, P.red, { seg: 14 });
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + y, R = y * 0.5; k.log([Math.cos(a) * r, y + 0.25, Math.sin(a) * r], [Math.cos(a) * R, 0.7, Math.sin(a) * R], k.d === 2 ? 0.2 : 0.17, P.iron, { seg: 5 }); k.cyl(1.15, 0.86, 1.7, Math.cos(a) * R, -0.4, Math.sin(a) * R, FIR, { seg: 11 }); k.cyl(0.86, 0.84, 0.06, Math.cos(a) * R, 1.28, Math.sin(a) * R, P.sawn, { seg: 11 }); k.at(Math.cos(a) * R, 0.62, Math.sin(a) * R, {}, () => k.lathe([[0.96, 0], [1.06, 0.1], [0.94, 0.2]], 0, 0, 0, P.iron, { seg: 11 })); }
  }
  k.at(2.9, 29.6, 0, { s: 2.6 }, () => { k.tube([[-0.7, 2.4, 0], [-0.2, 1.8, 0], [0, 0.9, 0]], 0.12, P.iron, { seg: 6 }); k.wheel(0.75, 0, 0, 0, P.rust, P.iron, 6, 0.22); for (const s of [1, -1]) k.box(0.95, 1.9, 0.12, 0, 0.1, s * 0.27, P.red, { b: 0.05 }); });
  k.log([4.25, 29.9, 0], [6.6, 9.2, 1], 0.18, P.iron, { seg: 5 }); k.log([1.3, 29.9, 0], [-9.5, 0.6, -2], 0.18, P.iron, { seg: 5 });
  k.at(6.6, 8.6, 1, { s: 1.8 }, () => { for (const s of [1, -1]) k.tube([[0, 0.7, 0], [s * 1.2, -0.6, 0], [s * 1.35, -1.1, 0.25]], 0.13, P.iron, { seg: 5 }); k.at(0, -1.7, 0, { ry: 0.2, rz: 0.1 }, () => k.log([-4.6, 0, 0], [4.6, 0, 0], 0.85, FIR, { r1: 0.72, end: P.sawn, seg: 13 })); });
  k.mid(() => { fern(k, 2.6, 0, 1.6, 1.1); fern(k, -2.2, 0, 2.3, 1.3); fern(k, -1.4, 0, -2.6, 1); });
}

/** A fallen giant: a trunk taller than you lying in the moss, its root plate stood up like a wall, a row of young trees on its back. */
export function nurseLog(k: Kit) {
  k.top = [0x6f9440, 0.85];
  const pts: V3[] = [[-13, 1.7, 0.4], [-6, 1.9, -0.2], [1, 2.1, 0], [8, 2.35, 0.3], [11.4, 2.6, 0]];
  k.tube(pts, [1.35, 1.75, 2.0, 2.35, 2.9], FIR, { seg: 15, steps: 16 });
  k.at(-13, 1.7, 0.4, { ry: -Math.PI / 2 }, () => { k.add(circle(k, 1.36), P.sawn); k.fine(() => { for (const r of [0.45, 0.8, 1.1]) k.lathe([[r, 0], [r + 0.06, 0.02], [r + 0.1, 0]], 0, 0, 0.01, P.oak, { rx: Math.PI / 2, seg: 18 }); }); });
  k.fine(() => { for (let i = 0; i < 42; i++) { const x = k.roll(-12, 10), a = k.roll(-1.9, 1.9) + Math.PI / 2, r = 1.42 + (x + 13) * 0.045; k.at(x, 1.95 + (x + 6) * 0.02 + Math.sin(a) * r, Math.cos(a) * r, { rx: Math.PI / 2 - a }, () => k.box(k.roll(1.4, 3.4), 0.14, 0.22, 0, 0, 0, P.dark, { b: 0.05 })); } });
  // The root plate: a disc of earth and roots reaching out of it.
  k.top = [P.moss, 0.25];
  k.at(12, 3.1, 0, { rz: -0.12 }, () => {
    k.rock(3.7, 0, 0.2, 0, P.earth, { sx: 0.4, sy: 0.98 });
    const n = k.d === 0 ? 17 : k.d === 1 ? 11 : 7;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + k.roll(-0.15, 0.15), R = k.roll(3.6, 5.2), b = a + k.roll(-0.5, 0.5); k.tube([[0.1, Math.sin(a) * 1.3, Math.cos(a) * 1.3], [0.9, Math.sin(a) * 2.7, Math.cos(a) * 2.7], [0.8 + k.roll(0, 0.9), Math.max(-3, Math.sin(b) * R), Math.cos(b) * R]], [0.6, 0.34, 0.05], i % 2 ? FIR : P.oak, { seg: 6 }); }
    k.mid(() => { for (let i = 0; i < 7; i++) { const a = k.roll(0, 6.28); k.rock(k.roll(0.3, 0.6), 1, Math.sin(a) * 2, Math.cos(a) * 2, P.stone); } });
  });
  // The next forest.
  k.top = [P.moss, 0];
  for (const [x, h] of [[-10.4, 3.2], [-7.6, 6.1], [-4.7, 4.2], [-1.6, 8.6], [1.6, 5.4], [4.8, 7.4], [7.3, 3.8]] as const) { const y = 3.35 + (x + 13) * 0.062; sapling(k, x, y, k.roll(-0.4, 0.4), h); k.mid(() => { for (const s of [1, -1]) k.tube([[x, y + 0.2, s * 0.1], [x + 0.2, y - 0.6, s * 1.5], [x + s * 0.3, 0.9, s * 2.2], [x + 0.2, -0.2, s * 2.5]], [0.13, 0.1, 0.09, 0.05], FIR, { seg: 5 }); }); }
  k.mid(() => { for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1; fern(k, k.roll(-12, 9), i < 5 ? 3.55 : 0, i < 5 ? k.roll(-0.6, 0.6) : s * k.roll(2.5, 3.8), k.roll(0.8, 1.4)); } });
  k.fine(() => { for (let i = 0; i < 9; i++) { const x = k.roll(-11, 7), y = k.roll(1.2, 2.4), r = 1.85 + (x + 13) * 0.02; k.lathe([[0, 0], [0.42, 0.05], [0.36, 0.13], [0, 0.17]], x, y, r, i % 2 ? 0xd98a4a : P.cream, { seg: 9 }); } });
}
const circle = (k: Kit, r: number) => new CircleGeometry(r, k.seg(16));

/** A steam donkey: a riveted upright boiler with a tall stack, its engine and cable drums on a sled of logs. */
export function steamDonkey(k: Kit) {
  k.apron(3.5, P.earth, 0.1, 1.15);
  k.top = [P.moss, 0.3];
  for (const z of [-1, 1]) k.log([-3, 0.42, z], [3.1, 0.42, z], 0.4, FIR, { end: P.sawn, seg: 11 });
  for (const x of [-2.3, -0.4, 1.4, 2.6]) k.beam([x, 0.88, -1.35], [x, 0.88, 1.35], 0.28, P.oak);
  k.top = [P.moss, 0];
  k.at(-1.5, 1, 0, {}, () => {
    k.lathe([[0.86, 0], [0.86, 0.35], [0.76, 0.4], [0.76, 2.3], [0.62, 2.55], [0.3, 2.68]], 0, 0, 0, P.iron, { seg: 20 });
    k.lathe([[0.27, 0], [0.24, 1.7], [0.24, 1.72], [0.42, 1.95], [0.42, 2.25], [0.28, 2.4], [0.2, 2.4]], 0, 2.6, 0, P.rust, { seg: 13 });
    for (const y of [0.5, 1.3, 2.15]) k.lathe([[0.76, 0], [0.8, 0.02], [0.8, 0.1], [0.76, 0.12]], 0, y, 0, P.rust, { seg: 20 });
    k.fine(() => { for (const y of [0.56, 1.36, 2.21]) for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.28; k.ball(0.026, 0.026, 0.026, Math.cos(a) * 0.81, y, Math.sin(a) * 0.81, P.iron, { seg: 4 }); } });
    k.at(0, 0, 0, { ry: Math.PI / 2 }, () => { k.box(0.62, 0.5, 0.12, 0, 0.42, -0.84, P.rust); k.lit(() => k.box(0.46, 0.09, 0.05, 0, 0.3, -0.92, P.ember, { b: 0 })); });
    k.at(0, 1.8, 0.8, {}, () => { k.log([0, 0, -0.06], [0, 0, 0.06], 0.17, P.brass, { end: P.cream, seg: 12 }); });
    k.tube([[0, 2.6, 0.3], [0.3, 2.9, 0.4], [0.3, 3.15, 0.4]], 0.05, P.brass, { seg: 6 }); k.lathe([[0.05, 0], [0.09, 0.02], [0.09, 0.2], [0.04, 0.26]], 0.3, 3.1, 0.4, P.brass, { seg: 9 });
  });
  // Cylinders, rods and the two drums wound with cable.
  for (const s of [1, -1]) { k.log([-0.55, 1.42, s * 0.88], [0.35, 1.42, s * 0.88], 0.24, P.iron, { end: P.brass, seg: 12 }); k.log([0.35, 1.42, s * 0.88], [1.35, 1.6, s * 0.95], 0.05, P.tin, { seg: 6 }); k.at(1.5, 1.5, s * 0.98, {}, () => k.wheel(0.62, 0, 0, 0, P.iron, P.rust, 10, 0.12)); }
  for (const [x, r] of [[1.5, 0.42], [2.5, 0.34]] as const) { k.log([x, 1.5, -0.75], [x, 1.5, 0.75], r, P.dark, { seg: 14 }); k.mid(() => { const n = k.d === 0 ? 11 : 5; for (let i = 0; i < n; i++) k.at(x, 1.5, -0.6 + (i / (n - 1)) * 1.2, {}, () => k.lathe([[r - 0.02, -0.05], [r + 0.07, 0], [r - 0.02, 0.05]], 0, 0, 0, P.tin, { seg: 14, rx: Math.PI / 2 })); }); for (const s of [1, -1]) k.log([x, 1.5, s * 0.72], [x, 1.5, s * 0.8], r + 0.18, P.iron, { seg: 14 }); }
  k.tube([[2.8, 1.75, 0.2], [3.4, 1.3, 0.3], [4.1, 0.15, 0.5], [3.7, 0.1, 1.3], [3.1, 0.1, 1.5]], 0.045, P.tin, { seg: 5 });
  k.mid(() => { for (const [x, z] of [[-2.7, -1.7], [2.9, -1.5]] as const) fern(k, x, 0, z, 1); for (let i = 0; i < 4; i++) k.box(0.6, 0.15, 0.17, -2.6 + (i % 2) * 0.18, 1.08 + i * 0.12, 0.95, P.sawn, { ry: 0.3 + i * 0.5 }); });
}

/** An old-growth stump as wide as a truck, notched for springboards, one still in it, an axe left in the top. */
export function springboardStump(k: Kit) {
  k.apron(3.3, P.earth);
  k.top = [P.moss, 0.7];
  const n = k.d === 0 ? 40 : k.d === 1 ? 22 : 12;
  // A fluted trunk, flaring into its roots, broken where the last fibres tore.
  const g = new BufferGeometry(), pos: number[] = [], ring = (y: number, R: number, f: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, r = R * (1 + f * (0.5 * Math.sin(a * 7) + 0.3 * Math.sin(a * 11 + 1))); return [Math.cos(a) * r, y + (y > 4 && Math.cos(a - 3.6) > 0.8 ? 0.55 : 0), Math.sin(a) * r] as V3; });
  const rs = [ring(-0.4, 3.6, 0.3), ring(0.35, 2.75, 0.28), ring(1.1, 2.2, 0.13), ring(2.4, 1.98, 0.05), ring(3.5, 1.9, 0.04)];
  for (let r = 0; r + 1 < rs.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = rs[r]![i]!, b = rs[r]![j]!, c = rs[r + 1]![i]!, d = rs[r + 1]![j]!; pos.push(...a, ...c, ...b, ...b, ...c, ...d); }
  g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.add(g, FIR);
  k.top = [P.moss, 0.2];
  const cut: number[] = [], top = rs.at(-1)!; for (let i = 0; i < n; i++) cut.push(0, 3.5, 0, ...top[(i + 1) % n]!, ...top[i]!);
  const h = new BufferGeometry(); h.setAttribute("position", new Float32BufferAttribute(cut, 3)); h.computeVertexNormals(); k.add(h, P.sawn);
  k.top = [P.moss, 0];
  // Its years, ring on ring, the step where the undercut met the back cut, and splinters along the hinge.
  k.mid(() => { for (const r of k.d === 0 ? [0.3, 0.58, 0.84, 1.08, 1.32, 1.55, 1.76] : [0.6, 1.2, 1.7]) k.lathe([[r - 0.035, 0], [r, 0.022], [r + 0.035, 0]], 0, 3.52, 0, 0xa87844, { seg: 30 }); k.ball(0.13, 0.03, 0.13, 0, 3.53, 0, 0x8a5c34, { seg: 8 }); });
  k.at(Math.cos(0.75) * 1.05, 3.62, Math.sin(0.75) * 1.05, { ry: -0.75 }, () => k.box(1.5, 0.34, 2.5, 0, 0, 0, 0xeac68c, { b: 0.05 }));
  k.fine(() => { for (let i = 0; i < 14; i++) { const u = k.roll(-1.4, 1.4), x = Math.cos(0.75) * 0.25 - Math.sin(0.75) * u, z = Math.sin(0.75) * 0.25 + Math.cos(0.75) * u; k.cyl(0.075, 0.01, k.roll(0.35, 0.8), x, 3.55, z, P.sawn, { seg: 4, rz: k.roll(-0.2, 0.2) }); } });
  k.top = [P.moss, 0.2];
  // Plates of bark, split by deep dark furrows.
  k.mid(() => { const m = 15; for (let i = 0; i < m; i++) { const a = (i / m) * 6.28 + k.roll(-0.05, 0.05), y0 = k.roll(0.75, 1.2), y1 = k.roll(2.7, 3.3), ym = (y0 + y1) / 2, w = k.roll(-0.08, 0.08); k.tube([[Math.cos(a) * 2.3, y0, Math.sin(a) * 2.3], [Math.cos(a + w) * 2.02, ym, Math.sin(a + w) * 2.02], [Math.cos(a) * 1.88, y1, Math.sin(a) * 1.88]], [0.16, 0.27, 0.1], i % 3 ? 0x85603f : 0x5f4431, { seg: 6, steps: 7 }); } });
  // Notches and the springboard.
  for (const [a, y] of [[2.25, 1.75], [0.95, 2.35], [3.6, 2], [5.2, 2.1]] as const) k.at(Math.cos(a) * 1.96, y, Math.sin(a) * 1.96, { ry: -a }, () => { k.box(0.62, 0.42, 0.66, 0.03, 0.05, 0, 0xd9ac70, { b: 0.03 }); k.box(0.66, 0.24, 0.46, 0.05, 0.05, 0, P.tar, { b: 0 }); });
  // Two springboards, one each side of the face you walk up to, where the fallers stood.
  for (const [a, y, hex] of [[2.25, 1.75, P.plank], [0.95, 2.35, 0xc99f66]] as const) k.at(Math.cos(a) * 1.75, y, Math.sin(a) * 1.75, { ry: -a, rz: 0.05 }, () => { k.box(3, 0.15, 0.46, 1.6, 0, 0, hex, { b: 0.03 }); k.box(0.34, 0.2, 0.52, 0.2, 0.03, 0, P.iron, { b: 0.03 }); });
  k.at(-0.6, 3.6, 0.5, { rz: 0.5, ry: 0.7 }, () => { k.tube([[0, 0.05, 0], [0.05, 0.55, 0], [0, 1.15, 0]], 0.045, P.sawn, { seg: 6 }); k.box(0.5, 0.2, 0.07, 0, 0.06, 0, P.iron, { b: 0.03 }); k.box(0.12, 0.3, 0.05, 0.26, 0.05, 0, P.tin, { b: 0.02 }); });
  // A saw left where it bound, and huckleberry already growing from the cut.
  k.mid(() => { k.at(0.6, 2.9, -2.15, { ry: 0.25, rx: 0.1 }, () => { k.box(3.3, 0.26, 0.03, 0, 0, 0, P.rust, { b: 0 }); for (const s of [1, -1]) k.log([s * 1.7, -0.15, 0], [s * 1.7, 0.42, 0], 0.045, P.oak, { seg: 6 }); }); for (const [x, y, z, s] of [[-0.9, 3.5, -0.9, 0.8], [2.9, 0, -1.4, 1.2], [-3, 0, 0.8, 1.3], [0.2, 0, 3.1, 0.8]] as const) fern(k, x, y, z, s); for (let i = 0; i < 6; i++) k.ball(k.roll(0.16, 0.3), k.roll(0.14, 0.24), k.roll(0.16, 0.3), -1 + k.roll(-0.4, 0.4), 3.9 + k.roll(0, 0.35), -0.8 + k.roll(-0.35, 0.35), i % 2 ? P.leaf : 0x6a9a44, { seg: 7 }); });
}

/** A banana slug the length of your forearm. Its eyes go in first. */
export function slug(k: Kit) {
  const y0 = 0xe6bc34, spots = Array.from({ length: 8 }, (_, i) => [-0.3 + i * 0.075, (i % 2 ? 1 : -1) * k.roll(0.02, 0.05), k.roll(0.02, 0.036)] as const);
  k.at(0, 0, 0, { s: 2.1 }, () => {
    const hide = (x: number, y: number, z: number) => {
      if (y < 0.014) return 0xb98a22; // the edge of its foot
      if (Math.hypot(x - 0.12, y - 0.1) < 0.014 && z > 0.03) return 0x2a2214; // it breathes on the right
      if (y > 0.075 && (x < 0.03 || x > 0.24) && spots.some(([sx, sz, r]) => Math.hypot((x - sx) * 0.75, z - sz) < r * (1 + 0.3 * Math.sin(Math.atan2(z - sz, x - sx) * 3 + sx * 40)))) return 0x5c4820;
      const m = Math.hypot((x - 0.13) / 0.125, z / 0.09); return y > 0.07 && m > 0.95 && m < 1.1 ? 0xb98a22 : y > 0.07 && m <= 0.95 ? 0xf0cc50 : y < 0.04 ? 0xcf9f2a : y0;
    };
    const spine = [[-0.5, 0.018, 0.09, 0.008], [-0.38, 0.034, 0.05, 0.03], [-0.24, 0.05, 0.01, 0.048], [-0.08, 0.062, -0.015, 0.06], [0.1, 0.066, -0.01, 0.063], [0.24, 0.064, 0.01, 0.056], [0.34, 0.066, 0.025, 0.043]] as const;
    k.flesh([...spine.slice(1).map((q, i) => { const p = spine[i]!; return { a: [p[0], p[1], p[2]] as V3, b: [q[0], q[1], q[2]] as V3, r: p[3], r1: q[3] }; }),
      { a: [0.06, 0.094, -0.01], b: [0.2, 0.09, 0.003], r: 0.05, r1: 0.044, sz: 1.2 }, { a: [-0.42, 0.01, 0.06], b: [0.3, 0.01, 0.015], r: 0.045, r1: 0.078, sy: 0.14 }], hide, 0.0095, 0.011);
    for (const s of [1, -1]) {
      k.limb("head", [0.31, 0.09, s * 0.02], 0, () => { k.tube([[0.335, 0.1, s * 0.024], [0.365, 0.15, s * 0.04], [0.385, 0.185, s * 0.05]], [0.015, 0.0085, 0.0075], y0, { seg: 7 }); k.ball(0.0095, 0.0095, 0.0095, 0.388, 0.193, s * 0.051, 0x2a2214, { seg: 7 }); });
      k.limb("head", [0.33, 0.05, s * 0.02], 0, () => k.tube([[0.36, 0.06, s * 0.025], [0.41, 0.042, s * 0.04]], [0.012, 0.009], y0, { seg: 6 }));
    }
  });
}

/** A Douglas squirrel with an opinion: russet back, orange belly, a tail bigger than it is. */
export function squirrel(k: Kit) {
  const b = 0x7a4a2c, o = 0xdd8a3e;
  k.at(0, 0, 0, { s: 1.35 }, () => {
    k.ball(0.13, 0.17, 0.115, -0.02, 0.18, 0, b, { rz: -0.35 }); k.ball(0.085, 0.13, 0.09, 0.045, 0.19, 0, o, { rz: -0.35 });
    k.limb("head", [0.07, 0.32, 0], 0, () => { k.ball(0.1, 0.082, 0.078, 0.115, 0.375, 0, b); k.ball(0.055, 0.045, 0.05, 0.185, 0.35, 0, o); k.ball(0.013, 0.011, 0.015, 0.236, 0.36, 0, 0x2a1a14, { seg: 6 }); for (const s of [1, -1]) k.tube([[0.08, 0.43, s * 0.045], [0.065, 0.49, s * 0.058], [0.055, 0.53, s * 0.06]], [0.028, 0.024, 0.004], b, { seg: 6, flat: 0.5 }); k.eyes(0.026, 0.155, 0.395, 0.056, 0x2a1a10); });
    k.limb("tail", [-0.12, 0.1, 0], 0, () => { k.tube([[-0.1, 0.08, 0], [-0.24, 0.14, 0], [-0.27, 0.32, 0], [-0.2, 0.47, 0], [-0.26, 0.56, 0]], [0.04, 0.085, 0.105, 0.09, 0.02], b, { seg: 9, steps: 14, flat: 0.75 }); k.tube([[-0.3, 0.16, 0], [-0.35, 0.33, 0], [-0.285, 0.49, 0]], [0.03, 0.055, 0.03], o, { seg: 6, flat: 0.7 }); });
    for (const s of [1, -1]) { k.limb("leg", [-0.03, 0.12, s * 0.08], 0.45, () => { k.ball(0.095, 0.075, 0.045, -0.02, 0.09, s * 0.1, b); k.ball(0.09, 0.022, 0.03, 0.045, 0.022, s * 0.105, o, { seg: 8 }); }); k.limb("leg", [0.05, 0.25, s * 0.07], 0, () => { k.tube([[0.05, 0.25, s * 0.075], [0.12, 0.19, s * 0.07], [0.165, 0.225, s * 0.03]], [0.034, 0.024, 0.016], b, { seg: 6 }); }); }
    k.limb("head", [0.07, 0.32, 0], 0, () => k.lathe([[0.012, 0], [0.036, 0.015], [0.034, 0.06], [0.012, 0.1]], 0.195, 0.2, 0, P.dark, { seg: 8, rz: 0.3 }));
  });
}
