// Finds where each region's high road (src/world/highroad.ts) can stand, for its SITES: `bun scripts/high-roads.ts [--only 3,7]`, or how
// the ones that stand there now climb: `--walk`.
// It walks each trail outward from its first stone and tries both sides, and takes the earliest spot where the whole climb is on
// plain dry ground, in a stretch you may already walk in, clear of every place, stone, city, lair, river, lake and prop, with
// the next stone, the city or a lair in plain sight from its top. Paste what it prints.
import { deckOf } from "../src/world/causeway.ts";
import { CITIES, cityAt } from "../src/world/cities.ts";
import { DENS } from "../src/world/ground-of.ts";
import { hillAt, highPlanks, offRoad, SPECS, standRoad, type HighRoad, type Site } from "../src/world/highroad.ts";
import { HUNTS } from "../src/world/hunts.ts";
import { ARCHES, clearOf, LAKES, LANDFORM, landscape, LOOKOUTS, offSight, offTrail, ROADS } from "../src/world/landform.ts";
import { onLodge } from "../src/world/lodges.ts";
import { propsOf } from "../src/world/props.ts";
import { onLot } from "../src/world/towns.ts";
import { bandAt, pointAt, TRAILS, WORLD } from "../src/world/trail.ts";
import { COLS, dry, groundFrom, heightAt, openRegions, OWNER, ownerAt, pace, refine, riverLine, road, STEP, type World } from "../src/world/world.ts";

type At = { x: number; z: number };
const only = process.argv[process.argv.indexOf("--only") + 1]?.split(",").map(Number), far = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z);
/** Spots all over road r: its lines every 8 m. */
const along = (r: HighRoad): At[] => [r.path, r.slide, r.leap].flatMap((l) => l.slice(1).flatMap((b, i) => { const a = l[i]!, n = Math.ceil(far(a, b) / 8); return Array.from({ length: n + 1 }, (_, j) => ({ x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n })); }));
/** The regions open to someone who has just come to region n by the road. */
const openTo = (n: number) => { const r = road(), i = r.indexOf(n); return openRegions(new Set(r.slice(0, i < 0 ? 0 : i))); };
/** How high the land by (x, z) is drawn when you first come to region n, 0 to 1: view.ts sinks it toward a shut border. */
export function lifted(n: number, x: number, z: number, open = openTo(n)): number {
  let low = 1;
  for (const c of [Math.floor(x / STEP), Math.ceil(x / STEP)]) for (const r of [Math.floor(z / STEP), Math.ceil(z / STEP)]) {
    let own = 0, all = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const o = OWNER[(r + j) * COLS + c + i]; if (o) { all++; if (o === n || open.has(o)) own++; } }
    low = Math.min(low, own / (all || 1));
  }
  return low;
}
/** How far road r's land is sunk at its worst, 0 to 1. */
export const sunk = (r: HighRoad): number => { const open = openTo(r.n); return 1 - Math.min(...r.path.map((p) => lifted(r.n, p.x, p.z, open))); };
export function whyNot(r: HighRoad): string | undefined {
  const n = r.n, band = bandAt(r.site.x, r.site.z);
  for (const p of along(r)) {
    if (bandAt(p.x, p.z) < 1 || bandAt(p.x, p.z) > band) return "band";
    if (!clearOf(p.x, p.z, 26)) return "place";
    if (cityAt(p.x, p.z, 30) || onLot(p.x, p.z) || onLodge(p.x, p.z)) return "town";
    if (!dry(WORLD, p.x, p.z, 0.6)) return "wet";
    if (Math.abs(riverLine(p.x, p.z)) < 0.024) return "river";
    for (let a = 0; a < 8; a++) if (ownerAt(p.x + Math.cos(a * 0.785) * 60, p.z + Math.sin(a * 0.785) * 60) !== n) return "shore";
  }
  if (sunk(r) > 0.2) return "border";
  const all = along(r), near = (q: At, d: number) => all.some((p) => far(p, q) < d);
  for (const p of r.path) if (p.h > 1.5 && offTrail(n, p.x, p.z) < 26) return "trail";
  if (LOOKOUTS.some((l) => l.n === n && near(l, 125))) return "lookout";
  if (LAKES.some((l) => near(l, l.r * 2.2 + 10))) return "lake";
  if (ARCHES.some((l) => near(l, 45))) return "arch";
  if (DENS.get(n)?.some((d) => near(d, 45))) return "den";
  if (propsOf(n).some((p) => offRoad(r, p.x, p.z) < 9 || (r.pool && far(p, r.pool) < r.pool.r + 8))) return "prop";
  return undefined;
}
export const RUN = 5; // metres a second, view.ts's run off the trail
/** The world with its landforms, to load a region's fine ground into. */
export const copy = (): World => landscape({ ...WORLD, y: WORLD.y.slice(), pads: new Map(WORLD.pads) });
/** Walks road r's line a third of a metre at a time, as view.ts stands you on it: how high, how long, its worst step. */
export function climb(w: World, r: HighRoad) {
  const deck = deckOf(highPlanks(r, (x, z) => heightAt(w, x, z)));
  const stand = (x: number, z: number, from: number) => Math.max(heightAt(w, x, z), deck(x, z, from + 1.1) ?? -Infinity);
  let y = heightAt(w, r.path[0]!.x, r.path[0]!.z), t = 0, step = 0, wet = 0;
  for (let i = 0; i + 1 < r.path.length; i++) {
    const a = r.path[i]!, b = r.path[i + 1]!, l = far(a, b), n = Math.ceil(l * 3), at = (j: number) => ({ x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n });
    for (let j = 1; j <= n; j++) {
      const p = at(j), q = at(Math.min(n, j + 6)), to = stand(p.x, p.z, y);
      step = Math.max(step, Math.abs(to - y));
      if (deck(p.x, p.z, to + 0.1) === undefined && !dry(w, p.x, p.z)) wet++;
      t += l / n / pace(RUN, 0, (stand(q.x, q.z, to) - to) / 2).v; y = to;
    }
  }
  return { rise: y - heightAt(w, r.path[0]!.x, r.path[0]!.z), t, step, wet };
}

/** What you can see from the top of r: the nearest of the next stone, the city and the lairs with nothing in the way. */
export function seen(r: HighRoad, ground: (x: number, z: number) => number, top: number): Pick<Site, "sees" | "at"> | undefined {
  const t = TRAILS.get(r.n)!, k = bandAt(r.site.x, r.site.z) - 1, city = CITIES.get(r.n);
  const marks: [Site["sees"], At | undefined, number][] = [["city", city && { x: city.door.x, z: city.door.z }, 8], ["stone", t.stones[k], 3], ["lair", [...HUNTS.values()].flatMap((h) => (h.n === r.n ? [h.lair] : [])).sort((a, b) => far(a, r.top) - far(b, r.top))[0], 3]];
  for (const [sees, p, up] of marks) {
    if (!p) continue;
    const d = far(p, r.top), y1 = ground(p.x, p.z) + up;
    if (d > 1100 || d < 60) continue;
    let clear = true;
    for (let s = 14; s < d - 10 && clear; s += 8) { const u = s / d; clear = ground(r.top.x + (p.x - r.top.x) * u, r.top.z + (p.z - r.top.z) * u) < top + 1.7 + (y1 - top - 1.7) * u; }
    if (clear) return { sees, at: [Math.round(p.x), Math.round(p.z)] };
  }
  return undefined;
}
if (import.meta.main && process.argv.includes("--walk")) for (const r of ROADS.values()) {
  const real = copy();
  refine(real, r.n, groundFrom(new Uint8Array(await Bun.file(new URL(`../public/ground/${r.n}.bin`, import.meta.url)).arrayBuffer())));
  for (const [on, w] of [["coarse", copy()], ["fine", real]] as const) { const c = climb(w, r); console.log(r.n, r.name, on, `${c.rise.toFixed(0)} m up, ${c.t.toFixed(0)} s, worst step ${c.step.toFixed(2)} m, ${c.wet} wet`, whyNot(r) ?? "clear"); }
} else if (import.meta.main) for (const [n, t] of TRAILS) {
  if (!SPECS[n] || (only?.length && only.every((v) => v > 0) && !only.includes(n))) continue;
  const why: Record<string, number> = {};
  let best: { site: Site; score: number } | undefined;
  for (let s = t.stoneAt[0]! * 0.5 + 20; s < t.stoneAt[9]!; s += 18) for (const side of [1, -1] as const) for (const turn of [0, 0.25, -0.25, 0.5, -0.5]) for (const flip of [0, Math.PI]) {
    const p = pointAt(t, s), q = pointAt(t, s + 1), yaw = Math.atan2(q.z - p.z, q.x - p.x) + turn + flip;
    const site: Site = { x: Math.round(p.x), z: Math.round(p.z), yaw: +yaw.toFixed(3), side, k: bandAt(p.x, p.z) - 1, sees: "stone", at: [0, 0] };
    if (best && best.score < s / 200) continue;
    const r = standRoad(n, site, WORLD), no = whyNot(r);
    if (no) { why[no] = (why[no] ?? 0) + 1; continue; }
    const ys = along(r).map((v) => heightAt(WORLD, v.x, v.z) - 0), swell = Math.max(...ys) - Math.min(...ys);
    const plain = (x: number, z: number) => heightAt(WORLD, x, z) + (WORLD.land ? 0 : LANDFORM.rise(x, z));
    const see = seen(r, (x, z) => { const h = hillAt(r, x, z); return Math.max(heightAt(WORLD, x, z) + h.h, h.own > 0 ? 0 : plain(x, z)); }, heightAt(WORLD, r.top.x, r.top.z) + r.top.h);
    if (!see) { why.blind = (why.blind ?? 0) + 1; continue; }
    const score = s / 200 + sunk(r) * 12 + swell / 6 + (offSight(n, r.mid.x, r.mid.z) < 60 ? 2 : 0) + (see.sees === "lair" ? 2 : 0);
    if (!best || score < best.score) best = { site: { ...site, ...see }, score };
  }
  console.log(best ? `  ${n}: ${JSON.stringify(best.site).replace(/"(\w+)":/g, " $1: ").replace(/ at:/, " at:").replace(/}$/, " }")}, // score ${best.score.toFixed(1)}` : `  // ${n}: nowhere`, JSON.stringify(why));
}
