// Alkatra, the first hunt: a burning world with its dawn just behind it. We come up on their picket the slow way: drives out,
// lamps down, coasting from the shadow of one rock to the next through the haze that hides us, while a searchlight goes by over the
// deck and the guns come round without a sound. Their picket crosses the light and stands black against it. A beam drinks the Magpie's shield while she puts all she has into running;
// rods go through her plate and out of the other side, and she runs on. Her reactor can only be reached from right astern.
// He is a recruit, behind the Admiral.
import type { Vec } from "../fx.ts";
import { chance, smooth, type Actor, type Rock, type Staging, type Volley } from "../staging.ts";

/** How long the stalk is. Every second after it is counted from its end. */
const H = 32;
/** Seconds of the world: they see us; her shield is gone; her plating is; the rods that end her land. */
const SEEN = H + 57, BARE = H + 77.5, OPEN = H + 105.4, ENDS = H + 109.6;
const beam = (start: number, end: number, x: number, size = 1, stray = 0): Volley => ({ stray, from: { on: "flagship", where: [0.5, 0.3, 0] }, to: { on: "magpie", where: [x, 0.3, -0.4] }, gun: "phase", side: "navy", start: H + start, end: H + end, every: 1, size });
/** A pair of rods from the two sides of the foredeck, let go so as to be there at `lands`: it is a hundred and thirty kilometers, six seconds even for these. */
const rods = (lands: number, x: number, z = 0, from = "flagship"): Volley => ({ from: { on: from, where: [0.5, 0.45, z > 0 ? 0.2 : -0.2] }, to: { on: "magpie", where: [x, 0.05, z] }, gun: "ballista", side: "navy", size: 1.1, fast: 2700, start: H + lands - 6.7, end: H + lands - 6.2, every: 0.42, spread: [5, 4, 3] });

type Way = NonNullable<Actor["path"]>;
/** Ours: coasting in fast and dark, then a long soft breath of the bow thrusters, and a walk. `off`: her place
 *  in the fight, and `from`: where she is on the way in, in line astern, so that three ships make one thin shape. */
const stalks = (off: Vec, from: Vec = off): Way => Array.from({ length: 80 }, (_, i) => { const t = i * 2.5 - 5, slow = Math.max(0, H + 12 - t), k = Math.min(slow, 14) ** 2 / 28 + Math.max(0, slow - 14), out = smooth((t - 24) / 34), at = (n: 0 | 1 | 2) => from[n] + (off[n] - from[n]) * out; return [t, at(0) + 7 * (t - H) - 9 * k, at(1), at(2)] as const; });
/** Up on edge as they go in: bow on and rolled like a blade, there is next to nothing of them to see. Level again before the guns come round. */
const EDGE = { from: 1, to: 22 };
/** Dark: everything she makes is being held back for later. */
const COLD = { at: -10, shield: 0.2, drive: 0.02, guns: 1.72 };
/** Cover: a big one between us and them, and what has come off it. */
const ROCKS: Rock[] = [{ at: [700, -20, 372], r: 172, seed: 14 }, { at: [-330, -190, 330], r: 120, seed: 21 }, { at: [250, -260, -120], r: 96, seed: 33 }, { at: [1080, 190, -300], r: 74, seed: 8 }];
for (let i = 0; i < 420; i++) { const at: Vec = [chance(i, 1) * 2600 - 1100, (chance(i, 2) - 0.5) * 520 - 40, (chance(i, 3) - 0.5) * 1500], r = 0.8 + chance(i, 4) ** 5 * 17; if (Math.abs(at[2]) < 130 + r && at[1] > -90 - r) continue; if (Math.abs(at[2] - 560) < 80 + r && Math.abs(at[1] + 60) < 60 + r) continue; if (Math.abs(at[2] + 430) < 80 + r && Math.abs(at[1] + 80) < 60 + r) continue; ROCKS.push({ at, r, seed: 90 + i }); }

/** Across the light at a walk; then away from us as fast as they can. */
const runs = (at: Vec, hard = 1): Way => Array.from({ length: 80 }, (_, i) => { const t = i * 2.5 - 5, on = Math.max(0, t - SEEN), k = (Math.min(on, 16) ** 2 / 32 + Math.max(0, on - 16)) * hard; return [t, at[0] + k * 22, at[1] + k * 2, at[2] - (t - H) * 7 - k * 14] as const; });

export const alkatra: Staging = {
  sky: { deep: "#030407", dust: "#2a1712", glow: "#1c0c08", sun: [0.986, 0.022, 0.164], sunTint: "#e08a50", sunSize: 1.7, fill: 0.12 },
  world: { at: [48000, -14900 + 13.6 * H, 8000], r: 17600, land: "#3a2018", sea: "#140b0a", air: "#ff8a48", seed: 3.4, burning: 1.6, drift: [0, -13.6, 0] },
  grade: { exposure: 1.1, dark: "#3a2a34", light: "#ffe6cc", bleach: 0.22 }, hand: 0.12, rocks: ROCKS,
  // The haze we are hidden in: what the burning world has thrown up, still charged.
  hazards: { storms: [{ at: [-260, -130, -40], spread: [900, 150, 760], count: 120, size: 250, tint: "#4a2114", bolt: "#ff9a60", seed: 9, calm: 6 }] },
  // The Gull's lamp: over the rock, across our bow, and away.
  lights: [{ on: "gull", wide: 84, tint: "#ffd2a0", path: [[11, 1500, 260, 900], [16, 900, 150, 520], [21.5, 640, 128, 300], [25, 330, 118, 60], [29, 260, 150, -260], [34, 700, 330, -900]] }],
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: stalks([0, 0, 0]), heavy: 1, edge: EDGE, ready: H + 1, power: { cores: 2, plan: [COLD, { at: H + 35, shield: 0.55, drive: 0.3, guns: 0.7 }, { at: H + 112, shield: 0.8, drive: 0.4, guns: 0.2 }] } },
    { id: "vigil", kind: "destroyer", at: [0, 0, 0], path: stalks([-180, -60, 560], [-560, -18, 24]), steers: stalks([0, 0, 0]), heavy: 1, edge: EDGE, ready: H + 26.4, power: { cores: 2, plan: [COLD, { at: H + 36, shield: 0.5, drive: 0.35, guns: 0.6 }] } },
    { id: "calder", kind: "destroyer", at: [0, 0, 0], path: stalks([240, -80, -430], [-860, -30, -20]), steers: stalks([0, 0, 0]), heavy: 1, edge: EDGE, ready: H + 4, power: { cores: 2, plan: [COLD, { at: H + 36.4, shield: 0.5, drive: 0.35, guns: 0.6 }] } },
    { id: "magpie", kind: "cruiser", at: [0, 0, 0], path: runs([16000, 930, 2800]), heavy: 3, shield: { until: BARE, failing: 22 }, armor: OPEN, spin: [0.01, 0.004, 0.03], dark: ENDS + 0.4, breaks: { at: ENDS, cuts: [-0.45, 0.2], apart: 0.3, lead: 2.6, how: "spine" },
      // One reactor: running, there is little left to hold the shield up with.
      power: { cores: 1, plan: [{ at: -10, shield: 0.2, drive: 0.4, guns: 0.1 }, { at: H + 37.4, shield: 0.9, drive: 0.1, guns: 0 }, { at: SEEN - 1, shield: 0.32, drive: 0.68, guns: 0 }, { at: BARE, shield: 0, drive: 1, guns: 0 }] } },
    { id: "wren", kind: "cruiser", at: [0, 0, 0], path: runs([16240, 980, 3180], 1.25), heavy: 3, drive: 0.75 },
    { id: "gull", kind: "corvette", at: [0, 0, 0], path: runs([15760, 890, 2480], 1.5), heavy: 3, drive: 0.75 },
  ],
  volleys: [beam(37, 43.4, 0.3, 1, 520), beam(45.4, 49, -0.1), beam(51, 55, 0.15, 1.1), beam(62, 65.4, -0.4, 1.1, 300), beam(68, 71, 0.1, 1.2), beam(73.4, BARE - H, -0.2, 1.3),
    // A long way for a missile. They are let go before she runs, and get to her when she has.
    ...(["vigil", "calder"] as const).map((on, i): Volley => ({ from: { on, where: [0.3, 0.7, i ? -0.3 : 0.3] }, to: { on: "magpie", where: [0.1, 0.1, 0] }, gun: "missile", tip: "ion", side: "navy", start: H + 41 + i * 1.4, end: H + 45 + i * 1.4, every: 0.85, spread: [60, 14, 12], downed: 0.3 })),
    // Her shield is down, and her plating takes it, all along her. It isn't stopping her.
    ...[84, 87.6, 93.4, 95.6, 98, 100.4].map((t, i) => rods(t, [0.45, -0.1, 0.25, -0.3, 0.5, 0.05][i]!, i % 2 ? 0.3 : -0.3)),
    // And then up her stern, where there is none.
    ...[104, 106.4, 108.6].map((t) => rods(t, -0.95))],
  bridge: [
    { from: H + 12, to: H + 37, tall: [1.5, 1.2], side: [-0.92, -0.82], who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }, { who: "cast.flagcaptain", side: 1.7, ahead: 0.7 }] },
    { from: H + 46, to: H + 58, tall: 1.4, side: -0.9, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }, { who: "cast.flagcaptain", side: 1.7, ahead: 0.7 }] },
    { from: H + 80, to: H + 94, tall: 1.4, side: -0.9, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }] },
    { from: H + 126, to: H + 150, tall: [1.5, 1.2], side: [-0.88, -0.8], who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }] },
  ],
};
