// The shape of the land: one landform per region, so you can tell where you are from a kilometre off by the skyline
// alone (#8230). The real elevation (world.ts) gives each region its slow swells; this stands cliffs, gorges, mesas,
// domes, dunes and sea stacks on them, and lays lakes between.
//
// Nothing an old save knows may move or drown. So the trails, towns and places are laid on the plain ground first (they
// always were, and those modules are imported here), and the forms are fitted round them afterwards:
//   - a form only ever raises ground, so what was dry stays dry. Lakes are the one thing that lowers it, and they keep
//     well away from every trail, place and river.
//   - nothing rises on a trail or an arena's doorstep, so a trail is as flat as it was, and the land stands up either side.
//   - round a place the form levels off to one height, so a town on a mesa stands on a shelf of it.
//   - a river keeps its bed, so a form it runs through is cut by a gorge.
// All of it comes from the seed and the bundled coarse ground, never from what is loaded, so a party sees the same land.
import { clamp, lerp } from "@rustybuns/util";
import { REGIONS } from "../regions.ts";
import { byLine, knobAt, SHAY_N } from "./shay.ts";
import { hillAt, inReach, offRoad, SITES, standRoad, type HighRoad } from "./highroad.ts";
import { HUNTS } from "./hunts.ts";
import { LODGES } from "./lodges.ts";
import { SIGHTS } from "./pines.ts";
import { ALL } from "./poi.ts";
import { hash } from "./seed.ts";
import { TRAILS, WORLD, type Pt } from "./trail.ts";
import { arenaOf, COLS, heightAt, noise, OWNER, ownerAt, riverLine, ROWS, sample, STEP, type Lake, type Landform, type World } from "./world.ts";

const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// --- where the sea and the other regions are ----------------------------------------------------------------------
/** Metres from each sample to the nearest one `is` picks (a two-pass chamfer over the world's grid). */
function away(is: (i: number) => boolean): Float32Array {
  const d = Float32Array.from({ length: COLS * ROWS }, (_, i) => (is(i) ? 0 : 1e6)), D = Math.SQRT2;
  const relax = (i: number, c: number, r: number, k: number) => { if (c >= 0 && r >= 0 && c < COLS && r < ROWS) d[i] = Math.min(d[i]!, d[r * COLS + c]! + k * STEP); };
  const pass = (i: number, s: 1 | -1) => { const c = i % COLS, r = Math.floor(i / COLS); relax(i, c - s, r, 1); relax(i, c, r - s, 1); relax(i, c - s, r - s, D); relax(i, c + s, r - s, D); };
  for (let i = 0; i < d.length; i++) pass(i, 1);
  for (let i = d.length - 1; i >= 0; i--) pass(i, -1);
  return d;
}
const wet = Uint8Array.from(WORLD.y, (y) => (y <= 0.3 ? 1 : 0));
const toWet = away((i) => wet[i] === 1), toDry = away((i) => wet[i] === 0), toSea = away((i) => OWNER[i] === 0);
/** Metres to the nearest other region (the sea isn't one). */
const toNext = (() => {
  const seam = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < seam.length; i++) for (const j of [i + 1, i + COLS]) {
    const a = OWNER[i], b = OWNER[j];
    if (a && b && a !== b) seam[i] = seam[j] = 1;
  }
  return away((i) => seam[i] === 1);
})();
const field = (f: Float32Array, x: number, z: number) => sample(f, WORLD, x, z);
/** Metres inland of the waterline at (x, z); negative out in the water. Ragged, so a cliff over the sea has coves. */
const inland = (x: number, z: number) => field(toWet, x, z) - field(toDry, x, z) + 70 * noise(x / 420, z / 420, 201) + 18 * noise(x / 90, z / 90, 202);

// --- the shapes --------------------------------------------------------------------------------------------------------
type Shape = (x: number, z: number) => number;
/** One thing about every `S` metres, `chance` of them there: `body(d, r, k)` is its height `d` metres from its middle,
 * `r` metres its radius and `k` its own roll. Where two meet, the higher stands. */
function strewn(S: number, salt: number, chance: number, r0: number, r1: number, body: (d: number, r: number, k: number) => number, rag = 0.16): Shape {
  return (x, z) => {
    const cx = Math.floor(x / S), cz = Math.floor(z / S);
    let h = 0;
    for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      if (hash(i, j, salt) > chance) continue;
      const k = hash(i, j, salt + 1), r = lerp(r0, r1, k), dx = x - (i + 0.2 + 0.6 * hash(i, j, salt + 2)) * S, dz = z - (j + 0.2 + 0.6 * hash(i, j, salt + 3)) * S;
      const d = Math.hypot(dx, dz);
      if (d > r * 1.5 + 70) continue;
      h = Math.max(h, body(d * (1 + rag * noise(x / (r * 0.7), z / (r * 0.7), salt + 4)), r, k));
    }
    return h;
  };
}
/** A flat top, sheer sides in two steps, and a skirt of fallen rock. */
const mesa = (H: number) => (d: number, r: number, k = 0.5) => { const s = r - d, h = H * (0.75 + 0.5 * k); return h * (0.26 * smooth(-60, 0, s) + 0.4 * smooth(0, 12, s) + 0.34 * smooth(r * 0.16, r * 0.16 + 12, s)); };
/** A bald granite dome: steep where it leaves the ground, round on top. */
const dome = (H: number) => (d: number, r: number, k = 0.5) => (d >= r ? 0 : H * (0.6 + 0.8 * k) * Math.pow(1 - (d / r) ** 2, 0.62));
/** A tower of limestone or a sea stack: up, and little else. */
const tower = (H: number) => (d: number, r: number, k = 0.5) => H * (0.55 + 0.9 * k) * smooth(-r * 0.45, r * 0.35, r - d);
/** A peak: a cone that steepens toward its top. */
const peak = (H: number) => (d: number, r: number, k = 0.5) => { const t = clamp(1 - d / r, 0, 1); return H * (0.8 + 0.4 * k) * (0.45 * t + 0.55 * t * t); };
/** A volcano: gentle at the foot, steeper all the way up, with a crater in the top. */
const cone = (H: number) => (d: number, r: number, k = 0.5) => { const t = clamp(1 - d / r, 0, 1), h = H * (0.8 + 0.4 * k); return h * (0.2 * t + 0.8 * Math.pow(t, 2.3)) - h * 0.2 * smooth(r * 0.09, 0, d); };
/** Long folds running along `turn` (radians), `wave` metres apart, broken by gaps; `knife` ones come to an edge. */
function folds(turn: number, wave: number, H: number, salt: number, knife = false): Shape {
  const c = Math.cos(turn), s = Math.sin(turn);
  return (x, z) => {
    const u = x * c + z * s, v = z * c - x * s, n = noise(u / wave + 0.4 * noise(v / 1700, u / 1700, salt + 1), v / (wave * 7), salt);
    const up = Math.max(0, 1 - Math.abs(n) * 2.1), crest = knife ? Math.pow(up, 1.3) : smooth(0, 1, up), gap = 1 - 0.8 * smooth(0.28, 0.5, noise(v / 900, u / 2600, salt + 2));
    return H * crest * gap * (0.85 + 0.15 * noise(v / 260, u / 260, salt + 3));
  };
}
/** Long slopes that climb one way and break off in a cliff, `wave` metres apart; the cliff falls in `drop` metres. */
function scarps(turn: number, wave: number, drop: number, H: number, salt: number): Shape {
  const c = Math.cos(turn), s = Math.sin(turn), lip = 1 - drop / wave;
  return (x, z) => {
    const u = (x * c + z * s) / wave + 0.28 * noise(x / 1300, z / 1300, salt) + 0.02 * noise(x / 110, z / 110, salt + 1), f = u - Math.floor(u);
    const stands = smooth(-0.15, 0.25, noise(x / 2100, z / 2100, salt + 2));
    return H * stands * (f < lip ? smooth(0.1, lip, f) : 1 - (f - lip) / (1 - lip));
  };
}
/** Rock standing either side of every river, `H` metres over it: a gorge. `w0` to `w1` is its wall, in the river's own measure. */
const gorge = (H: number, w0 = 0.02, w1 = 0.05, out = 0.34): Shape => (x, z) => { const n = Math.abs(riverLine(x, z)); return H * smooth(w0, w1, n) * (1 - smooth(w1 + 0.04, out, n)); };
/** A cliff over the sea `at` metres in from the water, falling away again behind it over `back` metres. */
const bluff = (H: number, at: number, back: number): Shape => (x, z) => { const d = inland(x, z); return H * smooth(at, at + 26, d) * (1 - smooth(at + 60, at + back, d)); };
/** Sea stacks, standing in the shallows. */
const stacks = (H: number): Shape => { const f = strewn(150, 231, 0.42, 11, 24, tower(H), 0.25); return (x, z) => { const d = inland(x, z); const k = smooth(80, 30, d) * smooth(-440, -390, d); return k > 0 ? k * f(x, z) : 0; }; };
const dunes = (H: number, wave: number, salt: number): Shape => (x, z) => { const n = noise(x / wave + 0.5 * noise(x / 500, z / 500, salt + 1), z / (wave * 2.4), salt); return H * smooth(0.05, 0.9, 1 - Math.abs(n) * 1.8) * smooth(-0.2, 0.35, noise(x / 900, z / 900, salt + 2)); };
/** Cracks a few steps wide through whatever stands there: slot canyons. */
const slots = (f: Shape): Shape => (x, z) => { const h = f(x, z); return h <= 0 ? 0 : h * smooth(0.02, 0.1, Math.abs(noise(x / 190, z / 420, 241))); };
const most = (...fs: Shape[]): Shape => (x, z) => { let h = 0; for (const f of fs) h = Math.max(h, f(x, z)); return h; };

interface Form {
  /** What it is, in the words the game uses for a high place there. */
  name: string;
  shape: Shape;
  /** The one huge thing far off: its height at `d` metres from its middle, and how far it spreads. */
  giant?: { r: number; body: (d: number, r: number) => number };
  /** How far the land keeps back from the trail at most, metres; in places it comes in to a third of that. */
  wide?: number;
  /** Sand: it leans back from the trail and has no walls. */
  soft?: boolean;
  /** What grows over its heights, where that isn't the colour of the ground at their foot. */
  cloak?: number;
  /** Bare rock's colour here. */
  rock: number;
  /** How far a river falls where it comes off a step in the land. */
  falls?: number;
  lakes?: { every: number; r: [number, number]; chance: number; isle?: number };
}
/** Every built region's landform. */
export const FORMS: Record<number, Form> = {
  1: { name: "dune", shape: most(bluff(24, 170, 760), dunes(8, 150, 251)), giant: { r: 420, body: (d, r) => 78 * smooth(r, r * 0.3, d) }, rock: 0xd9c79a, wide: 170, soft: true },
  2: { name: "ridge", shape: most(folds(0.62, 520, 92, 261), gorge(46)), giant: { r: 900, body: peak(330) }, falls: 20, rock: 0x8d8a80 },
  3: { name: "dome", shape: strewn(720, 271, 0.75, 110, 250, dome(52)), giant: { r: 460, body: dome(230) }, falls: 11, rock: 0xa7a29c, lakes: { every: 760, r: [70, 150], chance: 0.8, isle: 5 } },
  4: { name: "spur", shape: most((x, z) => 215 * smooth(380, 1500, inland(x, z)) * (0.5 + 0.5 * folds(1.2, 640, 1, 281)(x, z)), bluff(26, 120, 900), stacks(30)), giant: { r: 1300, body: peak(470) }, falls: 30, rock: 0x7c7f82, wide: 230, soft: true },
  5: { name: "dune cliff", shape: scarps(0.3, 1500, 90, 74, 291), giant: { r: 620, body: (d, r) => 175 * smooth(r, r * 0.45, d) }, rock: 0xdcc99c, lakes: { every: 900, r: [130, 260], chance: 0.85, isle: 12 } },
  6: { name: "mesa", shape: most(slots(strewn(880, 301, 0.8, 130, 330, mesa(74))), strewn(330, 311, 0.35, 14, 34, tower(38)), gorge(40, 0.018, 0.034)), giant: { r: 560, body: mesa(240) }, rock: 0xb4623c, wide: 120 },
  7: { name: "levee", shape: gorge(3.2, 0.022, 0.034, 0.08), giant: { r: 380, body: dome(34) }, rock: 0x8f8a6a, wide: 60, lakes: { every: 420, r: [22, 44], chance: 0.6 } },
  8: { name: "bluff", shape: most(scarps(1.9, 1250, 34, 50, 321), gorge(34, 0.02, 0.036), strewn(640, 331, 0.4, 50, 100, dome(34))), giant: { r: 560, body: mesa(170) }, falls: 16, rock: 0xbab296, wide: 120, lakes: { every: 700, r: [22, 40], chance: 0.35 } },
  9: { name: "ridge", shape: most(folds(0.9, 760, 120, 341), gorge(50)), giant: { r: 1100, body: peak(210) }, rock: 0x86827a },
  10: { name: "tower", shape: strewn(330, 351, 0.7, 40, 85, tower(78)), giant: { r: 260, body: tower(150) }, rock: 0xb0ab98 },
  11: { name: "ridge", shape: most(folds(2.3, 760, 230, 361, true), gorge(60)), giant: { r: 1200, body: peak(400) }, rock: 0x7f7a72 },
  12: { name: "cone", shape: most(strewn(1500, 371, 0.7, 300, 480, cone(190)), bluff(30, 110, 500), stacks(26)), giant: { r: 1000, body: cone(400) }, cloak: 0x4c6b34, rock: 0x5b5450 },
  13: { name: "peak", shape: folds(1.45, 900, 210, 381), giant: { r: 1600, body: peak(340) }, rock: 0x8a8580, lakes: { every: 1300, r: [60, 120], chance: 0.5 } },
  14: { name: "tableland", shape: most(strewn(2100, 391, 0.7, 380, 620, mesa(130)), gorge(24)), giant: { r: 820, body: mesa(210) }, rock: 0x9a7f68 },
  15: { name: "scarp", shape: most(scarps(0.8, 1700, 60, 34, 401), strewn(900, 411, 0.4, 40, 90, dome(46))), giant: { r: 520, body: mesa(170) }, rock: 0x9a8c78 },
  16: { name: "headland", shape: most(bluff(58, 90, 1500), stacks(40), folds(0.2, 900, 70, 421)), giant: { r: 1200, body: peak(210) }, rock: 0x8c8a84 },
};
/** Regions with snow on their heights; anywhere else a form's top stays as warm as its foot. */
const ALPINE: Record<number, number> = { 4: 0.22, 9: 0.2, 11: 0.2, 12: 0.05, 13: 0.45, 16: 0.2 };

// --- what it is fitted round ---------------------------------------------------------------------------------------------
interface Round extends Pt { r: number }
const PLACES: Round[] = [
  ...ALL.map((p) => ({ x: p.x, z: p.z, r: p.kind === "board" ? 34 : p.kind === "cave" ? 20 : 14 })),
  ...[...LODGES.values()].map((l) => ({ ...l.door, r: 18 })),
  ...[...HUNTS.values()].flatMap((h) => [...h.clues.map((c) => ({ ...c.at, r: 10 })), { ...h.lair, r: 18 }]),
  ...SIGHTS.map((s) => ({ x: s.x, z: s.z, r: s.r + 6 })),
];
const SHOULDER = 46; // metres past a place's own ground over which the form comes back
/** Things by the square they reach into, so a point asks only about the ones near it. */
function byCell<T extends Pt>(list: readonly T[], size: number, reach: (t: T) => number): (x: number, z: number) => readonly T[] {
  const m = new Map<number, T[]>(), key = (c: number, r: number) => r * 4096 + c;
  for (const t of list) {
    const R = reach(t);
    for (let r = Math.floor((t.z - R) / size); r <= Math.floor((t.z + R) / size); r++) for (let c = Math.floor((t.x - R) / size); c <= Math.floor((t.x + R) / size); c++) {
      const k = key(c, r), at = m.get(k);
      if (at) at.push(t); else m.set(k, [t]);
    }
  }
  return (x, z) => m.get(key(Math.floor(x / size), Math.floor(z / size))) ?? NONE;
}
const NONE: readonly never[] = [];
const ARENAS = new Map(REGIONS.filter((g) => FORMS[g.n]).map((g) => [g.n, arenaOf(g)]));
/** Metres from (x, z) to region n's trail, or to its arena where it has none. */
export function offTrail(n: number, x: number, z: number): number {
  const pts = TRAILS.get(n)?.pts, a = ARENAS.get(n);
  let best = a ? Math.hypot(x - a.x, z - a.z) - 40 : Infinity;
  if (pts) for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!, q = pts[i + 1]!, dx = q.x - p.x, dz = q.z - p.z, u = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - p.x - dx * u, z - p.z - dz * u));
  }
  return Math.max(0, best);
}
const nearPlaces = byCell(PLACES, 100, (p) => p.r + SHOULDER);
export const clearOf = (x: number, z: number, pad: number) => PLACES.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + pad);

/** Region n's samples, for looking over the whole of it. */
function* ground(n: number): Generator<Pt & { i: number }> { for (let i = 0; i < OWNER.length; i++) if (OWNER[i] === n) yield { i, x: (i % COLS) * STEP, z: Math.floor(i / COLS) * STEP }; }

// The huge thing far off: in the open country furthest from the trail, so you see it from all along the way.
/** Where region n is seen from: its trail's stones, or its arena while it has no trail. */
const stonesOf = (n: number): readonly Pt[] => TRAILS.get(n)?.stones ?? [ARENAS.get(n)!];
interface Giant extends Pt { n: number; r: number; body: (d: number, r: number) => number }
export const GIANTS: ReadonlyMap<number, Giant> = new Map(Object.entries(FORMS).flatMap(([k, f]) => {
  const n = +k, g = f.giant;
  let best: Giant | undefined, score = -Infinity;
  if (g) for (const p of ground(n)) {
    if (wet[p.i] || Math.abs(riverLine(p.x, p.z)) < 0.16) continue;
    // near enough to fill the end of a valley, by its mean distance from the stones
    const stones = stonesOf(n), mean = stones.reduce((a, q) => a + Math.hypot(q.x - p.x, q.z - p.z), 0) / (stones.length || 1);
    const s = Math.min(offTrail(n, p.x, p.z), g.r + 350) * 1.5 - 0.35 * mean + 0.8 * Math.min(toNext[p.i]!, g.r * 1.1) + 0.5 * Math.min(toSea[p.i]!, g.r * 1.1);
    if (s > score) { score = s; best = { n, x: p.x, z: p.z, ...g }; }
  }
  return best ? [[n, best] as const] : [];
}));

// The land stands back on the line from a few of the trail's stones to that huge thing, and the woods thin out along it, so
// there is a valley with the thing at the end of it every so often on the way.
const SIGHTLINES = new Map([...GIANTS].map(([n, g]) => [n, [0, 2, 4, 6, 8, 10].flatMap((k) => { const s = stonesOf(n)[k]; return s ? [[s, g] as const] : []; })]));
/** Metres from (x, z) to the nearest of region n's lines of sight to its huge thing. */
export function offSight(n: number, x: number, z: number): number {
  let best = Infinity;
  for (const [p, q] of SIGHTLINES.get(n) ?? NONE) {
    const dx = q.x - p.x, dz = q.z - p.z, u = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - p.x - dx * u, z - p.z - dz * u));
  }
  return best;
}

// The high places to climb to: a hill with an easy way up, a few minutes off the trail, early, middle and late on it.
export interface Lookout extends Pt { id: string; n: number; k: number; name: string; h: number }
const HILL_R = 120, HILL_TOP = 11;
const HILL_H: Record<number, number> = { 1: 24, 7: 13 };
export const LOOKOUTS: readonly Lookout[] = [...TRAILS.values()].flatMap((t) => [1, 5, 8].flatMap((k, j): Lookout[] => {
  const s = t.stones[k]!, form = FORMS[t.n];
  if (!form) return [];
  for (const d of [165, 200, 240, 290]) for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2 + hash(t.n, k, 431) * 6.28, x = Math.round(s.x + Math.cos(ang) * d), z = Math.round(s.z + Math.sin(ang) * d);
    if (ownerAt(x, z) !== t.n || heightAt(WORLD, x, z) < 0.8 || offTrail(t.n, x, z) < HILL_R + 20 || offSight(t.n, x, z) < HILL_R || field(toNext, x, z) < 220 || Math.abs(riverLine(x, z)) < 0.1 || !clearOf(x, z, HILL_R * 0.75)) continue;
    return [{ id: `look:${t.n}:${j}`, n: t.n, k, x, z, name: `the ${form.name} top`, h: HILL_H[t.n] ?? 38 }];
  }
  return [];
}));
const nearLookouts = byCell(LOOKOUTS, 200, () => HILL_R);
/** Whether a tree at (x, z) would stand in a view worth having: on a line of sight, on top of a lookout, or along a high road. */
export const inView = (n: number, x: number, z: number) => offSight(n, x, z) < 34 || !!lookoutNear(x, z, 48) || alongRoad(n, x, z, 9) || topOf(n, x, z, 30);
export const lookoutNear = (x: number, z: number, r = HILL_TOP): Lookout | undefined => nearLookouts(x, z).find((l) => Math.hypot(l.x - x, l.z - z) < r);

/** A step in the land that a river falls over: where it stands, 0 to 1. The one thing a river's bed goes up with. */
const step = (x: number, z: number) => smooth(0.04, 0.054, noise(x / 620, z / 620, 461));
/** The waterfalls of region n: where a river comes off a step, the ones nearest the trail first. Looked for once asked. */
export function fallsOf(n: number): (Pt & { drop: number })[] {
  const H = FORMS[n]?.falls, out: (Pt & { drop: number })[] = [];
  if (!H) return out;
  for (const p of ground(n)) for (let i = 0; i < 100; i++) {
    const x = p.x + (i % 10) * 20, z = p.z + Math.floor(i / 10) * 20;
    if (Math.abs(riverLine(x, z)) > 0.007 || Math.abs(step(x, z) - 0.5) > 0.35 || out.some((q) => Math.hypot(q.x - x, q.z - z) < 90)) continue;
    let lo = Infinity, hi = -Infinity;
    for (let a = 0; a < 12; a++) { const px = x + Math.cos(a * 0.524) * 22, pz = z + Math.sin(a * 0.524) * 22; if (Math.abs(riverLine(px, pz)) < 0.008) { const h = heightAt(WORLD, px, pz) + (WORLD.land ? 0 : LANDFORM.rise(px, pz)); lo = Math.min(lo, h); hi = Math.max(hi, h); } }
    if (hi - lo > 6) out.push({ x, z, drop: hi - lo });
  }
  return out.sort((a, b) => offTrail(n, a.x, a.z) - offTrail(n, b.x, b.z));
}

/** How high the land stands at (x, z) before it is fitted round the places: its form, its giant and its lookouts. */
function shaped(n: number, form: Form, x: number, z: number): number {
  const edge = smooth(60, 700, field(toNext, x, z)) * smooth(120, 280, field(toSea, x, z));
  if (edge <= 0) return 0;
  const off = offTrail(n, x, z), wide = form.wide ?? 150, a = wide * (0.42 + 0.28 * noise(x / 480, z / 480, 443));
  const k = smooth(Math.max(16, a), Math.max(16, a) + wide * (form.soft ? 0.9 : 0.3), off) * edge;
  let h = 0;
  if (k > 0) {
    const open = smooth(24, 110, offSight(n, x, z));
    h = form.shape(x, z) * open;
    const g = GIANTS.get(n), d = g ? Math.hypot(x - g.x, z - g.z) : Infinity;
    if (g && d < g.r * 1.4) h = Math.max(h, g.body(d * (1 + 0.14 * noise(x / 210, z / 210, 441)), g.r) * (0.94 + 0.06 * noise(x / 60, z / 60, 442)));
    h *= k * smooth(0.012, 0.024 + h * 0.0008, Math.abs(riverLine(x, z))); // the higher the land, the wider its valley
    if (form.falls) h = Math.max(h, k * open * form.falls * step(x, z));
  }
  // An easy slope all round, whatever stands beside it.
  for (const l of nearLookouts(x, z)) { const d = Math.hypot(l.x - x, l.z - z); if (d < HILL_R) h = lerp(h, l.h * clamp((HILL_R - d) / (HILL_R - HILL_TOP), 0, 1), smooth(HILL_R, HILL_R * 0.72, d)); }
  return h;
}

// --- arches ---------------------------------------------------------------------------------------------------------------
// The ground is one height a spot, so an arch is a thing stood on it (land-view.ts), near enough the trail to walk under.
export interface Arch extends Pt { yaw: number; span: number; rock: number }
export const ARCHES: readonly Arch[] = ([[6, 1], [6, 3], [6, 5], [6, 7], [6, 10], [2, 6], [8, 4]] as const).flatMap(([n, k]): Arch[] => {
  const s = TRAILS.get(n)?.stones[k];
  if (!s) return [];
  const span = 20 + 16 * hash(n, k, 471);
  for (const d of [62, 80, 100, 125]) for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2 + hash(n, k, 472) * 6.28, x = Math.round(s.x + Math.cos(ang) * d), z = Math.round(s.z + Math.sin(ang) * d);
    if (ownerAt(x, z) !== n || offTrail(n, x, z) < 40 || Math.abs(riverLine(x, z)) < 0.05 || !clearOf(x, z, 26) || LOOKOUTS.some((l) => Math.hypot(l.x - x, l.z - z) < HILL_R + 30)) continue;
    return [{ x, z, yaw: Math.atan2(s.x - x, s.z - z), span, rock: FORMS[n]!.rock }];
  }
  return [];
});
/** An arch's two feet, and how thick they are. */
export const feetOf = (a: Arch): (Pt & { r: number })[] => [-1, 1].map((s) => ({ x: a.x + (s * Math.cos(a.yaw) * a.span) / 2, z: a.z - (s * Math.sin(a.yaw) * a.span) / 2, r: a.span * 0.13 }));
const FEET = ARCHES.flatMap(feetOf);
/** Whether (x, z) is inside an arch's foot: rock you walk round. */
export const inArch = (x: number, z: number) => FEET.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + 0.4);

// --- the lakes ------------------------------------------------------------------------------------------------------------
// A lake's water is one level and its bed is measured down from that, with a beach a step above it all round, so it holds
// whichever ground (coarse or fine) is loaded under it.
const SHORE = 1.5; // the ground has come back to its own by this many radii
export const LAKES: readonly Lake[] = Object.entries(FORMS).flatMap(([k, f]) => {
  const n = +k, spec = f.lakes, out: Lake[] = [];
  if (!spec) return out;
  const cells = new Set<string>();
  for (const p of ground(n)) cells.add(`${Math.floor(p.x / spec.every)},${Math.floor(p.z / spec.every)}`);
  for (const c of cells) {
    const [cx, cz] = c.split(",").map(Number) as [number, number];
    if (hash(cx, cz, 451) > spec.chance) continue;
    const r = lerp(...spec.r, hash(cx, cz, 452)), x = (cx + 0.3 + 0.4 * hash(cx, cz, 453)) * spec.every, z = (cz + 0.3 + 0.4 * hash(cx, cz, 454)) * spec.every, R = r * SHORE;
    if (ownerAt(x, z) !== n || field(toNext, x, z) < R + 260 || field(toSea, x, z) < R + 260 || offTrail(n, x, z) < R + 150 || !clearOf(x, z, R + 20)) continue;
    const g = GIANTS.get(n);
    if (g && Math.hypot(g.x - x, g.z - z) < g.r + R) continue;
    if (LOOKOUTS.some((l) => Math.hypot(l.x - x, l.z - z) < HILL_R + R)) continue;
    let lo = Infinity, hi = -Infinity, river = false;
    for (let a = 0; a < 16; a++) for (const q of [0.35, 0.7, 1.05, SHORE]) {
      const px = x + Math.cos(a * 0.3927) * r * q, pz = z + Math.sin(a * 0.3927) * r * q, y = heightAt(WORLD, px, pz);
      lo = Math.min(lo, y); hi = Math.max(hi, y); river ||= Math.abs(riverLine(px, pz)) < 0.03;
    }
    if (river || lo < 1.6 || hi - lo > 9) continue;
    out.push({ x, z, r, level: lo - 0.2, isle: spec.isle && r > 90 ? spec.isle : 0 });
  }
  return out;
});
const nearLakes = byCell(LAKES, 200, (l) => l.r * 2.2);

// --- the great cypresses ----------------------------------------------------------------------------------------------------
// The bayou can't stand hills up, so its skyline is trees: stands of old cypress three or four times the height of the rest, near
// enough the trail to loom out of the haze, and a ring of them on the knoll that is its huge thing. land-view.ts draws them.
export interface Great extends Pt { h: number; yaw: number }
const GREAT_N = 7, GREAT_S = 330, GREAT_TRUNK = 0.05; // the region; metres between stands; a trunk's foot for its height
export const GREATS: readonly Great[] = (() => {
  const out: Great[] = [], cells = new Set<string>(), g = GIANTS.get(GREAT_N);
  const stand = (x: number, z: number, h: number, yaw: number) => {
    if (ownerAt(x, z) !== GREAT_N || heightAt(WORLD, x, z) < 0.5 || offTrail(GREAT_N, x, z) < 60 || Math.abs(riverLine(x, z)) < 0.012 || nearLakes(x, z).some((l) => Math.hypot(l.x - x, l.z - z) < l.r * 1.1) || !clearOf(x, z, 10) || LOOKOUTS.some((l) => Math.hypot(l.x - x, l.z - z) < HILL_R * 0.6)) return;
    out.push({ x, z, h, yaw });
  };
  for (const p of ground(GREAT_N)) cells.add(`${Math.floor(p.x / GREAT_S)},${Math.floor(p.z / GREAT_S)}`);
  for (const c of cells) {
    const [cx, cz] = c.split(",").map(Number) as [number, number], x = (cx + 0.2 + 0.6 * hash(cx, cz, 482)) * GREAT_S, z = (cz + 0.2 + 0.6 * hash(cx, cz, 483)) * GREAT_S;
    if (hash(cx, cz, 481) > 0.75 || offSight(GREAT_N, x, z) < 45) continue;
    const many = 3 + Math.floor(hash(cx, cz, 484) * 4);
    for (let i = 0; i < many; i++) { const a = i * 2.4 + 6 * hash(cx, cz, 485), d = 21 * Math.sqrt(i); stand(x + Math.cos(a) * d, z + Math.sin(a) * d, lerp(84, 52, i / many) * (0.9 + 0.2 * hash(cx + i, cz, 486)), a * 3); }
  }
  if (g) for (let i = 0; i < 14; i++) { const a = i * 2.4, d = 24 * Math.sqrt(i); stand(g.x + Math.cos(a) * d, g.z + Math.sin(a) * d, lerp(96, 60, i / 14), a * 3); }
  return out;
})();
const nearGreats = byCell(GREATS, 100, (g) => g.h * GREAT_TRUNK + 1);
/** Whether (x, z) is inside a great cypress's trunk: you walk round. */
export const inGreat = (x: number, z: number) => nearGreats(x, z).some((g) => Math.hypot(g.x - x, g.z - z) < g.h * GREAT_TRUNK);

// --- the high roads -------------------------------------------------------------------------------------------------------
/** Each region's side path up (highroad.ts), standing where SITES says. Its hill takes the place of the form round it. */
export const ROADS: ReadonlyMap<number, HighRoad> = new Map(Object.entries(SITES).map(([n, site]) => [+n, standRoad(+n, site, WORLD)]));

/** Whether (x, z) is within `r` metres of region n's high road, or in the pool under it: nothing grows there. */
export const alongRoad = (n: number, x: number, z: number, r = 3, top = 0) => { const h = ROADS.get(n); return inReach(h, x, z) && (offRoad(h, x, z) < r || topOf(n, x, z, top) || (!!h.pool && Math.hypot(h.pool.x - x, h.pool.z - z) < h.pool.r * 1.3)); };
/** Whether (x, z) is within `r` metres of the top of region n's high road. */
const topOf = (n: number, x: number, z: number, r: number) => { const h = ROADS.get(n); return !!h && Math.hypot(h.top.x - x, h.top.z - z) < r; };

/** The land's shape as world.ts lays it: the forms, the high roads' hills, and the lakes. */
export const LANDFORM: Landform = {
  rise(x, z) {
    const n = ownerAt(x, z), form = FORMS[n];
    if (!form) return 0;
    let h = shaped(n, form, x, z);
    const road = ROADS.get(n);
    if (road) { const hill = hillAt(road, x, z); if (hill.own > 0) h = Math.max(lerp(h, 0, hill.own), hill.h) * smooth(7, 18, offTrail(n, x, z)); }
    if (n === SHAY_N) h += knobAt(x, z); // Bald Knob, where the Shay's line ends
    // The land falls to a lake's beach.
    for (const l of nearLakes(x, z)) h *= smooth(l.r * 1.15, l.r * 2.2, Math.hypot(l.x - x, l.z - z));
    for (const p of nearPlaces(x, z)) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < p.r + SHOULDER) h = lerp(levelAt(p), h, smooth(p.r, p.r + SHOULDER, d));
    }
    return h;
  },
  lakeAt: (x, z) => { const p = ROADS.get(ownerAt(x, z))?.pool; return p && Math.hypot(p.x - x, p.z - z) < p.r * SHORE ? p : nearLakes(x, z).find((l) => Math.hypot(l.x - x, l.z - z) < l.r * SHORE); },
};
const levels = new Map<Round, number>();
/** The height the form levels off to round a place: what it is at its middle. */
function levelAt(p: Round): number {
  let h = levels.get(p);
  if (h === undefined) { const n = ownerAt(p.x, p.z), form = FORMS[n]; levels.set(p, h = form ? shaped(n, form, p.x, p.z) : 0); }
  return h;
}

/** Stands the landforms on `w`, the continent's ground. */
export function landscape(w: World): World { w.land = LANDFORM; return w; }
/** How cold (x, z) at height `y` is, as a height: the treeline, bare rock and snow go by this, so a mesa isn't snowed on. */
export function coldAt(x: number, z: number, y: number): number {
  if (y < 30) return y;
  const n = ownerAt(x, z), k = ALPINE[n];
  return !FORMS[n] ? y : k === undefined ? Math.min(y, WARM) : y - LANDFORM.rise(x, z) * (1 - k);
}
const WARM = 40; // under the treeline: how high a warm region's heights count as standing
export const cloakOf = (n: number) => FORMS[n]?.cloak;
export const rockOf = (n: number, other: number) => FORMS[n]?.rock ?? other;
