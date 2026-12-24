// The armada: he is an admiral, and the whole line is his. We go down the middle of it, between ships in rows as far as
// there is light, still behind his right shoulder. Then their drives light, and they jump, rank after rank.
import { rows } from "./sail.ts";
import type { Rank, Staging } from "../staging.ts";

export const GO = 64;
const LAMPS = { from: -30, over: 1 }, wave = (from: number, k = 0.8) => ({ from, k, wave: 0.0014 });
const wall = (id: string, kind: Rank["kind"], z: number, y: number, n: readonly [number, number, number], apart: readonly [number, number, number], x: number): Rank => ({ id, kind, at: rows([x, y, z], n, apart, 0.02), yaw: 0, lamps: LAMPS, drive: wave(44), leaves: { from: GO + Math.abs(z) / 900, over: 9 } });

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
    { id: "salute", side: "navy", role: "interceptor", count: 60, spread: [130, 8, 170], path: [[29, 3600, 330, 40], [38, 1500, 240, 20], [47, -900, 260, 0]] },
    { id: "mauls", side: "navy", role: "bomber", count: 40, spread: [110, 8, 260], path: [[31, 4200, 430, -60], [41, 1500, 330, -40], [51, -900, 350, 0]] },
  ],
  bridge: [
    { from: 14, to: 31, tall: [2.2, 1.7], side: [-1.15, -1], wears: "uni.navy.flag", others: [{ who: "cast.flagcaptain", side: 1.55, ahead: 0.2 }] },
    { from: 43, to: 62, tall: [1.6, 1.25], side: [-0.98, -0.8], wears: "uni.navy.flag", others: [{ who: "cast.flagcaptain", side: 1.55, ahead: 0.2 }] },
    { from: 74, to: 90, tall: [1.3, 2.4], side: [-0.82, -1.1], wears: "uni.navy.flag" },
  ],
};
