// The rebel escort and bomber as the owner asked for them on 2026-12-30, instead of picking from the study's six (#8501).
// Escort: a box, four legs out, a cannon turret on the end of each. Bomber: one ring of rocks that turns like a revolver's drum.
import { type Kit, type P, add as V, away, mix } from "../src/cinema/ships/kit.ts";
import { bar, girder, ibeam, mark, ring } from "../src/cinema/ships/graft.ts";
import { type Idea, type Mounted, blade, block, cab, hinge, hoses, jets, lip, slab } from "./craft-parts.ts";
import { blower, lump, plateY, quadZ, stacks, stolen, wear } from "./craft-rim.ts";

// ---- the escort ----
type Leg = { /** where it leaves the box */ from: P; knee: P; /** the turret's seat */ foot: P; coat: "armour" | "olive" | "haze" | "band" | "primer"; under?: true };
/** One leg: a thick thigh, a knee on a pin, a shin, the ram that holds it, and the feed for the gun at its end. */
function leg(k: Kit, { from, knee, foot, coat, under }: Leg) {
  const s = Math.sign(foot[2]), up = under ? -1 : 1;
  k.block("frame", from[0], from[1], from[2], 17, 16, 9, 0.8); k.tube("metal", V(from, [1, 0, 0], -10), V(from, [1, 0, 0], 10), 4.4, 4.4, 20, true);
  bar(k, from, knee, 11, 9, "frame", [0, 1, 0], 0.7); bar(k, V(mix(from, knee, 0.16), [0, 1, 0], up * 5.4), V(mix(from, knee, 0.86), [0, 1, 0], up * 5.4), 13, 2.2, coat, [0, 1, 0], 0.5);
  for (const t of [0.3, 0.7]) k.block("dark", ...mix(from, knee, t), 12.6, 10, 2, 0.3);
  k.tube("dark", V(knee, [1, 0, 0], -8.4), V(knee, [1, 0, 0], 8.4), 6.4, 6.4, 24, true); k.tube("metal", V(knee, [1, 0, 0], -9.6), V(knee, [1, 0, 0], 9.6), 3.4, 3.4, 18, true);
  bar(k, knee, foot, 9, 8, "frame", [0, 1, 0], 0.6); bar(k, V(mix(knee, foot, 0.2), [0, 1, 0], up * 4.8), V(mix(knee, foot, 0.7), [0, 1, 0], up * 4.8), 10.6, 1.8, "armour", [0, 1, 0], 0.4);
  // The ram, under the leg, from the box to past the knee.
  const a = V(mix(from, knee, 0.12), [0, 1, 0], -up * 9), b = V(mix(knee, foot, 0.42), [0, 1, 0], -up * 5), m = mix(a, b, 0.58); k.tube("dark", a, m, 2.6, 2.6, 16, true); k.tube("metal", m, b, 1.5, 1.5, 14, true);
  hoses(k, [from[0] - 7, from[1] + 5, from[2]], [foot[0] - 7, foot[1] + up * 1, foot[2] - s * 6], 1, 2, 3);
  // The seat: a square pad and the drum of shot hung on the outside of it.
  k.block("frame", foot[0], foot[1], foot[2], 23, 6, 23, 1); k.block("dark", foot[0], foot[1] + up * 3.4, foot[2], 20, 1.6, 20, 0.4); k.block(coat, foot[0] - 2, foot[1] - up * 7, foot[2], 17, 8, 15, 0.8); jets(k, foot[0] - 10, foot[1] - up * 13, foot[2], 0.9);
}
/** The box: engine behind, two people in front, plate on its sides and a leg at each corner. */
function crate(k: Kit) {
  stolen(k, -96, 0, 0, 15.5, 44, 37, 38); stacks(k, -78, -48, 4, 20.5, 1, 5); stacks(k, -78, -48, 4, -20.5, -1, 5); blower(k, -56, 18, 0, 24, 13, 20, "olive");
  k.block("frame", -43, 0, 0, 7, 34, 38, 0.8); block(k, [ring(-40, 0, 20, -18, 16), ring(36, 0, 20, -18, 16)], { ...wear("armour"), over: 700 }); block(k, [ring(36, 0, 17, -15, 9), ring(58, 0, 15, -13, 1)], { ...wear("olive"), over: 600 });
  cab(k, { x0: 8, x1: 52, y: 14, h: 13, w: 28, rake: 17, tail: 7, roof: "haze", skin: wear("olive"), sill: 0.3 });
  for (const s of [1, -1]) slab(k, quadZ(-16, 16, -15, 13, s * 23.6), 2, { size: [17, 12], coat: s > 0 ? "haze" : "band", over: 600 });
  slab(k, away([[62, -14, -14], [62, -14, 14], [59, 0, 14], [59, 0, -14]], [0, 0, 0]), 2.4, { size: [14, 10], coat: "primer", over: 700 }); mark(k, quadZ(-16, 16, -15, 13, 24), 0.5, 0.45, 0.016, 2);
}
const legs = (all: readonly Leg[]) => (k: Kit) => { crate(k); for (const l of all) leg(k, l); };
/** Her four cannons, the approved ones the capital ships carry cut down, each turned and tilted its own way. */
const guns = (all: readonly Leg[], aim: readonly (readonly [yaw: number, pitch: number])[], size = 0.24): Mounted[] => all.map((l, i) => ({ works: "heavy", size, at: [l.foot[0], l.foot[1] + (l.under ? -3.6 : 3.6), l.foot[2]], yaw: aim[i]![0], pitch: aim[i]![1], ...(l.under ? { under: true as const } : {}) }));
const four = (f: (s: 1 | -1) => readonly [Leg, Leg]) => [...f(1), ...f(-1)];

const EVEN = four((s) => [{ from: [26, 4, s * 23], knee: [38, 16, s * 52], foot: [46, 2, s * 84], coat: s > 0 ? "olive" : "haze" }, { from: [-28, 4, s * 23], knee: [-40, 16, s * 52], foot: [-48, 2, s * 84], coat: s > 0 ? "band" : "armour" }]);
const LONG = four((s) => [{ from: [28, -4, s * 23], knee: [40, 2, s * 44], foot: [50, -12, s * 66], coat: s > 0 ? "olive" : "haze" }, { from: [-28, 6, s * 23], knee: [-50, 44, s * 58], foot: [-56, 38, s * 106], coat: s > 0 ? "band" : "armour" }]);
const CROSS = four((s) => [{ from: [26, -6, s * 23], knee: [36, -22, s * 48], foot: [44, -36, s * 76], coat: s > 0 ? "olive" : "haze", under: true }, { from: [-26, 8, s * 23], knee: [-38, 34, s * 46], foot: [-46, 48, s * 76], coat: s > 0 ? "band" : "primer" }]);
const AHEAD = [[-0.14, 0.05], [-0.34, 0.16], [0.14, 0.05], [0.34, 0.16]] as const;

// ---- the bomber ----
const N = 8, OUT = 45, ROCK = 15.5;
type Drum = { /** one on its way out, how far down the thrower */ gone?: number; /** how far it has turned, in chambers */ turn: number; empty?: readonly number[] };
/** The drum, about the x axis at 0: two square-edged rims, a rock in a cage in every chamber, and the teeth that turn it. */
function drum(k: Kit, x: number, { turn, empty = [] }: Drum) {
  const at = (i: number, r: number, dx = 0): P => { const a = ((i + turn) / N) * Math.PI * 2 - Math.PI / 2; return [x + dx, Math.sin(a) * r, Math.cos(a) * r]; };
  for (const e of [-14, 14]) { k.lathe("frame", [x + e - 2, 0, 0], [1, 0, 0], [[0, OUT + 17], [4, OUT + 17]], 48); k.lathe("frame", [x + e - 2, 0, 0], [1, 0, 0], [[4, 26], [0, 26]], 48);
    for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) { const a = i + j / 6, b = i + (j + 1) / 6; for (const d of [2, -2]) for (const [r0, r1] of [[26, 32], [57.5, 62]] as const) k.quad(d * e > 0 ? "armour" : "frame", away([at(a, r0, e + d), at(b, r0, e + d), at(b, r1, e + d), at(a, r1, e + d)], [x + e, 0, 0])); } }
  for (let i = 0; i < N; i++) {
    const c = at(i, OUT), wall = i + 0.5;
    // The wall between two chambers, a strap across its outside, and a tooth.
    for (const e of [-14, 14]) bar(k, at(wall, 27, e), at(wall, 61, e), 5, 5, "frame", [1, 0, 0], 0.4); bar(k, at(wall, 59, -14), at(wall, 59, 14), 8, 4, (["armour", "olive", "band", "haze"] as const)[i % 4]!, at(wall, 1), 0.4); bar(k, at(wall, 29, -14), at(wall, 29, 14), 7, 4, "frame", at(wall, 1), 0.3);
    bar(k, at(wall, 60, 18), at(wall, 66, 18), 6, 5, "metal", [1, 0, 0], 0.3); for (const u of [-0.16, 0.16]) for (const e of [-9, 9]) k.tube("dark", at(wall + u, 47, e), at(wall + u * 0.4, 58, e), 1.1, 1.1, 10, true);
    if (!empty.includes(i)) k.at(...c, () => lump(k, 0, ROCK, 40, 24), [i * 1.7, i, 0]);
  }
}
/** What throws a rock: four rails in square hoops, a coil on every hoop. */
function thrower(k: Kit, x0: number, x1: number, y: number, z: number, w = 17) {
  for (const a of [1, -1]) for (const b of [1, -1]) k.block("metal", (x0 + x1) / 2, y + a * w * 0.78, z + b * w * 0.78, x1 - x0, 3.4, 3.4, 0.3);
  const n = Math.round((x1 - x0) / 15); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, h = w * 1.02; for (const s of [1, -1]) { k.block("dark", x, y + s * h, z, 4, 3.6, h * 2.2, 0.5); k.block("dark", x, y, z + s * h, 4, h * 2.2, 3.6, 0.5); k.hot(0.3 + (0.4 * i) / n, () => k.block("works", x, y + s * (h + 2.6), z, 3, 1.4, h * 1.7, 0.2)); } }
}
/** The shield: a plate over the drum's face with a cup pressed in it for every rock, open where one leaves. About the x axis at 0. */
function pan(k: Kit, x: number, r = 64) {
  const at = (a: number, d: number, dx = 0): P => { const t = (a / N) * Math.PI * 2 - Math.PI / 2; return [x + dx, Math.sin(t) * d, Math.cos(t) * d]; }, coats = ["haze", "olive", "haze", "armour", "band", "olive", "haze", "primer"] as const;
  for (let i = 1; i < N; i++) {
    // One flat sector a chamber, with the cup standing out of the middle of it.
    for (let j = 0; j < 4; j++) { const a = i - 0.5 + j / 4, b = a + 0.25; for (const [d, c] of [[3, coats[i]!], [0, "frame"]] as const) k.quad(c, away([at(a, 20, d), at(b, 20, d), at(b, r, d), at(a, r, d)], [x + 1.5, 0, 0])); k.quad("frame", away([at(a, r, 0), at(b, r, 0), at(b, r, 3), at(a, r, 3)], [x, 0, 0])); }
    k.lathe(coats[i]!, at(i, OUT, 3), [1, 0, 0], [[0, 17], [1.6, 16.4], [6, 13], [8.4, 9], [9.2, 4], [9.2, 0]], 26); k.lathe("dark", at(i, OUT, 3), [1, 0, 0], [[0, 18.6], [0.9, 18.6], [0.9, 17]], 26);
    for (const e of [0.42, -0.42]) for (const d of [25, 60]) k.block("metal", ...at(i + e, d, 3.6), 1.6, 2.6, 2.6, 0.3); bar(k, at(i + 0.5, 22, 3.6), at(i + 0.5, r - 1, 3.6), 4, 2.2, "frame", [1, 0, 0], 0.3);
  }
  bar(k, at(0.5, 22, 3.6), at(0.5, r - 1, 3.6), 4, 2.2, "frame", [1, 0, 0], 0.3); k.lathe("frame", [x, 0, 0], [1, 0, 0], [[0, 21], [5, 21], [5, 17]], 32);
}
/** Engine, spine and seat for a drum she carries round her waist, at `x`. */
function waist(k: Kit, x: number) {
  stolen(k, -104, 0, 0, 16, 46, 37, 38); stacks(k, -86, -56, 4, 20.5, 1, 5); stacks(k, -86, -56, 4, -20.5, -1, 5); blower(k, -62, 18.6, 0, 24, 12, 20, "haze");
  block(k, [ring(-52, 0, 15, -15, 15), ring(x + 30, 0, 14, -14, 14)], { ...wear("armour"), over: 700 }); block(k, [ring(x + 30, 0, 15, -13, 13), ring(x + 62, 0, 14, -12, 9), ring(x + 84, 0, 8, -9, 0)], { ...wear("olive"), over: 600 });
  cab(k, { x0: x + 30, x1: x + 74, y: 12, h: 14, w: 26, rake: 17, tail: 6, roof: "primer", skin: wear("olive") });
  // What turns the drum: a motor on her back with a pinion in its teeth.
  k.block("frame", x - 26, 22, 0, 14, 16, 18, 0.8); k.tube("dark", [x - 38, 34, 0], [x - 20, 34, 0], 8, 8, 24, true); k.tube("metal", [x - 20, 34, 0], [x - 16, 34, 0], 5, 5, 16, true); hoses(k, [-54, 14, 8], [x - 34, 28, 6], 1.2, 3, 2);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); bar(k, [x - 30, c * 14, s * 14], [x - 18, c * 30, s * 30], 7, 5, "frame", [1, 0, 0], 0.4); }
}
const revolver = (o: { shield: "none" | "on" | "open"; drum: Drum }) => (k: Kit) => {
  const x = 6; waist(k, x); drum(k, x, o.drum); thrower(k, x + 20, x + 104, -OUT, 0);
  if (o.drum.gone) k.at(x + o.drum.gone, -OUT, 0, () => lump(k, 0, ROCK - 2.5, 40, 24), [1, 2, 0]);
  for (const s of [1, -1]) { bar(k, [x + 40, -12, s * 9], [x + 44, -28, s * 9], 6, 5, "frame", [1, 0, 0], 0.4); bar(k, [x + 68, -9, s * 7], [x + 78, -28, s * 9], 6, 5, "frame", [1, 0, 0], 0.4); }
  if (o.shield === "on") pan(k, x + 20);
  // Swung up out of the way on the hinge along its top edge.
  if (o.shield === "open") { k.at(x + 21, 66, 0, () => k.at(0, -66, 0, () => pan(k, 0)), [0, 0, 2.5]); hinge(k, [x + 20, 66, -26], [x + 20, 66, 26], 3, 6); for (const s of [1, -1]) { k.tube("dark", [x + 17, 50, s * 34], [x + 27, 64, s * 34], 2.4, 2.4, 14, true); k.tube("metal", [x + 27, 64, s * 34], [x + 40, 84, s * 34], 1.4, 1.4, 12, true); } }
  if (o.shield !== "none") for (const s of [1, -1]) blade(k, [[-70, -4, s * 20], [-46, -4, s * 20], [-58, -8, s * 50], [-76, -8, s * 50]], 3.4, wear(s > 0 ? "band" : "haze"), 0.7);
  for (const s of [1, -1]) jets(k, -60, -18, s * 16, 1.2);
};
/** The drum on its side on her back, like a plate, and the thrower along her spine in front of it. */
function platter(k: Kit) {
  for (const s of [1, -1]) { stolen(k, -98, -8, s * 24, 14, 38, 32, 32, [s as 1 | -1]); stacks(k, -84, -58, -4, s * 41, s as 1 | -1, 4); }
  block(k, [ring(-56, 0, 30, -20, 6), ring(34, 0, 26, -20, 6), ring(72, 0, 15, -16, 2)], { ...wear("armour"), over: 700 }); cab(k, { x0: 24, x1: 66, y: 4, z: 24, h: 14, w: 22, rake: 15, tail: 6, roof: "band", skin: wear("olive") }); block(k, [ring(18, 24, 12, -14, 5), ring(74, 24, 9, -11, 0)], { ...wear("olive"), over: 600 });
  k.lathe("dark", [-14, 6, 0], [0, 1, 0], [[0, 24], [6, 24], [6, 0]], 32); k.at(-14, 26, 0, () => drum(k, 0, { turn: 2 }), [0, 0, Math.PI / 2]); k.tube("frame", [-14, 6, 0], [-14, 46, 0], 12, 12, 24, true); k.lathe("armour", [-14, 44, 0], [0, 1, 0], [[0, 30], [3, 30], [6, 22], [6, 0]], 8);
  thrower(k, 38, 118, 26, -12); for (const x of [46, 70]) ibeam(k, [x, 4, -12], [x, 10, -12], 8, 8, "frame", [1, 0, 0]);
  // Half a shield, over the side they get shot at from.
  slab(k, plateY(-66, 34, 47, -62, -30), 3, { size: [24, 16], coat: "haze", over: 800 }); for (const x of [-56, 22]) bar(k, [x, 2, -28], [x, 44, -58], 6, 5, "frame", [1, 0, 0], 0.4);
  girder(k, -54, 20, -24, 0, 8, 26, 4, 2.4); for (const s of [1, -1]) jets(k, 40, -22, s * 14, 1.2);
}

const escort = (n: string, name: string, l: readonly Leg[], aim: Parameters<typeof guns>[1] = AHEAD): Idea => ({ id: `rim-escort-${n}`, side: "rim", role: "escort", name, draw: legs(l), guns: guns(l, aim), fires: [lip(-96, 0, 0, 15.5)] });
const bomber = (n: string, name: string, draw: Idea["draw"], fires: Idea["fires"] = [lip(-104, 0, 0, 16)]): Idea => ({ id: `rim-bomber-${n}`, side: "rim", role: "bomber", name, draw, fires });
export const RIM_ASKED: readonly Idea[] = [
  escort("4", "Even legs", EVEN), escort("5", "Long back legs", LONG), escort("6", "Two up, two down", CROSS),
  // Every gun swung somewhere else: ahead, up and out, straight back, and across.
  escort("5-swung", "Long back legs, guns swung", LONG, [[-1.1, 0.05], [-2.5, 0.35], [0.2, 0.3], [1.35, 0.7]]),
  bomber("4", "Open drum", revolver({ shield: "none", drum: { turn: 0 } })), bomber("5", "Drum and shield", revolver({ shield: "on", drum: { turn: 0 } })), bomber("6", "Flat drum", platter, [lip(-98, -8, 24, 14), lip(-98, -8, -24, 14)]),
  // One rock gone, the drum half a chamber round, the shield up.
  bomber("5-reload", "Drum and shield, turning", revolver({ shield: "open", drum: { turn: 0.5, empty: [0], gone: 122 } })),
];
