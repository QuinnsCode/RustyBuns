// What only this region has (#8268): six things for each of the first eight, made in code (prop-models/). Two are big
// and steer you from far off, two you walk up to and the Book says a line the first time, two are small and alive.
// They stand along the trail so that from anywhere on it one is near, one is in the middle distance and one is far:
// each kind of place has its own beat along the path (BEATS), and a seeded search round each beat finds ground that is
// dry, level enough and clear of the path, the stones, doors, fires, lodges and everything else that was there first.
// The Valley of Mexico's (region 9) are named places' own, at their real size, so each stands once, by its stone (SPOTS).
// No three.js: props-view.ts draws them, view.ts asks `rooted` where nothing may grow and `against` where you can't walk.
import { CANAL_WATER } from "./canal.ts";
import WORDS from "../../content/props.json";
import { clamp, clamp01 } from "@rustybuns/util";
import { cityAt } from "./cities.ts";
import { DENS, spotsOf } from "./ground-of.ts";
import { HUNTS } from "./hunts.ts";
import { LODGES } from "./lodges.ts";
import { cleared, inBuilding, lineDist, PINE_N, SIGHTS } from "./pines.ts";
import { POIS } from "./poi.ts";
import { hash } from "./seed.ts";
import { pointAt, TRAILS, WORLD, type Trail } from "./trail.ts";
import { lifeOf } from "./trail-life.ts";
import { dry, heightAt, ownerAt } from "./world.ts";

export type PropClass = "big" | "walk" | "alive";
/** How a living one minds you: lifts off, runs beside you, bolts, jumps then bolts, pulls its head in, turns to stare, or
 *  flits after you from perch to perch. */
export type Mind = "fly" | "pace" | "bolt" | "jump" | "tuck" | "stare" | "flit";
export interface PropKind {
  id: string; n: number; class: PropClass; name: string;
  /** Half its length along its own x and half its depth along z, metres. */
  foot: readonly [number, number];
  tall: number;
  /** Half the box you can't walk through, when it has one: a thing on legs has none. */
  solid?: readonly [number, number];
  /** Its solid part is round, `solid[0]` metres out, not a box. */
  round?: boolean;
  /** It holds water: it stands level, over the highest ground under it. */
  level?: boolean;
  /** It is set back into a hillside: it stands on the ground at its front foot, the hill over its back. */
  dug?: boolean;
  mind?: Mind;
  /** How many of a living kind keep together at one spot. */
  flock?: number;
}
const big = (n: number, id: string, name: string, foot: [number, number], tall: number, solid?: [number, number]): PropKind => ({ n, id, name, class: "big", foot, tall, ...(solid && { solid }) });
const walk = (n: number, id: string, name: string, foot: [number, number], tall: number, solid: [number, number]): PropKind => ({ n, id, name, class: "walk", foot, tall, solid });
const alive = (n: number, id: string, name: string, mind: Mind, tall: number, flock = 1): PropKind => ({ n, id, name, class: "alive", foot: [0.8, 0.8], tall, mind, flock });

/** Six to a region for the first eight, then the Valley's five, in prop-models/index.ts's order. */
export const KINDS: readonly PropKind[] = [
  big(1, "fire-tower", "Fire tower", [5.6, 5.6], 27.4), big(1, "iron-furnace", "Bog-iron furnace", [7.5, 7.5], 14.4, [3.9, 3.9]),
  walk(1, "charcoal-kiln", "Charcoal pit", [3.9, 3.7], 6, [2.8, 2.8]), walk(1, "cranberry-cart", "Cranberry cart", [3, 2], 2.1, [1.5, 0.9]),
  alive(1, "heron", "Great blue heron", "fly", 1.9), alive(1, "box-turtle", "Box turtle", "tuck", 0.5),
  big(2, "tipple", "Coal tipple", [15.5, 7], 20.5), big(2, "trestle", "Rail trestle", [17, 4.5], 14.5),
  walk(2, "still", "Moonshine still", [2.9, 2.9], 3.9, [1.5, 1.2]), walk(2, "mine-cart", "Mine mouth", [3.7, 4], 5, [2.6, 1.9]),
  alive(2, "salamanders", "Red salamanders", "tuck", 0.7), alive(2, "turkey", "Wild turkey", "bolt", 1.3, 2),
  big(3, "log-jammer", "Log jammer", [8, 5.5], 17.6), big(3, "rollway", "Rollway of pine", [8.5, 10], 8.8, [7.2, 6.4]),
  walk(3, "log-sled", "Loaded logging sled", [4, 2.4], 3.9, [2.5, 1.3]), walk(3, "bateau", "River driver's bateau", [3.8, 2.4], 2.8, [2.9, 0.8]),
  alive(3, "gray-jay", "Gray jay", "flit", 0.7, 2), alive(3, "hare", "Snowshoe hare", "bolt", 1, 2),
  big(4, "spar-tree", "Spar tree", [9, 7], 36, [1.2, 1.2]), big(4, "nurse-log", "Nurse log", [14, 5], 15, [12.6, 1.9]),
  walk(4, "steam-donkey", "Steam donkey", [3.9, 2.2], 6, [3, 1.2]), walk(4, "springboard-stump", "Springboard stump", [3.6, 3.6], 4.6, [2.1, 2.1]),
  alive(4, "banana-slug", "Banana slug", "tuck", 0.5, 2), alive(4, "squirrel", "Douglas squirrel", "bolt", 0.8, 2),
  big(5, "lighthouse", "Lighthouse", [6.2, 6.2], 26.4, [3.6, 3.6]), big(5, "shipwreck", "Schooner's bones", [15, 7], 12),
  walk(5, "ice-shanty", "Ice shanty", [2.8, 2.6], 3.8, [1.4, 1.2]), walk(5, "bell-buoy", "Bell buoy", [3, 2.7], 4.6, [1.3, 1.3]),
  alive(5, "gull", "Herring gull", "fly", 0.95, 4), alive(5, "plover", "Piping plover", "pace", 0.75, 3),
  big(6, "wind-pump", "Wind pump", [5.9, 4.6], 15.4), big(6, "balanced-rock", "Balanced rock", [7.4, 6.8], 15.6, [3.4, 3.4]),
  walk(6, "freight-wagon", "Freight wagon", [3.7, 2.4], 3.4, [2, 0.9]), walk(6, "gas-pump", "Dry gas pump", [2.4, 2.1], 4, [0.8, 0.6]),
  alive(6, "roadrunner", "Roadrunner", "pace", 1.05), alive(6, "collared-lizard", "Collared lizard", "bolt", 0.5, 2),
  big(7, "steamer", "Stranded steamer", [17, 6.5], 15.5, [11.6, 3.5]), big(7, "stilt-cabin", "Stilt cabin", [6.5, 11.5], 9.2),
  walk(7, "pirogue", "Pirogue and traps", [3.6, 2.7], 1.7, [2.9, 0.9]), walk(7, "crab-boil", "Crab boil", [2.7, 2.2], 3, [1.7, 0.8]),
  alive(7, "spoonbill", "Roseate spoonbill", "fly", 1.6, 3), alive(7, "gator", "Young alligator", "stare", 0.5),
  big(8, "grist-mill", "Grist mill", [10, 7], 11.2, [4.5, 3.6]), big(8, "derrick", "Oil derrick", [9, 5.5], 26.2),
  walk(8, "storm-cellar", "Storm cellar", [3.1, 3.4], 2.5, [2.1, 1.6]), walk(8, "hay-wagon", "Hay wagon", [3.7, 1.9], 4.3, [2.4, 1]),
  alive(8, "armadillo", "Armadillo", "jump", 0.5), alive(8, "quail", "Covey of bobwhite", "fly", 0.5),
  { ...big(9, "cuicuilco", "Round pyramid of Cuicuilco", [64, 64], 21.5, [57, 57]), round: true, dug: true }, walk(9, "toltec-warrior", "Stone warrior of Tula", [1.4, 1.3], 4.6, [0.95, 0.8]),
  { ...walk(9, "trajinera", "Trajinera", [11.2, 6.2], 3.9, [10, 5.1]), level: true }, walk(9, "monarch-fir", "Fir of monarchs", [3.4, 3.4], 11.5, [0.4, 0.4]),
  alive(9, "axolotl", "Axolotl", "stare", 0.1),
];
const lines: Record<string, string | undefined> = WORDS;
/** What the Book says when you first walk up to one (content/props.json); undefined for the others. */
export const lineOf = (kind: PropKind): string | undefined => lines[kind.id];

export interface Prop {
  /** `region:beat:index`, the same every journey. */
  id: string;
  kind: PropKind;
  x: number; z: number;
  /** The turn about y that points its front (+z) at the trail, give or take. */
  yaw: number;
  s: number;
  /** The nearest point of the trail. */
  from: { x: number; z: number };
  /** Where on the trail you first see it, walking up from either end: the ground between those and it is kept open. */
  seen: readonly { x: number; z: number }[];
  /** How far from the trail it was set: which of near, middle and far it is. */
  range: Range;
  /** The canal it lives in, when it has one: it floats `up` metres over where that stands. */
  home?: { p: Prop; up: number };
}
export type Range = "near" | "middle" | "far";
interface Beat { name: string; class: PropClass; range: Range; every: number; start: number; off: readonly [number, number] }
/** Along the path, metres: each class every so often, that far off it. The walk-ups and the living take turns, so one of
 *  them is always near; the big ones run in two ranks. */
export const BEATS: readonly Beat[] = [
  { name: "walk", class: "walk", range: "near", every: 170, start: 55, off: [5, 11] },
  { name: "alive", class: "alive", range: "near", every: 170, start: 140, off: [3.5, 7] },
  { name: "mid", class: "big", range: "middle", every: 230, start: 120, off: [28, 62] },
  { name: "far", class: "big", range: "far", every: 330, start: 40, off: [125, 220] },
];
const PATH = 5.5;      // metres of the path's own line nothing stands in (a creature may come PATH_ALIVE near)
const PATH_ALIVE = 3.4;
const STONE_R = 26;    // a keeper's stone, a hunt's lair: room to fight in
const APART = 9;       // metres between two of them, edge to edge
const TRIES = 26;
const AHEAD = { near: 60, middle: 95, far: 60 }; // metres short of one that its glade starts
const reach = (k: PropKind) => Math.max(k.foot[0], k.foot[1]);

/** Whether the ground takes `k` at (x, z): this region's, dry, level enough across its foot, and nobody else's. */
function fits(t: Trail, k: PropKind, x: number, z: number, taken: readonly { x: number; z: number; r: number }[], w = WORLD): boolean {
  const r = reach(k), rough = k.class === "big" ? 0.32 : 0.3, at = (dx: number, dz: number) => heightAt(w, x + dx, z + dz);
  if (lineDist(t.pts, x, z) < r + (k.class === "alive" ? PATH_ALIVE : PATH)) return false;
  const y = at(0, 0), rim = [at(r, 0), at(-r, 0), at(0, r), at(0, -r)];
  if (Math.max(y, ...rim) - Math.min(y, ...rim) > r * rough + 0.25) return false;
  for (const [dx, dz] of [[0, 0], [r + 4, 0], [-r - 4, 0], [0, r + 4], [0, -r - 4]] as const) if (ownerAt(x + dx, z + dz) !== t.n || !dry(w, x + dx, z + dz, 0.6)) return false;
  if (t.n === PINE_N && (cleared(x, z) || inBuilding(x, z, r + 2) || SIGHTS.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + r + 6))) return false;
  if (cityAt(x, z, r + 6)) return false;
  return taken.every((o) => Math.hypot(o.x - x, o.z - z) > r + o.r);
}

/** Everything that stood there first, and how much room each keeps. */
function standing(t: Trail) {
  const out = t.stones.map((s) => ({ ...s, r: STONE_R }));
  for (const p of POIS.get(t.n) ?? []) out.push({ x: p.x, z: p.z, r: p.kind === "board" ? 34 : p.kind === "cave" ? 18 : p.kind === "landmark" ? 8 : 12 });
  for (const l of LODGES.values()) if (l.n === t.n) out.push({ x: l.door.x, z: l.door.z, r: 22 });
  for (const h of HUNTS.values()) if (h.n === t.n) out.push({ ...h.lair, r: STONE_R }, ...h.clues.map((c) => ({ ...c.at, r: 6 })));
  for (const s of lifeOf(t.n)) if (s.kind !== "litter" && s.kind !== "shade") out.push({ x: s.x, z: s.z, r: 4 });
  for (const d of DENS.get(t.n) ?? []) for (const s of spotsOf(d)) out.push({ x: s.x, z: s.z, r: 2 }); // a creature's own signs
  return out;
}

function place(t: Trail): Prop[] {
  const taken = standing(t), out: Prop[] = [];
  // The big ones first: they need the most room.
  for (const [b, beat] of [...BEATS.entries()].sort((a, q) => +(q[1].class === "big") - +(a[1].class === "big"))) {
    const kinds = KINDS.filter((k) => k.n === t.n && k.class === beat.class), n = Math.floor((t.length - beat.start) / beat.every) + 1;
    for (let i = 0; i < n; i++) {
      // The two of a kind take turns; the far rank starts on the other foot, so both are in sight.
      const kind = kinds[(i + (beat.range === "far" ? 1 : 0)) % 2]!;
      for (let a = 0; a < TRIES; a++) {
        const r = (s: number) => hash(t.n * 4099 + i, b * 64 + a, 700 + s), wide = Math.min(1, 0.3 + a / 14);
        const s = clamp(beat.start + i * beat.every + (r(0) - 0.5) * beat.every * 0.6 * wide, 2, t.length - 2), p = pointAt(t, s), q = pointAt(t, s + 1), o = pointAt(t, s - 1);
        const d = Math.hypot(q.x - o.x, q.z - o.z) || 1, side = (i + (beat.range === "far" ? 1 : 0) + (a > 5 && r(3) < 0.5 ? 1 : 0)) % 2 ? 1 : -1, nx = (-(q.z - o.z) / d) * side, nz = ((q.x - o.x) / d) * side;
        const off = reach(kind) + beat.off[0] + (beat.off[1] - beat.off[0]) * r(1), x = p.x + nx * off, z = p.z + nz * off;
        if (!fits(t, kind, x, z, taken)) continue;
        taken.push({ x, z, r: reach(kind) + APART });
        out.push({ id: `${t.n}:${beat.name}:${i}`, kind, x, z, yaw: Math.atan2(-nx, -nz) + (r(2) - 0.5) * 1.1, s: 0.92 + 0.16 * r(4), from: p, seen: [-1, 1].map((o) => pointAt(t, clamp(s + o * AHEAD[beat.range], 0, t.length))), range: beat.range });
        // The rest of a flock stands round the first, a couple of metres apart.
        const lead = out.at(-1)!;
        for (let c = 1; c < (kind.flock ?? 1); c++) { const w = r(5) * 6 + c * 2.2, x1 = x + Math.cos(w) * (1.5 + c * 0.5), z1 = z + Math.sin(w) * (1.5 + c * 0.5); if (lineDist(t.pts, x1, z1) > PATH_ALIVE && dry(WORLD, x1, z1, 0.6)) out.push({ ...lead, id: `${lead.id}.${c}`, x: x1, z: z1, s: 0.8 + 0.25 * r(6 + c) }); }
        break;
      }
    }
  }
  return out;
}
/** The Valley's: which stone each stands by (sections.ts), how many, how far apart in their row, and how far past the stone's own
 *  ground to look. The pyramid is `set` by hand, so far on along the path and off it: 110 m across, it only fits this canyon
 *  dug into its wall, which is how Xitle's lava left it. Tula's four warriors stand in line as they do on their pyramid; the monarchs hang at Cerro Pelón. */
const SPOTS: readonly { kind: string; k: number; row: number; gap: number; out: number; set?: { along: number; off: number; side: 1 | -1 } }[] = [
  { kind: "cuicuilco", k: 6, row: 1, gap: 0, out: 0, set: { along: 100, off: 76, side: 1 } },
  { kind: "toltec-warrior", k: 0, row: 4, gap: 4.6, out: 40 },
  { kind: "trajinera", k: 8, row: 1, gap: 0, out: 60 }, { kind: "trajinera", k: 8, row: 1, gap: 0, out: 110 },
  { kind: "monarch-fir", k: 4, row: 3, gap: 10, out: 60 },
];
/** Where the axolotls float in a canal, in its own metres: the pale shelf by the bank you stand on. */
const SHELF = [[-2.6, 2.85, 0.5], [-1.5, 3, 2.7], [0.9, 2.8, 5.6], [2.2, 2.95, 0.2]] as const;
export const VALLEY_N = 9;
/** Each of SPOTS on the nearest ground to its stone that takes it, facing the trail, on the land as `w` has it. */
export function placeByStones(t: Trail, w = WORLD): Prop[] {
  const taken = standing(t), out: Prop[] = [];
  /** `l` metres off the path at `s` along it, on `side`, and the turn that faces it. */
  const beside = (s: number, side: number, l: number) => { const p = pointAt(t, s), q = pointAt(t, s + 1), o = pointAt(t, s - 1), d = Math.hypot(q.x - o.x, q.z - o.z) || 1, ux = (q.x - o.x) / d, uz = (q.z - o.z) / d; return { p, ux, uz, x: p.x - uz * side * l, z: p.z + ux * side * l, yaw: Math.atan2(uz * side, -ux * side) }; };
  for (const [j, spot] of SPOTS.entries()) {
    const kind = KINDS.find((k) => k.id === spot.kind)!, stone = t.stones[spot.k]!, half = (spot.gap * (spot.row - 1)) / 2, clear = STONE_R + reach(kind) + half;
    let best: { d: number; at: { x: number; z: number }[]; yaw: number; from: { x: number; z: number }; s: number } | undefined;
    if (spot.set) {
      const s = t.stoneAt[spot.k]! + spot.set.along, { p, x, z, yaw } = beside(s, spot.set.side, spot.set.off);
      best = { d: 0, at: [{ x, z }], yaw, from: p, s };
    } else for (let s = Math.max(2, t.stoneAt[spot.k]! - clear - spot.out); s <= Math.min(t.length - 2, t.stoneAt[spot.k]! + clear + spot.out); s += 4) for (const side of [1, -1]) for (let off = 0; off <= 24; off += 4) {
      const { p, x, z, ux, uz, yaw } = beside(s, side, reach(kind) + PATH + 1 + off);
      const far = Math.hypot(x - stone.x, z - stone.z) + off * 0.5;
      if (best && far >= best.d) continue;
      const at = Array.from({ length: spot.row }, (_, i) => { const w = i * spot.gap - half; return { x: x + ux * w, z: z + uz * w }; });
      if (at.every((a) => fits(t, kind, a.x, a.z, taken, w))) best = { d: far, at, yaw, from: p, s };
    }
    if (!best) continue;
    const { at, yaw, from, s } = best, seen = [-1, 1].map((e) => pointAt(t, clamp(s + e * AHEAD[kind.class === "big" ? "middle" : "near"], 0, t.length)));
    for (const [i, a] of at.entries()) out.push({ id: `${t.n}:${kind.id}:${j}.${i}`, kind, ...a, yaw, s: 1, from, seen, range: kind.class === "big" ? "middle" : "near" });
    for (const a of at) taken.push({ ...a, r: reach(kind) + APART });
  }
  const axolotl = KINDS.find((k) => k.id === "axolotl")!;
  for (const p of out.filter((q) => q.kind.id === "trajinera")) for (const [i, [lx, lz]] of SHELF.entries()) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    out.push({ ...p, id: `${p.id}:axolotl:${i}`, kind: axolotl, x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c, s: 0.9 + 0.12 * (i % 3), home: { p, up: CANAL_WATER } });
  }
  return out;
}
const PLACED = new Map<number, Prop[]>();
/** Region n's props, worked out the first time they are asked for. */
export function propsOf(n: number): readonly Prop[] {
  let ps = PLACED.get(n);
  if (!ps) { const t = n <= VALLEY_N ? TRAILS.get(n) : undefined; PLACED.set(n, ps = !t ? [] : n === VALLEY_N ? placeByStones(t) : place(t)); }
  return ps;
}
/** Those within `r` metres of (x, z) in `open` regions. */
export const propsNear = (x: number, z: number, r: number, open: ReadonlySet<number>): Prop[] =>
  [...open].flatMap((n) => propsOf(n).filter((p) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r && Math.hypot(p.x - x, p.z - z) < r));

// --- what the ground and your feet need to know, asked thousands of times a planting ----------------------------------
const CELL = 32;
/** A region's props by the 32 m squares their ground, and their sight lines, fall in. */
interface Index { ground: Map<number, Prop[]>; sight: Map<number, Prop[]> }
const INDEX = new Map<number, Index>();
const keyOf = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
const LANE = 7; // metres either side of a sight line, at the prop's end
function indexOf(n: number): Index {
  let ix = INDEX.get(n);
  if (ix) return ix;
  ix = { ground: new Map(), sight: new Map() };
  const put = (m: Map<number, Prop[]>, x: number, z: number, r: number, p: Prop) => { for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) { const k = cx * 65536 + cz, l = m.get(k); if (!l) m.set(k, [p]); else if (!l.includes(p)) l.push(p); } };
  for (const p of propsOf(n)) {
    put(ix.ground, p.x, p.z, reach(p.kind) * 1.5 + 3, p);
    if (p.kind.class === "alive" || p.range === "far") continue;
    const xs = [p.x, ...p.seen.map((f) => f.x)], zs = [p.z, ...p.seen.map((f) => f.z)], mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2, span = (v: number[]) => (Math.max(...v) - Math.min(...v)) / 2;
    put(ix.sight, mid(xs), mid(zs), Math.max(span(xs), span(zs)) + LANE + reach(p.kind), p);
  }
  INDEX.set(n, ix);
  return ix;
}
/** (x, z) in `p`'s own metres. */
function local(p: Prop, x: number, z: number): [number, number] {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z;
  return [(dx * c - dz * s) / p.s, (dx * s + dz * c) / p.s];
}
/** On one's own ground, where nothing grows? */
export function rooted(x: number, z: number): boolean {
  const n = ownerAt(x, z);
  if (!n || n > VALLEY_N) return false;
  for (const p of indexOf(n).ground.get(keyOf(x, z)) ?? []) {
    if (p.kind.class === "alive") { if (Math.hypot(x - p.x, z - p.z) < 1.5) return true; continue; } // a bare patch, or the grass would hide it
    const [lx, lz] = local(p, x, z);
    if (Math.abs(lx) < p.kind.foot[0] + 1 && Math.abs(lz) < p.kind.foot[1] + 1) return true;
  }
  return false;
}
/** Beside one of Xochimilco's canals, where the willows are planted? */
export function canalside(x: number, z: number): boolean {
  if (ownerAt(x, z) !== VALLEY_N) return false;
  return propsOf(VALLEY_N).some((p) => { if (!p.kind.level || Math.abs(p.x - x) > 40 || Math.abs(p.z - z) > 40) return false; const [lx, lz] = local(p, x, z); return Math.abs(lx) < p.kind.foot[0] + 14 && Math.abs(lz) < p.kind.foot[1] + 14; });
}
/** In the glade between the trail and one, where no tree stands? It runs from both ends of the stretch you see it from. */
export function inSight(x: number, z: number): boolean {
  const n = ownerAt(x, z);
  if (!n || n > VALLEY_N) return false;
  for (const p of indexOf(n).sight.get(keyOf(x, z)) ?? []) {
    const wide = p.kind.foot[0] + LANE - 3, [a, b] = p.seen, side = (f: { x: number; z: number }, g: { x: number; z: number }) => (g.x - f.x) * (z - f.z) - (g.z - f.z) * (x - f.x) > 0;
    if (a && b && side(a, b) === side(b, p) && side(b, p) === side(p, a)) return hash(Math.round(x), Math.round(z), 733) > 0.05; // a glade keeps a bush here and there
    for (const f of p.seen) {
      const dx = p.x - f.x, dz = p.z - f.z, L = dx * dx + dz * dz || 1, u = clamp01(((x - f.x) * dx + (z - f.z) * dz) / L);
      if (Math.hypot(x - f.x - dx * u, z - f.z - dz * u) < 3 + wide * u) return true;
    }
  }
  return false;
}
/** Would a step to (x, z) take you into one from `me`? Never true from inside, so a save made there walks out. */
export function against(x: number, z: number, me: { x: number; z: number }, body = 0.4): boolean {
  const n = ownerAt(x, z);
  if (!n || n > VALLEY_N) return false;
  const inside = (p: Prop, q: { x: number; z: number }) => { const [lx, lz] = local(p, q.x, q.z), s = p.kind.solid!; if (p.kind.round) return Math.hypot(lx, lz) < s[0] + body; return Math.abs(lx) < s[0] + body && Math.abs(lz) < s[1] + body; };
  return (indexOf(n).ground.get(keyOf(x, z)) ?? []).some((p) => p.kind.solid !== undefined && inside(p, { x, z }) && !inside(p, me));
}
/** How near a walk-up you are when the Book speaks of it: a few steps off its edge. */
export const speaksAt = (p: Prop, x: number, z: number): boolean => {
  const [lx, lz] = local(p, x, z);
  return Math.abs(lx) < p.kind.foot[0] + 2.5 && Math.abs(lz) < p.kind.foot[1] + 2.5;
};

// --- how the living ones mind you ---------------------------------------------------------------------------------------
export type Mode = "rest" | "watch" | "go" | "air" | "hide" | "gone";
/** One creature now: where it is, its height off the ground, how far through its stride, and how far its wings are out and
 *  its head is in (0 to 1). `show` is 1 in full view, 0 gone. */
export interface Being { mode: Mode; x: number; z: number; h: number; yaw: number; phase: number; stride: number; wing: number; tuck: number; show: number; t: number; hx: number; hz: number }
export const being = (p: Prop): Being => ({ mode: "rest", x: p.x, z: p.z, h: 0, yaw: hash(Math.round(p.x), Math.round(p.z), 9) * 6.28, phase: hash(Math.round(p.x), Math.round(p.z), 10) * 6, stride: 0, wing: 0, tuck: 0, show: 1, t: 0, hx: 1, hz: 0 });
export const NOTICE_R = 30, LIFT_R = 13, BOLT_R = 8, TUCK_R = 6.5, STARE_R = 15, PACE_R = 24, LEASH = 48, BACK_R = 95;
const turn = (from: number, to: number, by: number) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + clamp(d, -by, by); };
const toward = (v: number, to: number, by: number) => v + clamp(to - v, -by, by);

/** One frame of creature `b`, whose place is `p`, with you at `me` moving (vx, vz) metres a second. Changes `b`; true the
 *  frame it takes fright. */
export function mind(p: Prop, b: Being, me: { x: number; z: number; vx: number; vz: number }, dt: number): boolean {
  const kind = p.kind.mind ?? "tuck", dx = me.x - b.x, dz = me.z - b.z, d = Math.hypot(dx, dz) || 1e-6, home = Math.hypot(b.x - p.x, b.z - p.z), you = Math.hypot(me.vx, me.vz);
  let fright = false, want = 0, aim = b.yaw, wing = 0, tuck = 0;
  b.t += dt;
  const enter = (m: Mode) => { b.mode = m; b.t = 0; };
  const away = () => { b.hx = -dx / d; b.hz = -dz / d; };
  // Gone for good until you have walked well off, then home again.
  if (b.mode === "gone") { if (Math.hypot(p.x - me.x, p.z - me.z) > BACK_R && b.t > 6) Object.assign(b, being(p)); return false; }
  switch (kind) {
    case "fly":
      if (b.mode === "air") {
        // Away and up on a long curve, then out of sight.
        const a = 0.35 * dt * (p.x % 2 > 1 ? 1 : -1), hx = b.hx * Math.cos(a) - b.hz * Math.sin(a); b.hz = b.hx * Math.sin(a) + b.hz * Math.cos(a); b.hx = hx;
        want = 5 + Math.min(5, b.t * 2.4); aim = Math.atan2(b.hz, b.hx); wing = 1; b.h += (b.t < 0.3 ? 1.2 : 2.6) * dt;
        b.show = clamp01((11 - b.t) / 2); if (b.t > 11) enter("gone");
      } else if (d < LIFT_R) { away(); enter("air"); fright = true; wing = 1; }
      else if (d < NOTICE_R) { b.mode = "watch"; aim = Math.atan2(dz, dx) + 0.9; } else b.mode = "rest";
      break;
    case "pace": case "flit": {
      // Beside you and a little ahead while you walk, inside its own country; stood watching when you stop.
      const near = Math.hypot(p.x - me.x, p.z - me.z) < LEASH && (d < PACE_R || b.mode === "go");
      if (!near) { if (home > 1) { aim = Math.atan2(p.z - b.z, p.x - b.x); want = 2.5; b.mode = "go"; } else b.mode = d < NOTICE_R ? "watch" : "rest"; break; }
      const ux = you > 0.4 ? me.vx / you : -dx / d, uz = you > 0.4 ? me.vz / you : -dz / d, side = (b.x - me.x) * -uz + (b.z - me.z) * ux >= 0 ? 1 : -1;
      const gx = me.x + ux * (you > 0.4 ? 4.5 : 6) - uz * side * 3.6, gz = me.z + uz * (you > 0.4 ? 4.5 : 6) + ux * side * 3.6, gd = Math.hypot(gx - b.x, gz - b.z);
      // A flitting bird sits until you have left it behind, then crosses the gap in one go.
      if (kind === "flit" ? (b.mode === "go" ? gd > 1.2 : gd > 7) : gd > 0.8) { if (b.mode !== "go") enter("go"); aim = Math.atan2(gz - b.z, gx - b.x); want = kind === "flit" ? 9 : Math.min(gd * 2.2, Math.max(3, you * 1.35)); }
      else { if (b.mode === "go") enter("watch"); aim = Math.atan2(dz, dx); }
      if (kind === "flit") wing = b.mode === "go" ? 1 : 0;
      break;
    }
    case "bolt": case "jump":
      if (b.mode === "go") {
        if (b.t > (kind === "jump" ? 2.6 : 1.9)) enter("watch");
        else {
          // A zigzag away from where you were; at the end of its country it breaks along the edge.
          if (home > LEASH * 0.6 && (b.x - p.x) * b.hx + (b.z - p.z) * b.hz > 0) [b.hx, b.hz] = [-b.hz, b.hx];
          aim = Math.atan2(b.hz, b.hx) + Math.sin(b.t * 6) * 0.45;
          const leap = kind === "jump" && b.t < 0.55; want = leap ? 0 : 6.2;
        }
      } else if (d < BOLT_R) { away(); enter("go"); fright = true; }
      else if (d > BACK_R * 0.6 && home > 1) { aim = Math.atan2(p.z - b.z, p.x - b.x); want = 1.6; } // home again, unwatched
      else if (d < NOTICE_R) { b.mode = "watch"; aim = Math.atan2(dz, dx) + 0.5; } else b.mode = "rest";
      break;
    case "tuck":
      if (d < TUCK_R) { if (b.mode !== "hide") { enter("hide"); fright = true; } tuck = 1; }
      else if (b.mode === "hide" && b.t < 3) tuck = 1;
      else b.mode = d < NOTICE_R ? "watch" : "rest";
      break;
    case "stare":
      if (d < STARE_R) { b.mode = "watch"; aim = Math.atan2(dz, dx); tuck = d < TUCK_R ? 1 : 0; if (tuck && b.tuck === 0) fright = true; } else b.mode = "rest";
      break;
  }
  const fast = want > 0 ? 9 : kind === "stare" ? 0.9 : 2.5;
  b.yaw = turn(b.yaw, aim, fast * dt);
  b.x += Math.cos(b.yaw) * want * dt; b.z += Math.sin(b.yaw) * want * dt;
  if (kind !== "fly") b.h = kind === "jump" && b.mode === "go" && b.t < 0.55 ? 4 * 1.05 * (b.t / 0.55) * (1 - b.t / 0.55) : kind === "flit" && b.mode === "go" ? toward(b.h, 1.6, 5 * dt) : toward(b.h, 0, 4 * dt);
  b.stride = toward(b.stride, b.mode !== "air" && want > 0.2 ? clamp01(0.35 + want / 7) : 0, 6 * dt);
  b.wing = toward(b.wing, wing, 5 * dt); b.tuck = toward(b.tuck, tuck, (tuck ? 5 : 1.2) * dt);
  b.phase += dt * (b.wing > 0.3 ? (p.kind.tall > 1.2 ? 9 : 22) : want > 0.2 ? 6 + want * 2.6 : 1.4);
  return fright;
}
