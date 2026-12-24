// Byrne, under the ice: our line goes by the book, one behind the other, over the ring of a pale giant. Theirs wait
// below it. The Anselm's shield takes five torpedoes and her
// plating four more, and the line holds as the book says; the next go in where the plate is gone. He says to fire at
// the ice, not at them. What was under it runs, and we follow it down the ring.
import type { Vec } from "../fx.ts";
import { surface } from "../rocks.ts";
import { chance, type Rock, type Staging, type Volley } from "../staging.ts";

const HIDES: Vec = [1180, -42, 640], UNDER: Vec = [1235, -190, 700];
/** Out from under the ice, and away down the ring as hard as she can go. */
const EEL = Array.from({ length: 33 }, (_, i) => { const t = i * 4 - 4, on = Math.max(0, t - 80), k = Math.min(on, 10) ** 2 / 20 + Math.max(0, on - 10); return [t, UNDER[0] + t * 0.2 + k * 25, UNDER[1] - k * 1.5, UNDER[2] + t * 0.1 + k * 13] as const; });
/** The slab they sit under, and the heat rounds that open it. */
const SLAB: Rock = (() => {
  const r: Rock = { at: HIDES, r: 125, seed: 14 }, ways: Vec[] = [[-0.62, 0.62, -0.48], [-0.8, 0.42, -0.42], [-0.5, 0.75, -0.43]];
  return { ...r, shelled: ways.map((way, i) => ({ at: 75 + i * 1.5, way })), gone: 79.2 };
})();
const heat = (SLAB.shelled ?? []).map((s): Volley => { const d = surface(SLAB, s.way), to: Vec = [HIDES[0] + s.way[0] * d, HIDES[1] + s.way[1] * d, HIDES[2] + s.way[2] * d]; return { from: { on: "flagship", where: [0.5, 0.5, 0.2] }, to, gun: "heat", side: "navy", size: 1.5, start: s.at - 1.55, end: s.at - 1.54, every: 9, spread: 0 }; });

const ICE: Rock[] = [SLAB];
for (let i = 0; i < 1500 && ICE.length < 420; i++) {
  const r = i < 190 ? 24 + chance(i, 4) ** 2 * 120 : 2 + chance(i, 4) ** 3 * 22, at: Vec = [chance(i, 1) * 4200 - 1100, (chance(i, 2) - 0.5) * 46 - r * 0.35, chance(i, 3) * 3600 - 1500];
  // The line's own way is clear, and so is where a camera goes.
  if (at[1] + r > 52 && Math.abs(at[2]) < 210) continue;
  if (Math.hypot(at[0] - HIDES[0], at[2] - HIDES[2]) < r + 250 || Math.hypot(at[0] - 760, at[2] - 520) < r + 170 || Math.hypot(at[0] - 900, at[2] + 330) < r + 150) continue;
  // Nor in hers, or between her and the camera that follows.
  if (at[1] - r < -95 && at[0] > 1100 && at[2] > 400) continue;
  if (ICE.every((o) => Math.hypot(o.at[0] - at[0], o.at[1] - at[1], o.at[2] - at[2]) > (o.r + r) * 1.15)) ICE.push({ at, r, seed: 60 + i });
}
const torp = (start: number, from: Vec, x: number): Volley => ({ from, to: { on: "anselm", where: [x, -0.3, 0.5] }, gun: "torp", side: "rim", start, end: start + 0.3, every: 0.2, spread: [6, 3, 4], size: 2 });

export const byrne: Staging = {
  sky: { deep: "#04070c", dust: "#1d2c3a", glow: "#0d1c28", sun: [-0.35, 0.34, -0.62], sunTint: "#e6f2ff", sunSize: 0.9, fill: 0.2 },
  world: { at: [7000, 0, 21000], r: 8300, land: "#4a5c6a", sea: "#2c4458", air: "#6f9cc4", seed: 8.1, ring: { inner: 10600, outer: 36000, tint: "#a8c4d8" } },
  grade: { exposure: 1.05, dark: "#1f3a52", light: "#f0f6ff", bleach: 0.24 }, hand: 0.12, ice: true, rocks: ICE,
  actors: [
    { id: "vanguard", kind: "destroyer", at: [700, 105, 0], vel: [8, 0, 0], drive: 0.5 },
    { id: "anselm", kind: "destroyer", at: [330, 105, 0], vel: [8, 0, 0], drive: 0.5, dark: 60.8, spin: [0, 0, 0], shield: { until: 45.6, failing: 10 }, armor: 56.4, breaks: { at: 60.4, cuts: [-0.34, 0.36], apart: 0.3, lead: 2.2, how: "magazine" }, wounds: [{ at: 57, where: [0.66, -0.3, 0.4], size: 13 }, { at: 59.2, where: [0.7, -0.3, 0.4], size: 17 }] },
    { id: "flagship", kind: "dreadnought", at: [-260, 135, 0], vel: [8, 0, 0], drive: 0.5 },
    { id: "vigil", kind: "destroyer", at: [-760, 105, 0], vel: [8, 0, 0], drive: 0.5 },
    { id: "eel", kind: "cruiser", at: UNDER, path: EEL, heavy: 2, drive: 0.7, strain: [{ from: -10, to: 79, by: 0.9 }], shield: { until: 93.5, failing: 8 }, armor: 102.5, spin: [0.01, 0.01, 0.03], dark: 106.6, breaks: { at: 106.2, cuts: [-0.25, 0.2], apart: 0.35, lead: 3, how: "burn" } },
  ],
  volleys: [
    ...[28.6, 31, 33.2, 35.6, 38, 41.6, 43.8, 45.8, 48, 50.2, 52.4].map((t, i) => torp(t, i % 2 ? [1270, -190, 680] : [1150, -190, 640], [-0.7, 0.6, 0.1, -0.4, 0.7, 0.5, -0.45, 0.1, 0.62, 0.66, 0.7][i]!)), ...heat,
    // Everything small they have, down at the wakes.
    ...[0.6, 0.1, -0.5].map((x, i): Volley => ({ from: { on: "anselm", where: [x, -0.3, 0.8] }, to: [760 + i * 60, -80, 380], gun: "pdc", side: "navy", start: 31 + i * 0.7, end: 58, every: 0.09, spread: [150, 60, 120] })),
    { from: { on: "vanguard", where: [-0.3, -0.3, 0.8] }, to: [860, -70, 340], gun: "pdc", side: "navy", start: 33, end: 58, every: 0.11, spread: [150, 60, 120] },
    { from: { on: "flagship", where: [0.5, 0.5, 0.2] }, to: { on: "eel" }, gun: "bolt", side: "navy", size: 2.6, start: 82.4, end: 104.6, every: 0.75, spread: [34, 8, 14] },
    { from: { on: "vigil", where: [0.5, 0.4, 0.3] }, to: { on: "eel" }, gun: "bolt", side: "navy", size: 2, start: 83, end: 104, every: 0.95, spread: [40, 12, 16] },
  ],
  bridge: [
    { from: 13, to: 27, tall: 1.5, side: -0.92, who: "cast.recruit", ahead: 0.2, others: [{ who: "cast.admiral", side: 0.8, ahead: 0.8 }, { who: "cast.flagcaptain", side: 1.7, ahead: 0.4 }] },
    { from: 64.5, to: 74.5, tall: [1.45, 1.15], side: [-0.9, -0.75], who: "cast.recruit", ahead: 0.4, others: [{ who: "cast.admiral", side: 0.95, ahead: 0.5 }] },
  ],
};
