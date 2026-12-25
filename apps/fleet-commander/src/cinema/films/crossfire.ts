// "The crossfire": two lines come on bows first from a long way off, turn broadside a few hundred units apart, and everybody
// smaller is caught in between. Three layers, near, middle and far in every shot, and what one does the others pay for:
// a frigate takes the beam meant for our open bays; bombers run in along a cruiser's flank where the carrier can't shoot;
// that cruiser dies and drifts across her own friends' fire, and both must turn; a corvette slips between two of ours and
// neither dares; a tender docks under fire; and our fighters use the breaking hull to shake off theirs.
import type { Vec } from "../fx.ts";
import { smooth, type Staging, type Volley } from "../staging.ts";
import { adrift, behind, beside, between, helm, over, round, track, type Way } from "../weave.ts";
import { CORE_GRADE } from "./core.ts";

/** Seconds: broadside; the frigate is in the way; the cruiser's drives go; she breaks. */
export const LEVEL = 32, SCREEN = 41.5, LOST = 54, BROKE = 80;
const END = 112, PACE = 9;
/** Both lines run the same way, and from far apart come together: `x` along the line, from this `z` in to that one. */
const line = (x: number, y: number, far: number, near: number, late = 0): Way => (t) => [x + PACE * t, y, near + (far - near) * (1 - smooth((t + 6 - late) / (LEVEL + 6)))];
const flagship = line(0, 0, 1300, 240), vigil = line(445, 46, 1420, 285, 1), calder = line(-440, -34, 1440, 300, 2);
const openHand = line(-50, 70, -1500, -470, 2), tidewall = line(-330, 6, -1330, -285, 1), harrow0 = line(130, -26, -1300, -260), chance0 = line(410, -8, -1340, -235, 1);
/** Hit, she slides back down her own line and across it, between her friends' guns and us. */
const chance = adrift(chance0, LOST, [-9.5, 0.6, 5.2]);
const harrow: Way = (t) => { const p = harrow0(t), k = smooth((t - 56) / 14); return [p[0] - 20 * k, p[1] - 34 * k, p[2] - 120 * k]; };
/** Tidewall is coming up the line to take her place, and has to climb over a friend who has just turned across her bow. */
const tide = round(over(tidewall, beside(tidewall, [310, 0, 10]), 54, 82), harrow, 100, [0, 1, 0.25]);
const anchor = over(beside(flagship, [330, 40, -150]), between(beside(flagship, [-20, -30, 0]), openHand, 0.27), 35, SCREEN);
/** She stops the beam, and it is the last thing she does under power. */
const stopped = adrift(anchor, 47, [-1.4, -2.4, 1.6]);
const shoal = over(beside(calder, [104, 44, -120]), between(calder, tide, 0.24), 62, 70);
const gull = ((): Way => { const own = (off: readonly (readonly [number, number, number, number])[]): Way => (t) => { const i = Math.max(0, off.findLastIndex((p) => p[0] <= t)), a = off[i]!, b = off[i + 1] ?? a, k = b === a ? 0 : (t - a[0]) / (b[0] - a[0]); return [PACE * t + a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; }; const legs = own([[0, 560, 30, -1300], [30, 560, 30, -330], [56, 520, 24, -190], [63, 292, 16, 60], [71, 292, 20, 440], [80, 420, 60, 900], [112, 900, 200, 2200]]); return (t) => { let s: Vec = [0, 0, 0]; for (let i = -4; i <= 4; i++) { const p = legs(t + i * 0.7); s = [s[0] + p[0] / 9, s[1] + p[1] / 9, s[2] + p[2] / 9]; } return s; }; })();
const docks = over(over(line(-760, -60, 1900, 860), beside(calder, [-20, -20, 210]), 38, 64), beside(calder, [-6, -6, 100]), 62, 75);

/** Bows on to the other line, then broadside to it. */
const about = (yaw: number, late = 0, ...then: readonly (readonly [number, number, number?])[]) => helm([[8 + late, yaw], [36 + late, 0], ...then], -6, END);
const OURS = 76, THEIRS = -76;

/** Craft on their way through all of it. */
const shadow = behind(harrow, (t) => { const p = openHand(t); return [p[0] + 120, p[1] + 60, p[2]]; }, 46);
const legs = (points: readonly (readonly [t: number, way: Way, off: Vec])[]): Staging["flights"] extends readonly (infer F)[] | undefined ? F extends { path: infer P } ? P : never : never => points.map(([t, way, off]) => { const p = way(t); return [t, p[0] + off[0], p[1] + off[1], p[2] + off[2]] as const; });
const HOLE: Way = (t) => chance(t);

const guns = (from: string, to: string, side: "navy" | "rim", start: number, end: number, every: number, x = 0.2, more: Partial<Volley> = {}): Volley => ({ from: { on: from, where: [x, 0.4, side === "navy" ? -0.4 : 0.4] }, to: { on: to }, gun: "bolt", side, start, end, every, size: 1.5, spread: [24, 9, 14], ...more });
const beam = (from: string, to: string, start: number, end: number, where: Vec = [0, 0.3, 0.6], more: Partial<Volley> = {}): Volley => ({ from: { on: from, where: [0.3, 0.3, -0.4] }, to: { on: to, where }, gun: "phase", side: "navy", start, end, every: 1, ...more });
/** Two of ours with somebody of theirs between them: both stop, and start again when she is out. */
const HELD = [64.8, 69.4] as const;
const guard = (from: string, to: string, side: "navy" | "rim", start: number, end: number, x: number, z: number, every = 0.07): Volley => ({ from: { on: from, where: [x, 0.4, z] }, to: { on: to }, gun: "pdc", side, start, end, every, spread: [16, 8, 16] });

export const crossfire: Staging = {
  sky: { deep: "#030711", dust: "#1b2338", glow: "#131b2c", sun: [-0.45, 0.5, 0.3], sunTint: "#ffe2bd", sunSize: 1.4, fill: 0.24 },
  grade: { ...CORE_GRADE, exposure: 1.08 }, hand: 0.22,
  actors: [
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: track(flagship, -6, END), steers: helm([[19, OURS], [42, 0]], -6, END), heavy: 1, drive: 0.7, shield: { until: 1e4 }, power: { cores: 2, plan: [{ at: -10, shield: 0.7, drive: 1, guns: 0.2 }, { at: 24, shield: 0.8, drive: 0.3, guns: 0.9 }] } },
    { id: "vigil", kind: "destroyer", at: [0, 0, 0], path: track(vigil, -6, END), steers: about(OURS, 1), heavy: 1, shield: { until: 1e4 }, power: { cores: 1, plan: [{ at: -10, shield: 0.3, drive: 0.7, guns: 0 }, { at: 26, shield: 0.4, drive: 0.1, guns: 0.5 }] } },
    { id: "calder", kind: "destroyer", at: [0, 0, 0], path: track(calder, -6, END), steers: about(OURS, 2), heavy: 1, shield: { until: 57, failing: 16 }, armor: 1e4, power: { cores: 1, plan: [{ at: -10, shield: 0.3, drive: 0.7, guns: 0 }, { at: 28, shield: 0.9, drive: 0.1, guns: 0 }] }, wounds: [{ at: 58.5, where: [0.1, 0.3, -0.5], size: 12 }, { at: 60.4, where: [-0.4, 0.2, -0.5], size: 10 }] },
    { id: "anchor", kind: "frigate", at: [0, 0, 0], path: track(stopped, -6, END), steers: about(OURS, -2, [40, 14]), heavy: 1, spin: [0.012, 0.004, 0.02], shield: { until: 44.6, failing: 5 }, armor: 45.6, dark: 47, wounds: [{ at: 45.7, where: [0.1, 0.2, -0.6], size: 12 }, { at: 46.5, where: [-0.4, 0.1, -0.5], size: 10 }] },
    { id: "shoal", kind: "frigate", at: [0, 0, 0], path: track(shoal, -6, END), steers: about(OURS, 0, [60, 0], [66, 30], [74, 0]), heavy: 1, shield: { until: 1e4 } },
    { id: "patience", kind: "tender", at: [0, 0, 0], path: track(docks, -6, END), heavy: 1.5, drive: 0.5 },
    { id: "open-hand", kind: "carrier", at: [0, 0, 0], path: track(openHand, -6, END), steers: about(THEIRS, 1), heavy: 1, shield: { until: 57.6, failing: 8 }, armor: 1e4, wounds: [{ at: 60, where: [0.2, 0.4, 0.5], size: 15 }, { at: 60.9, where: [-0.4, 0.3, 0.5], size: 13 }] },
    { id: "harrow", kind: "cruiser", at: [0, 0, 0], path: track(harrow, -6, END), steers: about(THEIRS, 0, [55, 0], [65, 44, -8], [86, 10]), heavy: 1, shield: { until: 1e4 } },
    { id: "tidewall", kind: "bulwark", at: [0, 0, 0], path: track(tide, -6, END), steers: about(THEIRS, 1, [58, 0], [68, -10, 14], [84, 0]), heavy: 1, shield: { until: 1e4 } },
    { id: "chance", kind: "cruiser", at: [0, 0, 0], path: track(chance, -6, END), steers: about(THEIRS), heavy: 1, spin: [-0.02, 0.003, 0.014], shield: { until: 42, failing: 9 }, armor: 52, dark: LOST, breaks: { at: BROKE, cuts: [0.06], apart: 1.5, lead: 2.6, how: "magazine" }, wounds: [{ at: 52.6, where: [-0.5, 0.2, 0.5], size: 14 }, { at: 53.6, where: [-0.8, 0.1, 0.3], size: 16 }, { at: 55, where: [0.3, 0.3, 0.5], size: 12 }] },
    { id: "gull", kind: "corvette", at: [0, 0, 0], path: track(gull, -6, END), drive: 0.3, shield: { until: 1e4 } },
  ],
  volleys: [
    // Long shots on the way in, walked on. Then everything.
    beam("flagship", "harrow", 23.5, 27, [0.2, 0.2, 0.5], { stray: 90 }), beam("vigil", "chance", 28, 33, [0.3, 0.2, 0.5], { stray: 60 }), beam("vigil", "chance", 35, 41.5, [-0.2, 0.2, 0.5]), beam("flagship", "tidewall", 31, 35), beam("flagship", "open-hand", 48.5, 57.4, [0.2, 0.4, 0.4]),
    guns("vigil", "chance", "navy", 29, 53, 0.55), { ...guns("vigil", "chance", "navy", 51.8, 54, 0.9), gun: "ballista", size: 1.3, spread: [18, 4, 4] },
    guns("flagship", "harrow", "navy", 30, 96, 0.7), guns("flagship", "tidewall", "navy", 30.4, 96, 0.8, -0.4), guns("calder", "tidewall", "navy", 31, 56, 0.9),
    // Hers stop when a friend is in the way.
    guns("harrow", "flagship", "rim", 30, 61, 0.55), guns("harrow", "vigil", "rim", 30.6, 58, 0.9, -0.3), guns("chance", "vigil", "rim", 30.3, 52, 0.6),
    guns("tidewall", "calder", "rim", 30.5, 66, 0.5, 0.3, { size: 2 }), guns("tidewall", "shoal", "rim", 68.5, 96, 0.55, 0.3, { size: 2 }), guns("tidewall", "patience", "rim", 60, 94, 0.75, -0.2, { miss: true, spread: [70, 40, 60] }),
    // Meant for the open bays under us; then the frigate is there.
    { ...beam("open-hand", "flagship", 36.4, SCREEN - 0.6, [0, -0.5, -0.5]), side: "rim", from: { on: "open-hand", where: [0.4, 0.4, 0.4] } }, { ...beam("open-hand", "anchor", SCREEN - 0.6, 46.6, [0, 0.2, -0.5]), side: "rim", from: { on: "open-hand", where: [0.4, 0.4, 0.4] }, size: 1.4 },
    // The carrier's own guards have a friend's hull between them and the bombers.
    guard("open-hand", "harrow", "rim", 49, 52, 0.3, 0.5, 0.12),
    ...([["vigil", -0.5, -0.4], ["vigil", -0.6, 0.4], ["flagship", 0.8, -0.3], ["flagship", 0.6, 0.4]] as const).flatMap(([on, x, z]) => [guard(on, "gull", "navy", 57, HELD[0], x, z), guard(on, "gull", "navy", HELD[1] + 1, 78, x, z)]),
    ...[0.5, -0.3].map((x) => guard("shoal", "tidewall", "navy", 66, 90, x, -0.4, 0.09)),
  ],
  launches: [{ kind: "tubes", id: "bats", from: "flagship", role: "interceptor", at: 21.4, salvos: 2, every: 1.8, until: 29.6 }],
  patrols: [{ id: "loose", from: "open-hand", role: "interceptor", count: 6, over: true }],
  flights: [
    { id: "mauls", side: "navy", role: "bomber", count: 10, flock: true, spread: [16, 5, 5], path: legs([[36, flagship, [330, 10, 60]], [44, harrow, [250, 6, 190]], [48.5, shadow, [110, -4, 12]], [52, shadow, [20, -4, 4]], [55.5, shadow, [-85, -2, 2]], [58.4, openHand, [30, 34, 70]], [61, openHand, [-130, 90, -70]], [70, openHand, [-500, 260, -500]]]), lost: { count: 2, from: 57.4, to: 60 } },
    { id: "darts", side: "navy", role: "interceptor", count: 10, flock: true, spread: [10, 6, 6], path: legs([[60, vigil, [260, 90, 60]], [74, HOLE, [330, 60, 110]], [80, HOLE, [170, 24, 60]], [85.4, HOLE, [6, 2, 2]], [89, HOLE, [-120, -10, -50]], [97, HOLE, [-420, 60, 60]], [110, HOLE, [-900, 160, 200]]]) },
    { id: "hornets", side: "rim", role: "interceptor", count: 10, flock: true, spread: [16, 9, 9], path: legs([[60, chance0, [360, 80, -200]], [75.6, HOLE, [340, 64, 112]], [81.6, HOLE, [176, 28, 62]], [87, HOLE, [14, 6, 8]], [90.6, HOLE, [-120, 30, 30]], [98, HOLE, [-300, 200, -200]], [110, HOLE, [-600, 300, -900]]]), lost: { count: 7, from: 85.6, to: 88.6 } },
  ],
  blasts: [...[58.6, 59.1, 59.7, 60.3].map((at, i) => ({ at, where: { on: "open-hand", where: [0.5 - i * 0.3, 0.6, 0.5] as const }, size: 9 }))],
  wreck: [{ at: [500, -30, 0], spread: [700, 90, 130], count: 90, size: 4 }, { at: [560, -20, 40], spread: [600, 80, 150], count: 70, size: 4, side: "navy" }],
  pods: [0, 1, 2, 3].map((i) => { const p = chance(BROKE), at = 82 + i * 1.1; return { id: `pod${i}`, at: [p[0] + 30 - i * 26 - 9 * BROKE, p[1] - 14 - i * 5, p[2] + 20 + i * 9 - BROKE * (2 + i * 0.3)], vel: [9, -0.4, 2 + i * 0.3], from: at, every: 1.7 }; }),
  bridge: [{ from: 11, to: 21, tall: [1.7, 1.45], side: [-1, -0.88], others: [{ who: "cast.flagcaptain", side: 1.5, ahead: 0.8 }] }],
};
