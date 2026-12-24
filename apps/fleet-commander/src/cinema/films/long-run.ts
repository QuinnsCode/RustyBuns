// "The Last Breath", the long run: a chase at the very end of our guns' reach. The Open Hand slides from the shadow of
// one rock to the next. We are always far astern and above. Heat rounds, slow and heavy, take the rock away; then a
// beam finds her shield. She gets under another; we take that too, and it comes down round her. Her one reactor feeds shield, drives and lights, and each beam costs her all three. She goes
// too close under the third rock, and touches. The reactor trips, and from there only her own way carries her.
import { surface } from "../rocks.ts";
import type { Vec } from "../fx.ts";
import { along, chance, type Rock, type Staging, type Volley } from "../staging.ts";
import { CORE_GRADE } from "./core.ts";

type Way = readonly (readonly [t: number, x: number, y: number, z: number])[];
/** Seconds of the world: she touches; her shield goes; her reactor trips; both have said what they have to say; the end of her. */
export const CLIP = 97, BARE = 101.6, TRIP = 104, FIRES = 129.8, BROKE = 152.5;
const END = 182, ALONG = 9;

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
const ONE = broken(above(-8, 104, 12, 62, 0.2), 22, 3), TWO = broken(above(23, 112, 16, 62, -0.25), 53, 3), THREE = broken(above(56, 106, 17, 66, 0.22), 78.6, 3);
/** The one she touches: her upper works go along the underside of it. */
export const TOUCHED = above(CLIP + 0.6, 128, 13, 19, -0.3);
/** The one her own way carries her onto. */
export const LAST: Rock = (() => { const way = unit(adrift), r: Rock = { at: [0, 0, 0], r: 170, seed: 11 }; return { ...r, at: add(hers(BROKE), way, 58 + surface(r, [-way[0], -way[1], -way[2]])) }; })();

/** Where the camera is (scenes/the-long-run.json): nothing may be there, or close in front. */
const EYES: readonly { from: number; to: number; way: Way | null; a: Vec; b: Vec; clear: number }[] = [
  { from: 0, to: 13, way: null, a: [395, -92, -330], b: [380, -88, -322], clear: 60 },
  { from: 13, to: 25, way: CHASE, a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 25, to: 37, way: RUN, a: [400, -140, -215], b: [388, -135, -206], clear: 60 },
  { from: 37, to: 45.5, way: RUN, a: [-60, 30, -420], b: [-70, 34, -405], clear: 60 },
  { from: 45.5, to: 55, way: CHASE, a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 55, to: 65, way: RUN, a: [420, -150, -190], b: [405, -146, -182], clear: 60 },
  { from: 65, to: 75.5, way: RUN, a: [-230, 40, -330], b: [-250, 46, -350], clear: 60 },
  { from: 75.5, to: 81, way: CHASE, a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 81, to: 95, way: RUN, a: [410, -120, -250], b: [380, -112, -232], clear: 60 },
  { from: 95, to: 105, way: RUN, a: [90, -20, -330], b: [70, -14, -318], clear: 60 },
  { from: 105, to: 114, way: RUN, a: [-250, -40, -190], b: [-236, -38, -182], clear: 50 },
  { from: 114, to: 126, way: RUN, a: [300, -150, -230], b: [330, -160, -250], clear: 60 },
  { from: 126, to: 133.5, way: RUN, a: [40, 60, 260], b: [52, 66, 276], clear: 50 },
  { from: 133.5, to: 141, way: CHASE, a: [70, 118, 8], b: [70, 118, 8], clear: 30 },
  { from: 141, to: 163, way: RUN, a: [-190, 64, -520], b: [-215, 72, -540], clear: 80 },
  { from: 163, to: 178, way: CHASE, a: [70, 118, 8], b: [64, 120, 8], clear: 30 },
];
const LENSES = EYES.flatMap(({ from, to, way, a, b, clear }) => Array.from({ length: 15 }, (_, i) => { const k = i / 14, t = from + (to - from) * k, o = way ? along(way, t) : [0, 0, 0] as const; return { clear, she: along(RUN, t), at: add(add(add(o, a), b, k), a, -k) }; }));
const between = (p: Vec, a: Vec, b: Vec) => { const d = add(b, a, -1), q = add(p, a, -1), k = Math.min(1, Math.max(0, (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2))); return Math.hypot(...add(q, d, -k)); };
const TRACK = Array.from({ length: 44 }, (_, i) => { const t = i * 4; return { t, she: hers(t), we: ours(t) }; });
/** Clear of her, of us, of our line of fire and of the camera's view of her. */
const fits = (r: Rock) => TRACK.every((k) => Math.hypot(...add(k.she, r.at, -1)) > r.r * 1.2 + 120 && Math.hypot(...add(k.we, r.at, -1)) > r.r * 1.2 + 420 && between(r.at, k.she, k.we) > r.r * 1.2 + 36) && LENSES.every((l) => between(r.at, l.at, l.she) > r.r * 1.2 + 8 && Math.hypot(...add(l.at, r.at, -1)) > r.r * 1.25 + l.clear);

const ROCKS: readonly Rock[] = (() => {
  const own = [ONE, TWO, THREE, TOUCHED, LAST], out: Rock[] = [...own];
  // Few near her. A long belt of big slow shapes, most of it between her and us and out past both.
  for (let i = 0; i < 2600 && out.length < 175; i++) {
    const near = i < 500, x = near ? chance(i, 1) * 2300 - 700 : chance(i, 1) * 9500 - 5600, a = chance(i, 2) * 6.283, d = near ? 190 + chance(i, 3) * 620 : 420 + chance(i, 3) ** 1.2 * 3600, r = near ? 14 + chance(i, 4) ** 2 * 96 : 46 + chance(i, 4) ** 2.2 * 420;
    const slope = x < 0 ? -x * 0.3 : 0, rock: Rock = { at: [x, slope * 0.75 - 30 + Math.sin(a) * d * 0.42, Math.cos(a) * d], r, seed: 40 + i };
    if (fits(rock) && out.every((o) => Math.hypot(...add(o.at, rock.at, -1)) > (o.r + r) * 1.2 + 70)) out.push(rock);
  }
  // Grit, for something to go by.
  for (let i = 0; i < 380; i++) { const x = chance(i, 11) * 1700 - 250, a = chance(i, 12) * 6.283, d = 80 + chance(i, 13) * 420, p = hers(x / ALONG), bit: Rock = { at: [x, p[1] + Math.sin(a) * d * 0.7, p[2] + Math.cos(a) * d], r: 0.4 + chance(i, 14) ** 3 * 3, seed: 5000 + i }; if (LENSES.every((l) => Math.hypot(...add(l.at, bit.at, -1)) > 24) && own.every((o) => Math.hypot(...add(o.at, bit.at, -1)) > o.r * 1.25)) out.push(bit); }
  return out;
})();

const SLUG = 620;
/** One slug, let go early enough to land when it must. */
const slug = (to: Vec, lands: number, z: number): Volley => { let t = lands - 7; for (let i = 0; i < 4; i++) t = lands - Math.hypot(...add(ours(t), to, -1)) / SLUG; return { from: { on: "flagship", where: [0.62, 0.55, z] }, to, gun: "heat", side: "navy", size: 1.5, start: t, end: t + 0.01, every: 9, spread: 0 }; };
const onto = (r: Rock) => (r.shelled ?? []).map((s, i) => slug(add(r.at, s.way, surface(r, s.way)), s.at, (i % 2) * 0.24 - 0.12));
const beam = (start: number, end: number, x: number, z: number, size = 1): Volley => ({ from: { on: "flagship", where: [0.5, 0.2, 0] }, to: { on: "open-hand", where: [x, 0.7, z] }, gun: "phase", side: "navy", start, end, every: 1, size });
/** The rock on her shield, then on her plates. */
const SCRAPE = Array.from({ length: 11 }, (_, i) => ({ at: CLIP + i * 0.42, x: 0.62 - i * 0.12 }));
/** Our last salvos: her plating takes nine, and the ones after go in where it has gone. */
const FINAL = [0.55, 0.2, -0.4, -0.1, 0.4, -0.55, 0.1, -0.3, 0.3, -0.25, -0.2, 0.3, -0.28].map((x, i): Volley => { const at = i < 9 ? BROKE - 10.6 + i * 0.85 : BROKE - 2.4 + (i - 9) * 0.6; return { ...slug(hers(at), at, (i % 2) * 0.24 - 0.12), to: { on: "open-hand", where: [x, 0.5, 0] } }; });

export const longRun: Staging = {
  sky: { deep: "#04060b", dust: "#2e221b", glow: "#170e0b", sun: [0.5, 0.42, -0.6], sunTint: "#ffd9ae", sunSize: 2.2, fill: 0.3 },
  grade: { ...CORE_GRADE, exposure: 1.08, bleach: 0.26 }, hand: 0.1,
  actors: [
    { id: "open-hand", kind: "carrier", at: [0, 0, 0], path: RUN, steers: points(steer), heavy: 7, spin: [0.002, 0.001, 0.006], drive: 0.75, trips: TRIP, dark: BROKE + 0.4, swing: { from: 110, to: 138, yaw: 0.95 }, armor: BROKE - 2.7,
      strain: [{ from: 34, to: 37.4, by: 0.35 }, { from: 39, to: 42.5, by: 0.5 }, { from: 61.5, to: 65, by: 0.5 }, { from: 68, to: 72.5, by: 0.66 }, { from: 84, to: 92, by: 0.3 }, { from: CLIP, to: TRIP + 1, by: 0.4 }, { from: 100, to: TRIP + 1, by: 0.4 }],
      shield: { until: BARE, failing: 45, tuned: [{ at: 44, to: 1 }, { at: 58, to: -1 }, { at: 74, to: 1 }] },
      breaks: { at: BROKE, cuts: [-0.24, 0.3], apart: 0.22, lead: 1.2, how: "burn" },
      wounds: [{ at: -20, where: [0.3, 0.3, 0.5], size: 12, quiet: true }, ...SCRAPE.filter((_, i) => i % 3 === 2).map((s) => ({ at: s.at + 1, where: [s.x, 0.9, 0.2] as const, size: 9, quiet: true }))] },
    { id: "flagship", kind: "dreadnought", at: [0, 0, 0], path: CHASE, heavy: 1, drive: 0.6, shield: { until: 1e4 } },
  ],
  volleys: [
    ...onto(ONE), beam(34, 37.4, -0.7, 0), beam(39, 42.5, -0.5, -0.4, 1.15),
    ...onto(TWO), beam(61.5, 65, -0.6, 0.2, 1.25), beam(68, 72.5, -0.45, 0, 1.2), ...onto(THREE), beam(99.6, TRIP, -0.25, 0, 1.3),
    // Everything still charged, on her own guns' capacitors.
    ...[-0.55, -0.2, 0.15, 0.5].map((x, i): Volley => ({ from: { on: "open-hand", where: [x, 0.2, 0.95] }, to: { on: "flagship", where: [0.75 - i * 0.12, 0.3, 0] }, gun: "bolt", side: "rim", size: 2.4, start: FIRES + i * 0.31, end: BROKE - 2.2 - i * 1.7, every: 1.5, spread: [30, 14, 40] })),
    ...FINAL, beam(BROKE - 2, BROKE + 0.6, 0.1, 0),
  ],
  bridge: [{ from: 13, to: 25, tall: 1.2, side: -0.8, others: [{ who: "cast.flagcaptain", side: 1.5, ahead: 0.9 }] }, { from: 45.5, to: 55, tall: 1.05, side: -0.72 }, { from: 75.5, to: 81, tall: 1.12, side: -0.75 }, { from: 133.5, to: 141, tall: 1.2, side: -0.78 }, { from: 163, to: 178, tall: 2.3, side: -1.1 }],
  // Pieces of the third rock, on the back of her shield; and then the rock she goes under.
  touches: [...[84.2, 85.5, 86.3, 88, 89.1, 91.4].map((at, i) => ({ on: "open-hand", at, where: unit([-1, 0.75 - (i % 3) * 0.35, (i % 2) * 0.8 - 0.4]), size: 0.32 + (i % 3) * 0.14, hold: 0.5 })), ...SCRAPE.slice(0, 7).map((s) => ({ on: "open-hand", at: s.at - 1, where: unit([s.x * 0.6, 1, 0.25]), size: 0.55, hold: 0.8 }))],
  blasts: [...SCRAPE.slice(2).map((s, i) => ({ at: s.at, where: { on: "open-hand", where: [s.x, 1, 0.1 + (i % 3) * 0.12] as const }, size: 1.8 + (i % 3) * 0.6 })),
    ...Array.from({ length: 5 }, (_, i) => ({ at: BROKE - 0.5 + i * 0.34, where: { on: "open-hand", where: [0.6 - i * 0.2, -0.1, 0.4] as const }, size: 5 }))],
  rocks: ROCKS,
};
