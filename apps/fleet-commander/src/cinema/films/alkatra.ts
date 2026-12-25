// Alkatra, the first hunt: a burning world with its dawn just behind it. We come up on their picket the slow way: drives out,
// lamps down, coasting from the shadow of one rock to the next through the haze that hides us, while a searchlight goes by over the
// deck and the guns come round without a sound. Their picket crosses the light and stands black against it. A beam drinks the Magpie's shield while she puts all she has into running;
// rods go through her plate and out of the other side, and she runs on. Her reactor can only be reached from right astern.
// He is a recruit, behind the Admiral.
import type { Vec } from "../fx.ts";
import { belt, smooth, type Actor, type Lane, type Rock, type Staging, type Volley } from "../staging.ts";

/** How long the stalk is. Every second after it is counted from its end. */
const H = 34;
/** Seconds of the world: they see us; her shield is gone; her plating is; the rods that end her land. */
const SEEN = 90, BARE = 112, OPEN = 134, ENDS = 143;
const beam = (start: number, end: number, x: number, size = 1, stray = 0): Volley => ({ stray, from: { on: "flagship", where: [0.5, 0.3, 0] }, to: { on: "magpie", where: [x, 0.3, -0.4] }, gun: "phase", side: "navy", start, end, every: 1, size });
/** A pair of rods from the two sides of the foredeck, let go so as to be there at `lands`: a second and a half away, and in the same picture. */
const rods = (lands: number, x: number, z = 0, from = "flagship"): Volley => ({ from: { on: from, where: [0.5, 0.45, z > 0 ? 0.2 : -0.2] }, to: { on: "magpie", where: [x, 0.05, z] }, gun: "ballista", side: "navy", size: 2.6, fast: 2700, start: lands - 1.5, end: lands - 1, every: 0.42, spread: [5, 4, 3] });

type Way = NonNullable<Actor["path"]>;
/** Ours: coasting in fast and dark, then a long soft breath of the bow thrusters, and a walk. `off`: her place
 *  in the fight, and `from`: where she is on the way in, in line astern, so that three ships make one thin shape. */
const stalks = (off: Vec, from: Vec = off): Way => Array.from({ length: 80 }, (_, i) => { const t = i * 2.5 - 5, slow = Math.max(0, H + 12 - t), k = Math.min(slow, 14) ** 2 / 28 + Math.max(0, slow - 14), out = smooth((t - 24) / 34), at = (n: 0 | 1 | 2) => from[n] + (off[n] - from[n]) * out; return [t, at(0) + 7 * (t - H) - 9 * k, at(1), at(2)] as const; });
/** They come in leaning over, narrow side on to the picket, and let themselves down level so slowly that it is the way they carry you see and not the roll: about a degree a second, over by the time we are on the bridge. */
const EDGE = { from: -60, to: -12, over: 38, tilt: 0.5 };
/** Quiet: her drives banked right down, a low burn deep in the bells, and everything else she makes held back for later. */
const COLD = { at: -10, shield: 0.2, drive: 0.16, guns: 1.58 };
/** Cover: a big one between us and them, and what has come off it. */
const ROCKS: Rock[] = [{ at: [700, -20, 372], r: 172, seed: 14 }, { at: [-330, -190, 330], r: 120, seed: 21 }, { at: [250, -260, -120], r: 96, seed: 33 }, { at: [1080, 190, -300], r: 74, seed: 8 }];

/** Where the first shot is taken from: nearly still, while she goes by. */
const LENS: Vec[] = [0, 6, 12, 18, 24].map((t) => { const k = t / 24, x = 7 * (t - H) - 9 * (H + 12 - t - 7); return [x - 330 - 210 * k, 74 + 56 * k, -250 - 60 * k]; });
/** Across the light at a walk; then away from us as fast as they can. */
const runs = (at: Vec, hard = 1): Way => Array.from({ length: 80 }, (_, i) => { const t = i * 2.5 - 5, on = Math.max(0, t - SEEN), k = (Math.min(on, 16) ** 2 / 32 + Math.max(0, on - 16)) * hard; return [t, at[0] + k * 22, at[1] + k * 2, at[2] - (t - H) * 7 - k * 14] as const; });

/** The belt they are hunting through. It is kept off every ship's way, off the lines the guns fire down, and off our lens in the first shot. */
const way = (p: Way): Vec[] => p.filter((_, i) => i % 4 === 0).map(([, x, y, z]) => [x, y, z]);
const OURS = stalks([0, 0, 0]), THEIRS = runs([2700, 90, 420]), after = (p: Way, t: number): Vec => { const [, x, y, z] = p.findLast((s) => s[0] <= t) ?? p[0]!; return [x, y, z]; };
ROCKS.push(...belt({ from: [-1500, -560, -1250], to: [3900, 460, 1350], seed: 5, lanes: [
  { along: way(OURS), r: 128 }, { along: way(stalks([-180, -60, 560], [-560, -18, 24])), r: 62 }, { along: way(stalks([240, -80, -430], [-860, -30, -20])), r: 62 },
  { along: way(THEIRS), r: 70 }, { along: way(runs([2860, 150, 640], 1.25)), r: 70 }, { along: way(runs([2600, 60, 170], 1.5)), r: 45 },
  ...Array.from({ length: 12 }, (_, i): Lane => ({ along: [after(OURS, 72 + i * 7), after(THEIRS, 72 + i * 7)], r: 34 })),
  { along: LENS, r: 9 },
] }));

export const alkatra: Staging = {
  sky: { deep: "#030407", dust: "#2a1712", glow: "#1c0c08", sun: [0.986, 0.022, 0.164], sunTint: "#e08a50", sunSize: 1.7, fill: 0.12 },
  world: { at: [48000, -14900 + 13.6 * H, 8000], r: 17600, land: "#3a2018", sea: "#140b0a", air: "#ff8a48", seed: 3.4, burning: 1.6, drift: [0, -13.6, 0] },
  grade: { exposure: 1.1, dark: "#3a2a34", light: "#ffe6cc", bleach: 0.22 }, hand: 0.12, rocks: ROCKS,
  // The haze we are hidden in: what the burning world has thrown up, still charged.
  dust: { y: -20, thick: 420, tint: "#8a6a50" },
  hazards: { storms: [{ at: [-260, -130, -40], spread: [900, 150, 760], count: 120, size: 250, tint: "#4a2114", bolt: "#ff9a60", seed: 9, calm: 6 }] },
  // The Gull's lamp: over the rock, across our bow, and away.
  lights: [{ on: "gull", wide: 84, tint: "#ffd2a0", path: [[32, 1700, 200, 620], [38, 1100, 130, 420], [44, 420, 118, 200], [47.5, 140, 116, 20], [51, 20, 130, -260], [58, 500, 300, -900]] }],
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: stalks([0, 0, 0]), heavy: 1, edge: EDGE, ready: 52, power: { cores: 2, plan: [COLD, { at: 70, shield: 0.55, drive: 0.3, guns: 0.7 }, { at: 146, shield: 0.8, drive: 0.4, guns: 0.2 }] } },
    { id: "vigil", kind: "destroyer", at: [0, 0, 0], path: stalks([-180, -60, 560], [-560, -18, 24]), steers: stalks([0, 0, 0]), heavy: 1, edge: { ...EDGE, to: -9 }, ready: H + 26.4, power: { cores: 2, plan: [COLD, { at: 70, shield: 0.5, drive: 0.35, guns: 0.6 }] } },
    { id: "calder", kind: "destroyer", at: [0, 0, 0], path: stalks([240, -80, -430], [-860, -30, -20]), steers: stalks([0, 0, 0]), heavy: 1, edge: { ...EDGE, to: -7 }, ready: H + 4, power: { cores: 2, plan: [COLD, { at: 70, shield: 0.5, drive: 0.35, guns: 0.6 }] } },
    { id: "magpie", kind: "cruiser", at: [0, 0, 0], path: runs([2700, 90, 420]), heavy: 3, shield: { until: BARE, failing: 22 }, armor: OPEN, spin: [0.01, 0.004, 0.03], dark: ENDS + 0.4, breaks: { at: ENDS, cuts: [-0.45, 0.2], apart: 0.3, lead: 2.6, how: "spine" },
      // One reactor: running, there is little left to hold the shield up with.
      power: { cores: 1, plan: [{ at: -10, shield: 0.2, drive: 0.4, guns: 0.1 }, { at: 77, shield: 0.9, drive: 0.1, guns: 0 }, { at: SEEN - 1, shield: 0.32, drive: 0.68, guns: 0 }, { at: BARE, shield: 0, drive: 1, guns: 0 }] } },
    { id: "wren", kind: "cruiser", at: [0, 0, 0], path: runs([2860, 150, 640], 1.25), heavy: 3, drive: 0.75 },
    { id: "gull", kind: "corvette", at: [0, 0, 0], path: runs([2600, 60, 170], 1.5), heavy: 3, drive: 0.75 },
  ],
  volleys: [beam(77, 85.6, 0.3, 1, 90), beam(86.6, 97, 0.1, 1.1), beam(99, 103, -0.4, 1.1), beam(105, BARE, 0.1, 1.2),
    // A long way for a missile. They are let go before she runs, and get to her when she has.
    ...(["vigil", "calder"] as const).map((on, i): Volley => ({ from: { on, where: [0.3, 0.7, i ? -0.3 : 0.3] }, to: { on: "magpie", where: [0.1, 0.1, 0] }, gun: "missile", tip: "ion", side: "navy", start: 86 + i * 1.4, end: 90 + i * 1.4, every: 0.85, spread: [60, 14, 12], downed: 0.3 })),
    // Her shield is down, and her plating takes it, all along her. It isn't stopping her.
    ...[114, 116.5, 120, 123, 126, 129].map((t, i) => rods(t, [0.45, -0.1, 0.25, -0.3, 0.5, 0.05][i]!, i % 2 ? 0.3 : -0.3)),
    // And then up her stern, where there is none.
    ...[134.6, 138, 141.6].map((t) => rods(t, -0.95))],
  // He stands behind and to the left of the Admiral, and we stand behind him.
  bridge: ([[24, 34], [52, 70], [96, 104], [114, 130], [149, 168]] as const).map(([from, to]) => ({ from, to, tall: 1.35, side: -0.82, who: "cast.recruit", ahead: 0.3, others: [{ who: "cast.admiral", side: 0.62, ahead: 0.9 }, { who: "cast.flagcaptain", side: 1.5, ahead: 0.5 }] })),
};
