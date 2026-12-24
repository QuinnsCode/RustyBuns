// Alkatra, the first hunt: a burning world with its dawn just behind it. Their picket crosses the light and stands
// black against it; we are in the dark and they never see us. He is a recruit, behind the Admiral.
import type { Staging, Volley } from "../staging.ts";

const salvo = (start: number, to: string, x: number, z = 0): Volley => ({ from: { on: "flagship", where: [0.5, 0.45, z] }, to: { on: to, where: [x, 0, 0] }, gun: "bolt", side: "navy", size: 2.8, start, end: start + 1.3, every: 0.45, spread: [12, 6, 8] });

export const alkatra: Staging = {
  sky: { deep: "#030407", dust: "#2a1712", glow: "#1c0c08", sun: [0.986, 0.022, 0.164], sunTint: "#e08a50", sunSize: 1.7, fill: 0.12 },
  world: { at: [30000, -9300, 5000], r: 11000, land: "#3a2018", sea: "#140b0a", air: "#ff8a48", seed: 3.4, burning: 1.6, drift: [0, -13, 0] },
  grade: { exposure: 1.1, dark: "#3a2a34", light: "#ffe6cc", bleach: 0.22 }, hand: 0.12,
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], vel: [7, 0, 0], drive: 0.35 },
    { id: "vigil", kind: "destroyer", at: [-180, -60, 420], vel: [7, 0, 0], drive: 0.35 },
    { id: "calder", kind: "destroyer", at: [240, -80, -430], vel: [7, 0, 0], drive: 0.35 },
    { id: "magpie", kind: "cruiser", at: [5700, 330, 1290], vel: [0, 0, -7], turn: [Math.PI / 2, 0, 0], drive: 0.4, shield: { until: 45, failing: 7 }, dark: 47.6, breaks: { at: 47.2, cuts: [-0.2, 0.32], apart: 0.3, lead: 1.6, how: "spine" } },
    { id: "wren", kind: "cruiser", at: [5900, 372, 1650], vel: [0, 0, -7], turn: [Math.PI / 2, 0, 0], drive: 0.4 },
    { id: "gull", kind: "corvette", at: [5500, 300, 1010], vel: [0, 0, -7], turn: [Math.PI / 2, 0, 0], drive: 0.4, leaves: 58 },
  ],
  volleys: [salvo(28.6, "magpie", 0.3, -0.12), salvo(31, "magpie", -0.2, 0.12), salvo(33.4, "magpie", 0.1, -0.12), salvo(36.2, "magpie", 0, 0.12)],
  bridge: [
    { from: 12, to: 28, tall: 1.5, side: -0.92, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }, { who: "cast.flagcaptain", side: 1.7, ahead: 0.7 }] },
    { from: 49, to: 62, tall: [1.5, 1.25], side: -0.85, who: "cast.recruit", others: [{ who: "cast.admiral", side: 0.95, ahead: 1.1 }] },
  ],
};
