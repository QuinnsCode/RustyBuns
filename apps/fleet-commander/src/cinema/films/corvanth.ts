// Corvanth, over the horizon: his first command, and two fleets that never see each other. The wings go out past the
// window, forty of them, dropped like bats and flown like a dare; a light goes up beyond the curve of the sea, and then there is nothing to do but count.
import type { Vec } from "../fx.ts";
import { flightOf } from "../flock.ts";
import { along, diesAt, type Flight, type Staging, type Volley } from "../staging.ts";

const R = 19500, SEA: Vec = [0, -R, 0];
/** A place `far` along the curve of the world ahead, `up` off our own height. */
const over = (far: number, up = 0, z = 0): Vec => [(R + up) * Math.sin(far / R), (R + up) * Math.cos(far / R) - R, z];
const way = (t: number, far: number, up: number, z: number): [number, number, number, number] => [t, ...over(far, up, z)] as [number, number, number, number];
const THERE = over(9300);

/** Our cover over the target, going round and round with theirs. */
const COVER: Flight["path"] = [way(44, 6160, -340, 20), way(50, 6960, -430, 10), way(57, 8360, -230, 30), way(63.5, 9240, 90, 40), way(68, 9700, 260, -60), way(71.5, 9560, 330, -330), way(74.5, 9150, 210, -400), way(77.5, 8860, 120, -180), way(81, 9150, 190, 90), way(86, 9800, 420, 60)];
/** Two of theirs get in behind it: where they are is where it was. */
const tails = (n: number): Flight => ({ id: `hunters-${n}`, side: "rim", role: "interceptor", count: 2, spread: [9, 5, 12], path: COVER.filter(([t]) => t > 60).map(([t, x, y, z]) => [t + 1.1 + n * 0.5, x, y + 6 * n, z] as const) });
const chased = (start: number): Volley => { const a = along(COVER, start - 1.2), b = along(COVER, start + 0.5); return { from: a, to: b, gun: "bolt", side: "rim", size: 0.6, start, end: start + 0.5, every: 0.09, spread: [16, 9, 16], miss: true }; };

const STRIKE: Flight = { id: "strike", flock: true, side: "navy", role: "bomber", count: 15, spread: [46, 8, 52], path: [way(44, 6100, -420, -60), way(50, 6900, -520, -40), way(57, 8300, -330, -30), way(63.5, 9180, 40, 0), way(68, 9900, 320, 60)], lost: { count: 8, from: 58, to: 65.5 } };
const COVERS: Flight = { id: "cover", flock: true, side: "navy", role: "interceptor", count: 10, spread: [30, 14, 34], path: COVER, lost: { count: 5, from: 58, to: 80 } };
const SECOND: Flight = { id: "second", flock: true, side: "navy", role: "bomber", count: 15, spread: [60, 9, 70], path: [way(70.5, 6500, -470, -50), way(76.5, 7100, -490, -40), way(84.5, 8400, -330, -30), way(92, 9180, -20, 0), way(96.5, 9900, 200, 60)], lost: { count: 8, from: 85, to: 94 } };
/** `n` missiles, each let go by a craft of the flight that is still flying, from where that craft is. */
const salvo = (f: Flight, n: number, first: number, every: number, tip: NonNullable<Volley["tip"]>, where?: (i: number) => Vec): Volley[] => Array.from({ length: n }, (_, i) => {
  const start = first + i * every, up = Array.from({ length: f.count }, (_, c) => c).filter((c) => diesAt(f, c) > start + 0.5);
  return { from: flightOf(f, up[(i * 4) % up.length]!, start).at, to: { on: "hearth", ...(where && { where: where(i) }) }, gun: "missile", tip, side: "navy", start, end: start + 0.01, every: 9 };
});

export const corvanth: Staging = {
  sky: { deep: "#03060c", dust: "#1c2a3e", glow: "#15233a", sun: [0.62, -0.02, -0.78], sunTint: "#ffd8a8", sunSize: 2, fill: 0.2 },
  world: { at: SEA, r: 18050, land: "#2c4030", sea: "#0a2a44", air: "#3a6ea6", seed: 5.2 },
  grade: { exposure: 1.05, dark: "#1c3a5a", light: "#fff0da", bleach: 0.2 }, hand: 0.12,
  actors: [
    { id: "flagship", kind: "destroyer", at: [0, 0, 0], vel: [5, 0, 0], drive: 0.45 },
    { id: "vigil", kind: "destroyer", at: [110, -30, 330], vel: [5, 0, 0], drive: 0.45 },
    { id: "resolute", kind: "destroyer", at: [60, -24, -340], vel: [5, 0, 0], drive: 0.45 },
    { id: "hearth", kind: "carrier", at: THERE, vel: [0, 0, 6], turn: [-Math.PI / 2, 0, 0], drive: 0.22, shield: { until: 65.3, failing: 5 }, armor: 91.8, dark: 97.6, wounds: [{ at: 92.7, where: [0.15, -0.5, 0.4], size: 13 }, { at: 93.6, where: [0.1, -0.5, 0.4], size: 18 }, { at: 94.5, where: [-0.05, -0.4, 0.4], size: 16 }], breaks: { at: 97, cuts: [-0.2, 0.3], apart: 0.4, lead: 2.4, how: "burn" } },
    { id: "tern", kind: "cruiser", at: over(9120, 60, 330), vel: [0, 0, 6], turn: [-Math.PI / 2, 0, 0], drive: 0.22 },
  ],
  launches: [
    { kind: "tubes", id: "ours", from: "flagship", role: "bomber", at: 12.6, salvos: 2, every: 3, runIn: 3, until: 49 },
    { kind: "tubes", id: "vigils", from: "vigil", role: "interceptor", at: 17.6, salvos: 2, every: 2.4, until: 49 },
    { kind: "tubes", id: "resolutes", from: "resolute", role: "bomber", at: 18.2, salvos: 2, every: 2.6, until: 49 },
  ],
  flights: [
    // Past the glass, close enough to hear, and off down the curve of the world.
    { id: "past", flock: true, side: "navy", role: "bomber", count: 25, spread: [120, 22, 46], path: [[33, -700, -60, 150], [36.5, -60, 22, 104], [40, 620, -84, 60], [49, 3000, -330, -40]] },
    { id: "past-cover", flock: true, side: "navy", role: "interceptor", count: 15, spread: [90, 18, 40], path: [[35, -700, 130, -150], [38, -40, 66, -74], [41, 620, -76, -20], [49, 2900, -300, 30]] },
    STRIKE,
    COVERS,
    SECOND,
    { id: "theirs", side: "rim", role: "interceptor", count: 22, spread: [110, 40, 160], path: [way(54, 9300, 60, 120), way(59, 8700, 90, 60), way(64, 8900, 160, -100), way(70, 9500, 200, 160), way(76, 9000, 260, -260), way(82, 9400, 160, 120)], lost: { count: 9, from: 58, to: 80 } },
    tails(0), tails(1),
    { id: "nest", side: "rim", role: "interceptor", count: 12, spread: [120, 40, 160], path: [way(75, 9400, 90, 90), way(84.5, 8800, 60, 60), way(92.5, 8950, 130, -90), way(98.5, 9500, 200, 160)], lost: { count: 6, from: 85.5, to: 94.5 } },
    { id: "home", flock: true, side: "navy", role: "bomber", count: 19, spread: [70, 14, 62], path: [way(116, 6400, -260, 40), way(130, 2900, -60, 60), way(140, 1100, 40, 110), way(158, 240, 70, 150)] },
  ],
  volleys: [
    { from: { on: "hearth", where: [0, 0.6, 0] }, to: over(8950, -30, 0), gun: "flak", side: "rim", start: 56, end: 95.5, every: 0.09, spread: [260, 110, 260] },
    { from: { on: "tern", where: [0, 0.6, 0] }, to: over(8900, -20, 60), gun: "pdc", side: "rim", start: 56, end: 96.5, every: 0.07, spread: [160, 60, 160] },
    // The first wave's missiles short out her shield; what is left of them only marks her deck.
    ...salvo(STRIKE, 12, 60.6, 0.3, "ion"),
    ...salvo(COVERS, 10, 68.3, 0.55, "breach", (i) => [0.3 - i * 0.07, 0.5, 0]),
    ...[70.2, 71.4, 73, 74.4, 76, 77.4, 79].map(chased),
    // The second wave: along her plating, and then low, under the deck, where she keeps her fuel.
    ...salvo(SECOND, 7, 87.6, 0.35, "cluster", () => [0.2, 0.2, 0.4]),
    ...salvo(SECOND, 5, 91.2, 0.45, "thermite", () => [0.05, -0.5, 0.3]),
  ],
  blasts: [{ at: 94, where: { on: "hearth", where: [0, 0.2, 0.2] }, size: 12, kind: "kill" }, { at: 107.4, where: over(8800, 120), size: 120, kind: "nuke" }],
  bridge: [
    { from: 34, to: 49, tall: 1.4, side: -0.9, ahead: 0.2, who: "cast.engineer", others: [{ who: "cast.flagcaptain", side: 1.25, ahead: 0.4 }] },
    ...[[106, 122], [132, 152]].map(([from, to]) => ({ from: from!, to: to!, tall: [1.4, 1.1] as const, side: [-0.9, -0.72] as const, ahead: 0.2, who: "cast.engineer", others: [{ who: "cast.flagcaptain", side: 1.25, ahead: 0.4 }] })),
  ],
};
