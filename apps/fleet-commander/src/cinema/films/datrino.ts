// Datrino, count us: no sun, no moon. The Vox speaks to every ship, and all of hers light their lamps. He has ours put
// out, lets them come, and then every beam we have comes out of the dark at once. They do not stop for it. When the shields
// are gone the rods go in, every one through the same plate of the big one, until her magazine is open.
import type { Staging, Volley } from "../staging.ts";
import { rows } from "./rows.ts";

/** Seconds of the world: our lamps are out; every gun at once; each of theirs loses her shield, her plate, and herself. */
const OUT = 32, FIRE = 66, BARE = 88, THIN = 110, ENDS = 114.4, NEXT = [93, 116, 121.6] as const;
/** How much further off than a man could see they are: we fire at lamps, fifty kilometers away. */
const OFF = 4000;
const OURS = ["flagship", "vigil", "resolute", "calder"] as const;
/** Two ships' beams on one of theirs, handed from one to the other so that it is never let up. */
const beams = (on: string, i: number): Volley[] => Array.from({ length: 5 }, (_, n) => ({ from: { on, where: [0.45 - n * 0.15, 0.3, 0.8] }, to: { on: i % 2 ? "gull" : "lantern", where: [0.4 - n * 0.2, 0.1, -0.2] }, gun: "phase", side: "navy", start: FIRE + 0.1 + i * 0.16 + n * 5.2, end: FIRE + 3.4 + i * 0.16 + n * 5.2, every: 1, size: 1 + n * 0.08 }));
/** All of them through one plate. */
const TILE = [0.12, 0.02, -0.4] as const;
const rods = (on: string, i: number): Volley[] => Array.from({ length: 6 }, (_, n) => ({ from: { on, where: [0.5 - n * 0.16, 0.3, 0.9] }, to: { on: "lantern", where: TILE }, gun: "ballista", side: "navy", fast: 4200, size: 1, start: BARE + 1.8 + i * 0.7 + n * 3.6, end: BARE + 1.81 + i * 0.7 + n * 3.6, every: 9, spread: [4, 3, 4] }));
/** And they give it back: at where they think we are. */
const answer = (on: string, i: number): Volley[] => [0.5, 0.1, -0.35].map((x, k) => ({ from: { on, where: [x, 0.3, -0.5] }, to: { on: OURS[(i + k) % 2]!, where: [0.4 - k * 0.3, 1.6 + k, 0.6] }, gun: "bolt", side: "rim", fast: 1900, size: 2.2, miss: true, start: FIRE + 13 + i * 0.6 + k * 0.4, end: i ? 119 : 112, every: 0.9, spread: [150, 60, 60] }));
const beyond = (on: string, i: number): Volley => ({ from: { on, where: [0, 0.4, 0.9] }, to: [900 + i * 260, 60, 3300 + OFF], gun: "missile", tip: (["nova", "cluster", "breach", "thermite"] as const)[i]!, side: "navy", size: 2.6, start: FIRE + 12 + i * 1.1, end: 136, every: 2.4, spread: [1700, 190, 500], downed: 0.15 });

export const datrino: Staging = {
  sky: { deep: "#020306", dust: "#121a26", glow: "#16233a", sun: [-0.5, 0.42, -0.7], sunTint: "#4a5f86", sunSize: 0.01, fill: 0.16, stars: 0.12 },
  grade: { exposure: 1.45, dark: "#16263e", light: "#f2f4ff", bleach: 0.2 }, hand: 0.1,
  actors: [
    // Lamps out one ship after the next, the flagship last to be asked twice.
    ...OURS.map((id, i) => ({ id, kind: i ? "destroyer" as const : "dreadnought" as const, at: [i ? 520 - i * 470 : 520, i ? -20 : 0, i ? 30 : 0] as const, vel: [5, 0, 0] as const, drive: 0.4, strain: [{ from: OUT + 1.6 + i * 1.7, to: 900, by: 0.97 }], shield: { until: 1e4 } })),
    { id: "lantern", kind: "carrier", at: [500, 10, 1880 + OFF], vel: [2, 0, -9], turn: [Math.PI / 2, 0, 0], shield: { until: BARE, failing: 12 }, armor: THIN, dark: ENDS + 0.4, breaks: { at: ENDS, cuts: [-0.25, 0.25], apart: 0.4, lead: 3, how: "magazine" },
      power: { cores: 2, plan: [{ at: -10, shield: 0.5, drive: 0.6, guns: 0.2 }, { at: FIRE + 2, shield: 1, drive: 0.5, guns: 0.5 }, { at: BARE, shield: 0, drive: 0.7, guns: 1 }] } },
    { id: "gull", kind: "cruiser", at: [50, -30, 1790 + OFF], vel: [2, 0, -9], turn: [Math.PI / 2 + 0.08, 0, 0], drive: 0.6, shield: { until: NEXT[0], failing: 11 }, armor: NEXT[1], dark: NEXT[2] + 0.4, breaks: { at: NEXT[2], cuts: [-0.1], apart: 0.4, lead: 2.4, how: "spine" } },
  ],
  ranks: [
    { id: "count", kind: "cruiser", at: rows([600, 60, 3500 + OFF], [13, 3, 4], [330, 190, 420], 0.36), yaw: Math.PI / 2, vel: [0, 0, -9], lamps: { from: 13, over: 14, k: 3.4 }, out: { from: FIRE + 32, over: 38, share: 0.72 }, drive: { from: 0, k: 0.4, wave: 0 } },
    { id: "us", kind: "carrier", at: rows([600, 130, 4400 + OFF], [7, 2, 2], [620, 300, 600], 0.36), yaw: Math.PI / 2, vel: [0, 0, -9], lamps: { from: 16, over: 13, k: 2.4 }, out: { from: FIRE + 38, over: 35, share: 0.6 }, drive: { from: 0, k: 0.4, wave: 0 } },
  ],
  volleys: [...OURS.flatMap(beams), ...OURS.flatMap(rods), ...OURS.map(beyond), ...["lantern", "gull"].flatMap(answer),
    ...[95, 98.4, 102, 105.6, 109, 113, 117.6, 119.4].map((start, i): Volley => ({ from: { on: i % 2 ? "calder" : "resolute", where: [0.3, 0.4, 0.8] }, to: { on: "gull", where: [0.3 - (i % 4) * 0.2, 0, -0.3] }, gun: "ballista", side: "navy", fast: 4200, start, end: start + 0.01, every: 9, spread: [6, 4, 4] }))],
  blasts: Array.from({ length: 22 }, (_, i) => ({ at: FIRE + 30 + i * 1.9, where: [((i * 397) % 3300) - 950, ((i * 131) % 330) - 90, 2500 + OFF + ((i * 211) % 900)] as const, size: 17 + (i % 4) * 7, kind: "kill" as const })),
  softShields: true,
  bridge: [
    { from: 14, to: 33, tall: [1.9, 1.5], side: [-1.15, -0.95], others: [{ who: "cast.flagcaptain", side: 1.4, ahead: 0.3 }] },
    { from: 52, to: 67, tall: [1.5, 1.2], side: [-0.95, -0.78], others: [{ who: "cast.flagcaptain", side: 1.4, ahead: 0.3 }] },
    { from: 130, to: 154, tall: [1.3, 1.9], side: [-0.85, -1.15], others: [{ who: "cast.flagcaptain", side: 1.4, ahead: 0.3 }] },
  ],
};
