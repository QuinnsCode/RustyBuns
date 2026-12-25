// Byrne, under the ice: our line goes by the book, one behind the other, over the ring of a pale giant. The ring is what hides
// them: a sheet of ice and dust too thick to see through, and one ship of theirs just beneath it, keeping pace. Her torpedoes come up through it
// into the Anselm's belly. He says to fire at the ice, not at them: the big guns blow the sheet open, and there she is.
// Everything happens on one side of the line, ahead and to starboard, and near enough that a gun and its mark share a frame.
import type { Vec } from "../fx.ts";
import { chance, type Rock, type Staging, type Volley } from "../staging.ts";

const GO = 6.5;
/** Seconds of the world: the Anselm's shield, her plate and her end; the ring blown open; the one under it runs; her shield, plate and end. */
const BARE = 66, OPEN = 75, ENDS = 80, ICE_AT = 114, RUNS = 121, DOWN = 131, THIN = 141, GONE = 146;
/** Just under the sheet and level with our line, then away from us as hard as she can go. */
const EEL = Array.from({ length: 60 }, (_, i) => { const t = i * 4 - 4, on = Math.max(0, t - RUNS), k = Math.min(on, 10) ** 2 / 20 + Math.max(0, on - 10); return [t, 720 + GO * t + k * 13, -72 - k * 0.8, 420 + k * 9] as const; });
/** The holes our guns make in the ring, over where she is. */
const HOLES = ([[1395, 330, 170], [1530, 450, 190], [1660, 380, 180], [1790, 560, 200]] as const).map(([x, z, r], i) => ({ at: [x, z] as const, r, from: ICE_AT + i * 1.4 }));
/** Ice in the ring: grit, gravel and a few pieces as big as a boat. None of it hides anybody: the sheet does. */
const ICE: Rock[] = [];
for (let i = 0; i < 2600; i++) { const r = 0.4 + chance(i, 4) ** 7 * 9, at: Vec = [chance(i, 1) * 4200 - 900, (chance(i, 2) + chance(i, 5) - 1) * 18, chance(i, 3) * 2400 - 900]; if (HOLES.every((h) => Math.hypot(at[0] - h.at[0], at[2] - h.at[1]) > h.r)) ICE.push({ at, r, seed: 60 + i }); }

const torp = (lands: number, x: number): Volley => ({ from: { on: "eel", where: [0.8, -0.4, 0] }, to: { on: "anselm", where: [x, -0.3, 0.5] }, gun: "torp", side: "rim", fast: 130, start: lands - 4.6, end: lands - 4.3, every: 0.2, spread: [6, 3, 4], size: 2 });
const beam = (start: number, end: number, x: number): Volley => ({ from: { on: "flagship", where: [0.5, 0.2, 0.2] }, to: { on: "eel", where: [x, 0.4, -0.3] }, gun: "phase", side: "navy", start, end, every: 1 });
const rod = (lands: number, x: number, on = "flagship"): Volley => ({ from: { on, where: [0.5, 0.45, 0.2] }, to: { on: "eel", where: [x, 0.05, 0] }, gun: "ballista", side: "navy", start: lands - 0.9, end: lands - 0.89, every: 9, spread: [6, 3, 3] });

export const byrne: Staging = {
  sky: { deep: "#04070c", dust: "#1d2c3a", glow: "#0d1c28", sun: [-0.35, 0.34, -0.62], sunTint: "#e6f2ff", sunSize: 0.9, fill: 0.26 },
  world: { at: [7000, 0, 21000], r: 8300, land: "#4a5c6a", sea: "#2c4458", air: "#6f9cc4", seed: 8.1, ring: { inner: 10600, outer: 36000, tint: "#64798a" } },
  grade: { exposure: 1.1, dark: "#1f3a52", light: "#f0f6ff", bleach: 0.24 }, hand: 0.08, ice: true, rocks: ICE, dust: { y: 0, thick: 16, tint: "#b9d2e4", cover: 0.97, holes: HOLES },
  actors: [
    { id: "vanguard", kind: "destroyer", at: [700, 105, 0], vel: [GO, 0, 0], drive: 0.5 },
    { id: "anselm", kind: "destroyer", at: [330, 105, 0], vel: [GO, 0, 0], dark: ENDS + 0.4, spin: [0, 0, 0], shield: { until: BARE, failing: 14 }, armor: OPEN, breaks: { at: ENDS, cuts: [-0.34, 0.36], apart: 0.3, lead: 2.4, how: "magazine" }, wounds: [{ at: 75.4, where: [0.66, -0.3, 0.4], size: 13 }, { at: 78, where: [0.7, -0.3, 0.4], size: 17 }],
      turns: [{ at: 56, over: 6, by: [0, 0, -0.3] }],
      power: { cores: 1, plan: [{ at: -10, shield: 0.25, drive: 0.45, guns: 0.1 }, { at: 55, shield: 1, drive: 0, guns: 0 }, { at: BARE, shield: 0, drive: 0.6, guns: 0.4 }] } },
    { id: "flagship", kind: "dreadnought", at: [-260, 135, 0], vel: [GO, 0, 0], drive: 0.5, shield: { until: 1e4 } },
    { id: "vigil", kind: "destroyer", at: [-760, 105, 0], vel: [GO, 0, 0], drive: 0.5 },
    { id: "eel", kind: "cruiser", at: [720, -72, 420], path: EEL, heavy: 2, shield: { until: DOWN, failing: 9 }, armor: THIN, spin: [0.01, 0.01, 0.03], dark: GONE + 0.4, breaks: { at: GONE, cuts: [-0.25, 0.2], apart: 0.35, lead: 3, how: "burn" },
      power: { cores: 1, plan: [{ at: -10, shield: 0, drive: 0.3, guns: 0.6 }, { at: RUNS - 1.5, shield: 0.4, drive: 0.6, guns: 0 }, { at: DOWN, shield: 0, drive: 1, guns: 0 }] } },
  ],
  volleys: [
    ...[40, 42.6, 45.4, 48, 50.6, 53.6, 57, 60, 63, 65.4, 68, 70.6, 72.6, 74.4].map((t, i) => torp(t, [-0.7, 0.6, 0.1, -0.4, 0.7, 0.5, -0.45, 0.1, 0.62, 0.66, 0.7, 0.64, 0.68, 0.66][i]!)),
    ...[0.6, 0.1, -0.5].map((x, i): Volley => ({ from: { on: "anselm", where: [x, -0.3, 0.8] }, to: { on: "eel", where: [0, 1.4, 0] }, gun: "pdc", side: "navy", start: 47 + i * 0.7, end: 78, every: 0.09, spread: [70, 30, 70] })),
    // The big guns, into the ice over her: three to a hole.
    ...HOLES.flatMap((h, i) => [0, 1, 2].map((n): Volley => ({ from: { on: "flagship", where: [0.5, 0.5, 0.2] }, to: [h.at[0] + (n - 1) * 40, 0, h.at[1] + ((n * 7) % 3 - 1) * 30], gun: "heat", side: "navy", size: 1.5, start: ICE_AT - 1.8 + i * 1.4 + n * 0.25, end: ICE_AT - 1.79 + i * 1.4 + n * 0.25, every: 9, spread: 0 }))),
    beam(122.5, 126, 0.2), beam(127.2, DOWN, -0.2),
    ...[132.6, 134, 135.4, 136.8, 138.2, 139.6, 141.6, 143.2, 144.8].map((t, i) => rod(t, [0.4, -0.2, 0.15, -0.4, 0.55, -0.05, 0.3, -0.75, -0.7][i]!, i % 3 === 2 ? "vigil" : "flagship")),
  ],
  bridge: ([[11, 24], [54, 66], [84, 106], [148, 159]] as const).map(([from, to]) => ({ from, to, tall: 1.35, side: -0.82, who: "cast.recruit", ahead: 0.3, others: [{ who: "cast.admiral", side: 0.62, ahead: 0.9 }, { who: "cast.flagcaptain", side: 1.5, ahead: 0.5 }] })),
};
