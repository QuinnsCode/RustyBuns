// "The Last Breath", the long run: a chase at the very end of our guns' reach. The Open Hand slides from the shadow of
// one rock to the next. We are always far astern and above. Heat rounds, slow and heavy, take the rock away; then a
// beam finds her shield. She has one reactor, and it will hold up a shield or push a ship, not both: under the beam she coasts, and to run she
// lets it thin. We take the rocks away behind her, and then the ones ahead of her that she hasn't got to yet. She goes
// too close under the last, and touches. The reactor trips, and from there only her own way carries her.
import { surface } from "../rocks.ts";
import type { Vec } from "../fx.ts";
import { along, chance, type Rock, type Staging, type Volley } from "../staging.ts";
import { CORE_GRADE } from "./core.ts";

type Way = readonly (readonly [t: number, x: number, y: number, z: number])[];
/** Seconds of the world: she touches; her shield goes; her reactor trips; both have said what they have to say; the end of her. */
export const CLIP = 146, BARE = 152.6, TRIP = 156, FIRES = 206, BROKE = 237.5;
const END = 264, ALONG = 9;

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const points = (at: (t: number) => Vec): Way => Array.from({ length: END + 14 }, (_, i): [number, number, number, number] => [i - 10, ...at(i - 10)]);
/** Under power: long easy curves, half a minute and more to each. */
const steer = (t: number): Vec => [ALONG * t, 12 * Math.sin(t * 0.075 + 0.6), 58 * Math.sin(t * 0.058 + 0.4)];
/** The rock shoves her down and away, over a couple of seconds. */
const shoved = (t: number): Vec => { const on = Math.max(0, t - CLIP), k = on - 1.6 * (1 - Math.exp(-on / 1.6)), p = steer(t); return [p[0] - k * 1.2, p[1] - k * 1.5, p[2] + k * 0.7]; };
const adrift = (() => { const a = shoved(TRIP - 0.05), b = shoved(TRIP + 0.05); return add([0, 0, 0], add(b, a, -1), 10); })();
/** No drives: a straight line, until something is in it. */
const hers = (t: number): Vec => { if (t <= TRIP) return shoved(t); const on = Math.min(t, BROKE) - TRIP, past = Math.max(0, t - BROKE); return add(shoved(TRIP), adrift, on + 1.4 * (1 - Math.exp(-past / 1.4))); };
const RUN = points(hers);
/** Ours: a straight line and one speed. The gap only ever closes. */
const CHASE = points((t) => [-4900 + t * 15.5, 1720 - t * 2.2, 210 - t * 0.6]);
const GUNS: Vec = [180, 40, 0];
const ours = (t: number) => add(along(CHASE, t), GUNS);

/** Shells landing round one side of a rock, one after the other, from where we are then. */
const shelled = (r: Rock, first: number, n: number): NonNullable<Rock["shelled"]> => Array.from({ length: n }, (_, i) => { const at = first + i * 1.3, w = unit(add(ours(at), r.at, -1)); return { at, way: unit([w[0], w[1] + (chance(r.seed + i, 51) - 0.5) * 0.75, w[2] + (chance(r.seed + i, 52) - 0.5) * 0.75]) }; });
/** A rock she goes under at second `t`, its skin `clear` above her. */
const above = (t: number, r: number, seed: number, clear: number, lean = 0): Rock => { const way = unit([0, 1, lean]), rock: Rock = { at: [0, 0, 0], r, seed }; return { ...rock, at: add(hers(t), way, clear + surface(rock, [-way[0], -way[1], -way[2]])) }; };
const broken = (r: Rock, first: number, n: number): Rock => ({ ...r, shelled: shelled(r, first, n), gone: first + (n - 1) * 1.3 + 0.7 });
const ONE = broken(above(3, 104, 12, 62, 0.2), 33, 4), TWO = broken(above(59, 112, 16, 62, -0.25), 89.4, 3), THREE = broken(above(104, 106, 17, 66, 0.22), 128, 3);
/** The end of the tunnel: rocks she hasn't got to, and is counting on. */
const AHEAD = [broken(above(134, 84, 21, 96, -1.1), 131.6, 2), broken(above(141, 78, 23, 104, 1.2), 135.2, 2)];
/** The one she touches: her upper works go along the underside of it. */
export const TOUCHED = above(CLIP + 0.6, 128, 13, 19, -0.3);
/** The one her own way carries her onto. */
export const LAST: Rock = (() => { const way = unit(adrift), r: Rock = { at: [0, 0, 0], r: 170, seed: 11 }; return { ...r, at: add(hers(BROKE), way, 58 + surface(r, [-way[0], -way[1], -way[2]])) }; })();

/** Where the camera is (scenes/the-long-run.json): nothing may be there, or close in front. */
export const EYES: readonly { from: number; to: number; on: "her" | "us" | null; a: Vec; b: Vec; clear: number }[] = [
  { from: 0, to: 16.5, on: null, a: [395, -92, -330], b: [380, -88, -322], clear: 60 },
  { from: 16.5, to: 31, on: "us", a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 31, to: 43, on: "her", a: [400, -140, -215], b: [388, -135, -206], clear: 60 },
  { from: 43, to: 50, on: "us", a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 50, to: 62, on: "her", a: [-60, 30, -420], b: [-72, 35, -400], clear: 60 },
  { from: 62, to: 75, on: "us", a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 75, to: 88, on: "her", a: [250, -70, -190], b: [232, -64, -176], clear: 50 },
  { from: 88, to: 101, on: "her", a: [420, -150, -190], b: [405, -146, -182], clear: 60 },
  { from: 101, to: 113, on: "her", a: [-230, 40, -330], b: [-250, 46, -350], clear: 60 },
  { from: 113, to: 127, on: "us", a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 127, to: 143, on: "her", a: [-330, 92, -190], b: [-300, 84, -170], clear: 60 },
  { from: 143, to: 157, on: "her", a: [90, -20, -330], b: [70, -14, -312], clear: 60 },
  { from: 157, to: 167, on: "her", a: [-250, -40, -190], b: [-236, -38, -182], clear: 50 },
  { from: 167, to: 181, on: "us", a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 181, to: 201, on: "her", a: [300, -150, -230], b: [336, -164, -256], clear: 60 },
  { from: 201, to: 211, on: "her", a: [40, 60, 260], b: [54, 67, 280], clear: 50 },
  { from: 211, to: 218.5, on: "us", a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 218.5, to: 243, on: "her", a: [-190, 64, -520], b: [-217, 73, -542], clear: 80 },
  { from: 243, to: 262, on: "us", a: [70, 118, 8], b: [64, 120, 8], clear: 30 },
];
const LENSES = EYES.flatMap(({ from, to, on, a, b, clear }) => Array.from({ length: 15 }, (_, i) => { const k = i / 14, t = from + (to - from) * k, o = on ? along(on === "us" ? CHASE : RUN, t) : [0, 0, 0] as const; return { clear, she: along(RUN, t), at: add(add(add(o, a), b, k), a, -k) }; }));
const between = (p: Vec, a: Vec, b: Vec) => { const d = add(b, a, -1), q = add(p, a, -1), k = Math.min(1, Math.max(0, (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return Math.hypot(...add(q, d, -k)); };
const TRACK = Array.from({ length: 64 }, (_, i) => { const t = i * 4; return { t, she: hers(t), we: ours(t) }; });
/** Clear of her, of us, of our line of fire and of the camera's view of her. */
const fits = (r: Rock) => TRACK.every((k) => Math.hypot(...add(k.she, r.at, -1)) > r.r * 1.2 + 120 && Math.hypot(...add(k.we, r.at, -1)) > r.r * 1.2 + 420 && between(r.at, k.she, k.we) > r.r * 1.2 + 36) && LENSES.every((l) => between(r.at, l.at, l.she) > r.r * 1.2 + 8 && Math.hypot(...add(l.at, r.at, -1)) > r.r * 1.25 + l.clear);

const ROCKS: readonly Rock[] = (() => {
  const own = [ONE, TWO, THREE, ...AHEAD, TOUCHED, LAST], out: Rock[] = [...own];
  // Few near her. A long belt of big slow shapes, most of it between her and us and out past both.
  for (let i = 0; i < 3400 && out.length < 250; i++) {
    const near = i < 900, x = near ? chance(i, 1) * 3300 - 700 : chance(i, 1) * 9500 - 5600, a = chance(i, 2) * 6.283, d = near ? 190 + chance(i, 3) * 620 : 420 + chance(i, 3) ** 1.2 * 3600, r = near ? 14 + chance(i, 4) ** 2 * 96 : 46 + chance(i, 4) ** 2.2 * 420;
    const slope = x < 0 ? -x * 0.3 : 0, rock: Rock = { at: [x, slope * 0.75 - 30 + Math.sin(a) * d * 0.42, Math.cos(a) * d], r, seed: 40 + i };
    if (fits(rock) && out.every((o) => Math.hypot(...add(o.at, rock.at, -1)) > (o.r + r) * 1.2 + 70)) out.push(rock);
  }
  // Grit, for something to go by.
  for (let i = 0; i < 620; i++) { const x = chance(i, 11) * 2700 - 250, a = chance(i, 12) * 6.283, d = 80 + chance(i, 13) * 420, p = hers(x / ALONG), bit: Rock = { at: [x, p[1] + Math.sin(a) * d * 0.7, p[2] + Math.cos(a) * d], r: 0.4 + chance(i, 14) ** 3 * 3, seed: 5000 + i }; if (LENSES.every((l) => Math.hypot(...add(l.at, bit.at, -1)) > 24) && own.every((o) => Math.hypot(...add(o.at, bit.at, -1)) > o.r * 1.25)) out.push(bit); }
  return out;
})();

/** One round, let go early enough to land when it must: slow ones for rock, fast ones for her. */
const slug = (to: Vec, lands: number, z: number, gun: "heat" | "ballista" = "heat"): Volley => { const fast = gun === "heat" ? 620 : 1250; let t = lands - 7; for (let i = 0; i < 4; i++) t = lands - Math.hypot(...add(ours(t), to, -1)) / fast; return { from: { on: "flagship", where: [0.62, 0.55, z] }, to, gun, side: "navy", size: 1.5, start: t, end: t + 0.01, every: 9, spread: 0 }; };
const onto = (r: Rock) => (r.shelled ?? []).map((s, i) => slug(add(r.at, s.way, surface(r, s.way)), s.at, (i % 2) * 0.24 - 0.12));
const beam = (start: number, end: number, x: number, z: number, size = 1): Volley => ({ from: { on: "flagship", where: [0.5, 0.2, 0] }, to: { on: "open-hand", where: [x, 0.7, z] }, gun: "phase", side: "navy", start, end, every: 1, size });
/** The rock on her shield, then on her plates. */
const SCRAPE = Array.from({ length: 11 }, (_, i) => ({ at: CLIP + i * 0.42, x: 0.62 - i * 0.12 }));
/** Our last salvos: her plating takes nine, and the ones after go in where it has gone. */
const FINAL = [0.55, 0.2, -0.4, -0.1, 0.4, -0.55, 0.1, -0.3, 0.3, -0.25, -0.2, 0.3, -0.28].map((x, i): Volley => { const at = i < 9 ? BROKE - 10.6 + i * 0.85 : BROKE - 2.4 + (i - 9) * 0.6; return { ...slug(hers(at), at, (i % 2) * 0.24 - 0.12, "ballista"), to: { on: "open-hand", where: [x, 0.1, 0] }, spread: [4, 3, 3] }; });
/** Interdictors: they burst round her, not on her, and a ship in the middle of that can't jump. */
const RING = Array.from({ length: 9 }, (_, i): Volley => { const at = 119 + i * 2.6, a = i * 2.4, c = hers(at), to: Vec = [c[0] + 130 - (i % 3) * 110, c[1] + Math.sin(a) * 130, c[2] + Math.cos(a) * 170]; let t = at - 18; for (let n = 0; n < 4; n++) t = at - Math.hypot(...add(ours(t), to, -1)) / 235; return { from: { on: "flagship", where: [0.3, 0.7, i % 2 ? 0.4 : -0.4] }, to, gun: "missile", tip: "ion", side: "navy", start: t, end: t + 0.01, every: 9, spread: 0, size: 2.4 }; });

export const longRun: Staging = {
  sky: { deep: "#04060b", dust: "#2e221b", glow: "#170e0b", sun: [0.5, 0.42, -0.6], sunTint: "#ffd9ae", sunSize: 2.2, fill: 0.3 },
  grade: { ...CORE_GRADE, exposure: 1.08, bleach: 0.26 }, hand: 0.1,
  actors: [
    { id: "open-hand", kind: "carrier", at: [0, 0, 0], path: RUN, steers: points(steer), heavy: 7, spin: [0.002, 0.001, 0.006], trips: TRIP, dark: BROKE + 0.4, swing: { from: 162, to: 214, yaw: 0.95 }, armor: BROKE - 2.7,
      // One reactor. Up on the shield, off on the drives; and back.
      power: { cores: 1, plan: [{ at: -10, shield: 0.72, drive: 0.24, guns: 0 }, { at: 46.6, shield: 1, drive: 0, guns: 0 }, { at: 58.6, shield: 0.3, drive: 0.7, guns: 0 }, { at: 81.5, shield: 0.9, drive: 0.06, guns: 0 }, { at: 102.6, shield: 0.34, drive: 0.66, guns: 0 }, { at: 108, shield: 1, drive: 0, guns: 0 }, { at: 119, shield: 0.4, drive: 0.6, guns: 0 }, { at: 136, shield: 0.92, drive: 0.08, guns: 0 }, { at: 142.6, shield: 0.3, drive: 0.7, guns: 0 }, { at: CLIP + 1.4, shield: 0.95, drive: 0.05, guns: 0 }] },
      shield: { until: BARE, failing: 60, tuned: [{ at: 60, to: 1 }, { at: 96, to: -1 }, { at: 118, to: 1 }] },
      breaks: { at: BROKE, cuts: [-0.24, 0.3], apart: 0.22, lead: 1.2, how: "burn" },
      wounds: [{ at: -20, where: [0.3, 0.3, 0.5], size: 12, quiet: true }, ...SCRAPE.filter((_, i) => i % 3 === 2).map((s) => ({ at: s.at + 1, where: [s.x, 0.9, 0.2] as const, size: 9, quiet: true }))] },
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: CHASE, heavy: 1, drive: 0.6, shield: { until: 1e4 } },
  ],
  volleys: [
    ...onto(ONE), beam(47.8, 52, -0.7, 0), beam(54, 58.6, -0.5, -0.4, 1.15),
    ...onto(TWO), beam(94.6, 98.8, -0.6, 0.2, 1.25), beam(108.4, 112, -0.45, 0, 1.2), beam(114.2, 118, -0.3, 0.1, 1.2), ...onto(THREE), ...AHEAD.flatMap(onto), beam(137.6, 141.4, -0.4, 0, 1.25), beam(149.4, TRIP, -0.25, 0, 1.3), ...RING,
    // Everything still charged, on her own guns' capacitors.
    ...[-0.55, -0.2, 0.15, 0.5].map((x, i): Volley => ({ from: { on: "open-hand", where: [x, 0.2, 0.95] }, to: { on: "flagship", where: [0.75 - i * 0.12, 0.3, 0] }, gun: "bolt", side: "rim", size: 2.4, start: FIRES + i * 0.31, end: BROKE - 2.2 - i * 1.7, every: 1.5, spread: [30, 14, 40] })),
    ...FINAL, beam(BROKE - 2, BROKE + 0.6, 0.1, 0),
  ],
  bridge: [{ from: 16.5, to: 31, tall: 1.2, side: -0.8, others: [{ who: "cast.flagcaptain", side: 1.5, ahead: 0.9 }] }, { from: 43, to: 50, tall: 1.05, side: -0.72 }, { from: 62, to: 75, tall: [1.3, 1.1], side: [-0.84, -0.74], others: [{ who: "cast.flagcaptain", side: 1.5, ahead: 0.9 }] }, { from: 113, to: 127, tall: [1.12, 1.3], side: [-0.75, -0.84] }, { from: 167, to: 181, tall: [1.5, 1.2], side: [-0.92, -0.8], others: [{ who: "cast.flagcaptain", side: 1.5, ahead: 0.9 }] }, { from: 211, to: 218.5, tall: 1.2, side: -0.78, others: [{ who: "cast.flagcaptain", side: 1.4, ahead: 0.7 }] }, { from: 243, to: 262, tall: [1.7, 2.3], side: [-0.95, -1.1], others: [{ who: "cast.flagcaptain", side: 1.7, ahead: 0.5 }] }],
  boards: [{ from: 50.4, to: 61.6, on: "open-hand" }, { from: 75.4, to: 87.6, on: "open-hand" }, { from: 103, to: 112.6, on: "open-hand" }, { from: 134, to: 142.6, on: "open-hand" }, { from: 146, to: 166.6, on: "open-hand" }],
  // Pieces of the third rock, on the back of her shield; and then the rock she goes under.
  touches: [...[92.6, 94, 131.8, 133.6, 135.2, 136.6, 138.2, 139.6].map((at, i) => ({ on: "open-hand", at, where: unit([-1, 0.75 - (i % 3) * 0.35, (i % 2) * 0.8 - 0.4]), size: 0.32 + (i % 3) * 0.14, hold: 0.5 })), ...SCRAPE.slice(0, 7).map((s) => ({ on: "open-hand", at: s.at - 1, where: unit([s.x * 0.6, 1, 0.25]), size: 0.55, hold: 0.8 }))],
  blasts: [...SCRAPE.slice(2).map((s, i) => ({ at: s.at, where: { on: "open-hand", where: [s.x, 1, 0.1 + (i % 3) * 0.12] as const }, size: 1.8 + (i % 3) * 0.6 })),
    ...Array.from({ length: 5 }, (_, i) => ({ at: BROKE - 0.5 + i * 0.34, where: { on: "open-hand", where: [0.6 - i * 0.2, -0.1, 0.4] as const }, size: 5 }))],
  rocks: ROCKS,
};
