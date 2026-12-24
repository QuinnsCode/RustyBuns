// "The Last Breath", the long run: a stern chase through a field of rocks, fought like ships of the line. The Open Hand
// keeps her stern from us, swings when we line up, and moves her shield from one side to the other. We come straight
// on, through the rocks. She swings too wide and a rock takes her shield and her way. We cripple her, stop, and ask.
// She comes about and fires everything she has left.
import type { Vec } from "../fx.ts";
import { along, chance, type Rock, type Staging, type Volley } from "../staging.ts";
import { CORE_GRADE } from "./core.ts";

type Way = readonly (readonly [t: number, x: number, y: number, z: number])[];
/** Seconds of the world: she touches the rock; our guns take her engines; both ships have come about; the end of her. */
export const CLIP = 58, HOBBLED = 69.4, ABOUT = 98, BROKE = 105.6;
const HERS = 24, SLOW = 6.5, END = 118, SWING = 0.135, WIDE = 88;

/** Her way: one long easy turn after another, round a rock each time. */
const weave = (t: number): Vec => [t * HERS, 9 * Math.sin(t * 0.09 + 1), WIDE * Math.sin(t * SWING) + 9 * Math.sin(t * 0.31)];
const points = (at: (t: number) => Vec): Way => Array.from({ length: END + 12 }, (_, i): [number, number, number, number] => [i - 8, ...at(i - 8)]);
const hers = (t: number): Vec => {
  if (t <= CLIP) return weave(t);
  const a = weave(CLIP), on = t - CLIP;
  return [a[0] + (HERS - SLOW) * 5 * (1 - Math.exp(-on / 5)) + SLOW * on, a[1] + on * 0.12, a[2] - 24 * (1 - Math.exp(-on / 18))];
};
const RUN = points(hers);
const ease = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
/** Ours: all but straight, always closing; then alongside, a third of a mile off, at her speed. */
const CHASE = points((t) => {
  const she = hers(t), gap = t < CLIP ? 1050 - t * 10 : 470 - 135 * ease((t - CLIP) / 20) - (t < CLIP + 20 ? 10 * (t - CLIP) * Math.exp(-(t - CLIP) / 4) : 0);
  return [she[0] - gap, 150 - 44 * ease((t - 26) / 74), weave(t - 16)[2] * 0.1 * (1 - ease((t - 24) / 26)) - 140 * ease((t - 22) / 38)];
});

/** A rock on the inside of each of her turns. */
const TURNS: readonly Rock[] = Array.from({ length: 3 }, (_, k) => {
  const [x, y, z] = weave((Math.PI / 2 + (k - 1) * Math.PI) / SWING + 0.01 + (k === 0 ? Math.PI / SWING : 0) * 0), r = 44 + chance(k, 71) * 18;
  return { at: [x, y - 14, z - Math.sign(z) * (r * 1.1 + 62)], r, seed: 10 + k * 3 };
});
const clip = weave(CLIP);
/** The one she swings into, and the one she drifts onto at the end: both on her starboard side. */
export const LAST: Rock = { at: [clip[0] + 48, clip[1] - 14, clip[2] + 121], r: 88, seed: 3 };
const over = hers(BROKE - 1.2);
export const ANVIL: Rock = { at: [over[0] + 176, over[1] - 26, over[2] + 26], r: 138, seed: 1 };
/** Rocks in our way. We don't go round. */
const PLOWED: readonly Rock[] = ([[18.4, 40], [32, 27], [47.2, 46]] as const).map(([gone, r], i) => { const [x, y, z] = along(CHASE, gone); return { at: [x + 235 + r * 0.7, y - 4, z + (i - 1) * 16], r, seed: 21 + i * 4, gone }; });

const TRACK = Array.from({ length: (END + 8) * 2 }, (_, i) => { const t = i / 2 - 8; return { t, she: along(RUN, t), we: along(CHASE, t) }; });
/** How much room a rock leaves her, and us (below 0: none). We are long, wide and flat. */
export const room = (r: Rock) => {
  let she = Infinity, we = Infinity;
  for (const q of TRACK) {
    if (q.t > 112) break;
    she = Math.min(she, Math.hypot(q.she[0] - r.at[0], q.she[1] - r.at[1], q.she[2] - r.at[2]) - r.r * 1.12 - (q.t > 86 ? 90 : 52));
    const about = q.t > 78, flat = Math.max(0, Math.hypot(Math.max(0, Math.abs(q.we[0] - r.at[0]) - (about ? 0 : 235)), q.we[2] - r.at[2]) - (about ? 240 : 125)), tall = Math.max(0, Math.abs(q.we[1] - r.at[1]) - 58);
    we = Math.min(we, Math.hypot(flat, tall) - r.r * 1.12);
  }
  return { she, we };
};
/** Where the camera is (scenes/the-long-run.json): nothing may be there, or close in front. */
const EYES: readonly { from: number; to: number; way: Way | null; a: Vec; b: Vec; clear: number }[] = [
  { from: 0, to: 13, way: null, a: [610, 120, -205], b: [596, 112, -192], clear: 60 },
  { from: 13, to: 22, way: CHASE, a: [455, -56, -175], b: [425, -48, -160], clear: 40 },
  { from: 22, to: 34, way: RUN, a: [235, 20, -150], b: [218, 20, -138], clear: 50 },
  { from: 34, to: 44, way: RUN, a: [52, 16, -124], b: [20, 12, -110], clear: 26 },
  { from: 44, to: 53, way: CHASE, a: [40, 108, -52], b: [64, 102, -44], clear: 30 },
  { from: 53, to: 66, way: RUN, a: [40, 46, -215], b: [-30, 54, -245], clear: 70 },
  { from: 66, to: 77, way: RUN, a: [-190, 30, -120], b: [-170, 26, -110], clear: 50 },
  { from: 77, to: 90, way: RUN, a: [215, 14, -150], b: [190, 16, -140], clear: 50 },
  { from: 90, to: 99, way: RUN, a: [-120, 150, -690], b: [-130, 132, -660], clear: 60 },
  { from: 99, to: 104.76, way: RUN, a: [-60, 84, -640], b: [-70, 76, -600], clear: 60 },
  { from: 104.76, to: 109.2, way: RUN, a: [-120, 44, -215], b: [-104, 48, -235], clear: 60 },
  { from: 109.2, to: 115.2, way: CHASE, a: [-40, 170, -210], b: [-10, 164, -200], clear: 30 },
  { from: 115.2, to: 121.8, way: CHASE, a: [70, 26, -460], b: [60, 30, -440], clear: 40 },
];
const LENSES = EYES.flatMap(({ from, to, way, a, b, clear }) => Array.from({ length: 27 }, (_, i) => { const k = i / 26, o = way ? along(way, from + (to - from) * k) : [0, 0, 0] as const; return { clear, at: [0, 1, 2].map((n) => o[n]! + a[n]! + (b[n]! - a[n]!) * k) }; }));
const seen = (r: Rock) => LENSES.every((l) => Math.hypot(l.at[0]! - r.at[0], l.at[1]! - r.at[1], l.at[2]! - r.at[2]) > r.r * 1.25 + l.clear * Math.min(1, r.r / 8));

const ROCKS: readonly Rock[] = (() => {
  const out: Rock[] = [LAST, ANVIL, ...TURNS, ...PLOWED], far = HERS * END;
  const fits = (r: Rock) => { const k = room(r); return k.she > 14 && k.we > 12 && seen(r) && out.every((o) => Math.hypot(o.at[0] - r.at[0], o.at[1] - r.at[1], o.at[2] - r.at[2]) > (o.r + r.r) * 1.2 + 95); };
  // Few near the way, with room between them; then a belt of big slow shapes going off into the dust.
  for (let i = 0; i < 1500 && out.length < 150; i++) {
    const near = i < 260, x = chance(i, 1) * (far + 2600) - 1500, a = chance(i, 2) * 6.283, d = near ? 150 + chance(i, 3) * 520 : 560 + chance(i, 3) ** 1.3 * 3200, r = near ? 10 + chance(i, 4) ** 2 * 84 : 50 + chance(i, 4) ** 2.4 * 520;
    const rock: Rock = { at: [x, -20 + Math.sin(a) * d * (near ? 0.5 : 0.42), Math.cos(a) * d], r, seed: 40 + i };
    if (fits(rock)) out.push(rock);
  }
  // Grit, for something to go by.
  for (let i = 0; i < 420; i++) { const x = chance(i, 11) * (far + 400) - 300, a = chance(i, 12) * 6.283, d = 62 + chance(i, 13) * 300, [, y, z] = weave(x / HERS), bit: Rock = { at: [x, y + Math.sin(a) * d * 0.7, z + Math.cos(a) * d], r: 0.5 + chance(i, 14) ** 3 * 3.4, seed: 5000 + i }; if (seen(bit) && out.every((o) => o.r < 10 || Math.hypot(o.at[0] - bit.at[0], o.at[1] - bit.at[1], o.at[2] - bit.at[2]) > o.r * 1.2)) out.push(bit); }
  return out;
})();

/** Our heavy guns: a few rounds, well apart. `x`, `z`: where on her. */
const salvo = (start: number, rounds: number, x: number, z: number, more: Partial<Volley> = {}): Volley => ({ from: { on: "flagship", where: [0.35, 0.42, -0.12] }, to: { on: "open-hand", where: [x, 0, z] }, gun: "bolt", side: "navy", size: 2.6, start, end: start + rounds * 0.42 - 0.05, every: 0.42, spread: [9, 5, 5], ...more });
/** Steel along rock: it starts at her shoulder and runs back to her drives. */
const SCRAPE = Array.from({ length: 13 }, (_, i) => ({ at: CLIP + i * 0.17, x: 0.45 - i * 0.1 }));

export const longRun: Staging = {
  sky: { deep: "#04060b", dust: "#2e221b", glow: "#170e0b", sun: [0.5, 0.42, -0.6], sunTint: "#ffd9ae", sunSize: 2.2, fill: 0.3 },
  grade: { ...CORE_GRADE, exposure: 1.08, bleach: 0.26 }, hand: 0.14,
  actors: [
    { id: "open-hand", kind: "carrier", at: [0, 0, 0], path: RUN, spin: [0.02, 0.01, 0.04], drive: 0.8, limps: HOBBLED, dark: BROKE - 0.3, swing: { from: 86, to: ABOUT, yaw: 1.42 },
      shield: { until: CLIP + 0.9, failing: 20, tuned: [{ at: 26.5, to: 1 }, { at: 40.6, to: -1 }, { at: 51, to: 1 }] },
      breaks: { at: BROKE, cuts: [-0.24, 0.3], apart: 0.5, lead: 1.5, how: "burn" },
      wounds: [{ at: -20, where: [0.3, 0.3, 0.5], size: 12, quiet: true }, ...SCRAPE.filter((_, i) => i % 3 === 1).map((s) => ({ at: s.at, where: [s.x, -0.1, 0.95] as const, size: 9, quiet: true })), { at: HOBBLED, where: [-0.92, 0.1, -0.4], size: 17 }] },
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: CHASE, drive: 0.6, shield: { until: 1e4, clean: true }, swing: { from: 78, to: ABOUT, yaw: 1.24 } },
  ],
  volleys: [
    // Across her bow; then on her shield, on whichever side she shows.
    salvo(10.4, 3, 2.1, 0, { miss: true, spread: [16, 6, 10] }),
    salvo(23.6, 3, -0.3, -0.95), salvo(30.2, 2, 0.5, 0, { miss: true, spread: [30, 14, 60] }),
    salvo(35.4, 3, 0.15, -0.95), salvo(41.6, 2, -0.2, -0.95), salvo(46.4, 4, -0.5, -0.9), salvo(52.4, 3, 0.7, 0, { miss: true, spread: [20, 10, 40] }),
    // Her shield is gone.
    salvo(66.9, 5, -0.75, -0.55, { every: 0.5, end: 69.6, spread: [12, 6, 5] }), salvo(70.6, 3, -0.45, -0.7),
    // Everything that still turns.
    ...[-0.55, -0.2, 0.15, 0.5].map((x, i): Volley => ({ from: { on: "open-hand", where: [x, 0.1 - (i % 2) * 0.3, -0.95] }, to: { on: "flagship", where: [0.45 - i * 0.3, 0.1, 0.8] }, gun: "bolt", side: "rim", size: 1.7, start: ABOUT - 1.4 + i * 0.13, end: BROKE - 1.1, every: 0.62, spread: [22, 7, 5] })),
    { from: { on: "open-hand", where: [0, 0.4, -0.8] }, to: { on: "flagship", where: [0, 0.2, 0.7] }, gun: "pdc", side: "rim", start: ABOUT - 1.2, end: BROKE - 1, every: 0.07, spread: [90, 20, 20] },
    // Ours, once, all together.
    ...[0.42, 0.24, 0.06, -0.12, -0.3, -0.48].map((x, i): Volley => ({ from: { on: "flagship", where: [x, 0.2, 0.62] }, to: { on: "open-hand", where: [0.6 - i * 0.24, 0, -0.9] }, gun: "bolt", side: "navy", size: 3, start: 103.1 + i * 0.09, end: 104.4, every: 0.55, spread: [8, 5, 5] })),
  ],
  blasts: [...SCRAPE.map((s, i) => ({ at: s.at, where: { on: "open-hand", where: [s.x, -0.15 + (i % 3) * 0.12, 1] as const }, size: 2.6 + (i % 4) * 0.8 })), { at: HOBBLED, where: { on: "open-hand", where: [-0.95, 0, -0.3] }, size: 9, kind: "kill" },
    ...Array.from({ length: 6 }, (_, i) => ({ at: BROKE - 1.2 + i * 0.2, where: { on: "open-hand", where: [0.5 - i * 0.2, -0.1, 1] as const }, size: 5 }))],
  rocks: ROCKS,
};
