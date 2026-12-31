// Nine ideas for the Liberation's small craft, three each of a fighter, an escort and a bomber. Each starts from one
// engine cut out of a navy wreck, far too big for what it is bolted to and fed too much; the rest is whatever plate, girder
// and gun there was. Rusty, square, and tuned by someone who cares. Ten units to the metre.
import { type Kit, type P, type Quad, type Solid, away } from "../src/cinema/ships/kit.ts";
import { bar, girder, ibeam, mark, ring, stolen as cut } from "../src/cinema/ships/graft.ts";
import { type Idea, blade, block, cab, eyes, face, hinge, hoses, jets, lip, rail, skin, slab, torpedo, tube } from "./craft-parts.ts";

/** What plate goes where. */
export const wear = (coat: Solid, size: readonly [number, number] = [19, 12]) => ({ theirs: true, coat, size }) as const;
/** A stolen drive, and what its front end shows once it is out of its ship: the plate it was unbolted from, the round covers over its pumps, and cut pipe. */
export function stolen(k: Kit, x: number, y: number, z: number, r: number, l: number, h: number, w: number, bottles?: readonly (1 | -1)[]) {
  cut(k, x, y, z, r, l, h, w, bottles); const f = x + r * 0.42 + l; k.block("haze", f + 0.8, y, z, 2.6, h * 0.86, w * 0.86, 0.6); k.block("frame", f + 2.2, y, z, 1.2, h * 0.7, w * 0.16, 0.2);
  for (const s of [1, -1]) for (const e of [1, -1]) { const at: P = [f + 2, y + e * h * 0.21, z + s * w * 0.23], a = w * 0.13; k.lathe(s === e ? "metal" : "armour", at, [1, 0, 0], [[0, a * 1.15], [1, a * 1.15], [1.2, a], [2.4, a * 0.9], [2.8, a * 0.5], [2.8, 0]], 22); for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; k.tube("metal", [f + 2.6, at[1] + Math.cos(t) * a * 1.06, at[2] + Math.sin(t) * a * 1.06], [f + 3.5, at[1] + Math.cos(t) * a * 1.06, at[2] + Math.sin(t) * a * 1.06], 0.34, 0.34, 6, true); } }
  for (const s of [1, -1]) k.tube("metal", [f, y + h * 0.4, z + s * w * 0.12], [f + 4.4, y + h * 0.4, z + s * w * 0.12], 1.3, 1.3, 12, true);
}
/** Pipes out of a hot engine's side, swept back, no two quite alike: what it can't burn inside it burns here. */
export function stacks(k: Kit, x0: number, x1: number, y: number, z: number, s: 1 | -1, n: number, r = 1.7) {
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n, a: P = [x, y, z - s * 2], b: P = [x - 1, y + 1.4, z + s * 4], c: P = [x - 5, y + 3.6, z + s * 6.6], d: P = [x - 12 - k.span(0, 2.5), y + 4.6, z + s * 7.4];
    k.hot(0.55, () => k.tube("burn", a, b, r, r, 14, true)); k.hot(0.7, () => k.tube("burn", b, c, r, r, 14, true)); k.hot(0.9, () => { k.tube("burn", c, d, r, r * 1.08, 14); k.lathe("dark", d, [c[0] - d[0], c[1] - d[1], c[2] - d[2]], [[0, r * 0.86], [r * 3, r * 0.8]], 12, { inside: true, ao: [0.4, 0.1] }); }); k.block("metal", x, y, z, r * 3, r * 3, 1.4, 0.2);
  }
}
/** The blower on top of it: a square scoop on a finned box, with a belt drive down its front. */
export function blower(k: Kit, x: number, y: number, z: number, l: number, h: number, w: number, coat: Solid = "armour") {
  k.block("metal", x, y + h * 0.22, z, l, h * 0.44, w, 0.5); for (let i = 0; i < 7; i++) k.block("dark", x + ((i + 0.5) / 7 - 0.5) * l, y + h * 0.24, z, l * 0.05, h * 0.4, w * 1.08, 0.1);
  k.block(coat, x - l * 0.04, y + h * 0.72, z, l * 0.86, h * 0.52, w * 0.92, 0.9); k.quad("dark", [[x + l * 0.395, y + h * 0.52, z + w * 0.38], [x + l * 0.395, y + h * 0.52, z - w * 0.38], [x + l * 0.395, y + h * 0.92, z - w * 0.38], [x + l * 0.395, y + h * 0.92, z + w * 0.38]]);
  for (const e of [-0.2, 0, 0.2]) k.block("metal", x + l * 0.4, y + h * 0.72, z + e * w, 0.6, h * 0.42, 0.7); k.block("dark", x + l * 0.56, y + h * 0.1, z, l * 0.07, h * 0.8, w * 0.3, 0.3); k.tube("metal", [x + l * 0.5, y + h * 0.32, z], [x + l * 0.62, y + h * 0.32, z], h * 0.17, h * 0.17, 18, true);
}
export const quadZ = (x0: number, x1: number, y0: number, y1: number, z: number): Quad => away([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [(x0 + x1) / 2, (y0 + y1) / 2, 0]);
export const plateY = (x0: number, x1: number, y: number, z0: number, z1: number, from = -99): Quad => away([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [(x0 + x1) / 2, y + from, (z0 + z1) / 2]);

// ---- fighters ----
/** A dragster: a warship's thruster, a seat, and a long bare frame to hold the guns out in front. */
function dragster(k: Kit) {
  stolen(k, -62, 0, 0, 15.5, 46, 35, 33); stacks(k, -46, -14, 3, 18, 1, 5); stacks(k, -46, -14, 3, -18, -1, 5); blower(k, -26, 17, 0, 22, 14, 18);
  girder(k, -10, 100, -5, 0, 14, 13, 8, 2.2, [5]); k.block("frame", -11, -2, 0, 5, 28, 27, 0.8);
  cab(k, { x0: -9, x1: 27, y: 2.6, h: 13, w: 17, rake: 13, tail: 6, roof: "haze", skin: wear("olive") });
  for (const s of [1, -1]) { slab(k, away([[-8, -11, s * 11], [30, -11, s * 11], [24, 5, s * 11.5], [-8, 6, s * 11.5]], [10, 0, 0]), 2, { size: [18, 9], coat: s > 0 ? "armour" : "band", over: 500 }); tube(k, 34, 122, -4.5, s * 10.5, 1.9, 0.28, s > 0 ? "olive" : "armour"); for (const x of [44, 70]) k.block("frame", x, -4.5, s * 8, 3, 7, 9, 0.3); }
  // Blades off two different wrecks, and a cut-down pair up front.
  blade(k, [[-50, -9, 18], [-12, -9, 18], [-34, -19, 56], [-56, -19, 56]], 3.6, wear("haze"), 0.7); blade(k, [[-52, -9, -18], [-16, -9, -18], [-26, -18, -50], [-50, -18, -50]], 3.6, wear("olive"), 0.7);
  for (const s of [1, -1]) { blade(k, [[78, -7, s * 7], [98, -7, s * 7], [90, -8, s * 27], [78, -8, s * 27]], 2, wear(s > 0 ? "primer" : "band"), 0.8); jets(k, -46, -19, s * (s > 0 ? 58 : 52), 0.9); bar(k, [-40, -15, s * 8], [-38, -15, s * 34], 4, 2.4, "frame", [1, 0, 0], 0.3); }
  k.block("primer", 102, -5, 0, 7, 15, 15, 1); hoses(k, [-12, 12, 6], [40, 2.4, 5], 0.8, 2, 1); mark(k, quadZ(-42, -18, -14, -2, 17.6), 0.42, 0.5, 0.01);
}
/** Engine in the middle, the pilot bolted on one side of it and a gun off a dead cruiser on the other. */
function sidecar(k: Kit) {
  stolen(k, -58, 0, 0, 16, 50, 36, 34, [-1]); block(k, [ring(-2, 0, 15, -15, 15), ring(34, 0, 13, -13, 12), ring(52, 0, 8, -8, 4)], { ...wear("armour"), over: 700 }); blower(k, -24, 18, 0, 24, 15, 18, "haze"); stacks(k, -44, -8, -4, -18, -1, 5);
  // The seat, on three stout arms.
  for (const x of [-22, 2, 24]) ibeam(k, [x, -3, 13], [x, -3, 28], 6, 8, "frame", [0, 1, 0]);
  block(k, [ring(-32, 37, 11, -12, 6), ring(28, 37, 11.5, -12, 7), ring(56, 37, 7, -9, -1)], { ...wear("olive"), over: 600 }); cab(k, { x0: -8, x1: 34, y: 6, z: 37, h: 12, w: 19, rake: 16, tail: 7, roof: "primer", skin: wear("olive") });
  // The gun, longer than the rest of it.
  rail(k, -30, 118, -3, -34, 5.6, "haze", 9); for (const x of [-14, 18]) ibeam(k, [x, -3, -13], [x, -3, -28], 7, 9, "frame", [0, 1, 0]); block(k, [ring(-46, -34, 9.5, -13, 8), ring(-18, -34, 9.5, -13, 8)], { ...wear("band"), over: 600 }); hoses(k, [-20, 6, -16], [-24, 7, -30], 1.3, 3, 2);
  blade(k, [[-52, 10, 48], [-14, 9, 48], [-36, 14, 80], [-56, 14, 80]], 3.4, wear("haze"), 0.7); hinge(k, [-50, 8, 47.6], [-16, 7.4, 47.6], 2, 4); jets(k, -48, 14.5, 81.5, 0.9); blade(k, [[-48, -16, -34], [-20, -16, -34], [-34, -34, -44], [-50, -34, -44]], 3, wear("band"), 0.7);
}
/** The corner cut off a warship's deck, still in its paint, with an engine standing out of the top of it. */
function chop(k: Kit) {
  skin(k, [[-62, 42, 4.6, 54, 0, 44, -4.8], [6, 29, 5.6, 38, 0, 31, -5.4], [60, 10, 3.6, 17, 0, 11, -3.8], [90, 2, 1.4, 6, 0, 3, -1.6]], wear("haze", [22, 14]), (q, i, j) => { if (i !== 1 || j !== 0) return false; face(k, q, wear("band", [22, 14])); return true; });
  stolen(k, -58, 20, 0, 15, 46, 32, 34, [1, -1]); stacks(k, -40, -10, 21, 18, 1, 4); stacks(k, -40, -10, 21, -18, -1, 4); blower(k, -24, 36, 0, 20, 11, 17);
  cab(k, { x0: -4, x1: 40, y: 4.6, h: 11, w: 20, rake: 20, tail: 3, roof: "band", skin: wear("haze") });
  for (const s of [1, -1]) { tube(k, 26, 98, -6.6, s * 13, 2, 0.4, "armour"); block(k, [ring(8, s * 13, 6, -11, -4), ring(38, s * 13, 5, -10, -4)], { ...wear("olive"), over: 900 }); blade(k, [[-62, 3, s * 44], [-28, 4, s * 40], [-54, 24, s * 50], [-70, 24, s * 52]], 3, wear(s > 0 ? "primer" : "haze"), 0.7); jets(k, -56, -6, s * 48, 0.9); }
  // Raw where the torch went through: ribs, and the ends of what it cut.
  for (let i = 0; i < 9; i++) { const z = -40 + i * 10; k.block(i % 2 ? "frame" : "metal", -64 - (i % 3), 0, z, 6, 5, 1.8, 0.2); }
}

// ---- escorts ----
/** A gun truck: the turret off a warship's back on a bare frame, and somebody to drive it. */
function truck(k: Kit) {
  stolen(k, -82, -6, 0, 14.5, 36, 33, 36); stacks(k, -68, -42, -2, 19.5, 1, 4); stacks(k, -68, -42, -2, -19.5, -1, 4);
  girder(k, -40, 60, -8, 0, 15, 38, 6, 3.2, [2]); slab(k, plateY(-42, 28, 2.4, -24, 24), 2, { size: [24, 16], coat: "armour", over: 800 });
  block(k, [ring(30, 0, 20, -18, 6), ring(62, 0, 20, -18, 6), ring(84, 0, 16, -14, -6)], { ...wear("armour"), over: 700 }); cab(k, { x0: 34, x1: 78, y: 5.6, h: 9.6, w: 30, rake: 17, tail: 8, roof: "haze", skin: wear("armour"), sill: 0.34 });
  slab(k, away([[88, -17, -19], [88, -17, 19], [83, 2, 18], [83, 2, -18]], [0, 0, 0]), 2.4, { size: [18, 12], coat: "primer", over: 700 }); for (const s of [1, -1]) k.block("frame", 80, -10, s * 12, 10, 5, 4, 0.5);
  // Boxes of shot along the bed's edges, and plate hung outside them.
  for (const s of [1, -1]) { for (let i = 0; i < 3; i++) k.block((["olive", "band", "olive"] as const)[i]!, -30 + i * 18, 8, s * 28, 15, 11, 9, 0.8); slab(k, quadZ(-38, 26, -17, 12, s * 35), 2, { size: [20, 13], coat: s > 0 ? "haze" : "armour", over: 600 }); for (const x of [-26, 14]) bar(k, [x, -8, s * 18], [x, -4, s * 33], 5, 4, "frame", [1, 0, 0], 0.4); bar(k, [-24, -12, s * 18], [-30, -15, s * 56], 9, 4.4, "frame", [0, 1, 0], 0.4); jets(k, -30, -15, s * 59, 1.6); bar(k, [50, -12, s * 18], [48, -14, s * 44], 8, 4, "frame", [0, 1, 0], 0.4); jets(k, 48, -14, s * 47, 1.4); }
}
/** A slab off a dreadnought's bow held out in front, and one big gun looking through the hole in it. */
function door(k: Kit) {
  stolen(k, -66, 0, 0, 15, 42, 35, 36); stacks(k, -50, -20, 4, 19.5, 1, 4); stacks(k, -50, -20, 4, -19.5, -1, 4); block(k, [ring(-18, 0, 17, -16, 14), ring(30, 0, 16, -15, 13)], { ...wear("olive"), over: 700 });
  // The door, in four pieces round the hole.
  const X = 62, at = (y: number, z: number): P => [X - (y + 34) * 0.16, y, z], pane = (y0: number, y1: number, z0: number, z1: number, coat: Solid) => slab(k, away([at(y0, z0), at(y0, z1), at(y1, z1), at(y1, z0)], [0, 0, (z0 + z1) / 2]), 7, { size: [26, 19], coat, over: 1100 });
  pane(-36, 34, 11, 50, "haze"); pane(-36, 34, -50, -11, "haze"); pane(-36, -14, -10.5, 10.5, "band"); pane(6, 34, -10.5, 10.5, "haze");
  for (const s of [1, -1]) { for (const y of [22, -24]) { k.tube("dark", [24, y * 0.45, s * 15], [42, y * 0.8, s * 26], 3, 3, 16, true); k.tube("metal", [40, y * 0.76, s * 25], [53, y, s * 33], 1.7, 1.7, 14, true); k.block("frame", 53, y, s * 33, 8, 10, 10, 0.6); } ibeam(k, [50, -34, s * 44], [42, 32, s * 44], 5, 7, "frame", [1, 0, 0]); }
  tube(k, -4, 122, -4, 0, 4.8, 0.3, "armour"); k.block("frame", 24, -4, 0, 12, 22, 22, 0.8);
  cab(k, { x0: -14, x1: 24, y: 13.6, h: 15, w: 23, rake: 8, tail: 5, roof: "primer", skin: wear("olive") }); for (const s of [1, -1]) { blade(k, [[-52, 0, s * 20], [-20, 0, s * 20], [-34, 8, s * 52], [-54, 8, s * 52]], 3.6, wear(s > 0 ? "band" : "olive"), 0.7); jets(k, -46, 8.4, s * 54, 1); }
}
/** Two halves of two different craft, held together by beams, with the guns in the gap. */
function catamaran(k: Kit) {
  const P = -34, S = 36;
  stolen(k, -70, 0, S, 14, 38, 32, 32, [1]); stacks(k, -54, -26, 3, S + 17.5, 1, 4); block(k, [ring(-24, S, 13, -13, 12), ring(40, S, 12, -12, 10), ring(70, S, 6, -7, 0)], { ...wear("armour"), over: 700 });
  stolen(k, -52, 0, P, 11, 32, 26, 26, [-1]); stacks(k, -40, -18, 3, P - 14.4, -1, 4); block(k, [ring(-14, P, 13, -14, 9), ring(56, P, 13, -14, 9), ring(82, P, 9, -10, 0)], { ...wear("olive"), over: 700 });
  cab(k, { x0: 16, x1: 62, y: 8.4, z: P, h: 12.6, w: 20, rake: 15, tail: 6, roof: "haze", skin: wear("olive") });
  for (const x of [-20, 6, 32]) { ibeam(k, [x, 0, P + 11], [x, 0, S - 11], 7, 11, "frame", [0, 1, 0]); } bar(k, [-18, -5, P + 12], [30, -5, S - 12], 4, 3, "frame", [0, 1, 0], 0.3);
  slab(k, plateY(-26, 38, 6.4, -17, 19), 2, { size: [22, 16], coat: "armour", over: 700 }); slab(k, plateY(-26, 38, -6.4, -17, 19, 99), 2, { size: [22, 16], coat: "armour", over: 700 });
  tube(k, 44, 104, -3, S - 5, 2.2, 0.3, "armour"); tube(k, 44, 104, -3, S + 5, 2.2, 0.3, "armour"); slab(k, away([[78, -17, P - 15], [78, -17, P + 15], [74, 8, P + 15], [74, 8, P - 15]], [0, 0, P]), 3, { size: [16, 12], coat: "haze", over: 700 });
  blade(k, [[-20, 10, S + 8], [16, 10, S + 8], [-6, 30, S + 16], [-26, 30, S + 16]], 3, wear("primer"), 0.7); jets(k, 50, 12, S, 1); jets(k, -20, 12, P, 1); eyes(k, 8.6, 1, -18, 30);
}

// ---- bombers ----
/** One torpedo, far too big. Someone has put an engine and a seat on its back. */
function jockey(k: Kit) {
  torpedo(k, -112, 118, -13, 0, 42, { skin: { ...wear("armour", [30, 20]) }, nose: "primer", stripe: "band" });
  for (const x of [-44, -6, 32]) { for (const s of [1, -1]) { bar(k, [x, 9, s * 12], [x, 9, s * 24], 8, 4, "frame", [1, 0, 0], 0.4); bar(k, [x, 9, s * 24], [x, -22, s * 24], 8, 4, "frame", [1, 0, 0], 0.4); k.block("metal", x, -23, s * 22.4, 6, 4, 5, 0.4); } k.block("frame", x, 9.6, 0, 9, 4, 48, 0.4); }
  stolen(k, -66, 30, 0, 16, 46, 36, 36); stacks(k, -50, -18, 33, 19.5, 1, 5); stacks(k, -50, -18, 33, -19.5, -1, 5); k.block("frame", -32, 12, 0, 40, 6, 28, 0.8);
  block(k, [ring(-12, 0, 14, 11, 24), ring(34, 0, 14, 11, 24), ring(48, 0, 11, 11, 15)], { ...wear("olive"), over: 600 }); cab(k, { x0: -6, x1: 40, y: 23, h: 13, w: 24, rake: 15, tail: 6, roof: "band", skin: wear("olive") });
  for (const s of [1, -1]) { blade(k, [[-54, 14, s * 24], [-18, 14, s * 24], [-34, 18, s * 60], [-54, 18, s * 60]], 3.6, wear(s > 0 ? "haze" : "band"), 0.7); jets(k, -46, 18.4, s * 62, 1.1); hoses(k, [-18, 20, s * 12], [-8, 12, s * 16], 1.1, 2, 2); }
  mark(k, quadZ(60, 88, -28, 2, 21.4), 0.5, 0.5, 26, 1.2); mark(k, quadZ(60, 88, -28, 2, -21.4), 0.5, 0.5, 26, 1.2);
}
/** Smooth noise over space, 0 to 1. */
function noise(x: number, y: number, z: number): number {
  const h = (a: number, b: number, c: number) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - l), m = (a: number, b: number, t: number) => a + (b - a) * t;
  return m(m(m(h(i, j, l), h(i + 1, j, l), u), m(h(i, j + 1, l), h(i + 1, j + 1, l), u), v), m(m(h(i, j, l + 1), h(i + 1, j, l + 1), u), m(h(i, j + 1, l + 1), h(i + 1, j + 1, l + 1), u), v), w);
}
/** A lump of iron rock: broken faces, a few old craters. */
export function lump(k: Kit, cx: number, R: number, NI = 96, NJ = 56) {
  const pits = Array.from({ length: 14 }, () => { const a = k.r() * 6.283, c = k.r() * 2 - 1, s = Math.sqrt(1 - c * c); return [c, s * Math.cos(a), s * Math.sin(a), k.span(0.12, 0.36)] as const; });
  const at = (i: number, j: number): P => { const a = (i / NI) * Math.PI * 2, b = (j / NJ) * Math.PI, d: P = [Math.cos(b), Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a)], n = (f: number, o: number) => noise(d[0] * f + o, d[1] * f + o * 2, d[2] * f + o * 3), crag = (f: number, o: number) => 1 - Math.abs(n(f, o) * 2 - 1); let r = 0.8 + n(1.6, 9) * 0.34 + crag(3.1, 4) * 0.12 + crag(7, 21) * 0.05 + n(16, 5) * 0.03;
    for (const [x, y, z, w] of pits) { const g = Math.hypot(d[0] - x, d[1] - y, d[2] - z) / w; if (g < 1.3) r += g < 1 ? -(1 - g * g) * w * 0.3 : (1.3 - g) * w * 0.12; } return [cx + d[0] * R * r * 1.12, d[1] * R * r, d[2] * R * r]; };
  const lean = (i: number, j: number): P => { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, Math.max(0.2, j - 1)), d = at(i, Math.min(NJ - 0.2, j + 1)), u: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w: P = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n: P = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], p = at(i, j), s = Math.sign(n[0] * (p[0] - cx) + n[1] * p[1] + n[2] * p[2]) / (Math.hypot(...n) || 1); return [n[0] * s, n[1] * s, n[2] * s]; };
  const flip = (() => { const q: Quad = [at(0, 20), at(1, 20), at(1, 21), at(0, 21)]; return away(q, [cx, 0, 0])[0] !== q[0]; })();
  for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const go = flip ? [[i + 1, j], [i, j], [i, j + 1], [i + 1, j + 1]] as const : [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const, by = <T>(f: (a: number, b: number) => T): [T, T, T, T] => [f(...go[0]), f(...go[1]), f(...go[2]), f(...go[3])]; k.quad("dark", by(at), { tone: [0.5, 0.5], normals: by(lean), part: { at: by((a, b) => [300 + a * 2.4, 300 + b * 2.1] as const), w: 655, h: 655 } }); }
}
/** Rock is free. A tug with one great claw carries a lump of iron up to speed and lets go. */
function rock(k: Kit) {
  lump(k, 52, 37);
  // Four fingers, each a beam with an elbow and a hook.
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), at = (x: number, r: number): P => [x, c * r, s * r], n: P = [0, c, s], coat = (["armour", "olive", "armour", "primer"] as const)[i]!; bar(k, at(-6, 17), at(24, 44), 9, 9, coat, n, 1); bar(k, at(24, 44), at(66, 44), 8, 8, coat, n, 1); bar(k, at(66, 44), at(88, 29), 7, 7, "frame", n, 0.8); for (const [x, r] of [[24, 44], [66, 44]] as const) k.tube("frame", [x, c * r - s * 5.4, s * r + c * 5.4], [x, c * r + s * 5.4, s * r - c * 5.4], 3.6, 3.6, 16, true); k.tube("dark", at(-8, 24), at(8, 36), 2.6, 2.6, 14, true); k.tube("metal", at(7, 35), at(20, 46), 1.4, 1.4, 12, true); }
  k.block("frame", -8, 0, 0, 12, 40, 40, 1.4); block(k, [ring(-44, 0, 16, -17, 17), ring(-12, 0, 18, -18, 18)], { ...wear("armour"), over: 700 });
  for (const s of [1, -1]) { stolen(k, -86, -2, s * 26, 14, 40, 33, 32, [s as 1 | -1]); stacks(k, -72, -44, 2, s * 43.5, s as 1 | -1, 4); }
  block(k, [ring(-64, 0, 9, -14, 16), ring(-44, 0, 13, -16, 17)], { ...wear("olive"), over: 700 }); cab(k, { x0: -50, x1: -8, y: 17, h: 15, w: 25, rake: 6, tail: 8, roof: "primer", skin: wear("olive") });
  for (const s of [1, -1]) jets(k, -16, -20, s * 17, 1.4);
}
/** Three torpedoes off three dead ships on one beam, and the engine wherever it balanced. */
function odd(k: Kit) {
  for (const y of [5, -5]) ibeam(k, [-8 + y * 2.2, 4, -74], [-8 + y * 2.2, 4, 76], 9, 13, "frame", [0, 1, 0]); for (let i = 0; i < 8; i++) k.block("dark", -8, 4, -66 + i * 19, 26, 8, 3, 0.4);
  slab(k, plateY(-26, 12, 11.4, -70, 20), 2, { size: [22, 16], coat: "band", over: 700 }); slab(k, plateY(-26, 12, 11.4, 24, 74), 2, { size: [22, 16], coat: "haze", over: 700 });
  torpedo(k, -66, 74, -16, 60, 25, { skin: wear("haze"), nose: "dark", stripe: "band" }); torpedo(k, -44, 60, -14, -34, 21, { skin: wear("olive"), nose: "band", stripe: "primer" }); torpedo(k, -58, 84, -16, -66, 24, { skin: wear("primer"), nose: "metal", stripe: "band" });
  for (const [z, w] of [[60, 25], [-34, 21], [-66, 24]] as const) for (const x of [-20, 8]) for (const s of [1, -1]) { bar(k, [x, 0, z + s * w * 0.6], [x, -18, z + s * w * 0.6], 6, 2.6, "frame", [1, 0, 0], 0.3); bar(k, [x, -18, z + s * w * 0.62], [x, -24, z + s * w * 0.5], 6, 2.4, "metal", [1, 0, 0], 0.3); }
  stolen(k, -78, 12, 14, 18, 52, 40, 40, [1]); stacks(k, -60, -24, 16, 35.4, 1, 5); stacks(k, -60, -24, 16, -7.4, -1, 5, 1.6); blower(k, -40, 32, 14, 24, 14, 20, "olive");
  block(k, [ring(-22, 14, 15, -4, 24), ring(34, 14, 14, -6, 20), ring(56, 14, 9, -4, 8)], { ...wear("armour"), over: 700 }); cab(k, { x0: -4, x1: 40, y: 19, z: 14, h: 13, w: 24, rake: 15, tail: 6, roof: "haze", skin: wear("armour") });
  for (const s of [1, -1]) jets(k, -8, 4, s * 79, 1.4);
}

export const RIM_IDEAS: readonly Idea[] = [
  { id: "rim-fighter-1", side: "rim", role: "fighter", name: "Dragster", draw: dragster, fires: [lip(-62, 0, 0, 15.5)] },
  { id: "rim-fighter-2", side: "rim", role: "fighter", name: "Sidecar", draw: sidecar, fires: [lip(-58, 0, 0, 16)] },
  { id: "rim-fighter-3", side: "rim", role: "fighter", name: "Chop", draw: chop, fires: [lip(-58, 20, 0, 15)] },
  { id: "rim-escort-1", side: "rim", role: "escort", name: "Gun truck", draw: truck, guns: [{ works: "slag", size: 0.92, at: [-8, 4.4, 0], yaw: 0.35, pitch: 0.3 }], fires: [lip(-82, -6, 0, 14.5)] },
  { id: "rim-escort-2", side: "rim", role: "escort", name: "Door", draw: door, fires: [lip(-66, 0, 0, 15)] },
  { id: "rim-escort-3", side: "rim", role: "escort", name: "Twin hull", draw: catamaran, guns: [{ works: "guard", size: 0.95, at: [6, 8.4, 1], yaw: 0.25, pitch: 0.25 }], fires: [lip(-70, 0, 36, 14), lip(-52, 0, -34, 11)] },
  { id: "rim-bomber-1", side: "rim", role: "bomber", name: "Jockey", draw: jockey, fires: [lip(-66, 30, 0, 16)] },
  { id: "rim-bomber-2", side: "rim", role: "bomber", name: "Rock", draw: rock, fires: [lip(-86, -2, 26, 14), lip(-86, -2, -26, 14)] },
  { id: "rim-bomber-3", side: "rim", role: "bomber", name: "Odd load", draw: odd, fires: [lip(-78, 12, 14, 18)] },
];
