// "The Last Breath", chapter three: a shuttle under white lights, eleven tonnes too heavy. The guns find it at six
// hundred metres, and the frigate standing nearest pays for how close that was.
import type { Staging } from "../staging.ts";
import { CORE_GRADE, CORE_SKY, PI } from "./core.ts";

export const flag: Staging = {
  sky: CORE_SKY, grade: CORE_GRADE, hand: 0.35,
  actors: [
    { id: "flagship", kind: "dreadnought", at: [-430, -26, 0], vel: [1.5, 0, 0], drive: 0.3 },
    { id: "resolute", kind: "destroyer", at: [-330, 40, -230], vel: [1.5, 0, 0], drive: 0.3 },
    { id: "anchor", kind: "frigate", at: [-50, 4, 74], vel: [1.5, 0, 0], turn: [0.1, 0, 0], drive: 0.3, dark: 25.35, breaks: { at: 25.9, cuts: [-0.05], apart: 1.6 }, wounds: [{ at: 25.35, where: [0.5, 0.2, -0.6], size: 16 }, { at: 25.4, where: [-0.1, 0.3, -0.6], size: 20 }] },
    { id: "open-hand", kind: "carrier", at: [560, 0, 0], turn: [PI, 0, 0.05], drive: 0.15 },
    { id: "harrow", kind: "cruiser", at: [600, 30, -170], turn: [PI + 0.2, 0, 0], drive: 0.15 },
    { id: "chance", kind: "cruiser", at: [590, -30, 170], turn: [PI - 0.2, 0, 0], drive: 0.15 },
  ],
  flights: [{ id: "shuttle", side: "rim", role: "scout", count: 1, spread: [0.01, 0.01, 0.01], path: [[0, 500, 0, 0], [12, 250, 2, 6], [20, 90, 4, 12], [26, 4, 4, 16]], lost: { count: 1, from: 25, to: 25.001 } }],
  volleys: ([[0.5, 0.3], [0.7, -0.2], [0.3, -0.4], [0.6, 0.1]] as const).map(([x, z]) => ({ from: { on: "flagship", where: [x, 0.35, z] }, to: [16, 4, 15], gun: "pdc", side: "navy", start: 23.9, end: 25.1, every: 0.04, spread: [5, 3, 5] })),
  blasts: [{ at: 25, where: [16, 4, 15], size: 34, kind: "nuke" }],
  wreck: [{ at: [420, -10, 0], spread: [260, 90, 300], count: 200, size: 7 }],
};
