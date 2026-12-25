// The armada: he is an admiral, and the whole line is his. We go down the middle of it, between ships in rows as far as
// there is light, still behind his right shoulder. Then their drives light, and they jump, rank after rank.
import { rows } from "./rows.ts";
import type { Rank, Staging } from "../staging.ts";

export const GO = 78;
const LAMPS = { from: -30, over: 1 }, wave = (from: number, k = 0.8) => ({ from, k, wave: 0.0014 });
const wall = (id: string, kind: Rank["kind"], z: number, y: number, n: readonly [number, number, number], apart: readonly [number, number, number], x: number): Rank => ({ id, kind, at: rows([x, y, z], n, apart, 0.02), yaw: 0, lamps: LAMPS, drive: wave(62), leaves: { from: GO + Math.abs(z) / 700, over: 15 } });

export const armada: Staging = {
  sky: { deep: "#04070f", dust: "#23324c", glow: "#142440", sun: [0.62, 0.3, -0.6], sunTint: "#fff0d8", sunSize: 3, fill: 0.28 },
  world: { at: [21000, -13500, 9000], r: 11500, land: "#5a5648", sea: "#16364e", air: "#9cc8ff", seed: 11.3 },
  grade: { exposure: 1.02, dark: "#22385a", light: "#fff4e2", bleach: 0.18 }, hand: 0.08,
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], vel: [15, 0, 0], drive: 0.5 },
    { id: "vigil", kind: "destroyer", at: [-420, -90, 300], vel: [15, 0, 0], drive: 0.5 },
    { id: "resolute", kind: "destroyer", at: [-420, -90, -300], vel: [15, 0, 0], drive: 0.5 },
  ],
  ranks: [
    ...[-1, 1].flatMap((s) => [
      wall(`line-${s}`, "dreadnought", s * 620, -30, [13, 1, 1], [640, 1, 1], 3300),
      wall(`second-${s}`, "destroyer", s * 1150, 90, [20, 3, 2], [400, 210, 330], 3300),
      wall(`screen-${s}`, "frigate", s * 1900, 30, [24, 5, 3], [330, 170, 260], 3400),
    ]),
    wall("far", "destroyer", 0, 640, [10, 1, 7], [640, 1, 300], 4600),
  ],
  flights: [
    { id: "salute", flock: true, side: "navy", role: "interceptor", count: 60, spread: [130, 12, 170], path: [[36, 3600, 330, 40], [45, 1500, 240, 20], [54, -900, 260, 0]] },
    { id: "mauls", flock: true, side: "navy", role: "bomber", count: 40, spread: [110, 10, 260], path: [[38, 4200, 430, -60], [48, 1500, 330, -40], [58, -900, 350, 0]] },
    // Down between the ranks, over one ship and under the next.
    { id: "darts", flock: true, side: "navy", role: "interceptor", count: 15, spread: [26, 9, 34], path: [[48, 900, 150, -200], [51, 1650, 60, -330], [54, 2450, 210, -300], [57, 3250, 70, -240], [60, 4050, 260, -60], [63, 4900, 700, 200]] },
  ],
  bridge: [
    { from: 14, to: 38, tall: [2.2, 1.7], side: [-1.15, -1], wears: "uni.navy.flag", others: [{ who: "cast.flagcaptain", side: 1.35, ahead: 0.2 }] },
    { from: 60, to: 78, tall: [1.6, 1.25], side: [-0.98, -0.8], wears: "uni.navy.flag", others: [{ who: "cast.flagcaptain", side: 1.2, ahead: 0.2 }] },
    { from: 99, to: 120, tall: [1.3, 2.4], side: [-0.82, -1.1], wears: "uni.navy.flag", others: [{ who: "cast.flagcaptain", side: 1.5, ahead: 0.2 }] },
  ],
};
