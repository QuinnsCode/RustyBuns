// Alkatra, the first hunt: a burning world with its dawn just behind it. Their picket crosses the light and stands
// black against it; we are in the dark and they never see us. The Magpie's shield holds, then her plating does, and she
// runs: her reactor can only be reached from right astern. He is a recruit, behind the Admiral.
import type { Vec } from "../fx.ts";
import type { Actor, Staging, Volley } from "../staging.ts";

const salvo = (start: number, to: string, x: number, z = 0): Volley => ({ from: { on: "flagship", where: [0.5, 0.45, z] }, to: { on: to, where: [x, 0, 0] }, gun: "bolt", side: "navy", size: 2.8, start, end: start + 1.3, every: 0.45, spread: [12, 6, 8] });

type Way = NonNullable<Actor["path"]>;
/** Across the light at a walk; then, from second 46, away from us as fast as they can. */
const runs = (at: Vec): Way => Array.from({ length: 27 }, (_, i) => { const t = i * 5 - 5, on = Math.max(0, t - 46), k = Math.min(on, 16) ** 2 / 32 + Math.max(0, on - 16); return [t, at[0] + k * 13, at[1] + k * 1.2, at[2] - t * 7 - k * 9] as const; });
/** Up her stern, where there is no plate to stop it. */
const astern = salvo(75.6, "magpie", -0.95);

export const alkatra: Staging = {
  sky: { deep: "#030407", dust: "#2a1712", glow: "#1c0c08", sun: [0.986, 0.022, 0.164], sunTint: "#e08a50", sunSize: 1.7, fill: 0.12 },
  world: { at: [30000, -9300, 5000], r: 11000, land: "#3a2018", sea: "#140b0a", air: "#ff8a48", seed: 3.4, burning: 1.6, drift: [0, -8.5, 0] },
  grade: { exposure: 1.1, dark: "#3a2a34", light: "#ffe6cc", bleach: 0.22 }, hand: 0.12,
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], vel: [7, 0, 0], drive: 0.35 },
    { id: "vigil", kind: "destroyer", at: [-180, -60, 420], vel: [7, 0, 0], drive: 0.35 },
    { id: "calder", kind: "destroyer", at: [240, -80, -430], vel: [7, 0, 0], drive: 0.35 },
    { id: "magpie", kind: "cruiser", at: [0, 0, 0], path: runs([5700, 330, 1290]), heavy: 3, drive: 0.75, shield: { until: 57, failing: 14 }, armor: 84, spin: [0.01, 0.004, 0.03], dark: 88.4, breaks: { at: 88, cuts: [-0.45, 0.2], apart: 0.3, lead: 2.6, how: "spine" } },
    { id: "wren", kind: "cruiser", at: [0, 0, 0], path: runs([5900, 372, 1650]), heavy: 3, drive: 0.75 },
    { id: "gull", kind: "corvette", at: [0, 0, 0], path: runs([5500, 300, 1010]), heavy: 3, drive: 0.75 },
  ],
  volleys: [salvo(28.6, "magpie", 0.3, -0.12), salvo(31, "magpie", -0.2, 0.12), salvo(33.4, "magpie", 0.1, -0.12), salvo(36.2, "magpie", 0, 0.12), salvo(39.4, "magpie", 0.35, 0), salvo(42.4, "magpie", -0.1, 0.1), salvo(45, "magpie", 0.2, -0.1),
    // Her shield is down, and her plating takes it, all along her.
    ...[48.4, 50.6, 53, 55.2, 57.4, 59.8, 62.2, 64.6, 67, 69.2, 71.4].map((t, i) => salvo(t, "magpie", [0.4, -0.1, 0.2, -0.35, 0.05][i % 5]!, i % 2 ? 0.3 : -0.3)), astern, { ...astern, start: 77, end: 78.3 }],
  bridge: [
    { from: 12, to: 28, tall: 1.5, side: -0.92, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }, { who: "cast.flagcaptain", side: 1.7, ahead: 0.7 }] },
    { from: 61, to: 74, tall: 1.4, side: -0.9, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }] },
    { from: 93, to: 106, tall: [1.5, 1.25], side: -0.85, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }] },
  ],
};
