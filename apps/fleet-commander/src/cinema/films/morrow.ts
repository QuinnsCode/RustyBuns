// "The Last Breath", chapter one: the Morrow, a liner, eleven years ago. A clear morning over a kind world, and a
// destroyer keeping it company. Then the bomb in her hold.
import type { Staging } from "../staging.ts";
import { PI } from "./core.ts";

export const morrow: Staging = {
  sky: { deep: "#04070f", dust: "#1a2436", glow: "#0c1626", sun: [-0.45, 0.42, 0.7], sunTint: "#ffe9cc", sunSize: 1, fill: 0.4 },
  world: { at: [500, -2350, -2300], r: 2300, land: "#5b6b3c", sea: "#123a5c", air: "#6fb4ff", seed: 4.2 },
  grade: { exposure: 1.05, dark: "#3a4a5a", light: "#ffe6c0", bleach: 0.02, grain: 0.07 },
  hand: 0.35,
  actors: [
    { id: "morrow", kind: "tender", at: [0, 0, 0], vel: [4, 0, 0], drive: 0.5, dark: 16.4, breaks: { at: 16.4, cuts: [-0.3, 0.2], apart: 1.1, lead: 0.05 } },
    { id: "escort", kind: "destroyer", at: [-60, 46, -300], vel: [4, 0, 0], drive: 0.45 },
  ],
  flights: [{ id: "patrol", side: "navy", role: "interceptor", count: 3, spread: [16, 4, 14], path: [[0, -260, 30, -150], [10, 60, 26, -120], [20, 420, 40, -160]] }],
  blasts: [{ at: 16.4, where: { on: "morrow" }, size: 20, kind: "kill" }],
  pods: [{ id: "pod", at: [6, 13, 40], vel: [4, 0.25, 0.7], from: 18.5, every: 1.4, until: 31 }],
};

/** Chapter two: the last of them, backed against the Core's star, and the fleet that has come eleven years to stand
 *  here. Nobody fires. */
export const corner: Staging = {
  sky: { deep: "#030509", dust: "#2a1810", glow: "#1c0a08", sun: [0.62, 0.2, -0.76], sunTint: "#ffc890", sunSize: 3.4, fill: 0.55 },
  grade: { exposure: 1.15, dark: "#1c4a66", light: "#fff0dc", bleach: 0.16 }, hand: 0.3,
  actors: [
    { id: "open-hand", kind: "carrier", at: [230, 0, 0], turn: [PI, 0, 0.05], drive: 0.15, wounds: [{ at: -20, where: [0.3, 0.3, 0.5], size: 14, quiet: true }, { at: -30, where: [-0.4, 0.3, 0.6], size: 18, quiet: true }, { at: -9, where: [0.05, 0.4, -0.3], size: 12, quiet: true }] },
    { id: "harrow", kind: "cruiser", at: [300, 30, -170], turn: [PI + 0.2, 0, 0], drive: 0.15, wounds: [{ at: -14, where: [0.2, 0.3, 0.4], size: 14, quiet: true }] },
    { id: "chance", kind: "cruiser", at: [280, -30, 170], turn: [PI - 0.2, 0, 0], drive: 0.15 },
    { id: "wall", kind: "bulwark", at: [330, -10, 60], turn: [PI, 0, 0], drive: 0.1 },
    { id: "gull", kind: "corvette", at: [170, 34, -80], turn: [PI, 0, 0.1], drive: 0.2 },
    { id: "tern", kind: "corvette", at: [180, -24, 90], turn: [PI, 0, -0.1], drive: 0.2 },
    { id: "flagship", kind: "dreadnought", at: [-560, -20, 0], vel: [2.2, 0, 0], comes: 8.6, drive: 0.35 },
    { id: "resolute", kind: "destroyer", at: [-420, 40, -260], vel: [2.2, 0, 0], comes: 7.2, drive: 0.4 },
    { id: "vigil", kind: "destroyer", at: [-430, -30, 270], vel: [2.2, 0, 0], comes: 7.7, drive: 0.4 },
    { id: "anchor", kind: "frigate", at: [-300, 6, 110], vel: [2.2, 0, 0], comes: 6.6, drive: 0.4 },
  ],
  patrols: [{ id: "loose", from: "open-hand", role: "interceptor", count: 8, over: true }, { id: "loose-shrikes", from: "open-hand", role: "escort", count: 5, over: true }],
  wreck: [{ at: [240, -10, 0], spread: [260, 90, 300], count: 360, size: 8, drift: [-0.6, 0, 0.3] }],
};
