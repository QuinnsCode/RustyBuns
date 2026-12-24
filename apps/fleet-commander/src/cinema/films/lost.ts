// How we die: one shot, from where we have always stood, behind his right shoulder. Our fleet holds out ahead of us as long
// as it can, shield and then plate, and goes up one ship after the next. Then ours does, from the bow back to the glass. He watches all of it. He never turns round.
import type { Staging, Volley } from "../staging.ts";
import { rows } from "./rows.ts";

export const WHITE = 86.5;
const LINE = [
  { id: "vigil", at: [1150, 20, -130], dies: 14 }, { id: "resolute", at: [1300, 110, 420], dies: 28 }, { id: "calder", at: [820, -10, 250], dies: 40 },
  { id: "vanguard", at: [1000, 150, 90], dies: 50 }, { id: "tallis", at: [640, 30, -20], dies: 58 },
] as const;
const theirs = (to: string, start: number, end: number, z: number): Volley => ({ from: [4600, 190, z], to: { on: to }, gun: "bolt", side: "rim", size: 3, start, end, every: 0.4, spread: [60, 20, 40] });
/** Up our own foredeck to the window, each nearer than the last, bigger, and sooner after it. */
const DECK = Array.from({ length: 12 }, (_, i) => ({ at: 67 + 18.5 * (1 - (1 - i / 12) ** 1.6), x: 1 - i * 0.042, y: 0.7 + i * 0.09, z: ((i * 7) % 5) * 0.34 - 0.68 }));

export const lost: Staging = {
  sky: { deep: "#02040a", dust: "#121d30", glow: "#0c1422", sun: [-0.55, 0.4, -0.5], sunTint: "#b8ccee", sunSize: 0.4, fill: 0.1 },
  grade: { exposure: 1.15, dark: "#1a2a44", light: "#ffeedd", bleach: 0.2 }, hand: 0.16,
  actors: [
    ...LINE.map(({ id, at, dies }, i) => ({ id, kind: "destroyer" as const, at, vel: [4, 0, 0] as const, turn: [i % 2 ? 0.1 : -0.08, 0, 0] as const, drive: 0.6, shield: { until: dies - 9, failing: 8 }, armor: dies - 1.6, dark: dies + 0.3, breaks: { at: dies, cuts: i % 2 ? [-0.2, 0.3] : [0.05], apart: 0.45, lead: 2.4, how: (["spine", "magazine", "burn", "magazine", "spine"] as const)[i]! } })),
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], vel: [4, 0, 0], drive: 0.5, shield: { until: 66, failing: 14 }, trips: 71, dark: WHITE, wounds: DECK.slice(0, 10).map((d) => ({ at: d.at, where: [d.x * 0.9, 0.4, d.z * 0.5] as const, size: 22 })) },
  ],
  ranks: [{ id: "them", kind: "carrier", at: rows([5200, 330, 100], [3, 3, 9], [600, 210, 430], 0.4), yaw: Math.PI, vel: [-12, 0, 0], lamps: { from: -20, over: 4 }, drive: { from: -20, k: 0.4, wave: 0 } }],
  volleys: [
    ...LINE.map((s, i) => theirs(s.id, s.dies - 28, s.dies - 6, (i - 2) * 400)),
    { ...theirs("flagship", 34, WHITE - 3, 300), to: { on: "flagship", where: [0.75, 1.6, 0.5] }, every: 0.7, miss: true, spread: [160, 80, 260] },
    // On our own shield, out past the glass, until it has had enough.
    { ...theirs("flagship", 40, 60, -200), to: { on: "flagship", where: [0.8, 0.5, 0] }, every: 1.9, spread: [30, 10, 30] },
  ],
  blasts: [...DECK.map((d, i) => ({ at: d.at, where: { on: "flagship", where: [d.x, d.y, d.z] as const }, size: 9 + i * 0.7, kind: "kill" as const })), { at: WHITE, where: { on: "flagship", where: [0.56, 1.95, 0] }, size: 34, kind: "nuke" }],
  bridge: [{ from: 0, to: 90, tall: [2.1, 1.3], side: [-1.15, -0.8], alarm: 29, others: [{ who: "cast.flagcaptain", side: 1.5, ahead: 0.3 }] }],
};
