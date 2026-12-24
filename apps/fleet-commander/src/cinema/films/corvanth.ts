// Corvanth, over the horizon: his first command, and two fleets that never see each other. The wings go out past the
// window, a light goes up beyond the curve of the sea, and then there is nothing to do but count.
import type { Vec } from "../fx.ts";
import type { Staging } from "../staging.ts";

const R = 19500, SEA: Vec = [0, -R, 0];
/** A place `far` along the curve of the world ahead, `up` off our own height. */
const over = (far: number, up = 0, z = 0): Vec => [(R + up) * Math.sin(far / R), (R + up) * Math.cos(far / R) - R, z];
const way = (t: number, far: number, up: number, z: number): [number, number, number, number] => [t, ...over(far, up, z)] as [number, number, number, number];
const THERE = over(9300);

export const corvanth: Staging = {
  sky: { deep: "#03060c", dust: "#1c2a3e", glow: "#15233a", sun: [0.62, -0.02, -0.78], sunTint: "#ffd8a8", sunSize: 2, fill: 0.2 },
  world: { at: SEA, r: 18050, land: "#2c4030", sea: "#0a2a44", air: "#3a6ea6", seed: 5.2 },
  grade: { exposure: 1.05, dark: "#1c3a5a", light: "#fff0da", bleach: 0.2 }, hand: 0.12,
  actors: [
    { id: "flagship", kind: "destroyer", at: [0, 0, 0], vel: [5, 0, 0], drive: 0.45 },
    { id: "vigil", kind: "destroyer", at: [110, -30, 330], vel: [5, 0, 0], drive: 0.45 },
    { id: "resolute", kind: "destroyer", at: [60, -24, -340], vel: [5, 0, 0], drive: 0.45 },
    { id: "hearth", kind: "carrier", at: THERE, vel: [0, 0, 6], turn: [-Math.PI / 2, 0, 0], drive: 0.22, shield: { until: 45.3, failing: 5 }, armor: 65.8, dark: 71, wounds: [{ at: 66.2, where: [0.15, -0.5, 0.4], size: 13 }, { at: 67.1, where: [0.1, -0.5, 0.4], size: 18 }, { at: 68, where: [-0.05, -0.4, 0.4], size: 16 }], breaks: { at: 70.4, cuts: [-0.2, 0.3], apart: 0.4, lead: 2.4, how: "burn" } },
    { id: "tern", kind: "cruiser", at: over(9120, 60, 330), vel: [0, 0, 6], turn: [-Math.PI / 2, 0, 0], drive: 0.22 },
  ],
  launches: [
    { kind: "tubes", id: "ours", from: "flagship", role: "bomber", at: 9.5, salvos: 5, every: 1.3, until: 25 },
    { kind: "tubes", id: "vigils", from: "vigil", role: "interceptor", at: 11, salvos: 5, every: 1.3, until: 25 },
    { kind: "tubes", id: "resolutes", from: "resolute", role: "bomber", at: 10.2, salvos: 5, every: 1.3, until: 25 },
  ],
  flights: [
    { id: "second", side: "navy", role: "bomber", count: 16, spread: [90, 10, 130], path: [way(44, 6500, -470, -50), way(50, 7100, -470, -40), way(58, 8400, -250, -30), way(65.5, 9180, 0, 0), way(70, 9900, 300, 60)], lost: { count: 8, from: 58, to: 67 } },
    { id: "nest", side: "rim", role: "interceptor", count: 12, spread: [120, 40, 160], path: [way(48, 9400, 90, 90), way(58, 8800, 60, 60), way(66, 8950, 130, -90), way(72, 9500, 200, 160)], lost: { count: 6, from: 59, to: 68 } },
    { id: "strike", side: "navy", role: "bomber", count: 16, spread: [120, 10, 170], path: [way(24, 6100, -420, -60), way(30, 6900, -520, -40), way(37, 8300, -330, -30), way(43.5, 9180, 30, 0), way(48, 9900, 320, 60)], lost: { count: 9, from: 38, to: 45.5 } },
    { id: "cover", side: "navy", role: "interceptor", count: 8, spread: [150, 24, 220], path: [way(24, 6160, -340, 20), way(30, 6960, -430, 10), way(37, 8360, -230, 30), way(43.5, 9240, 90, 40), way(48, 9900, 420, 80)], lost: { count: 4, from: 38, to: 46 } },
    { id: "theirs", side: "rim", role: "interceptor", count: 22, spread: [110, 40, 160], path: [way(34, 9300, 60, 120), way(39, 8700, 90, 60), way(44, 8900, 160, -100), way(50, 9500, 200, 160)], lost: { count: 9, from: 38, to: 47 } },
    { id: "home", side: "navy", role: "bomber", count: 19, spread: [190, 16, 240], path: [way(77.5, 6400, -260, 40), way(88.5, 3300, -60, 60), way(102.5, 900, 50, 130)] },
  ],
  volleys: [
    { from: { on: "hearth", where: [0, 0.6, 0] }, to: over(8950, -30, 0), gun: "flak", side: "rim", start: 36, end: 69, every: 0.09, spread: [260, 110, 260] },
    { from: { on: "tern", where: [0, 0.6, 0] }, to: over(8900, -20, 60), gun: "pdc", side: "rim", start: 36, end: 70, every: 0.07, spread: [160, 60, 160] },
    { from: over(9010, 0, -10), to: { on: "hearth" }, gun: "torp", side: "navy", start: 41.7, end: 44.6, every: 0.3, spread: [60, 8, 10] },
    // The second wave: along her plating, and then low, under the deck, where she keeps her fuel.
    { from: over(9010, 0, -10), to: { on: "hearth", where: [0.2, 0.2, 0.4] }, gun: "torp", side: "navy", start: 61, end: 63.4, every: 0.3, spread: [60, 8, 10] },
    { from: over(9010, -40, -10), to: { on: "hearth", where: [0.05, -0.5, 0.3] }, gun: "torp", side: "navy", start: 64.8, end: 66.6, every: 0.5, spread: [14, 4, 8] },
  ],
  blasts: [{ at: 67.4, where: { on: "hearth", where: [0, 0.2, 0.2] }, size: 12, kind: "kill" }, { at: 77.1, where: over(8800, 120), size: 120, kind: "nuke" }],
  bridge: [
    { from: 12, to: 24.5, tall: 1.4, side: -0.9, ahead: 0.2, who: "cast.engineer", others: [{ who: "cast.flagcaptain", side: 1.25, ahead: 0.4 }] },
    { from: 73, to: 104.5, tall: [1.4, 1.1], side: [-0.9, -0.72], ahead: 0.2, who: "cast.engineer", others: [{ who: "cast.flagcaptain", side: 1.25, ahead: 0.4 }] },
  ],
};
