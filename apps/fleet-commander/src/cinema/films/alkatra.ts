// Alkatra, the first hunt: a burning world with its dawn just behind it. We come up on their picket the slow way: drives banked
// low, coasting down the belt through the haze that hides us, while a searchlight goes by over the deck and the guns come round
// without a sound. Three of them cross the light, a long way off. The lead cruiser never knows who hit her. The second is
// running when her shield goes, and is left without drives. The corvette gets clear. Then the cripple is finished, by a rod up her stern.
// He is a recruit, behind the Admiral.
import type { Vec } from "../fx.ts";
import { belt, smooth, type Actor, type Lane, type Rock, type Staging, type Volley } from "../staging.ts";

/** How long the stalk is. Every second after it is counted from its end. */
const H = 34;
/** Seconds of the world. The lead cruiser: the first shot, her shield gone, her plating beaten in, her end. */
const FIRST = 76, BARED = 86, THIN = 95, GONE = 99;
/** The second: she runs, her shield goes, her drives die, and the rods that end her land. */
const RUNS = 82, BARE = 122, ADRIFT = 130, OPEN = 154, ENDS = 160;
const beam = (on: string, start: number, end: number, x: number, size = 1): Volley => ({ from: { on: "flagship", where: [0.36, 0.3, 0.27] }, to: { on, where: [x, 0.3, -0.4] }, gun: "phase", side: "navy", start, end, every: 1, size });
/** Two rods from one of the foredeck's rail guns, let go a second and a half before they are due. */
const rods = (on: string, lands: number, x: number, z = 0): Volley => ({ from: { on: "flagship", where: [0.55, 0.45, 0.2] }, to: { on, where: [x, 0.05, z] }, gun: "ballista", side: "navy", size: 2.2, fast: Math.hypot(...away(on, lands)) / 1.5, start: lands - 1.5, end: lands - 1, every: 0.42, spread: [5, 4, 3] });

type Way = NonNullable<Actor["path"]>;
/** Ours: coasting in fast and dark, then a long soft breath of the bow thrusters, and a walk. `off`: her place
 *  in the fight, and `from`: where she is on the way in, in line astern, so that three ships make one thin shape. */
const stalks = (off: Vec, from: Vec = off): Way => Array.from({ length: 80 }, (_, i) => { const t = i * 2.5 - 5, slow = Math.max(0, H + 12 - t), k = Math.min(slow, 14) ** 2 / 28 + Math.max(0, slow - 14), out = smooth((t - 24) / 34), at = (n: 0 | 1 | 2) => from[n] + (off[n] - from[n]) * out; return [t, at(0) + 7 * (t - H) - 9 * k, at(1), at(2)] as const; });
/** They come in leaning over, narrow side on to the picket, and then the flagship lets herself down level: fourteen seconds of it, started and stopped so softly that you only see it is over. */
const EDGE = { from: -60, to: 6, over: 14, tilt: 0.45 };
/** Quiet: her drives banked right down, a low burn deep in the bells, and everything else she makes held back for later. */
const COLD = { at: -10, shield: 0.2, drive: 0.16, guns: 1.58 };
/** Cover: a big one between us and them, and what has come off it. */
const ROCKS: Rock[] = [{ at: [700, -20, 372], r: 172, seed: 14 }, { at: [-330, -190, 330], r: 120, seed: 21 }, { at: [250, -260, -120], r: 96, seed: 33 }, { at: [1080, 190, -300], r: 74, seed: 8 }];

/** Where the first shot is taken from: nearly still, while she goes by. */
const LENS: Vec[] = [0, 6, 12, 18, 24].map((t) => { const k = t / 24, x = 7 * (t - H) - 9 * (H + 12 - t - 7); return [x - 330 - 210 * k, 74 + 56 * k, -250 - 60 * k]; });
/** Across the light at a walk; then away from us as fast as they can, once they know. */
const runs = (at: Vec, from = RUNS, hard = 1): Way => Array.from({ length: 84 }, (_, i) => { const t = i * 2.5 - 5, on = Math.max(0, t - from), k = (Math.min(on, 16) ** 2 / 32 + Math.max(0, on - 16)) * hard; return [t, at[0] + k * 22, at[1] + k * 2, at[2] - (t - H) * 7 - k * 14] as const; });
const OURS = stalks([0, 0, 0]), LEAD = runs([6200, 560, 420], 1e3), SECOND = runs([6350, 520, 760]), SCOUT = runs([6100, 480, 1090], RUNS + 2, 2.2);
const after = (p: Way, t: number): Vec => { const [, x, y, z] = p.findLast((s) => s[0] <= t) ?? p[0]!; return [x, y, z]; };
/** From the flagship to one of them, then. */
const away = (on: string, t: number): Vec => { const p = after(on === "wren" ? LEAD : SECOND, t), q = after(OURS, t); return [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; };

/** The belt they are hunting through. It is kept off every ship's way, off the lines the guns fire down, and off our lens in the first shot. */
const way = (p: Way): Vec[] => p.filter((_, i) => i % 4 === 0).map(([, x, y, z]) => [x, y, z]);
const NEAR = [
  { along: way(OURS), r: 128 }, { along: way(stalks([-180, -60, 560], [-560, -18, 24])), r: 62 }, { along: way(stalks([240, -80, -430], [-860, -30, -20])), r: 62 },
  { along: way(LEAD), r: 90 }, { along: way(SECOND), r: 90 }, { along: way(SCOUT), r: 60 }, { along: LENS, r: 9 },
  // Down the line of fire.
  ...Array.from({ length: 7 }, (_, i): Lane => ({ along: [after(OURS, 74 + i * 4), after(LEAD, 74 + i * 4)], r: 34 })), ...Array.from({ length: 10 }, (_, i): Lane => ({ along: [after(OURS, 104 + i * 7), after(SECOND, 104 + i * 7)], r: 34 })),
  // And what we look at from the bridge, and the sky behind it.
  ...([[26, LEAD], [32, SECOND], [26, SCOUT], [60, LEAD], [60, SECOND], [66, SCOUT], [108, SECOND], [140, SECOND], [170, SCOUT], [182, SCOUT]] as const).map(([t, who]): Lane => { const a = after(OURS, t), b = after(who, t); return { along: [a, [2 * b[0] - a[0], 2 * b[1] - a[1], 2 * b[2] - a[2]]], r: 110 }; }),
];
ROCKS.push(...belt({ from: [-1500, -560, -1250], to: [2700, 460, 1350], seed: 5, lanes: NEAR }), ...belt({ from: [5200, -500, -1500], to: [8600, 1100, 1500], seed: 9, many: 0.6, lanes: NEAR }));

export const alkatra: Staging = {
  sky: { deep: "#030407", dust: "#2a1712", glow: "#1c0c08", sun: [0.986, 0.022, 0.164], sunTint: "#e08a50", sunSize: 1.7, fill: 0.12 },
  world: { at: [48000, -14900 + 13.6 * H, 8000], r: 17600, land: "#3a2018", sea: "#140b0a", air: "#ff8a48", seed: 3.4, burning: 1.6, drift: [0, -13.6, 0] },
  grade: { exposure: 1.1, dark: "#3a2a34", light: "#ffe6cc", bleach: 0.22 }, hand: 0.12, rocks: ROCKS,
  // The haze we are hidden in: what the burning world has thrown up, still charged.
  dust: { y: -20, thick: 420, tint: "#8a6a50" },
  hazards: { storms: [{ at: [-260, -130, -40], spread: [900, 150, 760], count: 120, size: 250, tint: "#4a2114", bolt: "#ff9a60", seed: 3, calm: 18 }] },
  // The Gull's lamp: over the rock, across our bow, and away. Lit once she is past the Wren: behind her, it looks like a laser going through her.
  lights: [{ on: "gull", wide: 84, tint: "#ffd2a0", path: [[42.6, 580, 121, 250], [44, 420, 118, 200], [47.5, 140, 116, 20], [51, 20, 130, -260], [58, 500, 300, -900]] }],
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: stalks([0, 0, 0]), heavy: 1, edge: EDGE, ready: 52, power: { cores: 2, plan: [COLD, { at: 70, shield: 0.55, drive: 0.3, guns: 0.7 }, { at: 146, shield: 0.8, drive: 0.4, guns: 0.2 }] } },
    { id: "vigil", kind: "destroyer", at: [0, 0, 0], path: stalks([-180, -60, 560], [-560, -18, 24]), steers: stalks([0, 0, 0]), heavy: 1, edge: { ...EDGE, to: 9 }, ready: H + 26.4, power: { cores: 2, plan: [COLD, { at: 70, shield: 0.5, drive: 0.35, guns: 0.6 }] } },
    { id: "calder", kind: "destroyer", at: [0, 0, 0], path: stalks([240, -80, -430], [-860, -30, -20]), steers: stalks([0, 0, 0]), heavy: 1, edge: { ...EDGE, to: 11 }, ready: H + 4, power: { cores: 2, plan: [COLD, { at: 70, shield: 0.5, drive: 0.35, guns: 0.6 }] } },
    { id: "wren", kind: "cruiser", at: [0, 0, 0], path: LEAD, heavy: 3, shield: { until: BARED, failing: 7 }, armor: THIN, spin: [0.01, 0.004, 0.03], dark: GONE + 0.4, breaks: { at: GONE, cuts: [-0.2, 0.3], apart: 0.4, lead: 2.2, how: "magazine" }, drive: 0.4 },
    { id: "magpie", kind: "cruiser", at: [0, 0, 0], path: SECOND, heavy: 3, shield: { until: BARE, failing: 14 }, armor: OPEN, spin: [0.012, 0.004, 0.02], trips: ADRIFT, dark: ENDS + 0.4, breaks: { at: ENDS, cuts: [-0.45, 0.2], apart: 0.3, lead: 2.6, how: "spine" },
      // One reactor: running, there is little left to hold the shield up with.
      power: { cores: 1, plan: [{ at: -10, shield: 0.2, drive: 0.4, guns: 0.1 }, { at: RUNS, shield: 0.32, drive: 0.68, guns: 0 }, { at: BARE, shield: 0, drive: 1, guns: 0 }] } },
    { id: "gull", kind: "corvette", at: [0, 0, 0], path: SCOUT, heavy: 3, drive: 0.75 },
  ],
  volleys: [
    // The ambush: everything on the leader, before she has turned a gun.
    beam("wren", FIRST, 81, 0.3, 1.1), beam("wren", 82, BARED + 0.8, 0.1, 1.2), ...[88, 90.4, 93.8, 95.6, 97.4].map((t, i) => rods("wren", t, [0.4, -0.2, 0.2, -0.4, 0.05][i]!, i % 2 ? 0.3 : -0.3)),
    // The second is running by now. The beam wears her shield down, and the ion heads find her as it goes.
    ...(["vigil", "calder"] as const).map((on, i): Volley => ({ from: { on, where: [0.3, 0.7, i ? -0.3 : 0.3] }, to: { on: "magpie", where: [-0.4, 0.1, 0] }, gun: "missile", tip: "ion", side: "navy", start: 109 + i * 1.4, end: 112 + i * 1.4, every: 0.85, spread: [60, 14, 12], downed: 0.3 })),
    beam("magpie", 112.5, 117, -0.2, 1.1), beam("magpie", 118, BARE + 0.8, -0.4, 1.2),
    // Into her drives: they go out, and she is left with the way she had.
    ...[124.4, 126.4, 128.2, 129.8].map((t, i) => rods("magpie", t, [-0.6, -0.8, -0.7, -0.92][i]!, i % 2 ? 0.25 : -0.25)),
    // And, when it has been thought about, up her stern.
    ...[155.4, 157.4, 159.4].map((t) => rods("magpie", t, -0.95))],
  // He stands behind and to the left of the Admiral, and we stand behind him.
  bridge: ([[24, 34], [52, 70], [104, 112], [133, 149], [168, 190]] as const).map(([from, to]) => ({ from, to, tall: 1.35, side: -0.82, who: "cast.recruit", ahead: 0.3, others: [{ who: "cast.admiral", side: 0.62, ahead: 0.9 }, { who: "cast.flagcaptain", side: 1.5, ahead: 0.5 }] })),
};
