// "How they launch": the two sides back to back. The Duskwing's destroyer and flagship send their wings out of their
// tubes by the numbers; the Liberation's carrier already has craft out, and drops the rest off her racks.
import type { Sky, Staging } from "../staging.ts";

/** Lit from below and ahead, so the bellies the tubes are in stand out of the dark. */
const UNDER: Sky = { deep: "#030509", dust: "#1b2738", glow: "#0d1a2a", sun: [0.5, -0.5, 0.62], sunTint: "#fff0dc", fill: 0.5 };
const DUSK: Sky = { deep: "#04060a", dust: "#2c1e14", glow: "#1a0e08", sun: [0.6, 0.35, 0.65], sunTint: "#ffd2a0", sunSize: 2.2, fill: 1.6 };

export const drill: Staging = {
  sky: UNDER, hand: 0.15,
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], vel: [2, 0, 0], drive: 0.5 },
    { id: "vigil", kind: "destroyer", at: [70, -30, 330], vel: [2, 0, 0], drive: 0.5 },
    { id: "resolute", kind: "destroyer", at: [70, -30, -330], vel: [2, 0, 0], drive: 0.5 },
  ],
  launches: [
    { kind: "tubes", id: "darts", from: "flagship", role: "interceptor", at: 3.2, salvos: 5, every: 0.9 },
    { kind: "tubes", id: "vigil-mauls", from: "vigil", role: "bomber", at: 8.2, salvos: 4, every: 0.9 },
    { kind: "tubes", id: "resolute-wardens", from: "resolute", role: "escort", at: 8.2, salvos: 4, every: 0.9 },
  ],
};

export const scramble: Staging = {
  sky: DUSK, hand: 0.7, grade: { exposure: 1.25 },
  actors: [
    { id: "hearthfire", kind: "carrier", at: [0, 0, 0], vel: [2, 0, 0], turn: [0.12, 0, 0.05], drive: 0.6, wounds: [{ at: -9, where: [0.1, 0.4, 0.5], size: 10, quiet: true }] },
    { id: "chance", kind: "cruiser", at: [-120, 46, -190], vel: [2, 0, 0], turn: [-0.06, 0, -0.08], drive: 0.6 },
    { id: "gull", kind: "corvette", at: [130, -30, 120], vel: [2.4, 0, 0], turn: [0.2, 0, 0.2], drive: 0.7 },
  ],
  patrols: [
    { id: "loose", from: "hearthfire", role: "interceptor", count: 20 },
    { id: "loose-shrikes", from: "hearthfire", role: "escort", count: 9 },
    { id: "chance-loose", from: "chance", role: "interceptor", count: 6 },
  ],
  launches: [{ kind: "racks", id: "hornets", from: "hearthfire", role: "interceptor", count: 44, at: 4.3, over: 5.5, toward: [1, 0.1, 0.3] }],
};
