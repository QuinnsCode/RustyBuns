// Titans (#8223): legends so big you can't fight them. One rises in the open world, hunts, and leaves; you run and hide,
// or it takes you and the Book pulls your soul back to your last fire. Never in the fight sim: no health, no bind, no score.
//
// When one rises comes from the world clock and the region, so a party sees the same one. Everyone's page runs the hunt:
// it goes for whoever is nearest, and each page decides only whether it was taken itself. One page leads (`leads`) and
// tells the room where the titan is (`tellOf`); the others ease onto that (`follow`), so it is one titan (#8234).
// No three.js and no DOM: titan-view.ts draws it, view.ts feeds it the ground and the walkers, the tests run from it.
import { clamp } from "@rustybuns/util";
import { arr, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { titanNear, type TitanTold } from "../net/party.ts";
import { DAWN_HOUR, DAY } from "./day.ts";
import raw from "../../content/titans.json";

export type Phase = "omen" | "rise" | "hunt" | "leave";
export type TitanId = "megalodon" | "leviathan" | "blue-ox";
export interface Spot { x: number; z: number }

/** What is said about each: content/titans.json. A broken file fails at load. */
const Words = obj({ name: str(60), /** A minute before its omens, from the second time on (the first is a talk, content/book.json). */ stir: str(300), omen: str(200), far: str(200), rise: str(200), film: opt(str(200)), page: str(600), lived: arr(str(240), 12, { min: 2 }), taken: arr(str(240), 12, { min: 2 }) });
export type Words = Of<typeof Words>;
export const WORDS: Record<TitanId, Words> = obj({ megalodon: Words, leviathan: Words, "blue-ox": Words })(raw);

export interface Titan {
  id: TitanId;
  /** Metres nose to tail, and to the top of its back. */
  length: number; tall: number;
  /** The region it lives in, and the hour of the day its omens begin. */
  region: number; hour: number;
  /** It keeps to the water, and slides its middle up to `beach` metres onto the sand after you. */
  swims: boolean; beach: number;
  /** Metres a second flat out, and radians a second it can turn: it is faster than you and far slower to turn. */
  speed: number; turn: number;
  /** Metres from its middle to its jaws, and how near them (or under a hoof) you must be to be taken. */
  mouth: number; bite: number;
  /** How far off it comes up, metres. */
  from: number;
}
export const TITANS: readonly Titan[] = [
  { id: "megalodon", length: 60, tall: 14, region: 1, hour: 18.2, swims: true, beach: 26, speed: 15, turn: 0.34, mouth: 22, bite: 7, from: 230 },
  { id: "leviathan", length: 300, tall: 34, region: 4, hour: 20.4, swims: true, beach: 12, speed: 16, turn: 0.36, mouth: 60, bite: 12, from: 380 },
  { id: "blue-ox", length: 110, tall: 90, region: 3, hour: 5.4, swims: false, beach: 0, speed: 8, turn: 0.17, mouth: 50, bite: 5.5, from: 190 },
];
export const titanOf = (id: string): Titan | undefined => TITANS.find((t) => t.id === id);

// --- when -------------------------------------------------------------------------------------------------------------
/** Seconds each phase lasts, in order. */
export const PHASES: readonly (readonly [Phase, number])[] = [["omen", 15], ["rise", 9], ["hunt", 75], ["leave", 16]];
export const LASTS = PHASES.reduce((a, [, s]) => a + s, 0);
/** Seconds in when `phase` begins. */
const startOf = (phase: Phase) => PHASES.slice(0, PHASES.findIndex(([p]) => p === phase)).reduce((a, [, s]) => a + s, 0);
/** The phase `t` seconds after its omens began, and how far through it is (0 to 1); null before and after. */
export function phaseAt(t: number): { phase: Phase; k: number } | null {
  if (t < 0) return null;
  for (const [phase, s] of PHASES) { if (t < s) return { phase, k: t / s }; t -= s; }
  return null;
}
/** A region's titan comes up one day in this many. */
export const EVERY = 3;
/** The Book feels one coming this many seconds before its omens. */
export const STIRS = 60;
/** The titan up in region n at world time `t` (seconds, as nature.ts hourAt), and how long since its omens began. `day0`
 *  shifts the days: a walk alone starts its clock at nought each time, so it passes the real date. */
export function dueAt(n: number, t: number, day0 = 0): { titan: Titan; since: number; day: number } | null {
  const titan = TITANS.find((x) => x.region === n);
  if (!titan) return null;
  const into = (((titan.hour - DAWN_HOUR + 24) % 24) / 24) * DAY, day = Math.floor((t - into) / DAY), since = t - into - day * DAY;
  return since < LASTS && (((day + day0 + n) % EVERY) + EVERY) % EVERY === 2 ? { titan, since, day } : null;
}

// --- where ------------------------------------------------------------------------------------------------------------
/** The ground's height at (x, z) (the sea is at 0), and whether it is ground (or sea) the titan may use. */
export type Ground = (x: number, z: number) => number;
/** Deeper than this and a swimmer swims. */
export const AFLOAT = -0.25;
/** It comes up out of water this deep if there is any in reach: a flat you could wade is no place for a leap. */
export const DEEP = -1;
/** A swimmer ploughs over a shoal no higher than this. */
const SHOAL = 0.15;
/** The furthest from you a swimmer comes up: with no water nearer, you only hear about it. */
export const FAR_OFF = 900;
const turnOf = (seed: number) => { const s = Math.sin(seed * 12.9898 + 4.1) * 43758.5453; return (s - Math.floor(s)) * Math.PI * 2; };

/** Where it comes up for whoever stands at `by`: `from` metres off, in open water (deep, if there is any) for a swimmer and on land for the rest,
 *  the bearing from `seed`. Null when there is nowhere. */
export function riseAt(titan: Titan, by: Spot, ground: Ground, seed: number): Spot | null {
  return (titan.swims && riseIn(titan, by, ground, seed, DEEP)) || riseIn(titan, by, ground, seed, AFLOAT);
}
function riseIn(titan: Titan, by: Spot, ground: Ground, seed: number, depth: number): Spot | null {
  const a0 = turnOf(seed), fits = (x: number, z: number) => titan.swims
    ? [0, 1, 2, 3, 4, 5].every((i) => ground(x + Math.cos(i * 1.047) * titan.mouth, z + Math.sin(i * 1.047) * titan.mouth) < AFLOAT) && ground(x, z) < depth
    : ground(x, z) > 0.4;
  /** A clear run in: water all the way to where its jaws can reach whoever stands at `by`, shoals aside. */
  const runs = (x: number, z: number) => {
    const d = Math.hypot(by.x - x, by.z - z), stop = d - titan.mouth - titan.beach;
    for (let r = 0; r < stop; r += 15) if (ground(x + ((by.x - x) * r) / d, z + ((by.z - z) * r) / d) >= SHOAL) return false;
    return true;
  };
  const steps = titan.swims ? 14 : 4;
  for (let i = 0; i < steps; i++) for (const r of i ? [titan.from + i * 50, titan.from - i * 50] : [titan.from]) {
    if (r < 90 || r > FAR_OFF) continue;
    for (let k = 0; k < 24; k++) { const a = a0 + (k * Math.PI) / 12, x = by.x + Math.cos(a) * r, z = by.z + Math.sin(a) * r; if (fits(x, z) && (!titan.swims || runs(x, z))) return { x, z }; }
  }
  return null;
}

// --- the hunt ---------------------------------------------------------------------------------------------------------
/** Someone it could take: `hidden` breaks its line of sight (trees), `safe` it can't touch at all (a fire, a cave, a town). */
export interface Prey extends Spot { id: string; hidden: boolean; safe: boolean }
/** One hoof: where it stands, or on its way up and over, where it will come down. `up` is 0 on the ground to 1 at the top. */
export interface Hoof extends Spot { up: number; to: Spot; flying: boolean }
export interface Hunt {
  titan: Titan; t: number; phase: Phase; k: number;
  x: number; z: number; yaw: number; speed: number; turn: number; jaw: number;
  /** Where it last saw someone, and for how many seconds it has seen no one. */
  last: Spot; blind: number;
  /** Seconds it has left sliding back off the sand. */
  back: number;
  /** The ox's walk: how far round its stride it is, and its hooves. */
  stride: number; hooves: Hoof[];
  /** Seconds the ox has left pulling its feet out of a river or lake bed. */
  bog: number;
  /** How far it still is from where the page that leads has it: eased off over the next second or so. */
  pull: { x: number; z: number; yaw: number; stride: number };
}
export type HuntEvent = { kind: "phase"; phase: Phase } | { kind: "stamp"; x: number; z: number } | { kind: "took"; id: string } | { kind: "gone" };

/** The ox's hips: metres ahead of its middle and to its right. Hooves lift in this order round a walk. */
export const HIPS: readonly (readonly [number, number])[] = [[34, -13], [34, 13], [-34, -13], [-34, 13]];
const LIFTS = [0.25, 0.75, 0, 0.5];
export const STRIDE = 40;
/** The part of a stride a hoof is in the air: a slow lift, then a fast drop at the end of it. */
const AIR = 0.36;
/** How far it can shift a hoof to land on you. */
const AIM = 20;
/** Seconds without seeing anyone before it gives up on where you were and casts about. */
export const FORGETS = 5;

const around = (h: { x: number; z: number; yaw: number }, [f, r]: readonly [number, number]): Spot => ({ x: h.x + Math.cos(h.yaw) * f - Math.sin(h.yaw) * r, z: h.z + Math.sin(h.yaw) * f + Math.cos(h.yaw) * r });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** A hunt that begins `since` seconds in at `at`, looking toward `by`. */
export function newHunt(titan: Titan, at: Spot, by: Spot, since = 0): Hunt {
  const h: Hunt = { titan, t: since, phase: phaseAt(since)?.phase ?? "leave", k: 0, x: at.x, z: at.z, yaw: Math.atan2(by.z - at.z, by.x - at.x), speed: 0, turn: 0, jaw: 0, last: { x: by.x, z: by.z }, blind: 0, back: 0, stride: 0, hooves: [], bog: 0, pull: { x: 0, z: 0, yaw: 0, stride: 0 } };
  plant(h);
  return h;
}
/** Puts the ox's hooves down under it. */
function plant(h: Hunt) { if (!h.titan.swims) h.hooves = HIPS.map((p) => { const s = around(h, p); return { ...s, up: 0, to: s, flying: false }; }); }
/** Its jaws, in the world. */
export const jaws = (h: Hunt): Spot => around(h, [h.titan.mouth, 0]);

// --- one titan for the whole party ------------------------------------------------------------------------------------
/** Seconds two pages' hunts may differ and still count as level. */
const LEVEL = 1.5;
/** Further out than this from where the leader has it, it is put there at once: easing would slide it across the ground. */
const SNAP = 60;
/** Whose hunt the party goes by: one further along (a page held up by a fight is behind), then the lowest id. */
export const leads = (a: { id: string; s: number }, b: { id: string; s: number }): boolean => a.s > b.s + LEVEL || (a.id < b.id && a.s > b.s - LEVEL);
/** Too far from the titan for the room to pass on where this page has it (party.ts titanNear): in a lair across the region, say. */
export const unheard = (h: Hunt, me: Spot): boolean => !titanNear(tellOf(h), { x: me.x * 10, z: me.z * 10 });
/** Does the page of `me` go by `friend`'s hunt? One nobody hears can't lead: a page that fell behind it would stay behind (#8491). */
export const yields = (h: Hunt, me: Spot & { id: string }, friend: { id: string; s: number }): boolean => unheard(h, me) || leads(friend, { id: me.id, s: h.t });
/** What the page that leads tells the room. */
export const tellOf = (h: Hunt): TitanTold => ({ w: h.titan.id, s: +h.t.toFixed(2), x: +h.x.toFixed(1), z: +h.z.toFixed(1), y: +h.yaw.toFixed(3), p: +(h.stride % 1).toFixed(3) });
/** Brings hunt `h` onto what the leader told: at once when it is new here (`fresh`), still out of sight or a long way out, else eased.
 *  `mute`: this page is `unheard`, so it takes the leader's clock as told, back too: the leader can't come level with it. */
export function follow(h: Hunt, told: TitanTold, fresh = false, mute = false) {
  if (told.s > h.t + LEVEL) h.t = told.s;
  else if (mute) h.t = Math.max(told.s, startOf(h.phase)); // never back past its phase, which would play twice
  const step = (told.p - h.stride) % 1, stride = step > 0.5 ? step - 1 : step < -0.5 ? step + 1 : step;
  h.pull = { x: told.x - h.x, z: told.z - h.z, yaw: wrap(told.y - h.yaw), stride };
  if (!fresh && h.phase !== "omen" && far(told, h) < SNAP) return;
  ease(h, 1);
  plant(h);
}
function ease(h: Hunt, k: number) {
  const p = h.pull;
  h.x += p.x * k; h.z += p.z * k; h.yaw = wrap(h.yaw + p.yaw * k); h.stride += p.stride * k;
  h.pull = { x: p.x * (1 - k), z: p.z * (1 - k), yaw: p.yaw * (1 - k), stride: p.stride * (1 - k) };
}

// --- the ox's chase (#8498) --------------------------------------------------------------------------------------------
/** It comes harder in three stretches of the hunt: how much faster than a walk it goes, and how much quicker it turns. */
export const GAITS: readonly { speed: number; turn: number }[] = [{ speed: 1, turn: 1 }, { speed: 1.2, turn: 1.2 }, { speed: 1.4, turn: 1.4 }];
/** Which stretch it is in, 0 to 2. Only the ox has them. */
export const gaitOf = (h: Hunt): number => (h.titan.swims || h.phase !== "hunt" ? 0 : Math.min(GAITS.length - 1, Math.floor(h.k * GAITS.length)));
/** What the ox is walking through. */
export type Going = "open" | "trees" | "water";
/** Trees hold it to this much of its pace; water bogs it to `BOG` of it for `BOGGED` seconds. */
export const THICK = 0.75, BOG = 0.45, BOGGED = 6;

/** Your own run from the ox: metres run in the open hunt, hooves that just missed, and how it ended ("safe": you reached
 *  a fire or a door; "lost": it could not find you; "spent": you outlasted it). */
export interface Chase { m: number; near: number; rest: number; lost: number; at: Spot | null; how: "safe" | "lost" | "spent" | null }
export const newChase = (): Chase => ({ m: 0, near: 0, rest: 0, lost: 0, at: null, how: null });
/** Seconds by a fire before it gives you up, and seconds out of its sight; a hoof this near you, metres, is a near miss. */
export const REST = 1.5, SHAKEN = 20, NEAR_MISS = 16;
/** A run shorter than this pays nothing: you were by the fire already. */
export const MIN_RUN = 40;
/** The XP each of the line-up gets for a run you got away from. */
export const payOf = (c: Pick<Chase, "m" | "near">): number => (c.m < MIN_RUN ? 0 : Math.min(300, Math.round(c.m / 3) + c.near * 10));
/** One step of your run, after stepHunt gave `events`. True once, as you get away. */
export function stepChase(c: Chase, h: Hunt, dt: number, me: Prey, events: readonly HuntEvent[]): boolean {
  const moved = c.at ? far(me, c.at) : 0;
  c.at = { x: me.x, z: me.z };
  if (c.how || (h.phase !== "hunt" && h.phase !== "leave")) return false;
  if (h.phase === "leave") { c.how = "spent"; return true; }
  if (!me.safe && moved < 20 * dt + 1) c.m += moved; // further is a jump, not a run
  if (!me.safe) c.near += events.filter((e) => e.kind === "stamp" && far(e, me) < NEAR_MISS).length;
  c.rest = me.safe ? c.rest + dt : 0;
  c.lost = me.hidden && !me.safe ? c.lost + dt : 0;
  c.how = c.rest >= REST ? "safe" : c.lost >= SHAKEN ? "lost" : null;
  return c.how !== null;
}
/** You are alone and away: it turns to go. */
export function giveUp(h: Hunt) { h.t = Math.max(h.t, startOf("leave")); }

/** Somewhere the ox can't follow. */
export interface Refuge extends Spot { kind: "fire" | "house" }
/** The refuge to run for: the nearest, but one behind the ox costs the way round it. `was` holds unless another is clearly better. */
export function refugeFor(me: Spot, ox: Spot, all: readonly Refuge[], was: Refuge | null): Refuge | null {
  const toOx = far(me, ox);
  let best: Refuge | null = null, least = Infinity;
  for (const r of all) {
    const d = far(me, r), facing = ((r.x - me.x) * (ox.x - me.x) + (r.z - me.z) * (ox.z - me.z)) / Math.max(1, d * toOx);
    const cost = d + (d > 24 && d > toOx * 0.6 && facing > 0.6 ? 400 : 0) - (was && was.x === r.x && was.z === r.z ? 60 : 0);
    if (cost < least) { best = r; least = cost; }
  }
  return best;
}
/** With no refuge in reach: a spot off to the side of its path that you are already on, for it is slow to turn; the other
 *  side when `open` says there is no land that way. */
export function sideOf(h: Hunt, me: Spot, open: (at: Spot) => boolean): Spot {
  const across = -(me.x - h.x) * Math.sin(h.yaw) + (me.z - h.z) * Math.cos(h.yaw) < 0 ? -1 : 1;
  const to = (side: number, m: number): Spot => ({ x: me.x - Math.sin(h.yaw) * m * side, z: me.z + Math.cos(h.yaw) * m * side });
  return to(open(to(across, 40)) || !open(to(-across, 40)) ? across : -across, 200);
}

/** One step of the hunt: where it goes, whose hoof comes down, who it takes. The prey nearest it that it can see is the one it wants. */
export function stepHunt(h: Hunt, dt: number, prey: readonly Prey[], ground: Ground, going: (x: number, z: number) => Going = () => "open"): HuntEvent[] {
  const out: HuntEvent[] = [], T = h.titan;
  h.t += dt;
  ease(h, clamp(dt * 2, 0, 1));
  const now = phaseAt(h.t);
  if (!now) return [{ kind: "gone" }];
  if (now.phase !== h.phase) { h.phase = now.phase; out.push({ kind: "phase", phase: now.phase }); }
  h.k = now.k;
  const hunting = h.phase === "hunt", at = T.swims ? jaws(h) : h;
  const seen = prey.filter((p) => !p.hidden && !p.safe).sort((a, b) => far(a, at) - far(b, at))[0];
  if (seen) { h.last = { x: seen.x, z: seen.z }; h.blind = 0; } else h.blind += dt;

  // Where it wants to go: at you, round where it lost you, or away.
  let goal: Spot = h.last;
  if (h.phase === "leave") goal = { x: h.x * 2 - h.last.x, z: h.z * 2 - h.last.z };
  else if (h.blind > FORGETS) { const a = h.t * 0.12; goal = { x: h.last.x + Math.cos(a) * 180, z: h.last.z + Math.sin(a) * 180 }; }
  const off = wrap(Math.atan2(goal.z - h.z, goal.x - h.x) - h.yaw), still = h.phase === "omen" || h.phase === "rise";
  const gait = GAITS[gaitOf(h)]!, on = T.swims ? "open" : going(h.x, h.z), turn = T.turn * gait.turn;
  h.bog = on === "water" ? BOGGED : Math.max(0, h.bog - dt);
  h.turn = still ? 0 : clamp(off * 1.5, -turn, turn);
  // It has to slow right down to come about, so its circle tightens the longer it takes; you still turn inside it.
  const want = still ? 0 : T.speed * clamp(0.35 + 0.65 * Math.cos(off), 0.35, 1) * gait.speed * (h.bog > 0 ? BOG : on === "trees" ? THICK : 1);
  h.speed += clamp(want - h.speed, -T.speed * dt, T.speed * 0.5 * dt);
  h.yaw = wrap(h.yaw + h.turn * dt);

  if (h.back > 0) {
    // Off the sand: it wriggles back the way it came, jaws last, and comes round again from the water.
    h.back -= dt; h.speed = 0;
    const nx = h.x - Math.cos(h.yaw) * 9 * dt, nz = h.z - Math.sin(h.yaw) * 9 * dt;
    if (ground(nx, nz) < AFLOAT || ground(h.x, h.z) >= AFLOAT) { h.x = nx; h.z = nz; } else h.back = 0;
  } else {
    // Where it may go: anywhere on land; a swimmer while its middle, less what it can beach, is afloat. In the shallows it
    // works along the shore toward you, and with nowhere nearer to go it slides back to come again.
    const cx = Math.cos(h.yaw) * T.beach, cz = Math.sin(h.yaw) * T.beach;
    const fits = (x: number, z: number) => !T.swims || ground(x, z) < SHOAL || ground(x - cx, z - cz) < SHOAL;
    const go = (a: number, v: number) => { const x = h.x + Math.cos(a) * v * dt, z = h.z + Math.sin(a) * v * dt; if (!fits(x, z) || (a !== h.yaw && far({ x, z }, goal) >= far(h, goal))) return false; h.x = x; h.z = z; return true; };
    if (!go(h.yaw, h.speed) && ![0.7, -0.7, 1.3, -1.3].some((a) => go(h.yaw + a, h.speed * 0.5))) h.back = 5;
  }

  if (T.swims) {
    const j = jaws(h), d = seen ? far(seen, j) : Infinity;
    h.jaw += clamp((hunting ? clamp(1.4 - d / 45, 0, 1) : h.phase === "rise" ? Math.sin(h.k * Math.PI) : 0) - h.jaw, -2 * dt, 2 * dt);
    if (hunting) for (const p of prey) if (!p.safe && far(p, j) < T.bite) out.push({ kind: "took", id: p.id });
  } else walkOx(h, dt, prey, seen, out);
  return out;
}

/** The ox's feet: each lifts in turn, comes over slowly toward where you stood as it lifted, and drops. */
function walkOx(h: Hunt, dt: number, prey: readonly Prey[], seen: Prey | undefined, out: HuntEvent[]) {
  h.stride += (h.speed * dt) / STRIDE;
  h.hooves.forEach((f, i) => {
    const u = (((h.stride - LIFTS[i]!) % 1) + 1) % 1;
    if (!f.flying && u < AIR && h.speed > 0.5) {
      f.flying = true;
      const p = around(h, HIPS[i]!), lead = STRIDE * (AIR + (1 - AIR) / 2);
      f.to = { x: p.x + Math.cos(h.yaw) * lead, z: p.z + Math.sin(h.yaw) * lead };
      if (seen && h.phase === "hunt" && far(seen, f.to) < AIM) f.to = { x: seen.x, z: seen.z };
    }
    if (!f.flying) return;
    if (u >= AIR) {
      Object.assign(f, f.to, { up: 0, flying: false });
      out.push({ kind: "stamp", x: f.x, z: f.z });
      if (h.phase === "hunt") for (const p of prey) if (!p.safe && far(p, f) < h.titan.bite) out.push({ kind: "took", id: p.id });
      return;
    }
    const k = u / AIR, step = clamp((dt * h.speed) / (STRIDE * AIR * Math.max(0.05, 1 - k)), 0, 1);
    f.x += (f.to.x - f.x) * step; f.z += (f.to.z - f.z) * step;
    f.up = k < 0.75 ? Math.sin((k / 0.75) * (Math.PI / 2)) : 1 - ((k - 0.75) / 0.25) ** 2;
  });
}

// --- cover ------------------------------------------------------------------------------------------------------------
/** How near a cave's mouth or a town's door it can't follow you, metres. */
export const DOOR_R = 14;

/** How hard the ground shakes under you, 0 to 1: `d` metres from it, by its phase; a hoof adds its own. */
export const shakeAt = (h: Hunt, d: number) => (h.phase === "omen" ? 0.12 + 0.3 * h.k : h.phase === "rise" ? 0.8 : h.phase === "hunt" ? 0.25 : 0.12) * clamp(1.15 - d / 600, 0, 1);
