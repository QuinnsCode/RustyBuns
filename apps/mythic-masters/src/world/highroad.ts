// The high roads (#8280): in each of regions 1 to 9, one side path that leaves the trail and climbs. Each is a line drawn
// in metres from the trail (`a` along it, `o` out from it, `h` up), and the land under it is made from the line: inside the
// line's bends the ground runs from one leg to the next, outside them it falls away. So a path always lies on its hill,
// and the hill is always the shape its path needs. Where a leg is planks (a stair, a bridge, a boardwalk) the ground is
// left alone and the planks hold you up; they are drawn and stood on from one list, as the trail's are (causeway.ts).
// Where each stands is SITES, picked once by scripts/high-roads.ts to keep off everything a save knows; the test holds it.
// No three.js: landform.ts raises the ground, highroad-view.ts draws the rest, view.ts walks you up.
import { clamp, lerp } from "@rustybuns/util";
import { arr, int, obj, str } from "@rustybuns/util/guard";
import raw from "../../content/high-roads.json";
import { deckOf, GAP, type Plank } from "./causeway.ts";
import { heightAt, noise, type Lake, type World } from "./world.ts";

export interface Spot { x: number; z: number }
/** A point of a line: metres along the trail, out from it, and up; `deck`: planks lead here from the point before. */
type P = readonly [a: number, o: number, h: number, deck?: "deck"];
interface Spec {
  /** What it is, as the game says it. */
  name: string;
  path: readonly P[];
  /** Level ground at the top, or where a bridge lands: [a, o, r, h]. */
  flats?: readonly (readonly [number, number, number, number])[];
  /** A planked floor: [a, o, half its side, h]. */
  floor?: readonly [number, number, number, number];
  /** How steeply the hill falls away outside the path, and how sheer it stands between two legs. */
  fall: number; sheer: number;
  /** A way down: a slide on the ground, or a plank to jump off (`leap`) with deep water under it (`pool`: a, o, r). */
  slide?: readonly P[]; leap?: readonly P[]; pool?: readonly [number, number, number];
  /** What the steps are cut from. */
  steps: "board" | "log" | "stone";
}

/** Points round (ca, co), from `d0` to `d1` degrees (-90 is toward the trail), its radius and height running evenly. */
const arc = (ca: number, co: number, r0: number, r1: number, d0: number, d1: number, h0: number, h1: number, deck?: "deck"): P[] => {
  const n = Math.max(1, Math.ceil((Math.abs(d1 - d0) * Math.PI * (r0 + r1)) / 360 / 8));
  return Array.from({ length: n + 1 }, (_, i): P => { const u = i / n, t = (lerp(d0, d1, u) * Math.PI) / 180, r = lerp(r0, r1, u); return [ca + r * Math.cos(t), co + r * Math.sin(t), lerp(h0, h1, u), deck]; });
};

export const SPECS: Record<number, Spec> = {
  1: { name: "the fire tower on the white dune", steps: "board", fall: 0.5, sheer: 4,
    path: [[-6, 5, 0], [-12, 20, 0], [-50, 48, 5], [40, 64, 12], [-34, 84, 19], [-7, 112, 26], [7, 112, 31.5, "deck"], [7, 128, 37.5, "deck"], [-7, 128, 43, "deck"], [-7, 121, 45, "deck"], [0, 121, 45, "deck"]],
    flats: [[0, 120, 13, 26]], floor: [0, 121, 4.4, 45], leap: [[3.5, 118, 45], [12.5, 113, 45, "deck"]], slide: [[17, 110, 25], [46, 92, 10], [66, 60, 2], [70, 18, 0]] },
  2: { name: "the swinging bridge", steps: "log", fall: 2, sheer: 5,
    path: [[30, 5, 0], [30, 22, 0], [70, 46, 7], [-6, 62, 15], [66, 84, 25], [17.6, 102, 34], [12, 104, 34], [-36, 112, 36, "deck"], [-41.7, 110, 36], [-60, 104, 41], [-66.8, 112, 46], [-72, 118, 46]],
    flats: [[12, 104, 6, 34], [-36, 112, 6, 36], [-72, 118, 8, 46]] },
  3: { name: "the bald dome", steps: "stone", fall: 1.8, sheer: 5,
    path: [[0, 5, 0], [0, 22, 0], [29, 49, 4], ...arc(0, 105, 58, 40, -50, 180, 6, 27), ...arc(0, 105, 22, 20, 180, 20, 31, 41), [8.5, 108, 45], [0, 105, 45]],
    flats: [[0, 105, 9, 45]], leap: [[-5, 99, 45], [-18.5, 85.5, 45, "deck"]], pool: [-26, 78, 14] },
  4: { name: "the rainforest stair", steps: "log", fall: 1.4, sheer: 5,
    path: [[0, 5, 0], [0, 22, 0], ...arc(0, 100, 66, 24, -90, 430, 3, 50), [2.7, 107.5, 56], [0, 100, 56]], flats: [[0, 100, 8, 56]] },
  5: { name: "the sand ladder", steps: "board", fall: 0.6, sheer: 4,
    path: [[-70, 5, 0], [-72, 22, 0], [-100, 52, 7], [-34, 72, 16], [-90, 98, 27], [-30, 114, 37], [36, 108.6, 47], [44, 108, 47]],
    flats: [[44, 108, 8, 47]], slide: [[46, 100, 47], [48, 62, 17], [49, 36, 3], [49, 18, 0]] },
  6: { name: "the mesa ledges", steps: "stone", fall: 4, sheer: 8,
    path: [[0, 5, 0], [0, 24, 0], [55, 42, 7], [-50, 60, 17], [52, 80, 29], [-21.2, 98.8, 39], [-26, 100, 39], [-46, 112, 41, "deck"], [-49, 114.6, 41], [-60, 124, 45], [-50.8, 132, 49], [-44, 138, 49]],
    flats: [[-26, 100, 5, 39], [-46, 112, 4, 41], [-44, 138, 9, 49]] },
  7: { name: "the heron walk", steps: "board", fall: 1, sheer: 4,
    path: [[0, 5, 0], [0, 20, 0], ...arc(0, 75, 48, 48, -90, 130, 0.6, 12, "deck"), ...arc(0, 75, 31, 31, 130, -80, 14, 23, "deck"), ...arc(0, 75, 14.5, 14.5, -80, 140, 25, 33, "deck"), [0, 75, 34, "deck"]],
    floor: [0, 75, 5, 34], leap: [[-3, 73, 34], [-12.5, 70, 34, "deck"]], pool: [-20.5, 67, 13] },
  8: { name: "the blue hole bluffs", steps: "stone", fall: 3, sheer: 6,
    path: [[-60, 5, 0], [-60, 24, 0], [-95, 48, 6], [-45, 62, 14], [-95, 84, 24], [-43.8, 96.6, 34], [-38, 98, 34], [14, 104, 34, "deck"], [19.6, 106.2, 34], [40, 114, 38], [51.7, 105, 42], [58, 100, 42]],
    flats: [[-38, 98, 6, 34], [14, 104, 6, 34], [58, 100, 8, 42]], leap: [[-11, 101, 34], [-10, 97.5, 34, "deck"]], pool: [-10.5, 91, 14] },
  9: { name: "the round pyramid", steps: "stone", fall: 1.6, sheer: 8,
    path: [[0, 5, 0], [0, 22, 0], ...arc(0, 104, 70, 70, -90, 40, 2, 4), ...arc(0, 104, 54, 54, 40, 170, 15, 15), ...arc(0, 104, 38, 38, 170, 300, 26, 26), ...arc(0, 104, 22, 22, 300, 400, 37, 37), [6.1, 109.1, 48], [0, 104, 48]],
    flats: [[0, 104, 8, 48]] },
};

/** Where each leaves its trail: the spot on it, which way `a` runs (radians), which side `o` is on, and what the top looks out at. */
export interface Site { x: number; z: number; yaw: number; side: 1 | -1; k: number; sees: "stone" | "city" | "lair"; at: readonly [number, number] }
export const SITES: Record<number, Site> = {
  // From `bun scripts/high-roads.ts`: run it again if the test says something has moved into the way of one.
  1: { x: 23887, z: 6272, yaw: 0.495, side: 1, k: 0, sees: "city", at: [24704,6656] },
  2: { x: 23600, z: 12518, yaw: 1.571, side: -1, k: 3, sees: "stone", at: [23600,12600] },
  3: { x: 18491, z: 7582, yaw: 0.857, side: -1, k: 0, sees: "stone", at: [18400,7400] },
  4: { x: 7561, z: 5181, yaw: -0.036, side: -1, k: 0, sees: "city", at: [7904,5456] },
  5: { x: 13989, z: 5883, yaw: -1.909, side: -1, k: 0, sees: "stone", at: [13800,5600] },
  6: { x: 1214, z: 11586, yaw: 2.106, side: 1, k: 0, sees: "stone", at: [1400,11400] },
  7: { x: 9317, z: 6510, yaw: 0.79, side: 1, k: 0, sees: "city", at: [9083,6409] },
  8: { x: 7600, z: 13505, yaw: -1.321, side: -1, k: 2, sees: "stone", at: [7600,13400] },
  9: { x: 11666, z: 11934, yaw: 5.998, side: 1, k: 0, sees: "stone", at: [11800,11800] },
};

/** What the Book says at each top, once, and nowhere else. */
const Lines = obj({ tops: arr(obj({ n: int(1, 16), line: str(160, { min: 1 }) }), 16, { min: 9 }) });
export const LINES = new Map(Lines(raw).tops.map((t) => [t.n, t.line]));

// --- one road, stood in the world -------------------------------------------------------------------------------------
interface Pt3 extends Spot { h: number; deck: boolean }
interface Seg { a: Pt3; b: Pt3; r: number }
/** A hill: the legs it carries, and the outline they make. */
interface Body { segs: Seg[]; hull: Spot[] }
export interface HighRoad {
  n: number; name: string; spec: Spec; site: Site;
  path: Pt3[]; top: Pt3; length: number;
  slide: Pt3[]; leap: Pt3[]; pool?: Lake;
  bodies: Body[];
  /** The middle of it all, and how far it reaches. */
  mid: Spot; reach: number;
}
const cross = (o: Spot, a: Spot, b: Spot) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
function hullOf(pts: readonly Spot[]): Spot[] {
  const s = [...pts].sort((p, q) => p.x - q.x || p.z - q.z), half = (list: readonly Spot[]) => { const h: Spot[] = []; for (const p of list) { while (h.length > 1 && cross(h.at(-2)!, h.at(-1)!, p) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  return [...half(s), ...half([...s].reverse())];
}
/** How far along a to b (x, z) lies, 0 to 1, and how far off that line. */
function onto(a: Spot, b: Spot, x: number, z: number): { u: number; d: number } {
  const dx = b.x - a.x, dz = b.z - a.z, u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return { u, d: Math.hypot(x - a.x - dx * u, z - a.z - dz * u) };
}
function outside(hull: readonly Spot[], x: number, z: number): number {
  let d = Infinity, inside = hull.length > 2;
  for (let i = 0; i < hull.length; i++) { const p = hull[i]!, q = hull[(i + 1) % hull.length]!; inside &&= cross(p, q, { x, z }) >= 0; d = Math.min(d, onto(p, q, x, z).d); }
  return inside ? 0 : d;
}
const segsOf = (pts: readonly Pt3[]) => pts.slice(1).map((b, i): Seg => ({ a: pts[i]!, b, r: 0 }));

/** Road n standing at `site`, over the plain ground `w` (which only sets its pool's level). */
export function standRoad(n: number, site: Site, w: World): HighRoad {
  const spec = SPECS[n]!, c = Math.cos(site.yaw), s = Math.sin(site.yaw);
  const at = ([a, o, h, deck]: P): Pt3 => ({ x: site.x + a * c - o * s * site.side, z: site.z + a * s + o * c * site.side, h, deck: !!deck });
  const path = spec.path.map(at), slide = (spec.slide ?? []).map(at), leap = (spec.leap ?? []).map(at);
  // Legs on the ground, a hill to each run of them between bridges; the flats and the slide go with the hill they touch.
  const runs: Pt3[][] = [[]];
  for (const p of path) { if (p.deck) runs.push([p]); else runs.at(-1)!.push(p); }
  const bodies = runs.flatMap((r) => (r.length > 1 ? [{ segs: segsOf(r), ends: r }] : []));
  const nearest = (p: Spot) => bodies.reduce((b, q) => (Math.min(...q.ends.map((e) => Math.hypot(e.x - p.x, e.z - p.z))) < Math.min(...b.ends.map((e) => Math.hypot(e.x - p.x, e.z - p.z))) ? q : b));
  for (const [a, o, r, h] of spec.flats ?? []) { const p = at([a, o, h]); nearest(p).segs.push({ a: p, b: p, r }); }
  if (slide[0]) nearest(slide[0]).segs.push(...segsOf(slide));
  const [pa, po, pr] = spec.pool ?? [0, 0, 0], q = at([pa, po, 0]);
  const rim = Array.from({ length: 16 }, (_, i) => heightAt(w, q.x + Math.cos(i * 0.3927) * pr * 1.2, q.z + Math.sin(i * 0.3927) * pr * 1.2));
  const all = [...path, ...slide, ...leap], mid = { x: all.reduce((t, p) => t + p.x, 0) / all.length, z: all.reduce((t, p) => t + p.z, 0) / all.length };
  return {
    n, name: spec.name, spec, site, path, slide, leap, mid, top: path.at(-1)!,
    length: segsOf(path).reduce((t, g) => t + Math.hypot(g.b.x - g.a.x, g.b.z - g.a.z), 0),
    ...(pr ? { pool: { x: q.x, z: q.z, r: pr, level: Math.min(...rim) - 0.2, isle: 0, deep: 7, rim: 1.22 } } : {}),
    bodies: bodies.map((b) => ({ segs: b.segs, hull: hullOf(b.segs.flatMap((g) => (g.r ? Array.from({ length: 12 }, (_, i) => ({ x: g.a.x + Math.cos(i * 0.5236) * g.r, z: g.a.z + Math.sin(i * 0.5236) * g.r })) : [g.a, g.b]))) })),
    reach: Math.max(...all.map((p) => Math.hypot(p.x - mid.x, p.z - mid.z))) + 90,
  };
}

const FLAT = 3; // metres either side of the line that stay level with it, on the hill's outside
/** How high road r's hill stands at (x, z), and how much of the land there is its own (0 to 1). */
export function hillAt(r: HighRoad, x: number, z: number): { h: number; own: number } {
  if (Math.hypot(x - r.mid.x, z - r.mid.z) > r.reach) return { h: 0, own: 0 };
  let h = 0, own = 0;
  for (const b of r.bodies) {
    const off = outside(b.hull, x, z);
    if (off > 90) continue;
    let sum = 0, w = 0, near = Infinity;
    for (const g of b.segs) { const t = onto(g.a, g.b, x, z), d = Math.max(0, t.d - g.r), k = 1 / (d ** r.spec.sheer + 1e-3); near = Math.min(near, d); w += k; sum += k * lerp(g.a.h, g.b.h, t.u); }
    const rough = 1.6 * clamp((near - 4) / 8, 0, 1) * noise(x / 13, z / 13, 601);
    h = Math.max(h, sum / w + rough - r.spec.fall * (1 + 0.25 * noise(x / 24, z / 24, 602)) * Math.max(0, off - FLAT));
    own = Math.max(own, clamp((75 - off) / 50, 0, 1));
  }
  // A road that is all planks still keeps the land under it as it was.
  if (!r.bodies.length) own = 0;
  return { h, own };
}

// --- planks -----------------------------------------------------------------------------------------------------------------
export interface HighPlank extends Plank { half: number; /** A bridge hangs; anything else stands on posts. */ hung: boolean; /** The plank you jump from: no legs, no rail, and nothing under it. */ jump?: boolean }
/** Every plank of road r, on the ground as it is now. A run of them starts at the ground's height where it leaves it and,
 *  if it lands on ground again, meets it there. */
export function highPlanks(r: HighRoad, ground: (x: number, z: number) => number): HighPlank[] {
  const out: HighPlank[] = [];
  /** Lays the run pts[0] (where it starts) to its last, from height y0; answers the last one's height. */
  const lay = (pts: readonly Pt3[], y0: number, y1: number | undefined, hung: boolean, jump = false) => {
    const segs = segsOf(pts), L = segs.reduce((t, g) => t + Math.hypot(g.b.x - g.a.x, g.b.z - g.a.z), 0), h0 = pts[0]!.h, fix = y1 === undefined ? 0 : y1 - (y0 + pts.at(-1)!.h - h0);
    let s = 0;
    for (const g of segs) {
      const dx = g.b.x - g.a.x, dz = g.b.z - g.a.z, l = Math.hypot(dx, dz), n = Math.max(1, Math.round(l / GAP)), yaw = Math.atan2(dz, dx);
      for (let j = 0; j <= n; j++) { const u = j / n, v = (s + l * u) / L, x = g.a.x + dx * u, z = g.a.z + dz * u, y = y0 + lerp(g.a.h, g.b.h, u) - h0 + fix * v - (hung ? L * 0.028 * Math.sin(Math.PI * v) ** 2 : 0); out.push({ x, z, y: Math.max(y, hung ? ground(x, z) : -Infinity) + 0.08, yaw, half: jump ? 1.25 : HIGH_HALF, hung, jump }); }
      s += l;
    }
    return y0 + pts.at(-1)!.h - h0 + fix;
  };
  let y = 0;
  for (let i = 1; i < r.path.length; i++) {
    if (!r.path[i]!.deck) continue;
    let j = i; while (r.path[j + 1]?.deck) j++;
    const a = r.path[i - 1]!, b = r.path[j]!, lands = j < r.path.length - 1;
    y = lay(r.path.slice(i - 1, j + 1), ground(a.x, a.z), lands ? ground(b.x, b.z) : undefined, lands);
    i = j;
  }
  const f = r.spec.floor;
  if (f) for (let j = -Math.floor(f[2] / GAP); j <= Math.floor(f[2] / GAP); j++) out.push({ x: r.top.x + j * GAP * Math.cos(r.site.yaw), z: r.top.z + j * GAP * Math.sin(r.site.yaw), y: y + 0.08, yaw: r.site.yaw, half: f[2], hung: false });
  const [from] = r.leap;
  if (from) {
    // off a bridge, off a planked floor, or off the rock
    const on = deckOf(out)(from.x, from.z);
    lay(r.leap, on === undefined ? ground(from.x, from.z) : on - 0.08, undefined, false, true);
  }
  return out;
}
const HIGH_HALF = 1.5;

// --- asking about where you are ------------------------------------------------------------------------------------------
export const inReach = (r: HighRoad | undefined, x: number, z: number): r is HighRoad => !!r && Math.hypot(x - r.mid.x, z - r.mid.z) < r.reach;
/** Metres from (x, z) to road r's line, its slide and its plank. */
export function offRoad(r: HighRoad, x: number, z: number): number {
  let d = Infinity;
  for (const l of [r.path, r.slide, r.leap]) for (let i = 0; i + 1 < l.length; i++) d = Math.min(d, onto(l[i]!, l[i + 1]!, x, z).d);
  return d;
}
/** Which way road r's slide runs at (x, z), if you are on it: a unit step downhill. */
export function slideAt(r: HighRoad, x: number, z: number): Spot | undefined {
  for (let i = 0; i + 1 < r.slide.length; i++) {
    const a = r.slide[i]!, b = r.slide[i + 1]!;
    if (onto(a, b, x, z).d < 4 && (a.h > 3 || b.h > 3)) { const l = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; }
  }
  return undefined;
}
export const SLIDE_V = 13; // metres a second down a slide
export const nearTop = (r: HighRoad, x: number, z: number) => Math.hypot(x - r.top.x, z - r.top.z) < 7;
/** Where you leave the plank. */
export const lipOf = (r: HighRoad): Spot | undefined => r.leap.at(-1);
