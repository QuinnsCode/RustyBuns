// How each side's craft leave their ships in a film. The Duskwing's fall like bats: every craft hangs in its tube
// wrapped in its own wings, is let go nose down, falls clear in the dark, snaps its wings open when it is ready, lights
// its drive and swoops up out of the dive into an arrowhead (flock.ts). The Liberation's is a scramble: some are always out, loose round their ships, and the
// rest let go of open racks one by one and scatter. Plain data and sums, no three.js: a launch can be asked for at any
// second, and test/launch.test.ts flies every craft against the real hulls.
import type { Role, ShipKind } from "../names.ts";
import { SHEETS } from "../view/sheets.ts";
import { CRAFT_SHEETS } from "../view/craft-sheets.ts";
import { CRAFT_SIZE, cradlesOf, tubesOf, type Racks, type Tubes } from "../view/launch-gear.ts";
import { add, canopy, cross, ease, flown, place, unit, type Flown } from "./flock.ts";
import type { Vec } from "./fx.ts";
import { chance, poseOf, type Actor } from "./staging.ts";

type Common = { id: string; /** The ship it leaves, an actor. */ from: string; role: Role; /** The first craft goes at this second. */ at: number; /** Not drawn from this second on: set it at a cut, before they reach the other fleet. */ until?: number };
/** Salvos out of a ship's launch tubes, a craft a tube, a salvo every so many seconds. */
export type TubeLaunch = Common & { kind: "tubes"; salvos: number; every: number; /** Only so many, if not a craft a tube. */ most?: number; /** Seconds before the first salvo that it is run into the tubes (left out: it is there from the start). */ runIn?: number };
/** Craft dropping off a ship's open racks, each when it is ready, over so many seconds; `toward` is where they run,
 *  in the ship's own frame (its nose is +x). */
export type RackLaunch = Common & { kind: "racks"; count: number; over: number; toward?: Vec; /** Only the racks to starboard (1) or port (-1), where a neighbour is close on the other. */ side?: 1 | -1 };
export type Launch = TubeLaunch | RackLaunch;
/** Craft already out, loose round a ship in twos and threes, from before the film starts. */
export type Patrol = { id: string; from: string; role: Role; count: number; /** Rounds over and under the ship instead of about it, where a neighbour is close alongside. */ over?: boolean };

export type { Flown };

const unitOf = (kind: ShipKind) => SHEETS[kind].gameLength / SHEETS[kind].length;
export const tubesOn = (kind: ShipKind): Tubes | undefined => { const s = SHEETS[kind]; return "tubes" in s ? s.tubes : undefined; };
export const racksOn = (kind: ShipKind): Racks | undefined => { const s = SHEETS[kind]; return "cradles" in s ? s.cradles : undefined; };
/** How long a craft is drawn in a film, in battle units. */
export const craftLength = (side: "navy" | "rim", role: Role) => CRAFT_SHEETS[side][role].gameLength * CRAFT_SIZE;

/** How many craft a launch sends in all. */
export const craftIn = (l: Launch, kind: ShipKind) => {
  const tubes = tubesOn(kind);
  return l.kind === "tubes" ? Math.min(l.most ?? Infinity, (tubes ? tubesOf(tubes).length : 0) * l.salvos) : Math.min(l.count, (racksOn(kind)?.count ?? 0) * (l.side ? 2 : 4));
};
/** When each craft goes, by the film's clock: a tube's salvo ripples out over a moment, a rack's craft go as they are ready. */
export function departures(l: Launch, kind: ShipKind): { craft: number; salvo: number; at: number }[] {
  const n = craftIn(l, kind), each = l.kind === "tubes" ? Math.ceil(n / l.salvos) : 1;
  return Array.from({ length: n }, (_, craft) => {
    const salvo = Math.floor(craft / each);
    return { craft, salvo, at: l.kind === "tubes" ? l.at + salvo * l.every + lag(craft % each) : l.at + rackWait(l, craft) };
  });
}

// --- the tubes -------------------------------------------------------------------------------------------------------
/** How fast one is falling as it leaves the mouth, and how fast it goes once its drive has it, in battle units a second. */
const FALL = 30, AWAY = 96;
/** How long a craft is from its middle to its nose, wings and all. */
export const BAT = 4.7;
/** Seconds after the mouth: when the arrowhead comes up out of its dive, and when the wings of a big salvo part. */
const SWOOP = [0.9, 2.5], PART = [3, 4.6];
/** How far to its own side a wing of a big salvo forms up. */
const LANE = 46;
/** How much wider than in the drum they are by the time their wings are out. */
const WIDE = 1.5;
const STEP = 1 / 120;
/** They are not let go together: a ripple round the drum. */
const lag = (tube: number) => chance(tube, 81) * 0.42;
/** Seconds after the mouth that a craft lets its wings out. */
export const opensAt = (l: TubeLaunch, i: number) => 0.4 + chance(i + l.at * 7, 82) * 0.5;
type Spine = { at: Vec[]; nose: Vec[] };
/** The line an arrowhead flies from the mouth: 0 straight on, 1 to starboard, -1 to port. Laid down once, as far as asked. */
const spines = new Map<number, Spine>();
function spineAt(wing: number, t: number) {
  let s = spines.get(wing);
  if (!s) spines.set(wing, (s = { at: [[0, 0, 0]], nose: [[0, -1, 0]] }));
  const want = Math.max(0, t / STEP), i = Math.floor(want), k = want - i;
  while (s.at.length <= i + 1) {
    const now = s.at.length * STEP, pitch = -(Math.PI / 2) * (1 - ease((now - SWOOP[0]!) / (SWOOP[1]! - SWOOP[0]!))), part = ease((now - PART[0]!) / (PART[1]! - PART[0]!));
    const yaw = wing * 0.75 * part, climb = pitch + (wing ? 0.14 : 0.24) * part, nose: Vec = [Math.cos(climb) * Math.cos(yaw), Math.sin(climb), Math.cos(climb) * Math.sin(yaw)];
    s.at.push(add(s.at.at(-1)!, nose, (FALL + (AWAY - FALL) * ease((now - SWOOP[0]!) / 1.8)) * STEP)); s.nose.push(nose);
  }
  const a = s.at[i]!, b = s.at[i + 1]!;
  return { at: add(a, add(b, a, -1), k), nose: s.nose[i]! };
}
/** Which arrowhead each tube's craft joins and its place there: the foremost leads, the rest pair off to their own sides. */
const teams = new Map<Tubes, { wing: number; n: number }[]>();
function teamOf(gear: Tubes, tube: number) {
  let all = teams.get(gear);
  if (!all) {
    const tubes = tubesOf(gear), mine: { wing: number; n: number }[] = tubes.map(() => ({ wing: 0, n: 0 }));
    // A big drum is three wings, each off its own third of it, so nobody crosses over to join.
    if (gear.rings.length > 2) tubes.map((_, i) => i).sort((a, b) => tubes[a]!.z - tubes[b]!.z || a - b).forEach((i, k) => { mine[i]!.wing = k < tubes.length / 3 - 0.5 ? -1 : k >= (tubes.length * 2) / 3 ? 1 : 0; });
    for (const wing of [-1, 0, 1]) {
      const own = tubes.map((_, i) => i).filter((i) => mine[i]!.wing === wing).sort((a, b) => tubes[b]!.x - tubes[a]!.x || a - b), [, ...rest] = own, half = Math.ceil(rest.length / 2);
      rest.sort((a, b) => tubes[b]!.z - tubes[a]!.z || a - b);
      for (const [side, group] of [rest.slice(0, half), rest.slice(half)].entries()) group.sort((a, b) => tubes[b]!.x - tubes[a]!.x || a - b).forEach((i, k) => { mine[i]!.n = k * 2 + 1 + side; });
    }
    teams.set(gear, (all = mine));
  }
  return all[tube]!;
}

/** Craft `i` of a tube launch in its ship's frame, battle units; null before it is in the tube (its salvo is next up). */
function fromTube(l: TubeLaunch, kind: ShipKind, i: number, t: number): Flown | null {
  const gear = tubesOn(kind);
  if (!gear) return null;
  const all = tubesOf(gear), which = i % all.length, tube = all[which]!, salvo = Math.floor(i / all.length), k = unitOf(kind);
  const rest = gear.breech * k - BAT - 0.4, run = rest - gear.mouth * k + BAT, out = (2 * run) / FALL, since = t - l.at - salvo * l.every - lag(which);
  // The one before it has to be gone before it is run in.
  if (since < (salvo ? out - l.every : -(l.runIn ?? Infinity))) return null;
  const x = tube.x * k, z = tube.z * k, down: Vec = [0, -1, 0], fore: Vec = [1, 0, 0];
  if (since < out) { const s = Math.max(0, since), gone = (FALL / (2 * out)) * s * s; return { at: [x, rest - gone, z], nose: down, up: fore, speed: (FALL / out) * s, burn: 0, open: 0 }; }
  const past = since - out, opens = opensAt(l, i), { wing, n } = teamOf(gear, which), seed = salvo * 3 + wing + 1 + Math.round(l.at * 10), start: Vec = [gear.x * k, rest - run, 0];
  // The fall is its own; its place in the arrowhead is by its salvo's clock, so they come together however they were let go.
  const where = (s: number): Vec => {
    const p = s - since + past, wide = 1 + WIDE * (1 - Math.exp((-0.5 * Math.max(0, p) ** 2) / (Math.max(0, p) + 0.3))), fall: Vec = [start[0] + (x - start[0]) * wide, start[1] - FALL * p, z * wide];
    const joins = ease((p - opens) / (1.5 + chance(i, 83) * 0.5));
    if (!joins) return fall;
    const line = spineAt(wing, p + lag(which)), up = canopy(line.nose, line.nose[1] < -0.7 ? fore : [0, 1, 0]), right = cross(line.nose, up), { off } = place(n, s, seed), spot = add(add(add(add(start, line.at), line.nose, off[0] - Math.abs(wing) * 10), up, off[1]), right, off[2] + wing * LANE);
    // Each crosses to its place at a height of its own.
    return add(add(fall, add(spot, fall, -1), joins), up, Math.sin(joins * Math.PI) * (n - 3) * 4);
  };
  const line = spineAt(wing, past), up = canopy(line.nose, line.nose[1] < -0.7 ? fore : [0, 1, 0]), wake = past - opens, tumble = (chance(i, 84) - 0.5) * 2.6 * ease(past / 0.5) * past * Math.exp(-Math.max(0, wake) * 2.4);
  const f = flown(where, since, up, tumble + place(n, since, seed).roll * ease((past - 3) / 1), 0.03);
  // They snap: past straight, and back.
  return { ...f, nose: past < 0.06 ? down : f.nose, burn: f.burn * ease((wake - 0.12) / 0.2) * (1 + 0.8 * Math.exp(-Math.max(0, wake - 0.2) * 2)), open: wake < 0 ? 0 : 1 - Math.exp(-wake * 7.5) * Math.cos(wake * 10) };
}

// --- the racks -------------------------------------------------------------------------------------------------------
/** Craft don't wait for each other: most go early, a few are late. */
const rackWait = (l: RackLaunch, i: number) => l.over * (0.75 * chance(i, 21) ** 1.5 + 0.25 * chance(i, 22));
/** The cradles in the order they are used: any order but along the row. */
const orders = new Map<Racks, number[]>();
const orderOf = (r: Racks) => {
  let o = orders.get(r);
  if (!o) orders.set(r, (o = Array.from({ length: r.count * 4 }, (_, i) => i).sort((a, b) => chance(a, 31) - chance(b, 31))));
  return o;
};
const paths = new WeakMap<RackLaunch, { at: Vec[]; nose: Vec[] }[]>();

function fromRack(l: RackLaunch, kind: ShipKind, i: number, t: number): Flown | null {
  const gear = racksOn(kind);
  if (!gear) return null;
  const c = cradlesOf(gear)[orderOf(gear).filter((n) => !l.side || (n < gear.count * 2) === (l.side === 1))[i]!]!, k = unitOf(kind), out: Vec = [0, 0, c.side], since = t - l.at - rackWait(l, i), from: Vec = [c.x * k, c.y * k, c.z * k];
  if (since < 0) return { at: from, nose: out, up: [0, 1, 0], speed: 0, burn: since > -0.5 ? 0.12 : 0 };
  let all = paths.get(l);
  if (!all) paths.set(l, (all = []));
  // It is let go and drops off the hull, lights its drive when its pilot gets to it, and runs its own way out.
  const p = (all[i] ??= { at: [from], nose: [out] }), away = c.over ? 1 : -1, lit = 0.34 + chance(i, 23) * 0.3, fast = 62 + chance(i, 24) * 48;
  // Roughly where they were told, never back across their own ship.
  const [gx, gy, gz] = unit(l.toward ?? [1, 0, 0]), off = (n: number) => (chance(i, n) - 0.5) * 1.5, aim = unit([gx + off(25), (gy + off(26)) * 0.6, c.side * (0.25 + Math.abs(gz + off(27)))]);
  const want = since / STEP, n = Math.floor(want);
  while (p.at.length <= n + 1) {
    const now = p.at.length * STEP, w = 2 + chance(i, 28) * 2.4, wag = ease((now - 1) / 1.2) * 0.26, turned = ease((now - lit - 0.25) / (0.7 + chance(i, 29) * 0.8));
    const nose = unit([out[0] + (aim[0] - out[0]) * turned + Math.sin(now * w + i) * wag * 0.5, aim[1] * turned + Math.sin(now * w * 1.3 + i * 2) * wag, out[2] + (aim[2] - out[2]) * turned]);
    const push = fast * ease((now - lit) / 0.9), fall = 11 * Math.min(1, now / 0.35) * (1 - ease((now - 0.7) / 1.2));
    p.at.push(add(add(p.at.at(-1)!, nose, push * STEP), [0, away, 0], fall * STEP)); p.nose.push(nose);
  }
  const a = p.at[n]!, b = p.at[n + 1]!, nose = p.nose[n]!, clear = ease((since - 0.55) / 0.5);
  const tumble = (chance(i, 30) - 0.5) * 2.4 * clear * Math.exp(-since * 0.5) + Math.sin(since * 2.2 + i) * 0.7 * clear;
  return { at: add(a, add(b, a, -1), want - n), nose, up: canopy(nose, [0, 1, 0], tumble), speed: fast * ease((since - lit) / 0.9), burn: ease((since - lit) / 0.25) };
}

// --- the patrol ------------------------------------------------------------------------------------------------------
/** Craft `i` of a patrol in its ship's frame: rounds of different sizes, both ways about, nobody quite in place. */
function onPatrol(p: Patrol, kind: ShipKind, i: number, t: number): Flown {
  // Two patrols round one ship fly different rounds: the dice are the patrol's own.
  const s = SHEETS[kind], k = unitOf(kind), own = [...p.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7), pack = Math.floor(i / 2.5), way = pack % 2 ? 1 : -1, r = 1 + chance(own + pack, 41) * 0.55;
  const a = (s.length / 2) * k * 1.32 * r, b = (p.over ? s.height * 2.3 : s.beam * 1.8) * 0.5 * k * r, tall = s.height * k * (0.25 + chance(own + pack, 42) * 0.9), pace = (way * (30 + chance(own + pack, 43) * 16)) / ((a + b) / 2);
  const place = (when: number): Vec => {
    const th = chance(own + pack, 44) * 6.28 + pack * 2.4 + when * pace - way * (i % 2.5) * 0.11, w = 0.7 + chance(own + i, 45) * 0.9, far = 1 + 0.035 * Math.sin(when * w + i * 3);
    const lift = Math.sin(when * w * 1.4 + i) * 2.4 + ((i * 7) % 5) - 2, out = Math.sin(th) * b * far + Math.sin(when * w * 0.8 + i * 5) * 2;
    return p.over ? [Math.cos(th) * a * far, out, lift] : [Math.cos(th) * a * far, Math.sin(th + chance(own + pack, 46) * 6) * tall + lift, out];
  };
  const at = place(t), go = add(place(t + 0.05), place(t - 0.05), -1), nose = unit(go), next = unit(add(place(t + 0.35), place(t + 0.25), -1));
  return { at, nose, up: canopy(nose, [0, 1, 0], Math.max(-1.2, Math.min(1.2, (nose[0] * next[2] - nose[2] * next[0]) * 5)) + Math.sin(t * 1.3 + i * 2) * 0.25), speed: Math.hypot(...go) * 10, burn: 0.8 };
}

/** From a ship's frame onto the stage: its yaw, pitch and roll as `poseOf` gives them. */
function onto(a: Actor, t: number, f: Flown): Flown {
  const p = poseOf(a, t), [cr, sr, cp, sp, cy, sy] = [Math.cos(p.roll), Math.sin(p.roll), Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.yaw), Math.sin(p.yaw)];
  const turn = ([x, y, z]: Vec): Vec => { const y1 = y * cr - z * sr, z1 = y * sr + z * cr, x2 = x * cp - y1 * sp, y2 = x * sp + y1 * cp; return [x2 * cy + z1 * sy, y2, -x2 * sy + z1 * cy]; };
  return { ...f, at: add([p.x, p.y, p.z], turn(f.at)), nose: turn(f.nose), up: turn(f.up) };
}
/** Craft `i` of a launch in its ship's own frame: what the hull is tested against. */
export const aboard = (l: Launch, kind: ShipKind, i: number, t: number) => (l.kind === "tubes" ? fromTube(l, kind, i, t) : fromRack(l, kind, i, t));
export const launched = (l: Launch, ship: Actor, i: number, t: number): Flown | null => { const f = t >= (l.until ?? Infinity) ? null : aboard(l, ship.kind, i, t); return f && onto(ship, t, f); };
export const roundOf = (p: Patrol, kind: ShipKind, i: number, t: number) => onPatrol(p, kind, i, t);
export const patrolling = (p: Patrol, ship: Actor, i: number, t: number): Flown => onto(ship, t, onPatrol(p, ship.kind, i, t));
