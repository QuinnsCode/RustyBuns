// "The Last Breath", chapter five: the Open Hand alone among what is left of her fleet, dead in the water, her jump
// drive filling, and the flagship over her.
import type { Staging } from "../staging.ts";
import { CORE_GRADE, PI } from "./core.ts";

export const breath: Staging = {
  sky: { deep: "#030509", dust: "#2a1810", glow: "#1c0a08", sun: [0.6, 0.3, 0.55], sunTint: "#ffc890", sunSize: 3, fill: 0.34 },
  grade: { ...CORE_GRADE, exposure: 1.05, bleach: 0.3 }, hand: 0.25,
  actors: [
    { id: "open-hand", kind: "carrier", at: [120, 0, 0], vel: [0.4, 0, 0], turn: [PI - 0.5, 0.05, 0.16], spin: [0.002, 0, 0.003], drive: 0.08, dark: 37.6, breaks: { at: 38, cuts: [-0.28, 0.24], apart: 0.8 }, wounds: [{ at: -20, where: [0.3, 0.3, 0.5], size: 16, quiet: true }, { at: -6, where: [-0.4, 0.3, 0.6], size: 20, quiet: true }, { at: -9, where: [0.05, 0.4, -0.3], size: 16, quiet: true }, { at: -3, where: [0.6, 0.4, 0.1], size: 13, quiet: true }] },
    { id: "flagship", kind: "dreadnought", at: [-420, 60, -40], vel: [3, 0, 0], turn: [0, -0.06, 0], drive: 0.3, wounds: [{ at: -8, where: [0.2, 0.25, 0.4], size: 16, quiet: true }, { at: -12, where: [-0.3, 0.3, 0.5], size: 18, quiet: true }] },
    { id: "harrow", kind: "cruiser", at: [330, -60, -240], vel: [1, -0.3, -1], turn: [PI + 0.7, 0.2, 0.7], drive: 0, dark: -9, breaks: { at: -9, cuts: [-0.2, 0.3], apart: 0.7 } },
    { id: "resolute", kind: "destroyer", at: [-140, -80, -420], vel: [0.4, 0, 0], turn: [0.5, 0.1, -0.5], drive: 0, dark: -14, breaks: { at: -14, cuts: [-0.32, 0.22], apart: 0.7 } },
    { id: "vigil", kind: "destroyer", at: [-360, 10, 330], vel: [2, 0, 0], drive: 0.3 },
  ],
  volleys: [{ from: { on: "flagship", where: [0.95, 0.12, 0.05] }, to: { on: "open-hand", where: [-0.2, 0, 0] }, gun: "lance", side: "navy", start: 37.2, end: 37.75, every: 0.22, spread: [16, 4, 8] }],
  pods: [{ id: "pod", at: [92, 10, 48], vel: [0.55, 0.12, 1.1], from: 40, every: 1.5 }],
  wreck: [{ at: [100, -20, -60], spread: [420, 130, 420], count: 700, size: 9, drift: [0.2, 0, 0.1] }, { at: [-60, -30, -200], spread: [300, 80, 240], count: 260, size: 7, side: "navy" }],
};
