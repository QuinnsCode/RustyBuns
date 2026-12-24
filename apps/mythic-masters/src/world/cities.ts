// The cities (#8225): one per playable region, a real place with streets, a square, a landmark and some height to it.
// On the open ground a city is a gate beside the trail with its landmark standing over it; through the gate you walk in
// its own pocket scene (city-view.ts), as a town's door does, but out of doors and under the same sky and hour.
// Six people live in each, the same six ids everywhere (WHO), so a case can put a clue on `city:<n>:<who>` (#8224). They
// stand in one place by day and another after dark, and say a different thing. Round them passers-by walk, stop and talk.
// A plan is in metres: the gate at the origin, the open ground toward +z, the city running off to -z, y up. You stand on
// its floors (level, or sloping: a stair, a ramp, a bridge) and go round what is solid.
// The words are content/cities.json. No three.js and no DOM: city-view.ts draws it, view.ts walks you in and out.
import { mulberry32 } from "@rustybuns/util";
import { arr, int, obj, str, type Of } from "@rustybuns/util/guard";
import raw from "../../content/cities.json";
import { hash, POIS } from "./poi.ts";
import { BODY, TALK_R, toLocal, toWorld } from "./towns.ts";
import { bandAt, pointAt, TRAILS, WORLD, type Trail } from "./trail.ts";
import type { Pictogram } from "./town-kits.ts";
import { dry, ownerAt } from "./world.ts";
import { PLANS } from "./city-plans.ts";
import { layOut, type Life } from "./city-life.ts";

/** The six who know something, the same ids in every city. */
export const WHO = ["doctor", "editor", "barkeep", "fisher", "kid", "stranger"] as const;
export type Who = (typeof WHO)[number];
export interface P3 { x: number; y: number; z: number }

/** What a floor is made of. */
export type Ground = "sand" | "boards" | "cobble" | "dirt" | "asphalt" | "logs" | "stone" | "grass";
/** Somewhere to stand: a rectangle at height `y`, or sloping from `y` at its low-coordinate end to `to` at the other, `along` an axis. */
export interface Floor { x0: number; x1: number; z0: number; z1: number; y: number; to?: number; along?: "x" | "z"; mat: Ground; /** Drawn as steps. */ steps?: boolean; /** On posts, open underneath. */ posts?: boolean }
export type Face = "n" | "s" | "e" | "w";
export type Clad = "boards" | "brick" | "log" | "stone" | "plaster" | "shingle";
/** A building, `w` across its front and `d` deep whichever way it faces, standing at `y`. `s` is toward the gate. */
export interface Building { x: number; z: number; w: number; d: number; h: number; y: number; face: Face; roof: "gable" | "flat" | "hip" | "front"; wall: number; top: number; clad: Clad; sign?: Pictogram; /** Up on legs this long. */ legs?: number }
/** Something standing about: scenery, solid if it has a radius. */
export interface Thing { kind: ThingKind; x: number; z: number; y: number; yaw: number; s: number }
export type ThingKind = "lamp" | "barrel" | "crates" | "bench" | "stall" | "boat" | "tree" | "bigtree" | "cactus" | "cypress" | "rock" | "logpile" | "well" | "cart" | "rail" | "statue" | "neon" | "pump" | "barrier" | "dino";
/** How wide each thing is to walk into; the rest you walk past. */
export const SOLID: Partial<Record<ThingKind, number>> = { lamp: 0.15, barrel: 0.45, crates: 0.8, stall: 1.3, tree: 0.5, bigtree: 2.4, cactus: 0.5, cypress: 0.9, rock: 1.4, logpile: 1.6, well: 1.1, cart: 1.1, statue: 1.3, neon: 0.5, pump: 0.45, barrier: 1, dino: 2.6, boat: 0.9 };
export type LandmarkKind = "wheel" | "tipple" | "burner" | "elder" | "lighthouse" | "star" | "steamer" | "cavemouth" | "aqueduct";
export type Spot3 = [x: number, z: number, y?: number];

export interface Plan {
  floors: Floor[]; buildings: Building[]; things: Thing[];
  /** What you see over the gate from the trail. `r`: how close you may come to its foot. */
  landmark: { kind: LandmarkKind; x: number; z: number; y: number; r: number };
  /** The water's level, where there is any. Land that is only looked at. */
  water?: number; land: Floor[];
  /** Where each of the six stands by day, and after dark. */
  people: Record<Who, { day: Spot3; night: Spot3 }>;
  /** The rounds the passers-by walk, there and back; and where pairs stand talking, by day and by night. */
  walks: Spot3[][]; pairs: { day: Spot3[]; night: Spot3[] };
  /** The ground past the city, and what stands on the skyline. */
  far: { ground: number; sky: "pines" | "hills" | "firs" | "mesas" | "cypress" | "bluffs" | "water" | "volcanoes" };
}

const Line = str(240, { min: 1 });
const Said = obj({ who: str(48, { min: 1 }), day: Line, night: Line });
const Words = obj({
  cities: arr(obj({
    n: int(1, 64), name: str(30, { min: 1 }), about: str(120, { min: 1 }),
    people: obj({ doctor: Said, editor: Said, barkeep: Said, fisher: Said, kid: Said, stranger: Said }),
    passing: obj({ day: arr(Line, 8, { min: 2 }), night: arr(Line, 8, { min: 2 }) }),
  }), 64, { min: 1 }),
});
/** A broken words file fails loudly here, at load. */
const WORDS: Of<typeof Words>["cities"] = Words(raw).cities;

export interface City {
  n: number; name: string; about: string;
  /** The gate on the open ground, and which way out of it is (local +z is (sin yaw, cos yaw)). */
  door: { x: number; z: number }; yaw: number;
  plan: Plan;
}
export interface Person { id: Who; who: string; day: string; night: string; at: { day: P3; night: P3 } }

// --- where each city stands -------------------------------------------------------------------------------------------
/** The city's ring on the open ground: walk into it anywhere and you are at the gate. Its middle is behind the gate. */
export const RING = { back: 27, r: 25 };
const middle = (at: { door: { x: number; z: number }; yaw: number }) => toWorld(at, { x: 0, z: -RING.back });
/** How far down its trail a region's first stretch goes: to the first stone past where you walk in (region 9's first is right there). */
export const firstStretch = (t: Pick<Trail, "stoneAt">) => t.stoneAt.find((s) => s > 0)!;
/** Beside the first stretch of the trail, its gate toward the path: on dry ground, clear of every other place and of the
 *  path itself. So a journey's first morning walks past it. */
function site(n: number): Pick<City, "door" | "yaw"> | null {
  const t = TRAILS.get(n);
  if (!t) return null;
  const first = firstStretch(t), pois = POIS.get(n) ?? [];
  const clear = (x: number, z: number, r: number) => { for (let s = 0; s < first + 400; s += 8) { const p = pointAt(t, s); if (Math.hypot(p.x - x, p.z - z) < r) return false; } return true; };
  for (const off of [34, 46, 60, 80]) for (let i = 0; i < 24; i++) {
    const s = first * (0.3 + 0.022 * i), p = pointAt(t, s), q = pointAt(t, s + 1), d = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    for (const side of [1, -1]) {
      const nx = (-(q.z - p.z) / d) * side, nz = ((q.x - p.x) / d) * side;
      const at = { door: { x: Math.round((p.x + nx * off) * 10) / 10, z: Math.round((p.z + nz * off) * 10) / 10 }, yaw: Math.atan2(-nx, -nz) }, m = middle(at);
      if (pois.some((o) => Math.hypot(o.x - m.x, o.z - m.z) < RING.r + 22) || !clear(m.x, m.z, RING.r + 14)) continue;
      let ok = true;
      for (let a = 0; a < 16 && ok; a++) for (const r of [RING.r * 0.5, RING.r + 4]) {
        const x = m.x + Math.cos((a / 8) * Math.PI) * r, z = m.z + Math.sin((a / 8) * Math.PI) * r;
        if (ownerAt(x, z) !== n || !dry(WORLD, x, z, 0.2) || bandAt(x, z) > 1) { ok = false; break; }
      }
      if (ok) return at;
    }
  }
  return null;
}

/** Every city, by its region's number: one in each playable region. */
export const CITIES = new Map<number, City>(WORDS.flatMap((w) => {
  const plan = PLANS[w.n], at = site(w.n);
  return plan && at ? [[w.n, { n: w.n, name: w.name, about: w.about, plan, ...at }] as const] : [];
}));
const RINGS = [...CITIES.values()].map((c) => ({ c, m: middle(c) }));
/** The city whose ring (grown by `pad`) (x, z) is in, if any: where you walk in, and where nothing grows. */
export const cityAt = (x: number, z: number, pad = 0) => RINGS.find(({ m }) => Math.hypot(m.x - x, m.z - z) < RING.r + pad)?.c;
export const cityToWorld = (c: City, at: { x: number; z: number }) => toWorld(c, at);
export const cityToLocal = (c: City, at: { x: number; z: number }) => toLocal(c, at);

// --- walking it -------------------------------------------------------------------------------------------------------
export const STEP_UP = 0.5; // the most you climb or drop in one step: past it is a wall, or an edge you stop at
export const GATE: P3 = { x: 0, y: 0, z: -2 }; // where you stand when you walk in
/** A floor's height at (x, z). */
export function floorY(f: Floor, x: number, z: number): number {
  if (f.to === undefined) return f.y;
  const t = f.along === "x" ? (x - f.x0) / (f.x1 - f.x0) : (z - f.z0) / (f.z1 - f.z0);
  return f.y + (f.to - f.y) * Math.min(1, Math.max(0, t));
}
/** The highest floor under (x, z) you can be on from height `y`, or null: a bridge overhead is not underfoot. */
export function standY(p: Plan, x: number, z: number, y: number): number | null {
  let best: number | null = null;
  for (const f of p.floors) {
    if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
    const h = floorY(f, x, z);
    if (Math.abs(h - y) <= STEP_UP && (best === null || h > best)) best = h;
  }
  return best;
}
/** A building's footprint: `w` runs along x when it faces the gate or away from it, along z when it faces across. */
export const footprint = (b: Building) => { const flat = b.face === "n" || b.face === "s", hx = (flat ? b.w : b.d) / 2, hz = (flat ? b.d : b.w) / 2; return { x0: b.x - hx, x1: b.x + hx, z0: b.z - hz, z1: b.z + hz }; };
/** What fills region n's streets (city-life.ts, #8279), laid out the first time it is asked for. */
const LIVES = new Map<Plan, Life>();
export function lifeOf(p: Plan): Life {
  let l = LIVES.get(p);
  if (!l) LIVES.set(p, (l = layOut(Number(Object.entries(PLANS).find(([, q]) => q === p)?.[0] ?? 0), p, { standY, blocked: built, footprint })));
  return l;
}
/** Whether a body of radius `pad` at height `y` is in something solid. */
export function blocked(p: Plan, x: number, y: number, z: number, pad = BODY): boolean {
  return built(p, x, y, z, pad) || lifeOf(p).solids.some((o) => Math.abs(o.y - y) < 1.4 && Math.hypot(o.x - x, o.z - z) < o.r + pad);
}
/** The same, of what the plan itself puts there: walls, lamps, the landmark. */
function built(p: Plan, x: number, y: number, z: number, pad = BODY): boolean {
  for (const b of p.buildings) {
    if (y > b.y + b.h || y + 1.7 < b.y) continue;
    const f = footprint(b);
    if (x > f.x0 - pad && x < f.x1 + pad && z > f.z0 - pad && z < f.z1 + pad) return true;
  }
  for (const t of p.things) { const r = SOLID[t.kind]; if (r && Math.abs(t.y - y) < (t.kind === "bigtree" ? 30 : 2) && Math.hypot(t.x - x, t.z - z) < r * t.s + pad) return true; }
  const m = p.landmark;
  return m.r > 0 && Math.hypot(m.x - x, m.z - z) < m.r + pad && y > m.y - 2;
}
/** A step by (dx, dz) from `at`: straight on, else sliding along what is in the way, else not at all. */
export function step(p: Plan, at: P3, dx: number, dz: number): P3 {
  for (const [x, z] of [[at.x + dx, at.z + dz], [at.x + dx, at.z], [at.x, at.z + dz]] as const) {
    const y = standY(p, x, z, at.y);
    if (y !== null && !blocked(p, x, y, z)) return { x, y, z };
  }
  return at;
}
/** Out through the gate. */
export const outside = (at: { z: number }) => at.z > 2;
/** How far back from `at`, up to `back` metres on heading (dx, dz), a camera `up` over your feet has a clear line: it
 *  comes in close rather than go through a wall. It passes over the street's own small things (city-life.ts). */
export function clearBack(p: Plan, at: P3, dx: number, dz: number, back: number, up: number): number {
  for (let d = 0.6; d <= back; d += 0.3) if (built(p, at.x + dx * d, at.y + 0.6 + (up - 0.6) * (d / back), at.z + dz * d, 0.3)) return Math.max(0.9, d - 0.45);
  return back;
}

// --- the six ----------------------------------------------------------------------------------------------------------
const PEOPLE = new Map<number, readonly Person[]>(WORDS.map((w) => {
  const plan = PLANS[w.n], put = ([x, z, y = 0]: Spot3): P3 => ({ x, y, z });
  return [w.n, plan ? WHO.map((id) => ({ id, ...w.people[id], at: { day: put(plan.people[id].day), night: put(plan.people[id].night) } })) : []] as const;
}));
/** Region n's six, in WHO's order: who they are, where they stand and what they say, by day and after dark. */
export const peopleOf = (n: number): readonly Person[] => PEOPLE.get(n) ?? [];
/** The place a clue names someone by (#8224): "city:1:barkeep". */
export const placeOf = (n: number, who: Who) => `city:${n}:${who}` as const;
/** Who you are close enough to talk to. */
export function beside(n: number, at: P3, dark: boolean): Person | undefined {
  let best: Person | undefined, d = TALK_R;
  for (const p of peopleOf(n)) { const q = p.at[dark ? "night" : "day"], e = Math.hypot(q.x - at.x, q.z - at.z); if (e < d && Math.abs(q.y - at.y) < 1.5) { best = p; d = e; } }
  return best;
}
/** You talked to `who` in region n's city: what they say. `ask` is the case's (src/case-desk.ts, #8224): what it has for
 *  this place and hour is said in place of their usual line. */
export function heard(n: number, who: Who, dark = false, ask?: (place: string, dark: boolean, as?: string) => string | null): string {
  const p = peopleOf(n).find((x) => x.id === who);
  return ask?.(placeOf(n, who), dark, p?.who) || (p ? `${p.who}: ${dark ? p.night : p.day}` : "");
}

// --- the passers-by -----------------------------------------------------------------------------------------------------
export interface Passer extends P3 { id: number; /** Which way they face, radians about y (0 is +z). */ yaw: number; speed: number; /** Stood talking. */ talking: boolean }
const WALK = 1.15, PAUSE = 5; // metres a second; seconds stood at each corner
/** Everyone out in the city `t` seconds in. By day two walk each round and three pairs stand talking; after dark half of
 *  them have gone home. The same for everyone who shares the clock. */
export function passers(c: City, t: number, dark: boolean): Passer[] {
  const out: Passer[] = [], p = c.plan;
  p.walks.forEach((w, i) => {
    for (let k = 0; k < (dark ? (i % 2 ? 0 : 1) : 2); k++) {
      const id = i * 2 + k, rnd = mulberry32(c.n * 977 + id * 31), v = WALK * (0.85 + rnd() * 0.35);
      // there and back, a pause at each corner
      const legs = w.slice(1).map((b, j) => ({ a: w[j]!, b, d: Math.hypot(b[0] - w[j]![0], b[1] - w[j]![1]) }));
      const round = [...legs, ...legs.toReversed().map((l) => ({ a: l.b, b: l.a, d: l.d }))], whole = round.reduce((s, l) => s + l.d / v + PAUSE, 0);
      let at = (t + rnd() * whole + (k * whole) / 2) % whole;
      for (const l of round) {
        const go = l.d / v;
        if (at < go + PAUSE) {
          const f = Math.min(1, at / go), x = l.a[0] + (l.b[0] - l.a[0]) * f, z = l.a[1] + (l.b[1] - l.a[1]) * f, ay = l.a[2] ?? 0, y = ay + ((l.b[2] ?? 0) - ay) * f;
          const side = k ? 0.5 : -0.5, yaw = Math.atan2(l.b[0] - l.a[0], l.b[1] - l.a[1]);
          const ox = x + Math.cos(yaw) * side, oz = z - Math.sin(yaw) * side;
          out.push({ id, x: ox, z: oz, y: standY(p, ox, oz, y) ?? y, yaw, speed: f < 1 ? v : 0, talking: false });
          break;
        }
        at -= go + PAUSE;
      }
    }
  });
  p.pairs[dark ? "night" : "day"].forEach(([x, z, y = 0], i) => {
    const a = (hash(`${c.n}:${i}`) % 628) / 100, dx = Math.sin(a) * 0.55, dz = Math.cos(a) * 0.55;
    out.push({ id: 20 + i * 2, x: x - dx, z: z - dz, y, yaw: a, speed: 0, talking: true }, { id: 21 + i * 2, x: x + dx, z: z + dz, y, yaw: a + Math.PI, speed: 0, talking: true });
  });
  return out;
}
/** What you overhear passing them, a different line each time round. */
export const overheard = (n: number, turn: number, dark: boolean): string => { const l = WORDS.find((w) => w.n === n)?.passing[dark ? "night" : "day"] ?? []; return l[turn % l.length] ?? ""; };
