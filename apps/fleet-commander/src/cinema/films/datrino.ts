// Datrino, count us: no sun, no moon. The Vox speaks to every ship, and all of hers light their lamps. He has ours put
// out, lets them come, and opens fire from the dark, broadside on, close.
import type { Staging, Volley } from "../staging.ts";
import { rows } from "./rows.ts";

const FIRE = 56;
const OURS = ["flagship", "vigil", "resolute", "calder"] as const;
const DARK = [{ from: 31, to: 900, by: 0.97 }];
/** Every gun down one side, at once. */
const broadside = (on: string, i: number): Volley[] => [0.6, 0.35, 0.1, -0.15, -0.4].map((x, k) => ({ from: { on, where: [x, 0.3, 0.9] }, to: { on: i % 2 ? "gull" : "lantern", where: [x * 0.8, 0, 0] }, gun: "bolt", side: "navy", size: 2.4, start: FIRE + i * 0.12 + k * 0.05, end: FIRE + 13, every: 2.3, spread: [30, 10, 12] }));
const beyond = (on: string, i: number): Volley => ({ from: { on, where: [0, 0.4, 0.9] }, to: [900 + i * 260, 60, 3300], gun: "bolt", side: "navy", size: 2.6, start: FIRE + 1 + i * 0.3, end: FIRE + 16, every: 0.45, spread: [1500, 170, 500] });

export const datrino: Staging = {
  sky: { deep: "#020306", dust: "#121a26", glow: "#16233a", sun: [-0.5, 0.42, -0.7], sunTint: "#4a5f86", sunSize: 0.01, fill: 0.16, stars: 0.12 },
  grade: { exposure: 1.45, dark: "#16263e", light: "#f2f4ff", bleach: 0.2 }, hand: 0.1,
  actors: [
    ...OURS.map((id, i) => ({ id, kind: i ? "destroyer" as const : "dreadnought" as const, at: [i ? 520 - i * 470 : 520, i ? -20 : 0, i ? 30 : 0] as const, vel: [5, 0, 0] as const, drive: 0.4, strain: DARK })),
    { id: "lantern", kind: "carrier", at: [500, 10, 1790], vel: [2, 0, -9], turn: [Math.PI / 2, 0, 0], drive: 0.6, shield: { until: FIRE + 5, failing: 4 }, dark: 66.4, breaks: { at: 66, cuts: [-0.25, 0.25], apart: 0.4, lead: 2, how: "magazine" } },
    { id: "gull", kind: "cruiser", at: [50, -30, 1700], vel: [2, 0, -9], turn: [Math.PI / 2 + 0.08, 0, 0], drive: 0.6, dark: 69, breaks: { at: 68.6, cuts: [-0.1], apart: 0.4, lead: 1.4, how: "spine" } },
  ],
  ranks: [
    { id: "count", kind: "cruiser", at: rows([600, 60, 3400], [13, 3, 4], [330, 190, 420], 0.36), yaw: Math.PI / 2, vel: [0, 0, -9], lamps: { from: 13, over: 14, k: 3.4 }, out: { from: FIRE + 5, over: 22, share: 0.72 }, drive: { from: 0, k: 0.4, wave: 0 } },
    { id: "us", kind: "carrier", at: rows([600, 130, 4300], [7, 2, 2], [620, 300, 600], 0.36), yaw: Math.PI / 2, vel: [0, 0, -9], lamps: { from: 16, over: 13, k: 2.4 }, out: { from: FIRE + 8, over: 20, share: 0.6 }, drive: { from: 0, k: 0.4, wave: 0 } },
  ],
  volleys: [...OURS.flatMap(broadside), ...OURS.map(beyond)],
  blasts: Array.from({ length: 17 }, (_, i) => ({ at: FIRE + 6.5 + i * 1.15, where: [((i * 397) % 3300) - 950, ((i * 131) % 330) - 90, 2500 + ((i * 211) % 900)] as const, size: 17 + (i % 4) * 7, kind: "kill" as const })),
  bridge: [
    { from: 11, to: 31, tall: [1.9, 1.5], side: [-1.15, -0.95], others: [{ who: "cast.flagcaptain", side: 1.4, ahead: 0.3 }] },
    { from: 40, to: 56, tall: [1.5, 1.2], side: [-0.95, -0.78], others: [{ who: "cast.flagcaptain", side: 1.4, ahead: 0.3 }] },
    { from: 71, to: 86, tall: [1.3, 1.9], side: [-0.85, -1.15] },
  ],
};
