// Caves (#7564): one per playable region, in place of a landmark (poi.ts kind "cave"). Walk into its mouth on the open
// ground and you go down into a layout with real ground under you: 3 to 6 chambers joined by tunnels, the floor rising
// and falling between them. A narrow squeeze, a pool you wade through, a low passage out onto a ledge over the great room
// (the deepest chamber, three times as tall as any other), and a long slope that climbs back out of it. At the bottom a Deepcut crew stands before a pen of cryptids (../under-roads.ts), or, in a cave nobody holds, the region's wild ones wait a level or two up; and there is a cache.
// The layout comes from the region's number, so it is the same every visit.
// Like a town (towns.ts): local metres, the mouth at the origin, the open ground toward +z, the cave running off to -z,
// stood at its place and turned to face `yaw`. Unlike a town the floor has a height: you climb at most STEP in a step
// and drop any amount, so a ledge is one way. No three.js and no DOM: cave-view.ts draws it, view.ts walks you in and out.
import { wrapAngle } from "@rustybuns/util/angle";
import { mulberry32 } from "@rustybuns/util";
import { sections } from "../journey.ts";
import { REGIONS } from "../regions.ts";
import { crewOf } from "../under-roads.ts";
import type { Spot } from "./hunts.ts";
import { hash, POIS, type Poi, yawOf } from "./poi.ts";

export const BODY = 0.35;   // how close you come to the rock
export const STEP = 0.45;   // the most you climb in one step; any more is a ledge you can only drop off
export const OUT_Z = 1.2;   // past the mouth by this much, you are back outside
export const MEET_R = 1.4;  // walk this close to a wild one and its fight starts
export const REACH = 1.6;   // walk this close to the cache and you take it
export const WADE = 0.3;    // water deeper than this over the floor slows you to half pace

/** A point with the floor's height there. */
export interface P3 { x: number; z: number; y: number }
/** A round chamber: its middle, radius, floor height and the roof over it; maybe a pool in its middle. */
export interface Chamber { x: number; z: number; r: number; y: number; roof: number; pool?: { r: number; depth: number }; /** The great room: vast, its walls well back from the floor you walk. */ great?: true }
/** A tunnel along a line of points, its floor running straight from each point's height to the next.
 *  `drop`: a ledge out over a lower chamber. `slope`: the long way back up. `squeeze`: narrow and low. */
export interface Tunnel { pts: P3[]; w: number; h: number; kind: "mouth" | "way" | "squeeze" | "drop" | "slope" }

/** How each region's cave looks: what it is, what it is made of and what stands in it. */
export interface Theme {
  name: string;
  rock: number; floor: number; water: number; lamp: number;
  fog: { color: number; near: number; far: number };
  /** Lamps hung from timbers, or a glow from the rock itself (`glow`), or daylight down a hole in the roof (`sky`). */
  light: "lamps" | "glow" | "sky";
  /** How much more light its cave gets than its rock asks for (1 if left out): dark rock with nothing pale grown on it. */
  bright?: number;
  props: ("timbers" | "rails" | "carts" | "wreck" | "roots" | "fence")[];
}
export const THEMES: Record<number, Theme> = {
  1: { name: "The old bog-iron mine", rock: 0x705444, floor: 0x5c4638, water: 0x8a3a1a, lamp: 0xffa04a, fog: { color: 0x0d0a0a, near: 12, far: 54 }, light: "lamps", props: ["timbers"] },
  2: { name: "The played-out coal seam", rock: 0x4c4946, floor: 0x3a3835, water: 0x2a3438, lamp: 0xffc070, fog: { color: 0x07080a, near: 11, far: 50 }, light: "lamps", bright: 2.4, props: ["timbers", "rails", "carts"] },
  3: { name: "The talus cave", rock: 0x8a8884, floor: 0x6a6864, water: 0x3a5a6a, lamp: 0xcfe4ff, fog: { color: 0x0c1118, near: 13, far: 58 }, light: "glow", props: [] },
  4: { name: "The lava tube", rock: 0x524a46, floor: 0x4a423e, water: 0x2a4a4a, lamp: 0xd8f0c8, fog: { color: 0x0a1012, near: 13, far: 58 }, light: "sky", bright: 2.2, props: [] },
  5: { name: "The sea cave and the wreck", rock: 0xb8ae98, floor: 0x9a8e78, water: 0x2a6a7a, lamp: 0x8ad8e8, fog: { color: 0x081318, near: 13, far: 60 }, light: "glow", props: ["wreck"] },
  6: { name: "The slot canyon mine", rock: 0xa87852, floor: 0x86604a, water: 0x5a6a5a, lamp: 0xffc48a, fog: { color: 0x0c0a10, near: 16, far: 78 }, light: "sky", props: ["timbers", "rails"] },
  7: { name: "The drowned sinkhole", rock: 0x5e5c4a, floor: 0x4a4838, water: 0x3a4a2a, lamp: 0xb8f070, fog: { color: 0x070d0a, near: 11, far: 50 }, light: "glow", props: ["roots"] },
  8: { name: "The show cave", rock: 0xa89a84, floor: 0x8a7a64, water: 0x4a7a8a, lamp: 0xfff0d0, fog: { color: 0x0b0b10, near: 15, far: 66 }, light: "lamps", props: ["fence"] },
  9: { name: "The springs under the dry lake", rock: 0x4a3430, floor: 0x5a4a40, water: 0x1f8a86, lamp: 0x7ae0d0, fog: { color: 0x080f12, near: 13, far: 58 }, light: "glow", props: ["roots"] },
};

/** Rock with rooms and tunnels in it: all that walking and drawing the inside needs (a lair's dungeon is one too, locks.ts). */
export interface Rock { n: number; theme: Theme; chambers: Chamber[]; tunnels: Tunnel[] }
/** Someone stood in a cave, and which way they face (0 is +z), in its own metres. */
export interface Stood extends Spot { yaw: number }
export interface Cave extends Rock {
  /** Its mouth's place id. */
  id: string;
  name: string;
  /** The mouth on the open ground, and which way the cave faces out. */
  door: Spot;
  yaw: number;
  /** The wild ones loose in the deepest chamber (the last), a level or two over the region's: none where a crew holds it. */
  wilds: { id: string; level: number; at: Spot }[];
  /** The pen in the deepest chamber, its gate toward the middle; its crew before it (the leader first); and where one of the Underkin stands by the cache once it is open. */
  pen?: { at: Spot; r: number; yaw: number; beasts: { id: string; at: Spot }[]; crew: Stood[]; kin: Stood };
  /** The cache in the deepest chamber: a tape (poi.ts tapeOf plays it). */
  cache: { at: Spot; tape: Poi };
}

/** Where you stand when you walk in (and where an agent's `cave(id)` puts you). */
export const MOUTH: P3 = { x: 0, z: -0.5, y: 0 };

/** The region whose cave has a rope at the back, and the world under the world behind it (inner.ts). */
export const ROPED = 8;
/** Where the rope hangs: in the passage out of the great room's back, just inside the rock. */
export const ropeOf = (c: Rock): Spot => { const d = c.chambers.at(-1)!; return { x: d.x, z: d.z - d.r * 1.5 - 0.6 }; };

/** How big a pen is, middle to wire. */
const PEN_R = 2.2;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** The point `d` metres from chamber c's middle toward (x, z). */
export function toward(c: Chamber, x: number, z: number, d: number): P3 {
  const a = Math.atan2(z - c.z, x - c.x);
  return { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, y: c.y };
}

function layout(n: number, p: Poi): Cave | null {
  const theme = THEMES[n], g = REGIONS[n - 1];
  if (!theme || !g) return null;
  const rnd = mulberry32(n * 4241 + 11), count = 3 + Math.floor(rnd() * 4);
  const chambers: Chamber[] = [{ x: 0, z: -10, r: 5, y: -1.6, roof: 5 }];
  for (let i = 1; i < count; i++) {
    const prev = chambers[i - 1]!, deepest = i === count - 1, u = rnd(), r = deepest ? (n === 6 ? 11 : 8.5 + u * 1.5) : 4 + u * 2.5, side = i % 2 ? 1 : -1;
    chambers.push({
      x: prev.x + side * (3 + rnd() * 5), z: prev.z - (prev.r + r + (deepest ? r * 0.5 + 3 : 3) + rnd() * 4), r,
      // each chamber a little lower than the last; the deepest one a ledge's drop below it
      y: prev.y - (deepest ? 3.4 + rnd() * 1.0 : 0.5 + rnd() * 1.1),
      roof: deepest ? (n === 6 ? 24 : 14.5 + rnd() * 3) : 3.8 + rnd() * 1.2,
      ...(deepest && { great: true as const }),
    });
  }
  const first = chambers[0]!;
  first.pool = { r: 2.4, depth: 0.75 }; // the pool you wade through, in the first chamber
  const tunnels: Tunnel[] = [{ kind: "mouth", w: 3.2, h: 3.4, pts: [{ x: 0, z: OUT_Z + 2, y: 0 }, { x: 0, z: 0, y: 0 }, toward(first, 0, 0, first.r - 1)] }];
  for (let i = 1; i < count; i++) {
    const a = chambers[i - 1]!, b = chambers[i]!, from = toward(a, b.x, b.z, a.r - 1);
    if (i === count - 1) {
      // the ledge: a low way level with the chamber above, out past the great room's rim, then nothing under you
      const ledge = toward(b, a.x, a.z, b.r - 1.4);
      tunnels.push({ kind: "drop", w: 2.6, h: 2.3, pts: [from, { ...ledge, y: a.y }] });
      // and the long way back up: out of the deepest chamber's side, round, and into the one above from its far side
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, d = Math.hypot(b.x - a.x, b.z - a.z), off = Math.max(a.r, b.r) + 5;
      const side = a.x >= b.x ? -1 : 1, nx = ((b.z - a.z) / d) * side, nz = (-(b.x - a.x) / d) * side;
      const w: P3 = { x: mx + nx * off, z: mz + nz * off, y: (a.y + b.y) / 2 };
      tunnels.push({ kind: "slope", w: 2.4, h: 2.8, pts: [toward(b, w.x, w.z, b.r - 1), w, toward(a, w.x, w.z, a.r - 1)] });
    } else {
      // the first way on is a squeeze; the rest are ordinary tunnels
      const to = toward(b, a.x, a.z, b.r - 1);
      tunnels.push(i === 1 ? { kind: "squeeze", w: 1.3, h: 1.7, pts: [from, to] } : { kind: "way", w: 2.6 + rnd() * 0.6, h: 3, pts: [from, to] });
    }
  }
  // The show cave goes on: a passage through the great room's back wall to the world under the world, a rope across it.
  if (n === ROPED) { const b = chambers[count - 1]!; tunnels.push({ kind: "way", w: 2.6, h: 3, pts: [{ x: b.x, z: b.z - b.r + 1, y: b.y }, { x: b.x, z: b.z - b.r * 1.5 - 3.5, y: b.y }] }); }
  // The deepest chamber: two of the region's wild ones from its last sections, a level or two over them, and the cache.
  const deep = chambers[count - 1]!, secs = sections(g), late = [...new Set(secs.slice(6, 11).flatMap((s) => s.wilds))].sort();
  const level = (secs[10]?.level ?? 1) + 1;
  const ang = rnd() * Math.PI * 2;
  const crew = crewOf(n), wilds = !crew && late.length ? [0, 1].map((i) => ({
    id: late[(hash(`${p.id}:${i}`) + i) % late.length]!, level: level + i,
    at: { x: deep.x + Math.cos(ang + i * 2.2) * deep.r * 0.45, z: deep.z + Math.sin(ang + i * 2.2) * deep.r * 0.45 },
  })) : [];
  const ca = ang + Math.PI * 1.1, tapes = (POIS.get(n) ?? []).filter((q) => q.kind === "tape").length;
  const cache = {
    at: { x: deep.x + Math.cos(ca) * deep.r * 0.55, z: deep.z + Math.sin(ca) * deep.r * 0.55 },
    tape: { id: `${p.id}.cache`, n, kind: "tape" as const, name: `${theme.name}, a tape in a tin`, x: p.x, z: p.z, k: p.k, tape: tapes },
  };
  // The pen: against the wall as far round as it goes from the ways in and out and the cache, the crew between it and you.
  let pen: Cave["pen"];
  if (crew) {
    const angle = (q: Spot) => Math.atan2(q.z - deep.z, q.x - deep.x), gap = (a: number, b: number) => Math.abs(wrapAngle(a - b));
    const kept = [ca, ...tunnels.flatMap((t) => (t.kind === "drop" ? [angle(t.pts[1]!)] : t.kind === "slope" ? [angle(t.pts[0]!)] : [])), ...(n === ROPED ? [-Math.PI / 2] : [])];
    const clear = (a: number) => Math.min(...kept.map((k) => gap(a, k)));
    const pa = Array.from({ length: 72 }, (_, i) => (i / 72) * Math.PI * 2).reduce((a, b) => (clear(b) > clear(a) ? b : a));
    /** `d` metres out from the middle toward the pen, `s` to its side, facing the middle. */
    const by = (d: number, s: number): Stood => ({ x: deep.x + Math.cos(pa) * d - Math.sin(pa) * s, z: deep.z + Math.sin(pa) * d + Math.cos(pa) * s, yaw: Math.atan2(-Math.cos(pa), -Math.sin(pa)) });
    const at = by(deep.r - PEN_R - 0.9, 0), round = gap(ca + 0.36, pa) > gap(ca - 0.36, pa) ? 0.36 : -0.36, k = ca + round;
    pen = {
      at: { x: at.x, z: at.z }, r: PEN_R, yaw: at.yaw,
      beasts: crew.pen.map((id, i, all) => { const q = by(deep.r - PEN_R - 0.9, (i - (all.length - 1) / 2) * 2); return { id, at: { x: q.x, z: q.z } }; }),
      crew: [by(1.5, 1.7), by(2, -2.1), by(2.8, 3)], // beside the gate, so you see what is behind them
      kin: { x: deep.x + Math.cos(k) * deep.r * 0.55, z: deep.z + Math.sin(k) * deep.r * 0.55, yaw: Math.atan2(-Math.cos(k), -Math.sin(k)) },
    };
  }
  return { id: p.id, n, name: theme.name, theme, ...(pen && { pen }), door: { x: p.x, z: p.z }, yaw: yawOf(p.id), chambers, tunnels, wilds, cache };
}

/** Every cave, by its mouth's place id: one per playable region. */
export const CAVES = new Map<string, Cave>([...POIS.values()].flat().filter((p) => p.kind === "cave").flatMap((p) => { const c = layout(p.n, p); return c ? [[p.id, c] as const] : []; }));
/** Region n's cave. */
export const caveOf = (n: number) => [...CAVES.values()].find((c) => c.n === n);

/** A spot in cave `c` (local metres) on the open ground, and back (as towns.ts does it). */
export function toWorld(c: Pick<Cave, "door" | "yaw">, at: Spot): Spot {
  const co = Math.cos(c.yaw), s = Math.sin(c.yaw);
  return { x: c.door.x + at.x * co + at.z * s, z: c.door.z - at.x * s + at.z * co };
}

/** The bumps in a chamber's floor: a few tens of centimetres, never a step too tall to walk. */
const bump = (c: Chamber, x: number, z: number) => 0.22 * Math.sin(x * 0.8 + c.z) * Math.cos(z * 0.65 + c.x);
/** The floor of chamber `c` at (x, z), its pool's bowl sunk into it. */
export function chamberFloor(c: Chamber, x: number, z: number): number {
  let y = c.y + bump(c, x, z);
  const d = Math.hypot(x - c.x, z - c.z);
  if (c.pool && d < c.pool.r) y -= c.pool.depth * (1 - (d / c.pool.r) ** 2);
  return y;
}
/** Where (x, z) falls along tunnel `t`: how far off its line, and the floor's height there. */
export function alongTunnel(t: Tunnel, x: number, z: number): { off: number; y: number } {
  let best = { off: Infinity, y: 0 };
  for (let i = 1; i < t.pts.length; i++) {
    const a = t.pts[i - 1]!, b = t.pts[i]!, dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz;
    const u = L ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L)) : 0;
    const off = Math.hypot(x - (a.x + dx * u), z - (a.z + dz * u));
    if (off < best.off) best = { off, y: lerp(a.y, b.y, u) };
  }
  return best;
}
/** Every floor at (x, z) you could stand on: each chamber's and tunnel's that reaches there, short of the rock. */
export function floors(c: Rock, x: number, z: number): number[] {
  const out: number[] = [];
  for (const ch of c.chambers) if (Math.hypot(x - ch.x, z - ch.z) < ch.r - BODY) out.push(chamberFloor(ch, x, z));
  for (const t of c.tunnels) { const a = alongTunnel(t, x, z); if (a.off < Math.max(0.2, t.w / 2 - BODY)) out.push(a.y); }
  return out;
}
/** The floor you land on stepping to (x, z) from height y: the highest no more than a step up, or none. */
export function landing(c: Rock, x: number, z: number, y: number): number | undefined {
  let best: number | undefined;
  for (const f of floors(c, x, z)) if (f <= y + STEP && (best === undefined || f > best)) best = f;
  return best;
}
/** Straight on, then a little either way: radians. */
const SLIDES = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05];
/** How far to each side it looks for a way through, metres. */
const ASIDE = [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7];
/** A step by (dx, dz): straight on if there is floor to land on, else sliding along the rock, else not at all. Off a
 *  ledge you drop to the floor below. */
export function step(c: Rock, at: P3, dx: number, dz: number): P3 {
  const to = (x: number, z: number): P3 | undefined => { const y = landing(c, x, z, at.y); return y === undefined ? undefined : { x, z, y }; };
  const L = Math.hypot(dx, dz);
  if (!L) return at;
  for (const a of SLIDES) { const k = Math.cos(a), s = Math.sin(a), p = to(at.x + (dx * k - dz * s) * k, at.z + (dz * k + dx * s) * k); if (p) return p; }
  // Flat against the rock, with a way through just to one side of where you are heading: along the wall to it. Aiming a
  // little off a tunnel's middle used to stop you dead beside it.
  const ux = dx / L, uz = dz / L;
  for (const s of ASIDE) if (to(at.x + ux - uz * s, at.z + uz + ux * s)) { const p = to(at.x - uz * L * Math.sign(s), at.z + ux * L * Math.sign(s)); if (p) return p; }
  return at;
}
/** The water over the floor where you stand: the first chamber's pool, filled to just under its rim. */
export function depth(c: Rock, at: P3): number {
  const ch = c.chambers.find((h) => h.pool && Math.hypot(at.x - h.x, at.z - h.z) < h.pool.r);
  return ch ? Math.max(0, ch.y - 0.12 - at.y) : 0;
}
/** How fast you go: half pace wading. */
export const pace = (c: Rock, at: P3) => (depth(c, at) > WADE ? 0.5 : 1);
/** Out of the mouth: past it, you are back on the open ground. */
export const outside = (at: Spot) => at.z > OUT_Z;
/** The chamber you stand in (its index), if any. */
export const chamberAt = (c: Rock, at: Spot) => c.chambers.findIndex((h) => Math.hypot(at.x - h.x, at.z - h.z) < h.r);
/** The wild one you walked into, if any. */
export const metAt = (c: Cave, at: Spot) => c.wilds.find((w) => Math.hypot(w.at.x - at.x, w.at.z - at.z) < MEET_R);
/** A shut pen's wire: nobody walks into it, you go round. */
export function outsidePen(c: Cave, at: P3): P3 {
  const p = c.pen, d = p ? Math.hypot(at.x - p.at.x, at.z - p.at.z) : 0, off = p ? p.r + BODY : 0;
  if (!p || d >= off || !d) return at;
  const x = p.at.x + ((at.x - p.at.x) / d) * off, z = p.at.z + ((at.z - p.at.z) / d) * off;
  return { x, z, y: landing(c, x, z, at.y) ?? at.y };
}
/** Whether you stand at the cache. */
export const atCache = (c: Cave, at: Spot) => Math.hypot(c.cache.at.x - at.x, c.cache.at.z - at.z) < REACH;
