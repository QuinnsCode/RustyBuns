// Walking the world together (#3663), the rules both ends share: what a player's pose is on the wire, how the page
// cuts it down before sending, and how it draws the others smoothly from a few updates a second. Pure, so the
// region's Durable Object (edge/region.ts), the page (net/online.ts), the cost model and the tests run the same code.
//
// The wire is small on purpose: a pose is whole decimetres and a 256th of a turn, and a message carries only the
// fields that changed since the last one. Nobody sends a frame per frame: SEND_MS apart at most, and nothing at all
// while you stand still, so a party standing at a campfire costs nothing and lets the room hibernate.
import { clamp } from "@rustybuns/util";
import { COLOURS } from "../world/hues.ts";
import { LEGENDS, type LegendId } from "./event.ts";
import { FACTIONS, type FactionId } from "../factions/model.ts";
import { DAWN_HOUR, DAY, hourAt } from "../world/day.ts";
import { arr, Bad, bool, check, int, num, obj, oneOf, opt, str, type Guard } from "@rustybuns/util/guard";

/** Players in one region's room: a hunting party, not a crowd. */
export const MAX_PLAYERS = 6;
/** The page sends at most this often (5 Hz). */
export const SEND_MS = 200;
/** Others are drawn this far in the past, so there are two updates to blend between. */
export const BEHIND_MS = 250;
/** A friend still on the move whose next update is late keeps walking the way they went for at most this long (dead
 *  reckoning); one whose last update said they stopped is held there. */
export const COAST_MS = 300;

/** Whole decimetres east and south, a 256th of a turn, the region you are in, the creature you walk as, the next two of
 *  your line-up who follow you (`f`, comma-joined; empty for none), and whether you are on the move (`m`, 1 or 0: the
 *  message that stops you carries where you stopped and `m: 0`, so a friend's page knows not to coast past it), and the
 *  colour your ground hums in (`c`, one of world/hues.ts's 64; a page from before it sends none), and whether the Shay is carrying you
 *  (`t`, 1 or 0: how high and how steep follow from where you are, world/shay.ts). */
export interface Pose { r: number; x: number; z: number; y: number; l: string; f: string; m: number; c?: number; t?: number }
export type Delta = Partial<Pose>;

/** The continent is 77 x 51 km: a decimetre grid fits in an int that JSON spells in six digits. */
const SPAN = 1_000_000;
const ID = /^[a-z0-9-]{1,40}$/;
/** The followers shown behind a friend. */
export const FOLLOWERS = 2;
const POSE = { r: int(1, 64), x: int(0, SPAN), z: int(0, SPAN), y: int(0, 255), l: str(40, { re: ID }), f: str(81, { min: 0, re: /^([a-z0-9-]{1,40}(,[a-z0-9-]{1,40})?)?$/ }), m: int(0, 1), c: opt(int(0, COLOURS - 1)), t: opt(int(0, 1)) };
const DELTA: Guard<Delta> = obj({ r: opt(POSE.r), x: opt(POSE.x), z: opt(POSE.z), y: opt(POSE.y), l: opt(POSE.l), f: opt(POSE.f), m: opt(POSE.m), c: POSE.c, t: POSE.t });
const FULL: Guard<Pose> = obj(POSE);
const KEYS = ["r", "x", "z", "y", "l", "f", "m", "c", "t"] as const;

/** A delta off the wire, or null when it isn't one (an unknown field, a number off the map, an empty message). */
export function parseDelta(raw: unknown): Delta | null {
  const d = check(DELTA, raw);
  return d && Object.keys(d).length ? d : null;
}

/** A pose once every field has arrived, else null (a player is drawn only once we know where and as what). */
export const whole = (p: Delta): Pose | null => check(FULL, p);

/** Metres and radians (yaw 0 is +x, the world's own) to the wire's grid. */
export function quantise(region: number, x: number, z: number, yaw: number, lead: string, follow: readonly string[] = [], moving = false, colour?: number, train?: boolean): Pose {
  const turn = (((yaw / (2 * Math.PI)) % 1) + 1) % 1;
  return { r: region, x: Math.round(clamp(x * 10, 0, SPAN)), z: Math.round(clamp(z * 10, 0, SPAN)), y: Math.round(turn * 256) % 256, l: lead, f: follow.slice(0, FOLLOWERS).join(","), m: moving ? 1 : 0, ...(colour === undefined ? {} : { c: colour }), ...(train === undefined ? {} : { t: train ? 1 : 0 }) };
}
export const metres = (p: Pose) => ({ x: p.x / 10, z: p.z / 10, yaw: (p.y / 256) * 2 * Math.PI });

const put = <K extends keyof Pose>(d: Delta, k: K, v: Pose[K]) => { d[k] = v; };
/** What changed from `was` to `now`, or null when nothing did. */
export function delta(was: Pose | null, now: Pose): Delta | null {
  if (!was) return { ...now };
  const d: Delta = {};
  for (const k of KEYS) if (was[k] !== now[k]) put(d, k, now[k]);
  return Object.keys(d).length ? d : null;
}

/** A wild one's den as the world names it (`12,34`, `hunt:1.20002.6206`) and the creature in it. */
const DEN = /^[a-z0-9:.,_-]{1,48}$/;
/** A sighting board's contract (src/world/hunts.ts ids, `1.20002.6206`). */
const HUNT = /^[0-9.]{1,32}$/;
/** A flock's or a food patch's grid cell (src/world/nature.ts ids). */
const CELL = /^-?[0-9]{1,6},-?[0-9]{1,6}$/;
/** A trail thing that runs from you (world/trail-life.ts ids): a deer, a fox or a far shape, `kind:region:section:j`. */
const STIR = /^(deer|fox|shade):[0-9]{1,2}:[0-9]{1,2}:[0-9]{1,2}$/;
/** Where the titan up in a region is on the page that leads its hunt (world/titans.ts, #8234): which (`w`), how many seconds
 *  in (`s`), where, its yaw, and how far through its stride (`p`). */
export interface TitanTold { w: LegendId; s: number; x: number; z: number; y: number; p: number }
const TITAN = { w: oneOf(LEGENDS.map((l) => l.id)), s: num(0, 600), x: num(0, 100_000), z: num(0, 100_000), y: num(-7, 7), p: num(0, 1) };
/** A titan comes up within 900 m of someone and hunts for 75 s at up to 16 m a second: no further from its teller than this. */
const TITAN_M = 2500;
/** Could a player at pose `p` have the titan where they say? */
export const titanNear = (t: TitanTold, p: Delta): boolean => p.x !== undefined && p.z !== undefined && Math.hypot(t.x - p.x / 10, t.z - p.z / 10) < TITAN_M;
/** A co-op room's code (net/duel.ts DUEL_CODE). */
const COOP = str(12, { re: /^[A-Z0-9]{6,12}$/ });
/** A co-op room is offered only this soon after walking into its den: the one who walked in is waiting in it. */
export const COOP_MS = 10_000;
/** A den told again after a reconnect is at most this old: a fight of up to 2 min and a minute to get back. */
export const AGO_MS = 3 * 60_000;
/** A line-up fights a den one beast after another: at most this many reports per den (FIGHT.perDen). */
const FIGHT_PER_DEN = 6;
/** A contract someone in the party is on, as the room keeps it: the furthest sign anyone read (`s`, 0 for just taken) and
 *  the name of who read it. Only ever from a `hunt` the room believed (by its board), never from a page's own catch-up. */
export interface OnHunt { h: string; s: number; n: string }
/** What a newcomer should know: the patches picked lately and the flocks up (with their world-clock times), the flocks
 *  that have landed somewhere new, the dens a friend is busy at, and (from the room alone) the contracts the party is on. */
export interface Seen { picks: { id: string; at: number }[]; flown: { id: string; at: number; h: number }[]; roost: { id: string; x: number; z: number }[]; busy: string[]; hunts?: OnHunt[] }
/** How much of the region's wilds the room keeps for a late joiner (#3859): the newest of each kind. Small, because it rides
 *  on every seat's socket attachment (2 KB at most, with the seat's own pose): a full record, contracts too, is about 1.6 KB. */
export const KEEP = { picks: 12, flown: 8, roost: 6, busy: 6, hunts: 3 } as const;
export const NO_SEEN: Seen = { picks: [], flown: [], roost: [], busy: [] };
/** The room's record of the region's wilds with `add` folded in: the newest of each kind first, one per patch, flock or den. */
export function keepSeen(kept: Seen, add: Seen): Seen {
  const fold = <T>(news: readonly T[], olds: readonly T[], key: (x: T) => string, cap: number) => {
    const by = new Map<string, T>();
    for (const x of [...news, ...olds]) if (!by.has(key(x))) by.set(key(x), x);
    return [...by.values()].slice(0, cap);
  };
  return {
    picks: fold(add.picks, kept.picks, (x) => x.id, KEEP.picks),
    flown: fold(add.flown, kept.flown, (x) => x.id, KEEP.flown),
    roost: fold(add.roost, kept.roost, (x) => x.id, KEEP.roost),
    busy: fold(add.busy, kept.busy, (x) => x, KEEP.busy),
    ...((add.hunts?.length || kept.hunts?.length) && { hunts: keepHunts(kept.hunts ?? [], add.hunts ?? []) }),
  };
}
/** The contracts kept, newest told first, one per contract at the furthest sign anyone read: a friend behind you on the
 *  trail reading sign 1 doesn't take a late joiner back from your sign 3. */
function keepHunts(kept: readonly OnHunt[], add: readonly OnHunt[]): OnHunt[] {
  let out = [...kept];
  for (const a of add) {
    const was = out.find((k) => k.h === a.h);
    out = [was && was.s > a.s ? was : a, ...out.filter((k) => k.h !== a.h)];
  }
  return out.slice(0, KEEP.hunts);
}
export const seenEmpty = (s: Seen) => !s.picks.length && !s.flown.length && !s.roost.length && !s.busy.length && !s.hunts?.length;
const SEEN = {
  picks: arr(obj({ id: str(24, { re: CELL }), at: num(0, 7200) }), 30),
  flown: arr(obj({ id: str(24, { re: CELL }), at: num(0, 7200), h: num(-10, 10, 0) }), 30),
  roost: arr(obj({ id: str(24, { re: CELL }), x: num(0, 100_000), z: num(0, 100_000) }), 30, { min: 0 }),
  busy: arr(str(48, { re: DEN }), 12, { min: 0 }),
};
/** The signs of a contract (hunts.ts CLUES); a friend's progress is never shared past the lair. */
export const SIGNS = 3;

/** What a page tells the room besides its pose:
 * - `den`: walked into a wild one (the page sends its pose just before, and the room checks the den against it), so that
 *   den is busy for everyone (a lair stays open, so friends can join the hunt); `ago` > 0 (at most AGO_MS) is the same
 *   den told again after a reconnect, quietly, for the fight report;
 * - `seen`: the patches picked and flocks flushed lately, with their world-clock times, at once, for a friend who just
 *   arrived, so their bushes regrow and their birds land on the same tick as yours.
 *   The room passes on only what is near the one telling it (dens.ts `seenNear`);
 * - `time`: what is the world clock now? (the room answers with `time`, a sample for the page to keep the best of);
 * - `hunt`: took a contract (`s` 0) or read its `s`-th sign, so the party can follow it to the lair;
 * - `fought`: a fight it started at a den ended (`s` seconds of it), for the room to check and tell the party;
 * - `hurt`: at a contract's lair, how much of the creature's health this player has taken off so far (`d`, in
 *   thousandths of its full health, over every round of their trip there), so friends fighting it see one health bar;
 * - `life`: it flushed a flock (taking off on heading `h`) or picked a food patch, so the party's birds and bushes match;
 * - `open`: the regions its save has opened (on joining, and when one opens), so a jump is believed only at a landing
 *   spot in one of them (dens.ts `landing`). A claim, but it bounds a lie to what the page says it has;
 * - `rival`: it took on faction `f`'s team (#4316), so friends know where it is. Only that: a team is made from the
 *   player's own save, so the room has nothing to check a fight report against, and none goes with it;
 * - `coop`: at the wild den or keeper it just walked into, it opened co-op room `code` (net/duel.ts, #4413), so friends
 *   in its region can join the fight. Told only for the den the room believed, a moment ago (COOP_MS);
 * - `stir`: a deer, a fox or a far shape on a trail (`id`, world/trail-life.ts) ran from it on heading `h` (#7219), so it runs
 *   for the whole party. Believed only from someone standing in the region the id names;
 * - `titan`: where the titan it leads the hunt of is now (world/titans.ts), once a second while one is up and a friend is in
 *   its region, so the party sees one titan. Passed on only to that region;
 * - `rest`: it lay down at a fire or a cabin for the night (#4383). Once everyone in the room has, at night by the room's
 *   clock, the room moves its clock on to dawn; walking off (REST_DM) gets up again. */
export type Event =
  | { e: "den"; den: string; c: string; lv: number; ago: number; n: number }
  | { e: "seen" } & Seen
  | { e: "time" }
  | { e: "hunt"; h: string; s: number }
  | { e: "fought"; c: string; lv: number; won: boolean; bound: boolean; s: number }
  | { e: "hurt"; d: number }
  | { e: "life"; k: "flush" | "pick"; id: string; h: number }
  | { e: "stir"; id: string; h: number }
  | { e: "titan" } & TitanTold
  | { e: "open"; rs: number[] }
  | { e: "rival"; f: FactionId }
  | { e: "coop"; code: string }
  | { e: "rest" };
export type Met = Extract<Event, { e: "den" }>;
const EVENT: Guard<Event> = (v) => {
  const e = typeof v === "object" && v !== null && "e" in v ? v.e : undefined;
  if (e === "life") return obj({ e: oneOf(["life"]), k: oneOf(["flush", "pick"]), id: str(24, { re: CELL }), h: num(-10, 10, 0) })(v);
  if (e === "stir") return obj({ e: oneOf(["stir"]), id: str(24, { re: STIR }), h: num(-10, 10, 0) })(v);
  if (e === "titan") return obj({ e: oneOf(["titan"]), ...TITAN })(v);
  if (e === "hunt") return obj({ e: oneOf(["hunt"]), h: str(32, { re: HUNT }), s: int(0, SIGNS) })(v);
  if (e === "fought") return obj({ e: oneOf(["fought"]), c: POSE.l, lv: int(1, 200), won: bool(), bound: bool(), s: int(0, 3600) })(v);
  if (e === "rival") return obj({ e: oneOf(["rival"]), f: oneOf(FACTIONS) })(v);
  if (e === "coop") return obj({ e: oneOf(["coop"]), code: COOP })(v);
  if (e === "open") return obj({ e: oneOf(["open"]), rs: arr(POSE.r, 64) })(v);
  if (e === "hurt") return obj({ e: oneOf(["hurt"]), d: int(0, HURT_FULL) })(v);
  if (e === "time") return obj({ e: oneOf(["time"]) })(v);
  if (e === "rest") return obj({ e: oneOf(["rest"]) })(v);
  if (e === "seen") return obj({ e: oneOf(["seen"]), ...SEEN })(v);
  return obj({ e: oneOf(["den"]), den: str(48, { re: DEN }), c: POSE.l, lv: int(1, 200), ago: int(0, AGO_MS, 0), n: int(0, FIGHT_PER_DEN, 0) })(v);
};
export const parseEvent = (raw: unknown): Event | null => check(EVENT, raw);

/** A fight report is believed when the same player walked into that creature's den, at that level, at least as long ago
 *  as the fight says it lasted (less a little for clocks; after a first report, as long ago as that one), within a quarter
 *  of an hour, and the fight lasted 3 s to 2 min (a round is 99 s). A line-up fights a den one beast after another, so a
 *  den gives up to `perDen` reports. Anything else is dropped, never relayed. */
const FIGHT_MIN_S = 3;
export const FIGHT = { minS: FIGHT_MIN_S, maxS: 120, slackMs: 2_000, withinMs: 15 * 60_000, perDen: FIGHT_PER_DEN } as const;
export interface MetAt { den?: string; c: string; lv: number; at: number; n: number; hurt?: Hurt }

/** A lair's creature is one creature (#4063): every friend fighting it takes off the same health. Each page plays its own
 *  fight, says how much it has taken off (`hurt`, in thousandths), and takes the friends' share off its own copy. */
export const HURT_FULL = 1000;
/** What the room believes of a player's share (`d`), and when they first walked into the lair (`from`): a share grows no
 *  faster than a whole creature in FIGHT.minS from then (the shortest fight a report may have), and never goes down. */
export interface Hurt { d: number; from: number }
/** A den a friend can join a co-op fight at (#4413): a wild one's own den or a keeper's stone. A lair is shared another
 *  way (`sharedDen`), and the arena's mythic and a trail den stay one player's. */
export const coopDen = (den: string) => CELL.test(den) || /^keeper:\d+:\d+$/.test(den);
/** Only a contract's lair is fought together: a wild den is one player's at a time, a stone or an arena your own. */
export const sharedDen = (den: string | undefined) => !!den?.startsWith("hunt:");
/** The share the room believes when `d` is said at `now`, by a player who walked in at `from` (or as `was` says). */
export function believeHurt(was: Hurt | undefined, from: number, d: number, now: number): Hurt {
  const t0 = was?.from ?? from, most = Math.max(0, now - t0) * HURT_FULL / (FIGHT_MIN_S * 1000);
  return { d: Math.round(Math.min(HURT_FULL, Math.max(was?.d ?? 0, Math.min(d, most)))), from: t0 };
}
export function plausible(met: MetAt | null | undefined, f: Extract<Event, { e: "fought" }>, now: number): boolean {
  if (!met || met.c !== f.c || met.lv !== f.lv || met.n >= FIGHT.perDen || f.s < FIGHT.minS || f.s > FIGHT.maxS) return false;
  const since = now - met.at;
  return since >= f.s * 1000 - FIGHT.slackMs && since <= FIGHT.withinMs;
}

/** You cross the world on foot at a person's pace, the line-up following (#3934): a walk, and Shift runs. Metres a second. */
export const PACE = { walk: 1.5, run: 5 } as const;
/** The fastest anyone moves on foot, in metres a second: a run (PACE), with three fifths more for clocks that drift. */
export const RUN_MPS = PACE.run * 1.6;
/** Room for clocks, bunched messages and decimetres: a pose may be this much further on than RUN_MPS allows. */
const JUMP_SLACK_M = 40;
/** Did a player get from pose `was` to `now` in `ms` faster than anyone walks? Travel, fast travel, being sent home and
 *  landing beside a friend all do; the room believes such a jump only where it lands somewhere the game sends you. */
export function jumped(was: Delta | null | undefined, now: Delta, ms: number, slack = JUMP_SLACK_M): boolean {
  if (was?.x === undefined || was.z === undefined || now.x === undefined || now.z === undefined) return false;
  return Math.hypot(now.x - was.x, now.z - was.z) / 10 > (RUN_MPS * Math.max(0, ms)) / 1000 + slack;
}

/** The last pose the room trusts and when it was sent, in decimetres like a pose. */
export interface Anchor { x: number; z: number; at: number }
/** The room's speed check, measured from a trusted anchor, not from the pose before. Each pose is checked against the
 *  anchor with JUMP_SLACK_M of room. The anchor moves up to a pose only when the walk there fits with no slack at all,
 *  and its clock moves on only by the time that walk takes at RUN_MPS, so time banked during a network stall carries
 *  through the burst of poses that follows it. The slack is spent once: many small hops in a row (39 m each, at once) are
 *  caught by the second. A pose that isn't a jump but leans on the slack keeps the old anchor, and the next pose has the
 *  extra time to catch up. */
export function step(a: Anchor | undefined, p: Delta, now: number): { a: Anchor | undefined; jumped: boolean } {
  if (p.x === undefined || p.z === undefined) return { a, jumped: false };
  if (!a) return { a: { x: p.x, z: p.z, at: now }, jumped: false };
  if (jumped(a, p, now - a.at)) return { a: { x: p.x, z: p.z, at: now }, jumped: true };
  if (jumped(a, p, now - a.at, 0)) return { a, jumped: false };
  const took = (Math.hypot(p.x - a.x, p.z - a.z) / 10 / RUN_MPS) * 1000;
  return { a: { x: p.x, z: p.z, at: Math.min(now, a.at + took) }, jumped: false };
}

/** Is the contract `h` (`n.x.z`: its board's region and place) one this player could be on, by their last pose? In their
 *  region, its board within 2 km (the lair is three signs of about 220 m on). */
export function huntNear(h: string, p: Delta): boolean {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (!m || p.r === undefined || p.x === undefined || p.z === undefined) return false;
  return +m[1]! === p.r && Math.hypot(+m[2]! - p.x / 10, +m[3]! - p.z / 10) < 2000;
}

/** Grid sizes of food patches and flocks' roosts, in metres (FORAGE_GRID and FLOCK_GRID in src/world/nature.ts, which
 *  the room can't import: it pulls in the whole world). */
const WILD_GRID = { pick: 70, flush: 110 };
/** How far from its cell's middle a player can be to pick it (inside its cell, plus a pose up to a send behind), or to
 *  flush a flock (a flushed flock lands up to a flight off, 110 m, and can be flushed again from there, so a few flights' worth). */
export const WILD_M = { pick: 120, flush: 1000 };

/** Could a player at pose `p` have picked the patch or flushed the flock in grid cell `cell` (`gx,gz`)? */
export function wildNear(k: "pick" | "flush", cell: string, p: Delta): boolean {
  const m = /^(-?\d+),(-?\d+)$/.exec(cell);
  if (!m || p.x === undefined || p.z === undefined) return false;
  const g = WILD_GRID[k];
  return Math.hypot((+m[1]! + 0.5) * g - p.x / 10, (+m[2]! + 0.5) * g - p.z / 10) < WILD_M[k];
}

/** Could a player at pose `p` have scared trail thing `id` (`kind:region:section:j`)? Only from inside the region it names. */
export const stirNear = (id: string, p: Delta): boolean => STIR.test(id) && p.r === +id.split(":")[1]!;

/** The world's clock starts here for every room at once, so walking into a new region or rejoining never resets it. */
export const WORLD_EPOCH = Date.UTC(2026, 10, 1);
/** It wraps every five game days (world/nature.ts DAY is 24 minutes): the sun lands where it was, every page wraps on the
 *  same tick, and the number stays small enough for the shaders' float32 time (plant sway, ripples) to keep moving smoothly. */
export const WORLD_CYCLE = 5 * 24 * 60;

/** A friend lying down at a fire gets up again once their pose is this many decimetres from where they lay down (a fire's
 *  light, poi.ts SHELTER_R). */
export const REST_DM = 240;
/** How far the party's room moves its clock on when everyone is resting, in ms: to half past six (as a walk alone sleeps,
 *  world/view.ts `sleep`), or 0 by day. `age` is the room's clock in ms. Night here is a little wider than the page's
 *  (from six to six) so a page that just saw the dark is never refused for a clock a few ms apart. */
export function restMs(age: number): number {
  const hour = hourAt(age / 1000);
  if (hour >= 6 && hour < 18) return 0;
  return Math.round(((((DAWN_HOUR - 1.5 - hour) % 24) + 24) % 24 / 24) * DAY * 1000);
}

/** Someone else in the room as the room tells it: a one-way id, the name they go by, and what we know of their pose. */
export interface Player { id: string; name: string; p: Delta }
/** The room to a page. `all` on joining (with `age`: ms on the world clock, since WORLD_EPOCH by the room's time), then
 * `hi` / `p` / `den` / `hunt` / `fought` / `bye` as people come, move, fight, track and go. `vouch` is to you alone: the room
 * trusts where you stand again after a jump, so tell it again what it dropped meanwhile. `rest`: `id` lay down for the
 * night, and `n` of the `of` in the room are resting; `dawn`: they all were, and the clock moved on to `age`. */
export type ServerMsg =
  | { t: "all"; you: string; age: number; players: Player[]; seen?: Seen }
  | { t: "hi"; id: string; name: string }
  | { t: "p"; id: string; d: Delta }
  | { t: "den"; id: string; den: string; c: string }
  | { t: "hunt"; id: string; h: string; s: number }
  | { t: "fought"; id: string; c: string; lv: number; won: boolean; bound: boolean }
  | { t: "hurt"; id: string; den: string; d: number }
  | { t: "rival"; id: string; f: FactionId }
  | { t: "coop"; id: string; den: string; c: string; lv: number; code: string }
  | { t: "life"; id: string; k: "flush" | "pick"; f: string; h: number }
  | { t: "stir"; id: string; f: string; h: number }
  | { t: "titan"; id: string } & TitanTold
  | { t: "time"; age: number }
  | { t: "rest"; id: string; n: number; of: number }
  | { t: "dawn"; age: number }
  | { t: "vouch" }
  | ({ t: "seen"; id: string } & Seen)
  | { t: "bye"; id: string };

/** The world clock read `age` ms when we heard it at `heard` (performance.now()): seconds on it at `now`. The world's
 *  wilds, sun and weather all turn on this one number, so a party sees the same world; latency is the only error. */
export const worldClock = (age: number, heard: number, now: number) => ((age + now - heard) / 1000) % WORLD_CYCLE;
/** The best of several clock samples: a page busy when one arrives reads it late, which only ever makes its offset
 *  (world time minus page time) smaller, so the largest offset seen is the truest. */
export const bestOffset = (samples: readonly { age: number; at: number }[]) => Math.max(...samples.map((s) => s.age - s.at));

const PID = str(32, { re: /^[0-9a-f]{1,32}$/ });
const NAME = str(24, { min: 0 });
/** A player who hasn't moved yet has no pose: an empty one, not a refused message. */
const PLAYER = obj({ id: PID, name: NAME, p: (v: unknown) => parseDelta(v) ?? {} });
const SERVER: Guard<ServerMsg> = (v) => {
  const t = typeof v === "object" && v !== null && "t" in v ? v.t : undefined;
  if (t === "all") return obj({ t: oneOf(["all"]), you: PID, age: int(0, 1e12), players: arr(PLAYER, MAX_PLAYERS), seen: opt(obj({ ...SEEN, hunts: opt(arr(obj({ h: str(32, { re: HUNT }), s: int(0, SIGNS), n: NAME }), KEEP.hunts, { min: 0 })) })) })(v);
  if (t === "den") return obj({ t: oneOf(["den"]), id: PID, den: str(48, { re: DEN }), c: POSE.l })(v);
  if (t === "seen") return obj({ t: oneOf(["seen"]), id: PID, ...SEEN })(v);
  if (t === "time") return obj({ t: oneOf(["time"]), age: int(0, 1e12) })(v);
  if (t === "dawn") return obj({ t: oneOf(["dawn"]), age: int(0, 1e12) })(v);
  if (t === "rest") return obj({ t: oneOf(["rest"]), id: PID, n: int(1, MAX_PLAYERS), of: int(1, MAX_PLAYERS) })(v);
  if (t === "life") return obj({ t: oneOf(["life"]), id: PID, k: oneOf(["flush", "pick"]), f: str(24, { re: CELL }), h: num(-10, 10, 0) })(v);
  if (t === "stir") return obj({ t: oneOf(["stir"]), id: PID, f: str(24, { re: STIR }), h: num(-10, 10, 0) })(v);
  if (t === "titan") return obj({ t: oneOf(["titan"]), id: PID, ...TITAN })(v);
  if (t === "hunt") return obj({ t: oneOf(["hunt"]), id: PID, h: str(32, { re: HUNT }), s: int(0, SIGNS) })(v);
  if (t === "fought") return obj({ t: oneOf(["fought"]), id: PID, c: POSE.l, lv: int(1, 200), won: bool(), bound: bool() })(v);
  if (t === "hurt") return obj({ t: oneOf(["hurt"]), id: PID, den: str(48, { re: DEN }), d: int(0, HURT_FULL) })(v);
  if (t === "rival") return obj({ t: oneOf(["rival"]), id: PID, f: oneOf(FACTIONS) })(v);
  if (t === "coop") return obj({ t: oneOf(["coop"]), id: PID, den: str(48, { re: DEN }), c: POSE.l, lv: int(1, 200), code: COOP })(v);
  if (t === "hi") return obj({ t: oneOf(["hi"]), id: PID, name: NAME })(v);
  if (t === "bye") return obj({ t: oneOf(["bye"]), id: PID })(v);
  if (t === "vouch") return obj({ t: oneOf(["vouch"]) })(v);
  return obj({ t: oneOf(["p"]), id: PID, d: (x: unknown) => parseDelta(x) ?? bad("a pose") })(v);
};
const bad = (why: string): never => { throw new Bad(why); };
/** A room message read on the page, every pose through parseDelta. */
export const decodeServer = (raw: unknown): ServerMsg | null => check(SERVER, raw);

/** One other player as the page draws them: updates in, a smooth place out. */
export class Ghost {
  pose: Delta = {};
  private samples: { at: number; x: number; z: number; yaw: number }[] = [];
  constructor(readonly id: string, public name: string) {}

  /** Fold in a delta that arrived at `at` (ms). */
  hear(d: Delta, at: number) {
    const was = this.pose.r;
    Object.assign(this.pose, d);
    const p = whole(this.pose);
    if (!p) return;
    const m = metres(p);
    // A new region is a new place: no gliding across the map from the old one.
    if (was !== undefined && d.r !== undefined && d.r !== was) this.samples = [];
    this.samples.push({ at, ...m });
    if (this.samples.length > 8) this.samples.shift();
  }

  /** Where to draw them at `now`: BEHIND_MS in the past between two updates. Past the newest, a friend whose last update
   *  said they stopped stands there; one still moving coasts on a little (a late update), never past COAST_MS. */
  at(now: number): { x: number; z: number; yaw: number; region: number; lead: string; follow: string[]; colour?: number; train: boolean } | null {
    // (after the newest update: held there if it said they stopped, else coasting COAST_MS on the way they went)
    const p = whole(this.pose), s = this.samples;
    if (!p || !s.length) return null;
    const t = now - BEHIND_MS, last = s[s.length - 1]!;
    const out = (x: number, z: number, yaw: number) => ({ x, z, yaw, region: p.r, lead: p.l, follow: p.f ? p.f.split(",") : [], colour: p.c, train: p.t === 1 });
    if (t <= s[0]!.at) return out(s[0]!.x, s[0]!.z, s[0]!.yaw);
    for (let i = s.length - 1; i > 0; i--) {
      const a = s[i - 1]!, b = s[i]!;
      if (t >= a.at && t <= b.at) { const k = (t - a.at) / Math.max(1, b.at - a.at); return out(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, turnTo(a.yaw, b.yaw, k)); }
    }
    const prev = s[s.length - 2];
    if (!p.m || !prev) return out(last.x, last.z, last.yaw);
    const over = Math.min(t - last.at, COAST_MS), span = Math.max(1, last.at - prev.at);
    return out(last.x + ((last.x - prev.x) / span) * over, last.z + ((last.z - prev.z) / span) * over, last.yaw);
  }
}

/** From yaw a to b the short way round, k of the way. */
function turnTo(a: number, b: number, k: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * k;
}
