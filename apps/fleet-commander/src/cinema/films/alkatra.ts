// Alkatra, the first hunt: a burning world with its dawn just behind it. Their picket crosses the light and stands
// black against it; we are in the dark and they never see us. A beam drinks the Magpie's shield while she puts all she has into running;
// rods go through her plate and out of the other side, and she runs on. Her reactor can only be reached from right astern.
// He is a recruit, behind the Admiral.
import type { Vec } from "../fx.ts";
import type { Actor, Staging, Volley } from "../staging.ts";

/** Seconds of the world: they see us; her shield is gone; her plating is; the rods that end her land. */
const SEEN = 57, BARE = 77.5, OPEN = 105.4, ENDS = 109.6;
const beam = (start: number, end: number, x: number, size = 1): Volley => ({ from: { on: "flagship", where: [0.5, 0.3, 0] }, to: { on: "magpie", where: [x, 0.3, -0.4] }, gun: "phase", side: "navy", start, end, every: 1, size });
/** A pair of rods from the two sides of the foredeck, let go so as to be there at `lands`: five kilometers is four and a half seconds. */
const rods = (lands: number, x: number, z = 0, from = "flagship"): Volley => ({ from: { on: from, where: [0.5, 0.45, z > 0 ? 0.2 : -0.2] }, to: { on: "magpie", where: [x, 0.05, z] }, gun: "ballista", side: "navy", size: 1.1, start: lands - 5.4, end: lands - 4.9, every: 0.42, spread: [5, 4, 3] });

type Way = NonNullable<Actor["path"]>;
/** Across the light at a walk; then away from us as fast as they can. */
const runs = (at: Vec, hard = 1): Way => Array.from({ length: 33 }, (_, i) => { const t = i * 5 - 5, on = Math.max(0, t - SEEN), k = (Math.min(on, 16) ** 2 / 32 + Math.max(0, on - 16)) * hard; return [t, at[0] + k * 22, at[1] + k * 2, at[2] - t * 7 - k * 14] as const; });

export const alkatra: Staging = {
  sky: { deep: "#030407", dust: "#2a1712", glow: "#1c0c08", sun: [0.986, 0.022, 0.164], sunTint: "#e08a50", sunSize: 1.7, fill: 0.12 },
  world: { at: [30000, -9300, 5000], r: 11000, land: "#3a2018", sea: "#140b0a", air: "#ff8a48", seed: 3.4, burning: 1.6, drift: [0, -8.5, 0] },
  grade: { exposure: 1.1, dark: "#3a2a34", light: "#ffe6cc", bleach: 0.22 }, hand: 0.12,
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], vel: [7, 0, 0], drive: 0.35, power: { cores: 2, plan: [{ at: -10, shield: 0.8, drive: 0.4, guns: 0 }, { at: 24, shield: 0.55, drive: 0.3, guns: 1 }, { at: 112, shield: 0.8, drive: 0.4, guns: 0.2 }] } },
    { id: "vigil", kind: "destroyer", at: [-180, -60, 420], vel: [7, 0, 0], drive: 0.35 },
    { id: "calder", kind: "destroyer", at: [240, -80, -430], vel: [7, 0, 0], drive: 0.35 },
    { id: "magpie", kind: "cruiser", at: [0, 0, 0], path: runs([5700, 330, 1290]), heavy: 3, shield: { until: BARE, failing: 22 }, armor: OPEN, spin: [0.01, 0.004, 0.03], dark: ENDS + 0.4, breaks: { at: ENDS, cuts: [-0.45, 0.2], apart: 0.3, lead: 2.6, how: "spine" },
      // One reactor: running, there is little left to hold the shield up with.
      power: { cores: 1, plan: [{ at: -10, shield: 0.2, drive: 0.4, guns: 0.1 }, { at: 37.4, shield: 0.9, drive: 0.1, guns: 0 }, { at: SEEN - 1, shield: 0.32, drive: 0.68, guns: 0 }, { at: BARE, shield: 0, drive: 1, guns: 0 }] } },
    { id: "wren", kind: "cruiser", at: [0, 0, 0], path: runs([5900, 372, 1650], 1.25), heavy: 3, drive: 0.75 },
    { id: "gull", kind: "corvette", at: [0, 0, 0], path: runs([5500, 300, 1010], 1.5), heavy: 3, drive: 0.75 },
  ],
  volleys: [beam(37, 40.6, 0.3), beam(43.4, 48, -0.1), beam(50.2, 54.8, 0.15, 1.1), beam(62, 65.4, -0.4, 1.1), beam(68, 71, 0.1, 1.2), beam(73.4, BARE, -0.2, 1.3),
    // A long way for a missile. They are let go before she runs, and get to her when she has.
    ...(["vigil", "calder"] as const).map((on, i): Volley => ({ from: { on, where: [0.3, 0.7, i ? -0.3 : 0.3] }, to: { on: "magpie", where: [0.1, 0.1, 0] }, gun: "missile", tip: "ion", side: "navy", start: 41 + i * 1.4, end: 45 + i * 1.4, every: 0.85, spread: [60, 14, 12], downed: 0.3 })),
    // Her shield is down, and her plating takes it, all along her. It isn't stopping her.
    ...[84, 87.6, 93.4, 95.6, 98, 100.4].map((t, i) => rods(t, [0.45, -0.1, 0.25, -0.3, 0.5, 0.05][i]!, i % 2 ? 0.3 : -0.3)),
    // And then up her stern, where there is none.
    ...[104, 106.4, 108.6].map((t) => rods(t, -0.95))],
  boards: [{ from: 30.5, to: 45, on: "flagship" }, { from: 59, to: 80, on: "magpie" }],
  bridge: [
    { from: 12, to: 20, tall: 1.5, side: -0.92, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }, { who: "cast.flagcaptain", side: 1.7, ahead: 0.7 }] },
    { from: 28.5, to: 37, tall: [1.3, 1.15], side: [-0.88, -0.8], who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }] },
    { from: 80, to: 94, tall: 1.4, side: -0.9, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }] },
    { from: 134, to: 150, tall: [1.5, 1.2], side: [-0.88, -0.8], who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }] },
  ],
};
