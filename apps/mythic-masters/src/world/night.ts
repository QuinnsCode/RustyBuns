// The safe paths at night. Each night a few of a region's campfires, its cabins and its arena are the safe houses, joined by
// a few winding paths that solar lights come up along at dusk: dim, just enough to keep your feet and see the edges.
// On a path, by a lit fire or at a house, nothing touches you. Off them, something starts to stalk you, and it catches
// you in ten seconds far out in the dark or thirty close to the lights. Which fires and which paths change every
// night, from the night's number and the region, so a party's night is the same for everyone (the world clock is shared).
// No three.js and no DOM: view.ts draws the lights and runs the stalk, the tests walk the paths.
import { clamp, lerp, mulberry32 } from "@rustybuns/util";
import { REGIONS } from "../regions.ts";
import { DAWN_HOUR, DAY } from "./nature.ts";
import { POIS } from "./poi.ts";
import coarse from "./coarse.json";
import { landscape } from "./landform.ts";
import { arenaOf, buildWorld, dry, type World } from "./world.ts";

export const HOUSES = 8;          // campfires that are safe houses tonight, besides the arena
export const PATH_HALF = 4;       // metres either side of a path's line that are safe
export const HOUSE_R = 24;        // a house keeps this much round it safe (a lit fire's light, poi.ts SHELTER_R)
export const LIGHT_STEP = 12;     // metres between the solar lights down each side of a path
const PT_STEP = 8;                // metres between a path's points
const DRY_REACH = 80;             // a point in water steps this far either side, at most, to find dry ground
const ACROSS = 0.1;               // a house whose cheapest path runs over water for more than this share of it is left out tonight
export const CATCH_FAR = 10, CATCH_NEAR = 30; // seconds until something catches you, far out and close to safety
const FAR = 150;                  // this far from safety, it is as quick as it gets
const DRAIN = 5;                  // seconds back on a path for the stalk to fade from full
export const BOSS_EVERY = 5;      // one night in five is a boss night in each region
export const SWEEP = 3.5;         // m/s the dark rolls down a path on a boss night: faster than a walk, slower than a run
export const DARK_LEN = 36;       // metres of path the dark puts out at once
const FLICKER = 30;               // metres ahead of the dark where the lights flicker, the warning
export const GAP = 120;                 // metres of lit path between one wave of dark and the next

export interface House { id: string; x: number; z: number }
/** `at` is the metres along the path to each point; `phase` where its wave of dark starts on a boss night. */
export interface Path { from: string; to: string; pts: [number, number][]; at: number[]; phase: number }
/** `boss`: the boss night, when the dark rolls down each path from one house to the next and the lights flicker before it. */
export interface Night { n: number; night: number; boss: boolean; houses: House[]; paths: Path[] }
/** A solar light: where it stands, which path it lights and how far along. */
export type Light = [x: number, z: number, path: number, s: number];

/** Whether region n's night `night` is a boss night: one in BOSS_EVERY, on a different night in each region. */
export const bossNight = (n: number, night: number) => (((night + n * 3) % BOSS_EVERY) + BOSS_EVERY) % BOSS_EVERY === BOSS_EVERY - 1;

/** Which night it is `t` seconds into the walk: the count turns over at noon, so one night never changes at midnight. */
export const nightOf = (t: number) => Math.floor(t / DAY + (DAWN_HOUR - 12) / 24);

const cache = new Map<string, Night>();
/** Region n's safe houses and paths on night `night`: the arena, its cabins (every night) and HOUSES of its fires, joined by the shortest tree. */
export function safePaths(n: number, night: number): Night {
  const key = `${n}:${night}`, hit = cache.get(key);
  if (hit) return hit;
  const g = REGIONS.find((r) => r.n === n), r = mulberry32((n * 7919 + night * 104729) >>> 0);
  const fires = (POIS.get(n) ?? []).filter((p) => p.kind === "fire").map((p) => ({ id: p.id, x: p.x, z: p.z, k: r() }));
  fires.sort((a, b) => a.k - b.k);
  const cabins = (POIS.get(n) ?? []).filter((p) => p.kind === "cabin").map(({ id, x, z }) => ({ id, x, z }));
  const houses: House[] = [...(g ? [{ id: `arena:${n}`, ...arenaOf(g) }] : []), ...cabins, ...fires.slice(0, HOUSES).map(({ id, x, z }) => ({ id, x, z }))];
  // Prim's tree: every house reached by the cheapest new path, so a night has houses - 1 paths and no loops. A metre of
  // open water costs WET times a dry one, so the tree walks round a bay rather than across it when land joins the two.
  // A house that can only be reached across the sea (an island's fire) isn't a safe house tonight: no path, no lights.
  const paths: Path[] = [], inTree = houses.slice(0, 1), out = houses.slice(1);
  while (out.length) {
    let best = { a: inTree[0]!, i: 0, d: Infinity };
    for (const a of inTree) out.forEach((b, i) => { const { c, wet } = cost(a, b); if (wet <= ACROSS && c < best.d) best = { a, i, d: c }; });
    if (best.d === Infinity) break; // the rest are only reached across water
    const b = out.splice(best.i, 1)[0]!;
    inTree.push(b);
    const pts = wind(best.a, b, r()), at = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
    paths.push({ from: best.a.id, to: b.id, pts, at, phase: r() });
  }
  const out2 = { n, night, boss: bossNight(n, night), houses: inTree, paths };
  if (cache.size > 64) cache.clear();
  cache.set(key, out2);
  return out2;
}

// The paths read the coarse ground, never the fine ground streamed in round each player, so a party's night is the
// same for everyone whatever they have walked near. It has the hills and lakes you walk on (landform.ts), or a path
// planned without them runs through a lake. Built the first time a night needs it.
let land: World | undefined;
const LAND = () => (land ??= landscape(buildWorld(coarse)));

const WET = 6;
const costs = new Map<string, { c: number; wet: number }>(); // houses don't move, so a pair costs the same every night
/** What a path from a to b costs (`c`): its length, with every metre over the sea or a river WET times dearer; `wet` the share of it over water. */
function cost(a: House, b: House): { c: number; wet: number } {
  const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`, hit = costs.get(key);
  if (hit !== undefined) return hit;
  const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(d / (PT_STEP * 2)));
  let wet = 0;
  for (let i = 1; i < steps; i++) if (!dry(LAND(), lerp(a.x, b.x, i / steps), lerp(a.z, b.z, i / steps))) wet++;
  const c = { c: d * (1 + ((WET - 1) * wet) / steps), wet: wet / steps };
  costs.set(key, c);
  return c;
}

/** A path from a to b that wanders a little either side of the straight line, never at its ends, and steps aside onto dry ground round rivers and the sea's edge. */
function wind(a: House, b: House, seed: number): [number, number][] {
  const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(d / PT_STEP)), nx = -(b.z - a.z) / (d || 1), nz = (b.x - a.x) / (d || 1);
  const amp = Math.min(40, d * 0.06), f1 = 1 + Math.floor(seed * 3), ph = seed * 6.283;
  return Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const u = i / steps, off = amp * Math.sin(Math.PI * u) * Math.sin(f1 * Math.PI * u + ph);
    const x = lerp(a.x, b.x, u) + nx * off, z = lerp(a.z, b.z, u) + nz * off;
    if (i === 0 || i === steps || dry(LAND(), x, z)) return [x, z];
    // In water: the nearest dry spot to either side across the path's line (the side it already wanders to first).
    const side = off >= 0 ? 1 : -1;
    for (let k = 4; k <= DRY_REACH; k += 4) for (const sg of [side, -side]) {
      const px = x + nx * k * sg, pz = z + nz * k * sg;
      if (dry(LAND(), px, pz)) return [px, pz];
    }
    return [x, z]; // nowhere dry near: a ford it is
  });
}

/**
 * How bright a path's light is `s` metres along it, `t` seconds into the walk (the shared clock): 1 lit, 0 out. Only a
 * boss night dims one: a stretch of DARK_LEN goes out and rolls from the path's start to its end at SWEEP, the lights just
 * ahead of it flickering, then the next wave comes GAP behind. Out is not safe ground, so you run ahead of it to a house.
 */
export function glow(nt: Night, p: Path, s: number, t: number): number {
  if (!nt.boss) return 1;
  const len = p.at[p.at.length - 1]!, loop = len + DARK_LEN + GAP;
  const front = (((t * SWEEP + p.phase * loop) % loop) + loop) % loop; // where the dark's leading edge is, metres along
  if (s <= front && s > front - DARK_LEN) return 0;
  const ahead = s - front;
  if (ahead > 0 && ahead < FLICKER) { const k = Math.sin(t * 23 + s * 1.7) * Math.sin(t * 7.3 + s * 0.9); return k > 0.1 - ahead / FLICKER ? 1 : 0.15; }
  return 1;
}

export const LANTERN_OUT = 1.4; // seconds Gary's lantern sputters before it is dark

/**
 * Gary's lantern on the first night, 0 out to 1 lit, `s` seconds after it began to go out (below 0: it hasn't, he's still
 * walking). It catches and dies a few times, each catch dimmer, and is dark for good after LANTERN_OUT.
 */
export function lantern(s: number): number {
  if (s < 0) return 1;
  if (s >= LANTERN_OUT) return 0;
  const u = s / LANTERN_OUT;
  return Math.sin(s * 31) * Math.sin(s * 11.7) > u * 0.8 - 0.2 ? 1 - u : 0;
}

/** Metres from (x, z) to the nearest safe ground at `t`: a lit path's line or a house's ring; 0 when you're on it. */
export const toSafety = (nt: Night, x: number, z: number, t = 0): number => safest(nt, x, z, t).d;
/** The nearest safe ground: how far its edge is (`d`), and its middle, a point on the path's line or the house. */
export function safest(nt: Night, x: number, z: number, t = 0): { d: number; x: number; z: number } {
  let best = Infinity, at = { x, z };
  for (const h of nt.houses) { const d = Math.hypot(h.x - x, h.z - z) - HOUSE_R; if (d < best) { best = d; at = { x: h.x, z: h.z }; } }
  for (const p of nt.paths) for (let i = 1; i < p.pts.length; i++) {
    const a = p.pts[i - 1]!, b = p.pts[i]!, [d, u] = segDist(a, b, x, z);
    if (d - PATH_HALF < best && glow(nt, p, lerp(p.at[i - 1]!, p.at[i]!, u), t) > 0) { best = d - PATH_HALF; at = { x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u) }; }
  }
  return { d: Math.max(0, best), ...at };
}
function segDist([ax, az]: [number, number], [bx, bz]: [number, number], x: number, z: number): [number, number] {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = L ? clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1) : 0;
  return [Math.hypot(ax + dx * t - x, az + dz * t - z), t];
}

/** Seconds until something catches you this far from safety: thirty at the edge of the lights, ten far out. */
export const catchSeconds = (d: number) => lerp(CATCH_NEAR, CATCH_FAR, clamp(d / FAR, 0, 1));

/** The stalk, 0 (nothing) to 1 (caught), after `dt` seconds this far from safety: it builds off the paths and fades on them. */
export const stalk = (s: number, dt: number, d: number) => clamp(d > 0 ? s + dt / catchSeconds(d) : s - dt / DRAIN, 0, 1);

export const HUSH_R = 40; // one of the six night ones nearer than this and the crickets start to go quiet
/**
 * The dark's own sounds (#4388), each 0 to 1. `heart`: your heartbeat after dark with no fire, cabin or ring round you;
 * soft on the lights, harder off them, pounding as the stalk builds or one of the six comes close. `near`: how close the
 * nearest night one is (`nightD` metres), 0 past HUSH_R, 1 at your heels; it hushes the crickets even from a fire's edge.
 */
export function darkSounds(dark: boolean, sheltered: boolean, safeD: number, dread: number, nightD: number): { heart: number; near: number } {
  if (!dark) return { heart: 0, near: 0 };
  const near = clamp((HUSH_R - nightD) / (HUSH_R - 4), 0, 1);
  return { heart: sheltered ? 0 : Math.max(safeD > 0 ? 0.4 : 0.15, dread, near), near };
}

/** The solar lights near (x, z): one down each side of every path every LIGHT_STEP metres, within `radius`. */
export function lightsNear(nt: Night, x: number, z: number, radius: number): Light[] {
  const out: Light[] = [];
  for (const [k, p] of nt.paths.entries()) {
    let run = 0;
    for (let i = 1; i < p.pts.length; i++) {
      const [ax, az] = p.pts[i - 1]!, [bx, bz] = p.pts[i]!, L = Math.hypot(bx - ax, bz - az);
      if (Math.hypot(ax - x, az - z) > radius + L) { run += L; continue; }
      const nx = -(bz - az) / (L || 1), nz = (bx - ax) / (L || 1);
      for (let s = (LIGHT_STEP - (run % LIGHT_STEP)) % LIGHT_STEP; s < L; s += LIGHT_STEP) {
        const px = ax + ((bx - ax) * s) / L, pz = az + ((bz - az) * s) / L;
        if (Math.hypot(px - x, pz - z) > radius) continue;
        const e = PATH_HALF - 0.5; // just inside the safe edge, so a light is always on safe ground
        out.push([px + nx * e, pz + nz * e, k, run + s], [px - nx * e, pz - nz * e, k, run + s]);
      }
      run += L;
    }
  }
  return out;
}
