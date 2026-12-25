// How we die, from where we have always stood, behind his right shoulder. Our fleet holds out ahead of us as long
// as it can, shield and then plate, and goes up one ship after the next. Then ours does, from the bow back to the glass. He watches all of it. He never turns round.
import type { Staging, Volley } from "../staging.ts";
import { rows } from "./rows.ts";

export const WHITE = 103;
const LINE = [
  { id: "vigil", at: [1150, 20, -130], dies: 14 }, { id: "resolute", at: [1300, 110, 420], dies: 30.5 }, { id: "calder", at: [820, -10, 250], dies: 46 },
  { id: "vanguard", at: [1000, 150, 90], dies: 58 }, { id: "tallis", at: [640, 30, -20], dies: 72 },
] as const;
const theirs = (to: string, start: number, end: number, z: number): Volley => ({ from: [4600, 190, z], to: { on: to }, gun: "bolt", side: "rim", size: 3, start, end, every: 0.4, spread: [60, 20, 40] });
/** Up our own foredeck to the window, each nearer than the last, bigger, and sooner after it. */
const DECK = Array.from({ length: 12 }, (_, i) => ({ at: 84 + 18.1 * (1 - (1 - i / 12) ** 1.6), x: 1 - i * 0.042, y: 0.7 + i * 0.09, z: ((i * 7) % 5) * 0.34 - 0.68 }));

export const lost: Staging = {
  sky: { deep: "#02040a", dust: "#121d30", glow: "#0c1422", sun: [-0.55, 0.4, -0.5], sunTint: "#b8ccee", sunSize: 0.4, fill: 0.1 },
  grade: { exposure: 1.15, dark: "#1a2a44", light: "#ffeedd", bleach: 0.2 }, hand: 0.16,
  actors: [
    ...LINE.map(({ id, at, dies }, i) => ({ id, kind: "destroyer" as const, at, vel: [4, 0, 0] as const, turn: [i % 2 ? 0.1 : -0.08, 0, 0] as const, drive: 0.6, shield: { until: dies - 9, failing: 8 }, armor: dies - 1.6, dark: dies + 0.3, breaks: { at: dies, cuts: i % 2 ? [-0.2, 0.3] : [0.05], apart: 0.45, lead: 2.4, how: (["spine", "magazine", "burn", "magazine", "spine"] as const)[i]! } })),
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], vel: [4, 0, 0], shield: { until: 82, failing: 18 }, trips: 87.5, power: { cores: 2, plan: [{ at: -10, shield: 0.7, drive: 0.5, guns: 0.5 }, { at: 40, shield: 1, drive: 0.1, guns: 0.9 }, { at: 71, shield: 1.55, drive: 0, guns: 0.4 }, { at: 82, shield: 0, drive: 0, guns: 1 }] }, dark: WHITE, wounds: DECK.slice(0, 10).map((d) => ({ at: d.at, where: [d.x * 0.9, 0.4, d.z * 0.5] as const, size: 22 })) },
  ],
  ranks: [{ id: "them", kind: "carrier", at: rows([5200, 330, 100], [3, 3, 9], [600, 210, 430], 0.4), yaw: Math.PI, vel: [-12, 0, 0], lamps: { from: -20, over: 4 }, drive: { from: -20, k: 0.4, wave: 0 } }],
  volleys: [
    ...LINE.map((s, i) => theirs(s.id, s.dies - 28, s.dies - 6, (i - 2) * 400)),
    { ...theirs("flagship", 42, WHITE - 3, 300), to: { on: "flagship", where: [0.75, 1.6, 0.5] }, every: 0.7, miss: true, spread: [160, 80, 260] },
    // On our own shield, out past the glass, until it has had enough.
    { ...theirs("flagship", 48, 77, -200), to: { on: "flagship", where: [0.8, 0.5, 0] }, every: 1.9, spread: [30, 10, 30] },
    // Missiles last: they are close enough to pick what they hit.
    ...[-1, 0, 1].map((n): Volley => ({ from: [4400, 220, n * 500], to: { on: "flagship", where: [0.7 - (n + 1) * 0.25, 0.4, n * 0.4] }, gun: "missile", tip: (["thermite", "breach", "cluster"] as const)[n + 1]!, side: "rim", start: 62 + n * 2, end: 82, every: 3.4, spread: [40, 14, 60], downed: 0.35, size: 1.6 })),
    // And ours, all the time.
    ...LINE.map((s, i): Volley => ({ from: { on: s.id, where: [0.6, 0.3, 0] }, to: [4700, 240, (i - 2) * 420], gun: "phase", side: "navy", start: s.dies - 11, end: s.dies - 8, every: 1 })),
    ...[44, 50, 56, 63, 69, 75].map((start, i): Volley => ({ from: { on: "flagship", where: [0.6, 0.4, i % 2 ? 0.2 : -0.2] }, to: [4800, 260, 700 - i * 260], gun: i % 3 ? "ballista" : "phase", side: "navy", start, end: start + 2.4, every: 0.7, size: 1.2, spread: [40, 40, 90] })),
  ],
  blasts: [...DECK.map((d, i) => ({ at: d.at, where: { on: "flagship", where: [d.x, d.y, d.z] as const }, size: 9 + i * 0.7, kind: "kill" as const })), { at: WHITE, where: { on: "flagship", where: [0.56, 1.95, 0] }, size: 34, kind: "nuke" }],
  boards: [{ from: 67, to: 77.6, on: "flagship" }],
  bridge: ([[0, 24, 2.1, 1.7, -1.15, -1], [36, 66, 1.7, 1.4, -1, -0.86], [78, 110, 1.45, 1.15, -0.88, -0.76]] as const).map(([from, to, a, b, c, d]) => ({ from, to, tall: [a, b] as const, side: [c, d] as const, alarm: 34, others: [{ who: "cast.flagcaptain", side: 1.35, ahead: 0.3 }] })),
};
