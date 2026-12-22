// The chase's own films: the moments a battle turns on (a drive killed, a carrier cornered, a fleet gone, the
// Sovereign's pass), and how it stands or ended (alone, their last ship, won, won dear, lost).
import type { Actor, Sky, Staging, Volley } from "../staging.ts";
import type { Vec } from "../fx.ts";
import { PI } from "./core.ts";

const DEEP: Sky = { deep: "#030509", dust: "#1b2738", glow: "#0d1a2a", sun: [0.4, 0.45, 0.6], sunTint: "#fff0dc", fill: 0.3 };
const DUSK: Sky = { deep: "#04060a", dust: "#2c1e14", glow: "#1a0e08", sun: [0.75, 0.16, -0.62], sunTint: "#ffc890", sunSize: 2.6, fill: 1.5 };
/** A ship that broke before the film began. */
const hulk = (id: string, kind: Actor["kind"], at: Vec, turn: Vec, cuts: readonly number[], since = 16): Actor => ({ id, kind, at, turn, vel: [0.3, 0, 0.2], drive: 0, dark: -since, breaks: { at: -since, cuts, apart: 0.6 } });
const guns = (a: string, b: string, side: Volley["side"], every: number, end = 60): Volley => ({ from: { on: a, where: [0.4, 0.4, 0.2] }, to: { on: b }, gun: "bolt", side, start: 0, end, every, spread: [34, 12, 26] });

export const launch: Staging = {
  sky: DEEP, hand: 0.5,
  actors: [
    { id: "ours", kind: "destroyer", at: [0, 0, 0], vel: [3, 0, 0], drive: 0.6 },
    { id: "carrier", kind: "carrier", at: [620, 10, 90], vel: [-2, 0, 0], turn: [PI - 0.3, 0, 0.04], drive: 0.4 },
    { id: "escort", kind: "cruiser", at: [690, 40, -90], vel: [-2, 0, 0], turn: [PI - 0.1, 0, 0], drive: 0.4 },
  ],
  flights: [
    { id: "wing", side: "navy", role: "interceptor", count: 18, spread: [26, 5, 14], path: [[0.6, -30, -20, 0], [3, 90, -14, 6], [6.5, 290, 14, 30], [14, 520, 34, 60]] },
    { id: "heavies", side: "navy", role: "bomber", count: 10, spread: [24, 5, 20], path: [[1.6, -30, -22, 0], [5, 90, -22, -16], [9, 250, -6, -20], [15, 480, 10, 0]] },
    { id: "theirs", side: "rim", role: "interceptor", count: 26, spread: [22, 10, 22], path: [[4.6, 620, 6, 80], [7.5, 520, 14, 60], [10.5, 380, 26, 40], [15, 170, 24, 10]] },
  ],
};

export const driveKill: Staging = {
  sky: DEEP, hand: 0.7,
  actors: [
    { id: "carrier", kind: "carrier", at: [0, 0, 0], vel: [6, 0, 0], drive: 1, wounds: [{ at: 2.7, where: [-0.85, 0.2, 0.3], size: 16 }, { at: 2.95, where: [-0.7, 0.1, 0.5], size: 13 }, { at: 3.2, where: [-0.92, -0.1, -0.2], size: 18 }] },
    { id: "guard", kind: "cruiser", at: [90, 50, -210], vel: [6, 0, 0], turn: [0.1, 0, 0], drive: 0.8 },
  ],
  flights: [
    { id: "mauls", side: "navy", role: "bomber", count: 7, spread: [16, 6, 20], path: [[-1, -420, 40, 170], [1.5, -190, 18, 84], [3, -60, 46, 90], [6, 240, 120, 210]], lost: { count: 1, from: 1, to: 1.6 } },
    { id: "chasers", side: "rim", role: "interceptor", count: 6, spread: [20, 8, 20], path: [[-1, -520, 60, 230], [1.7, -260, 30, 110], [3.4, -80, 60, 100], [7, 260, 130, 240]] },
  ],
  volleys: [
    { from: [-190, 14, 84], to: { on: "carrier", where: [-0.9, 0, 0.2] }, gun: "torp", side: "navy", start: 1.4, end: 2, every: 0.14, spread: [8, 6, 8] },
    { from: { on: "carrier", where: [-0.4, 0.5, 0.4] }, to: [-190, 26, 96], gun: "pdc", side: "rim", start: 0, end: 3, every: 0.05, spread: [28, 12, 28] },
  ],
  blasts: [{ at: 3.2, where: { on: "carrier", where: [-0.95, 0, 0] }, size: 15, kind: "kill" }],
};

export const corneredCat: Staging = {
  sky: DUSK, hand: 0.6,
  actors: [
    { id: "carrier", kind: "carrier", at: [0, 0, 0], vel: [3, 0, 0], turn: [0.1, 0, 0.06], drive: 0.9, dark: 1.5, wounds: [{ at: 1.5, where: [-0.9, 0, 0.3], size: 18 }, { at: -9, where: [0.2, 0.4, 0.4], size: 14, quiet: true }] },
    { id: "ours", kind: "destroyer", at: [-60, -20, 520], turn: [PI / 2, 0, 0], drive: 0.5 },
  ],
  flights: [
    { id: "swarm", side: "rim", role: "interceptor", count: 60, spread: [44, 13, 26], path: [[4.8, 0, 0, 16], [6.5, -8, 6, 90], [9, -26, 14, 210], [13, -50, 6, 430]] },
    { id: "rammers", side: "rim", role: "bomber", count: 16, spread: [34, 10, 22], path: [[5.6, 10, -6, 16], [8, 6, -4, 110], [13, -30, -10, 400]] },
  ],
  volleys: [{ from: { on: "ours", where: [0.6, 0.4, 0] }, to: [-30, 10, 260], gun: "flak", side: "navy", start: 9, end: 14, every: 0.06, spread: [90, 40, 60] }],
  blasts: [{ at: 1.5, where: { on: "carrier", where: [-0.95, 0, 0.2] }, size: 11, kind: "kill" }],
};

export const jumpOut: Staging = {
  sky: DEEP, hand: 0.4,
  actors: [
    ...([["carrier", "a", 0, 0, 0, 3.4], ["cruiser", "b", -90, 34, -130, 3], ["cruiser", "c", -70, -30, 140, 3.2], ["bulwark", "d", -190, 10, 30, 3.7], ["corvette", "e", 60, 24, -70, 2.8], ["corvette", "f", 70, -10, 84, 2.9]] as const)
      .map(([kind, id, x, y, z, leaves]): Actor => ({ id, kind, at: [x, y, z], vel: [5, 0, 0], drive: 1, leaves })),
    { id: "ours", kind: "destroyer", at: [-560, -30, 150], vel: [8, 0, 0], drive: 1 },
  ],
  volleys: [{ from: { on: "ours", where: [0.6, 0.4, 0.2] }, to: [20, 6, 20], gun: "bolt", side: "navy", start: 0, end: 5, every: 0.22, spread: [70, 20, 80], miss: true }],
  wreck: [{ at: [-40, 0, 0], spread: [200, 60, 180], count: 60, size: 4 }],
};

export const pass: Staging = {
  sky: { deep: "#0a0502", dust: "#5a2208", glow: "#7a2c08", sun: [-0.52, 0.13, -1], sunTint: "#ffb45a", sunSize: 9, fill: 0.55 },
  grade: { exposure: 0.8, dark: "#5a2410", light: "#ffe2b0", bleach: 0.05 }, hand: 0.6,
  actors: [
    { id: "sovereign", kind: "dreadnought", at: [-120, 0, 0], vel: [16, 0, 0], drive: 0.9, dark: 7.4, breaks: { at: 8.2, cuts: [-0.34, 0.02, 0.36], apart: 1.1, lead: 2, how: "burn" }, wounds: [{ at: -2, where: [0.1, 0.4, 0.3], size: 26, quiet: true }, { at: 7.1, where: [-0.2, 0.2, 0.4], size: 30 }] },
    { id: "you", kind: "destroyer", at: [-330, 26, 190], vel: [16, 0, 0], drive: 0.8 },
  ],
  flights: [{ id: "strike", side: "rim", role: "bomber", count: 16, spread: [50, 18, 30], path: [[3.6, -30, 90, -700], [6.2, 0, 40, -260], [7.6, 40, 40, -40], [11, 130, 90, 330]], lost: { count: 5, from: 5.6, to: 7 } }],
  volleys: [
    { from: [0, 40, -260], to: { on: "sovereign", where: [-0.1, 0, -0.3] }, gun: "torp", side: "rim", start: 5.7, end: 6.7, every: 0.12, spread: [60, 10, 20] },
    { from: { on: "sovereign", where: [0.1, 0.4, -0.3] }, to: [0, 40, -240], gun: "pdc", side: "navy", start: 5, end: 7.3, every: 0.04, spread: [60, 20, 40] },
  ],
};

/** Your flagship is the last ship you have. */
export const lastStand: Staging = {
  sky: DUSK, hand: 0.7, grade: { exposure: 1.05, bleach: 0.25 },
  actors: [
    { id: "flagship", kind: "destroyer", at: [0, 0, 0], vel: [5, 0, 0], drive: 0.7, wounds: [{ at: -6, where: [0.3, 0.3, 0.4], size: 14, quiet: true }, { at: -12, where: [-0.3, 0.3, 0.3], size: 17, quiet: true }, { at: 3.1, where: [0.05, 0.3, 0.5], size: 13 }] },
    hulk("lost", "destroyer", [-160, -44, -230], [0.5, 0.1, -0.5], [-0.3, 0.2]), hulk("lost2", "frigate", [-90, 30, 190], [0.9, 0.2, 0.6], [0]),
    { id: "one", kind: "cruiser", at: [430, 24, -150], vel: [-8, 0, 0], turn: [PI - 0.25, 0, 0], drive: 0.9 },
    { id: "two", kind: "carrier", at: [520, 0, 20], vel: [-6, 0, 0], turn: [PI, 0, 0], drive: 0.7 },
    { id: "three", kind: "cruiser", at: [420, -30, 180], vel: [-8, 0, 0], turn: [PI + 0.3, 0, 0], drive: 0.9 },
  ],
  volleys: [guns("one", "flagship", "rim", 0.3), guns("two", "flagship", "rim", 0.5), guns("three", "flagship", "rim", 0.34), { ...guns("flagship", "one", "navy", 0.07), start: 7.6 }, { ...guns("flagship", "three", "navy", 0.07), start: 7.7 }, { ...guns("flagship", "two", "navy", 0.09), start: 7.8 }],
  wreck: [{ at: [-80, 0, 0], spread: [260, 80, 260], count: 260, size: 7, side: "navy" }],
};

/** Theirs is the last ship they have. */
export const theirLast: Staging = {
  sky: DEEP, hand: 0.5,
  actors: [
    { id: "last", kind: "cruiser", at: [0, 0, 0], vel: [-2, 0, 0], turn: [PI + 0.3, 0.05, 0.12], drive: 0, wounds: [{ at: -4, where: [0.4, 0.3, 0.4], size: 18, quiet: true }, { at: -8, where: [-0.3, 0.3, 0.5], size: 20, quiet: true }, { at: -6, where: [0, 0.4, -0.3], size: 16, quiet: true }] },
    { id: "ours", kind: "destroyer", at: [-330, 30, 40], vel: [4, 0, 0], turn: [0, 0, 0], drive: 0.4 },
    { id: "second", kind: "destroyer", at: [-120, -20, 330], vel: [1, 0, -4], turn: [1.2, 0, 0], drive: 0.4 },
    hulk("gone", "carrier", [190, -40, -190], [2, 0.3, 0.8], [-0.2, 0.3]),
  ],
  volleys: [{ ...guns("ours", "last", "navy", 0.05), start: 8.2 }, { ...guns("second", "last", "navy", 0.06), start: 8.3 }, { ...guns("last", "ours", "rim", 0.5), miss: true }],
  flights: [{ id: "darts", side: "navy", role: "interceptor", count: 9, spread: [24, 9, 20], path: [[0, -260, 60, 200], [5, 30, 50, 90], [10, 240, 70, -120]] }],
  wreck: [{ at: [60, 0, -40], spread: [280, 90, 260], count: 320, size: 8 }],
};

const PODS = (n: number, tint: string, at: Vec, spread: Vec) => Array.from({ length: n }, (_, i) => ({ id: `pod${i}`, at: [at[0] + Math.sin(i * 2.4) * spread[0], at[1] + Math.sin(i * 3.7) * spread[1], at[2] + Math.cos(i * 1.9) * spread[2]] as Vec, vel: [Math.sin(i) * 0.5, 0.1, Math.cos(i * 2) * 0.5] as Vec, from: 0, every: 1.2 + (i % 5) * 0.17, tint }));

/** Won, and none of yours is gone. */
export const won: Staging = {
  sky: DUSK, hand: 0.25,
  actors: [
    { id: "ours", kind: "destroyer", at: [-260, 14, 20], vel: [13, 0, 0], drive: 0.3, wounds: [{ at: -20, where: [0.1, 0.3, 0.3], size: 10, quiet: true }] },
    hulk("a", "carrier", [150, -60, -150], [2.4, 0.2, 0.6], [-0.2, 0.26]), hulk("b", "cruiser", [90, 46, 190], [0.8, -0.2, -0.8], [0.1]), hulk("c", "bulwark", [330, 10, 60], [1.4, 0.4, 0.3], [-0.1, 0.3]),
  ],
  flights: [{ id: "search", side: "navy", role: "scout", count: 5, spread: [60, 20, 60], path: [[0, -60, 20, 90], [6, 60, 0, 40], [13, 190, 20, -30]] }],
  pods: PODS(9, "#ffa050", [60, 0, 20], [120, 30, 90]),
  wreck: [{ at: [120, 0, 0], spread: [380, 110, 320], count: 560, size: 9 }],
};

/** Won, and it cost a ship. */
export const costly: Staging = {
  sky: DUSK, hand: 0.25, grade: { exposure: 1, bleach: 0.34 },
  actors: [
    hulk("lost", "destroyer", [0, 0, 0], [0.5, 0.12, -0.4], [-0.3, 0.2], 13),
    { id: "ours", kind: "destroyer", at: [-330, 60, -190], vel: [6, 0, 0], drive: 0.25 }, { id: "aid", kind: "frigate", at: [-150, -6, 130], vel: [5, 0, -1.5], turn: [0.2, 0, 0], drive: 0.3 },
    hulk("a", "cruiser", [260, -50, -180], [2, 0.2, 0.7], [0.05]),
  ],
  flights: [{ id: "search", side: "navy", role: "scout", count: 4, spread: [40, 14, 40], path: [[0, -160, 20, 120], [7, -10, 24, 80], [14, 130, 10, 40]] }],
  pods: PODS(5, "#8fc4ff", [-30, 4, 70], [90, 22, 50]),
  wreck: [{ at: [20, 0, 0], spread: [260, 80, 240], count: 380, size: 8, side: "navy" }, { at: [200, 0, -100], spread: [240, 80, 240], count: 180, size: 8 }],
};

/** Lost: what is left of yours, and them going. */
export const lost: Staging = {
  sky: DEEP, hand: 0.25, grade: { exposure: 0.95, bleach: 0.36 },
  actors: [
    hulk("flagship", "destroyer", [0, 0, 0], [0.4, 0.16, 0.5], [-0.26, 0.24], 9), hulk("second", "frigate", [-120, 34, -120], [1.1, 0, 0.7], [0.05]),
    ...([["one", "carrier", 420, 0, -140, 6], ["two", "cruiser", 380, 34, -260, 5.6], ["three", "cruiser", 400, -26, 0, 6.3]] as const).map(([id, kind, x, y, z, leaves]): Actor => ({ id, kind, at: [x, y, z], vel: [4, 0, -1], turn: [0.2, 0, 0], drive: 1, leaves })),
  ],
  pods: PODS(12, "#8fc4ff", [-20, 0, 60], [120, 30, 60]),
  wreck: [{ at: [0, 0, 0], spread: [280, 90, 260], count: 460, size: 8, side: "navy" }],
};

/** Two lines of battle come into range of each other. */
export const linesMeet: Staging = {
  sky: { ...DEEP, sun: [0.1, 0.22, -1], sunTint: "#ffe2bc", sunSize: 2.2, fill: 0.9 }, hand: 0.6,
  actors: [
    { id: "lead", kind: "destroyer", at: [-60, 10, 60], vel: [9, 0, 0], drive: 0.8, wounds: [{ at: 8.4, where: [0.4, 0.3, 0.4], size: 15 }, { at: 11.2, where: [-0.1, 0.3, 0.4], size: 12 }] },
    { id: "ours2", kind: "destroyer", at: [-210, 60, -120], vel: [9, 0, 0], drive: 0.8 }, { id: "ours3", kind: "frigate", at: [-170, -46, 210], vel: [9, 0, 0], drive: 0.8 }, { id: "ours4", kind: "destroyer", at: [-420, 30, 20], vel: [9, 0, 0], drive: 0.8 },
    { id: "prow", kind: "cruiser", at: [640, 20, -10], vel: [-9, 0, 0], turn: [PI, 0, 0], drive: 0.8, wounds: [{ at: 7.7, where: [0.5, 0.2, 0.3], size: 17 }, { at: 10.3, where: [0, 0.3, 0.4], size: 15 }] },
    { id: "rim2", kind: "carrier", at: [820, -20, -170], vel: [-8, 0, 0], turn: [PI + 0.05, 0, 0], drive: 0.7 }, { id: "rim3", kind: "bulwark", at: [760, 50, 190], vel: [-8, 0, 0], turn: [PI - 0.06, 0, 0], drive: 0.7 }, { id: "rim4", kind: "corvette", at: [560, -34, 130], vel: [-11, 0, 0], turn: [PI, 0, 0], drive: 1 },
  ],
  volleys: [
    ...([["lead", "prow", 6], ["ours2", "rim2", 6.3], ["ours3", "rim4", 6.5], ["ours4", "prow", 6.8]] as const).map(([a, b, start]): Volley => ({ ...guns(a, b, "navy", 0.11), start })),
    ...([["prow", "lead", 6.9], ["rim2", "ours2", 7], ["rim3", "ours3", 7.2], ["rim4", "lead", 7.3]] as const).map(([a, b, start]): Volley => ({ ...guns(a, b, "rim", 0.13), start })),
    { from: { on: "rim3", where: [0.5, 0.3, 0] }, to: [120, 20, 60], gun: "flak", side: "rim", start: 8, end: 14, every: 0.09, spread: [130, 60, 120] },
  ],
  flights: [
    { id: "darts", side: "navy", role: "interceptor", count: 22, spread: [44, 24, 60], path: [[2, -260, 40, 120], [6, 60, 34, 90], [9.5, 330, 30, 40], [14, 640, 60, -40]], lost: { count: 6, from: 8.4, to: 13 } },
    { id: "theirs", side: "rim", role: "interceptor", count: 26, spread: [44, 24, 60], path: [[2, 760, 10, -60], [6, 520, 20, -10], [9.5, 250, 40, 50], [14, -80, 50, 130]], lost: { count: 8, from: 8.2, to: 13 } },
  ],
};

/** Their reinforcements drop out of hyperspace. */
export const theirWave: Staging = {
  sky: DEEP, hand: 0.5,
  actors: [
    ...([["one", "cruiser", 0, 0, 0, 1.6], ["two", "corvette", 96, 36, -120, 2.1], ["three", "corvette", 60, -30, 130, 2.4], ["four", "bulwark", -170, 20, -60, 3]] as const).map(([id, kind, x, y, z, comes]): Actor => ({ id, kind, at: [x, y, z], vel: [5, 0, 0], drive: 1, comes })),
    { id: "ours", kind: "destroyer", at: [560, -20, 210], vel: [2, 0, 0], turn: [2.6, 0, 0], drive: 0.6 },
  ],
  volleys: [{ ...guns("one", "ours", "rim", 0.16), start: 5.4 }, { ...guns("two", "ours", "rim", 0.2), start: 5.8 }],
};

/** The Sovereign comes out of hyperspace by the Core's star, too close to everyone. */
export const arrival: Staging = {
  sky: { deep: "#0a0502", dust: "#5a2208", glow: "#7a2c08", sun: [0.5, 0.12, -1], sunTint: "#ffb45a", sunSize: 9, fill: 0.9 }, grade: { exposure: 0.9, light: "#ffe2b0" }, hand: 0.5,
  actors: [
    { id: "sovereign", kind: "dreadnought", at: [0, 40, 0], vel: [7, 0, 0], drive: 1, comes: 1.4 },
    { id: "you", kind: "destroyer", at: [70, -56, 240], vel: [3, 0, 0], drive: 0.4 }, { id: "escort", kind: "frigate", at: [-130, -80, 300], vel: [3, 0, 0], drive: 0.4 },
  ],
  flights: [{ id: "scatter", side: "navy", role: "interceptor", count: 12, spread: [26, 10, 22], path: [[0, 60, -10, 110], [1.6, 90, -14, 130], [4, 190, -50, 250], [8, 380, -90, 420]] }],
};
