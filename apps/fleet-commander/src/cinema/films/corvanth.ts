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
    { id: "hearth", kind: "carrier", at: THERE, vel: [0, 0, 6], turn: [-Math.PI / 2, 0, 0], drive: 0.22, dark: 48.5, wounds: [{ at: 43.6, where: [-0.6, 0.4, 0.4], size: 16 }, { at: 44.3, where: [0.2, 0.5, 0.2], size: 18 }, { at: 45, where: [0.6, 0.3, 0.4], size: 15 }], breaks: { at: 48, cuts: [-0.2, 0.3], apart: 0.4, lead: 2.4, how: "burn" } },
    { id: "tern", kind: "cruiser", at: over(9120, 60, 330), vel: [0, 0, 6], turn: [-Math.PI / 2, 0, 0], drive: 0.22 },
  ],
  launches: [
    { kind: "tubes", id: "ours", from: "flagship", role: "bomber", at: 9.5, salvos: 5, every: 1.3, until: 25 },
    { kind: "tubes", id: "vigils", from: "vigil", role: "interceptor", at: 11, salvos: 5, every: 1.3, until: 25 },
    { kind: "tubes", id: "resolutes", from: "resolute", role: "bomber", at: 10.2, salvos: 5, every: 1.3, until: 25 },
  ],
  flights: [
    { id: "strike", side: "navy", role: "bomber", count: 26, spread: [120, 10, 170], path: [way(24, 6100, -420, -60), way(30, 6900, -520, -40), way(37, 8300, -330, -30), way(43.5, 9180, 30, 0), way(48, 9900, 320, 60)], lost: { count: 15, from: 38, to: 44.5 } },
    { id: "cover", side: "navy", role: "interceptor", count: 14, spread: [150, 24, 220], path: [way(24, 6160, -340, 20), way(30, 6960, -430, 10), way(37, 8360, -230, 30), way(43.5, 9240, 90, 40), way(48, 9900, 420, 80)], lost: { count: 6, from: 38, to: 46 } },
    { id: "theirs", side: "rim", role: "interceptor", count: 22, spread: [110, 40, 160], path: [way(34, 9300, 60, 120), way(39, 8700, 90, 60), way(44, 8900, 160, -100), way(50, 9500, 200, 160)], lost: { count: 9, from: 38, to: 47 } },
    { id: "home", side: "navy", role: "bomber", count: 19, spread: [190, 16, 240], path: [way(55, 6400, -260, 40), way(66, 3300, -60, 60), way(80, 900, 50, 130)] },
  ],
  volleys: [
    { from: { on: "hearth", where: [0, 0.6, 0] }, to: over(8950, -30, 0), gun: "flak", side: "rim", start: 36, end: 46.5, every: 0.07, spread: [260, 110, 260] },
    { from: { on: "tern", where: [0, 0.6, 0] }, to: over(8900, -20, 60), gun: "pdc", side: "rim", start: 36, end: 47, every: 0.05, spread: [160, 60, 160] },
    { from: over(9010, 0, -10), to: { on: "hearth" }, gun: "torp", side: "navy", start: 41.7, end: 42.6, every: 0.14, spread: [60, 8, 10] },
  ],
  blasts: [{ at: 44.2, where: { on: "hearth", where: [0, 0.2, 0.2] }, size: 12, kind: "kill" }, { at: 54.6, where: over(8800, 120), size: 120, kind: "nuke" }],
  bridge: [
    { from: 12, to: 24.5, tall: 1.4, side: -0.9, ahead: 0.2, who: "cast.engineer", others: [{ who: "cast.flagcaptain", side: 1.25, ahead: 0.4 }] },
    { from: 50.5, to: 80, tall: [1.4, 1.1], side: [-0.9, -0.72], ahead: 0.2, who: "cast.engineer", others: [{ who: "cast.flagcaptain", side: 1.25, ahead: 0.4 }] },
  ],
};
