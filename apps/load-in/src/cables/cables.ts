// Cables: each comes out of the road case as a roll (roll.ts) at its real weight. Carry the roll to where the run
// starts, plug its end, bowl the coil (it pays out as it goes), pick it up where it stopped, carry the rest and plug it
// in: the spare stays coiled under the jack. Or pull an end off a roll that sits on the case and walk it out. The `b`
// end is the coil's inner end, so wherever `b` is (case, hand, floor, jack), the coil is. At its full length a cable
// stops you, and what it weighs slows you. Lay a ramp over it where it crosses a walkway. The patch (who is fed, what
// is wrong) is @rustybuns/gear's `compile`; the jacks are where the models in @rustybuns/models put them.
import { mulberry32 } from "@rustybuns/util";
import { assist } from "../assists.ts";
import { CABLE, ROLL_R, bowl as bowlRoll, leftM, newRoll, rollKg, rollKind, stepRoll, type Roll } from "./roll.ts";
import { CIRCUIT_15A, CIRCUIT_20A, boxChannels, cableFor, compile, gear, jackKind, jackNames, type Cable, type CableKind, type End, type Placed } from "@rustybuns/gear";
import { GEAR_SIZES, gear as model, gearJacks, type GearId } from "@rustybuns/models/gear";
import { socketOf } from "@rustybuns/models/panels";
import { fits } from "@rustybuns/util/connectors";
import { Vector3 } from "three";
import { EYE, EYE_CROUCH, LOW, REACH, corners, dims, facing, footprint, overlap, holdPose, walkTo, type Answer, type Item, type Mate, type World } from "../sim.ts";
import { switchedOnIsFed, type Fed } from "../audio/hear.ts";
import { THICK, pathLength, type Rope, type Solid, type Vec } from "./rope.ts";
import { connectorName, endOf, endWhy, pairsOf, realEnd, sideOf, type Connector, type Ends } from "./ends.ts";
import type { WireRoll } from "../crew/room.ts";

/** Which of your hands: a roll always hangs on the right. */
export type Side = "right" | "left";
/** Where a cable's end is: in a jack, in one of your hands, in a friend's (crew/sync.ts), lying loose, or still coiled in the case. */
export type EndAt = { plug: End } | { hand: Side } | { mate: string } | { loose: true } | { case: true };
export interface Run {
  key: string; kind: CableKind; lengthM: number; a: EndAt; b: EndAt;
  /** Its connectors, when not its family's (ends.ts): an NL8 speaker cable, a TRUE1 power cord. */
  ends?: Ends;
  /** Out of the case: the roll, and its rope (the same one, for the readers that only want the points). */
  roll?: Roll; rope: Rope | null;
  /** Being coiled at the case: the loops so far, over or under, and when the last one went on. */
  coiling?: { ways: Way[]; at: number };
  /** Twists it went into the case with: each one is a knot to work out the next time it comes out. */
  twists?: number;
  /** Its last bowl as thrown (for the crew room, crew/sync.ts), and the seeded wobble that bowl rolls with, so a friend's
   * page that is told the same bowl plays the same roll. */
  bowled?: Bowled; rnd?: () => number;
}
/** A bowl as thrown: where the coil left the hand, which way and how fast, the cable already off it, and its seed. */
export interface Bowled { x: number; z: number; dir: number; v: number; paid: number; seed: number }
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** One loop of a coil: over-under alternates them, so the cable lies flat when it is thrown out again. */
export type Way = "over" | "under";
/** A loop per this many metres of cable, and the least seconds between two loops. */
export const LOOP_M = 0.6, LOOP_S = 0.4;
/** Seconds it takes to work one twist out of a cable coiled wrong, when it next comes out of the case. */
export const UNTANGLE_S = 15;
/** How many loops coil this cable. */
export const loopsFor = (r: { lengthM: number }) => Math.ceil(r.lengthM / LOOP_M);
/** Twists in a coil: every loop that went the same way as the one before it. */
export const twistsIn = (ways: readonly Way[]) => ways.filter((x, i) => i > 0 && x === ways[i - 1]).length;
/** `rnd` wobbles a bowled coil off its line (seeded, so a test bowls the same way twice). `last` is the hand that
 * picked something up last: what F plugs first and G lets go of. */
export interface Cables { runs: Run[]; caseKey: string | null; rnd: () => number; last?: Side }

/** What the road case holds when you open it. */
export const CASE_LOAD: readonly { key: string; kind: CableKind; lengthM: number; ends?: Ends }[] = [
  { key: "power-10", kind: "power", lengthM: 10 },
  // the guitar cab's inputs are quarter-inch jacks (its panel), so the garage's speaker lead is jack to jack
  { key: "speaker-10", kind: "speaker", lengthM: 10, ends: ["ts", "ts"] },
  { key: "inst-6", kind: "instrument", lengthM: 6 },
];

export function newCables(w: World): Cables {
  return {
    caseKey: w.items.find((i) => i.gear === "road-case-m")?.key ?? null,
    runs: (w.level.caseLoad ?? CASE_LOAD).map((c) => ({ ...c, a: { case: true }, b: { case: true }, rope: null })),
    rnd: mulberry32(7),
  };
}

/** A run's roll, out of the case at `at`: its outer end wound on (`tailIn`) or already off and paying out. */
function unroll(run: Run, at: Vec, tailIn: boolean): Roll {
  const r = newRoll(rollKind(run.kind, run.lengthM), run.lengthM, at);
  r.y = at.y; r.tailIn = tailIn;
  for (const p of [...r.rope.pts, ...r.rope.prev]) p.y = at.y;
  run.roll = r; run.rope = r.rope;
  return r;
}
/** Whether a run's `b` end is still a coil (not every metre paid out). */
const coiled = (run: Run) => !!run.roll && run.roll.state !== "out";
/** The roll in your arms, if you carry one. */
export function carried(c: Cables): Run | null {
  return c.runs.find((r) => isHand(r.b) && r.roll?.state === "held") ?? null;
}

const isPlug = (e: EndAt): e is { plug: End } => "plug" in e;
const isHand = (e: EndAt): e is { hand: Side } => "hand" in e;
const inCase = (e: EndAt) => "case" in e;
const isMate = (e: EndAt): e is { mate: string } => "mate" in e;
const mateOf = (w: World, e: { mate: string }) => w.crew.find((m) => m.id === e.mate);
/** A cable end in one of your hands. */
export type Held = { run: Run; end: "a" | "b"; side: Side };
/** Every cable end in your hands (two at most: one a hand). */
export function held(c: Cables): Held[] {
  const out: Held[] = [];
  for (const run of c.runs) for (const end of ["a", "b"] as const) { const e = run[end]; if (isHand(e)) out.push({ run, end, side: e.hand }); }
  return out;
}
/** The end you picked up last (or the only one), and which run it is on: what F plugs first and G lets go of. */
export function inHand(c: Cables): Held | null {
  const h = held(c);
  return h.find((x) => x.side === c.last) ?? h[0] ?? null;
}
/** The other hand's end, if both hands hold one. */
const otherHand = (c: Cables, h: Held) => held(c).find((x) => x.side !== h.side) ?? null;
/** A hand with nothing in it (the right first), or null with gear in your arms or both hands full. */
export function freeHand(w: World, c: Cables): Side | null {
  if (w.held) return null;
  const busy = new Set(held(c).map((h) => h.side));
  return !busy.has("right") ? "right" : !busy.has("left") ? "left" : null;
}
/** Clear the right hand for a roll: an end in it moves over to a free left hand. False when both are full. */
function rightFree(w: World, c: Cables): boolean {
  if (w.held) return false;
  const r = held(c).find((h) => h.side === "right");
  if (!r) return true;
  if (held(c).some((h) => h.side === "left")) return false;
  r.run[r.end] = { hand: "left" };
  if (c.last === "right") c.last = "left";
  return true;
}
/** Put a cable end in `side`, the hand that picked up last. */
function take(c: Cables, run: Run, end: "a" | "b", side: Side) { run[end] = { hand: side }; c.last = side; }
/** Which end of the cable in your hand goes in next: a roll still wound up gives its outer (`a`) end first. */
const goingIn = (h: Pick<Held, "run" | "end">) => (h.end === "b" && h.run.roll?.tailIn && h.run.roll.state === "held" ? "a" : h.end);
/** The connector on the end of the cable you would plug in now (the roll's outer end while it is still wound on). */
export const endInHand = (c: Cables): Connector | null => { const h = inHand(c); return h ? connectorOf(h) : null; };
/** The connector on the end one hand holds. */
export const connectorOf = (h: Pick<Held, "run" | "end">): Connector => endOf(h.run, goingIn(h));
/** Why the plug on this end won't go into `owner`'s `jack` on its real panel (@rustybuns/models panels.ts), or null:
 * a speakON into an XLR, an IEC cord into a powerCON inlet, an NL4 into a four-way box's NL8. Gear with no panel yet
 * takes any plug of the jack's kind. */
function socketWhy(w: World, h: Pick<Held, "run" | "end">, owner: string, jack: string): string | null {
  const id = w.items.find((i) => i.key === owner)?.gear;
  const socket = id && hasModel(id) ? socketOf(id, jack) : null;
  if (!id || !socket) return null;
  const c = connectorOf(h), why = fits(realEnd(c), socket);
  if (why) return why;
  const need = boxChannels(id);
  if (socket.type === "nl8" && pairsOf(c) < need) return `a ${connectorName(c)} carries ${pairsOf(c)} amp channels and the ${gear(id).what} takes ${need}: it wants an NL8 cable`;
  return null;
}
/** Whether a jack takes the cable in your hand: its kind, the right end of it (an XLR male goes in an input), and its plug. */
const takes = (w: World, h: Pick<Held, "run" | "end">, owner: string, jack: string) =>
  cableFor(jackKind(jack)) === h.run.kind && !endWhy(h.run, goingIn(h), sideOf(jack)) && !socketWhy(w, h, owner, jack);
/** Whether your hands are full: a piece of gear in your arms, or a cable end in each hand. */
export const handsFull = (w: World, c: Cables) => !freeHand(w, c);

/** Whether @rustybuns/models has a model for this gear id. */
export const hasModel = (id: string): id is GearId => Object.hasOwn(GEAR_SIZES, id);

// Each model's jacks, in its own frame: where a plug goes in, a touch out from the panel.
const jackCache = new Map<string, Map<string, Vec>>();
function jacksOf(gearId: string): Map<string, Vec> {
  let m = jackCache.get(gearId);
  if (!m) {
    m = new Map();
    if (hasModel(gearId)) for (const [name, o] of gearJacks(model(gearId))) {
      const out = new Vector3(0, 0, 1).applyQuaternion(o.quaternion);
      m.set(name, { x: o.position.x + out.x * 0.03, y: o.position.y + out.y * 0.03, z: o.position.z + out.z * 0.03 });
    }
    else {
      // No model yet (a condenser mic, the passive wedge): the catalog's jacks in a row across the back, at mid-height.
      const { w, h, d } = gear(gearId).size, names = jackNames(gear(gearId));
      names.forEach((name, i) => m!.set(name, { x: names.length > 1 ? -w / 2 + (w * (i + 0.5)) / names.length : 0, y: h / 2, z: -d / 2 - 0.03 }));
    }
    jackCache.set(gearId, m);
  }
  return m;
}

const poseOf = (w: World, i: Item) => (i.key === w.held?.key ? holdPose(w) ?? i : i);

/** Every jack in the level, where it is now: the gear's (moving with it when carried) and the wall outlets'. */
export function jacks(w: World): { owner: string; jack: string; at: Vec }[] {
  const out: { owner: string; jack: string; at: Vec }[] = [];
  for (const i of w.items) {
    const p = poseOf(w, i), c = Math.cos(p.rot), s = Math.sin(p.rot);
    for (const [jack, l] of jacksOf(i.gear)) out.push({ owner: i.key, jack, at: { x: p.x + l.x * c + l.z * s, y: p.y + l.y, z: p.z - l.x * s + l.z * c } });
  }
  for (const o of w.level.outlets) for (const [n, dy] of [[1, 0.03], [2, -0.03]] as const) out.push({ owner: o.key, jack: `power-out-${n}`, at: { x: o.x, y: o.y + dy, z: o.z + 0.02 } });
  return out;
}
const jackAt = (w: World, owner: string, jack: string) => jacks(w).find((j) => j.owner === owner && j.jack === jack)?.at ?? null;

/** Where your hand holds a cable end: the right in front of you, the left a hand's width to its left. */
export const handAt = (w: World, side: Side = "right"): Vec => handOf(w.you, side);
const handOf = (p: Pick<Mate, "x" | "z" | "yaw" | "crouch">, side: Side = "right"): Vec => {
  const f = facing(p.yaw), l = side === "left" ? 0.22 : 0;
  // Your left, facing f: f turned a quarter anticlockwise seen from above.
  return { x: p.x + f.x * 0.35 + f.z * l, y: p.crouch ? 0.55 : 0.95, z: p.z + f.z * 0.35 - f.x * l };
};
function caseTop(w: World, c: Cables): Vec | null {
  const i = w.items.find((x) => x.key === c.caseKey);
  if (!i) return null;
  const p = poseOf(w, i);
  return { x: p.x, y: p.y + dims(i)[1] + THICK, z: p.z };
}
/** Where a roll taken out of the case sits while you walk its end out: on the floor by the case's side (on the lid,
 * its cable would slide off the edge and pull the coil out under its own weight). */
function caseFoot(w: World, c: Cables): Vec | null {
  const i = w.items.find((x) => x.key === c.caseKey);
  if (!i) return null;
  const p = poseOf(w, i), out = dims(i)[0] / 2 + ROLL_R;
  return { x: p.x + Math.cos(p.rot) * out, y: THICK, z: p.z - Math.sin(p.rot) * out };
}
function pinOf(w: World, c: Cables, e: EndAt): Vec | undefined {
  if (isHand(e)) return handAt(w, e.hand);
  if (isMate(e)) { const m = mateOf(w, e); return m && handOf(m); }
  if (inCase(e)) return caseTop(w, c) ?? undefined;
  if (isPlug(e)) return jackAt(w, e.plug[0], e.plug[1]) ?? undefined;
  return undefined;
}
/** Where an end is now: its pin, or the rope's last point if it lies loose. */
export function endAt(w: World, c: Cables, run: Run, end: "a" | "b"): Vec | null {
  const pin = pinOf(w, c, run[end]);
  if (pin) return pin;
  const pts = run.rope?.pts;
  return pts ? (end === "a" ? pts[0]! : pts[pts.length - 1]!) : null;
}
const near = (w: World, p: Vec, reach = REACH) => Math.hypot(p.x - w.you.x, p.z - w.you.z) <= reach;

const solids = (w: World): Solid[] => [
  ...w.items.filter((i) => i.key !== w.held?.key).map((i) => { const [sw, h, d] = dims(i); return { x: i.x, y: i.y, z: i.z, rot: i.rot, w: sw, h, d }; }),
  ...(w.level.tables ?? []).map((t) => ({ x: t.x, y: 0, z: t.z, rot: 0, w: t.w, h: t.h, d: t.d })),
];

/** One tick: a held end can't go farther than the cable reaches (it stops you), then every laid-out cable settles. */
export function stepCables(w: World, c: Cables, dt: number) {
  for (const h of held(c)) {
    const other = pinOf(w, c, h.run[h.end === "a" ? "b" : "a"]);
    if (other) {
      // Measure from your hand: past the cable's length, you are pulled back to it.
      const hand = handAt(w, h.side), reach = h.run.lengthM * 0.98 + assist("cableSlack"), dx = hand.x - other.x, dz = hand.z - other.z;
      const flat = Math.sqrt(Math.max(0, reach * reach - (hand.y - other.y) ** 2)), d = Math.hypot(dx, dz);
      if (d > flat) { w.you.x -= (dx / d) * (d - flat); w.you.z -= (dz / d) * (d - flat); }
    }
  }
  const s = solids(w);
  let kg = 0;
  for (const run of c.runs) {
    const roll = run.roll;
    if (!roll) continue;
    const a = pinOf(w, c, run.a), b = coiled(run) && inCase(run.b) ? caseFoot(w, c) ?? undefined : pinOf(w, c, run.b);
    // The coil goes where its inner end is: in a hand, on the case, or lying under the jack it is plugged into.
    if (b && roll.state !== "out") {
      roll.state = isPlug(run.b) ? "tied" : isHand(run.b) || isMate(run.b) ? "held" : "down";
      if (roll.state === "tied") Object.assign(roll, { x: b.x, y: CABLE[roll.kind].radius, z: b.z });
      else Object.assign(roll, b);
    }
    const mine = isHand(run.a) ? "a" : isHand(run.b) ? "b" : undefined;
    stepRoll(roll, dt, { a: roll.tailIn ? undefined : a, b }, s, run.rnd ?? c.rnd, mine);
    if (mine) kg += roll.pullKg + (mine === "b" && roll.state === "held" ? rollKg(roll) : 0);
  }
  w.cableKg = kg;
}

/** Bowl the roll in your arms along where you face, at `power` (0 to 1): it rolls off paying out cable, slower the
 * heavier it is. If its end isn't plugged in yet, you keep hold of the end. */
export function bowl(w: World, c: Cables, power: number): Answer {
  const run = carried(c);
  if (!run?.roll) return { ok: false, why: "no roll in your hands" };
  const roll = run.roll, side = isHand(run.b) ? run.b.hand : "right", h = handAt(w, side);
  Object.assign(roll, { x: h.x, z: h.z });
  roll.state = "held";
  const tail = roll.tailIn;
  bowlRoll(roll, w.you.yaw + Math.PI, Math.max(0.15, Math.min(1, power)));
  roll.y = ROLL_R;
  // Rounded as the crew room sends it, so this page and a friend's roll the same coil from the same start.
  const seed = Math.floor(c.rnd() * 2 ** 32);
  Object.assign(roll, { x: r3(roll.x), z: r3(roll.z), dir: r3(roll.dir), v: r3(roll.v) });
  run.bowled = { x: roll.x, z: roll.z, dir: roll.dir, v: roll.v, paid: roll.paid, seed };
  run.rnd = mulberry32(seed);
  run.b = { loose: true };
  if (tail) take(c, run, "a", side);
  else emptied(c, side);
  return { ok: true };
}

/** Walk to (x, z) with the cables dragging behind you; the seconds it took. */
export const walkWith = (w: World, c: Cables, x: number, z: number) => walkTo(w, x, z, 120, (dt) => stepCables(w, c, dt));

/** Stand still for `seconds` while the cables settle (the clock runs on). */
export function settle(w: World, c: Cables, seconds = 2) {
  for (let t = 0; t < seconds; t += 1 / 60) { stepCables(w, c, 1 / 60); w.t += 1 / 60; }
}

/** A friend at the case with free hands: two work a tangled cable free in half the time. */
export function helper(w: World, c: Cables, top = caseTop(w, c)): Mate | null {
  if (!top) return null;
  const busy = new Set(c.runs.flatMap((r) => [r.a, r.b]).filter(isMate).map((e) => e.mate));
  return w.crew.find((m) => !m.holding && !busy.has(m.id) && Math.hypot(m.x - top.x, m.z - top.z) <= REACH) ?? null;
}

/** The next coiled cable in the case (or the one of `kind`), once you are by the case with a hand free (`roll`: the right
 * one, or the left free to take over what is in it). */
function fromCase(w: World, c: Cables, kind?: CableKind, roll = false): { run: Run; top: Vec } | { ok: false; why: string } {
  const top = caseTop(w, c);
  if (!top) return { ok: false, why: "no cable case here" };
  if (handsFull(w, c) || (roll && carried(c))) return { ok: false, why: "your hands are full" };
  if (!near(w, top)) return { ok: false, why: "the cable case is out of reach" };
  const run = c.runs.find((r) => !r.rope && (!kind || r.kind === kind));
  if (!run) return { ok: false, why: kind ? `no ${kind} cable left in the case` : "the case is empty" };
  w.t += ((run.twists ?? 0) * UNTANGLE_S) / (helper(w, c, top) ? 2 : 1);
  run.twists = 0;
  return { run, top };
}

/** Pull the end off the next roll in the case (or the one of `kind`): its `a` end in your hand, the roll left on the
 * case paying out behind you as you walk. */
export function takeCable(w: World, c: Cables, kind?: CableKind): Answer {
  const got = fromCase(w, c, kind);
  if (!("run" in got)) return got;
  unroll(got.run, caseFoot(w, c) ?? got.top, false);
  take(c, got.run, "a", freeHand(w, c)!);
  got.run.b = { case: true };
  return { ok: true };
}

/** Lift the next roll out of the case (or the one of `kind`) into your arms, its end still wound on: carry it to where
 * the run starts, `plug` the end, then `bowl` it. */
export function takeRoll(w: World, c: Cables, kind?: CableKind): Answer {
  const got = fromCase(w, c, kind, true);
  if (!("run" in got)) return got;
  rightFree(w, c);
  unroll(got.run, handAt(w), true).state = "held";
  got.run.a = { loose: true };
  take(c, got.run, "b", "right");
  return { ok: true };
}

/** Pick up a cable's end where it is: still in the case, lying loose, or in a jack (that unplugs it). The `b` end of a
 * cable not all paid out is the coil: grabbing it lifts the roll. The `a` end of a roll still wound up comes off it. */
export function grabEnd(w: World, c: Cables, key: string, end: "a" | "b"): Answer {
  const run = c.runs.find((r) => r.key === key);
  if (!run?.rope) return { ok: false, why: `no ${key} laid out` };
  const e = run[end];
  if (isMate(e)) return { ok: false, why: `${mateOf(w, e)?.name ?? "a friend"} has that end` };
  if (isHand(e)) return { ok: false, why: `that end of ${key} is already in your hand` };
  // The coil's end lifts the roll, and a roll hangs on the right hand.
  const lifts = end === "b" && coiled(run);
  if (handsFull(w, c) || (lifts && carried(c))) return { ok: false, why: "your hands are full" };
  const at = endAt(w, c, run, end);
  if (!at || !near(w, at)) return { ok: false, why: `that end of ${key} is out of reach` };
  if (lifts) rightFree(w, c);
  take(c, run, end, lifts ? "right" : freeHand(w, c)!);
  if (end === "a" && run.roll?.tailIn) run.roll.tailIn = false;
  return { ok: true };
}

/** Plug an end in your hands into `owner`'s `jack`: in reach, free, and the kind this cable fits. With an end in each
 * hand, the one that fits goes in (the last picked up, if both do). */
export function plug(w: World, c: Cables, owner: string, jack: string): Answer {
  const last = inHand(c);
  if (!last) return { ok: false, why: "no cable in your hand" };
  const two = otherHand(c, last), h = !takes(w, last, owner, jack) && two && takes(w, two, owner, jack) ? two : last;
  const at = jackAt(w, owner, jack);
  if (!at) return { ok: false, why: `no ${jack} on ${owner}` };
  if (!near(w, at)) return { ok: false, why: `${owner} ${jack} is out of reach` };
  const fits = cableFor(jackKind(jack));
  if (fits !== h.run.kind) return { ok: false, why: `a ${h.run.kind} cable doesn't fit ${jack} (it takes ${fits})` };
  const wrongEnd = endWhy(h.run, goingIn(h), sideOf(jack)) ?? socketWhy(w, h, owner, jack);
  if (wrongEnd) return { ok: false, why: wrongEnd };
  const taken = c.runs.some((r) => [r.a, r.b].some((e) => isPlug(e) && e.plug[0] === owner && e.plug[1] === jack));
  if (taken) return { ok: false, why: `${owner} ${jack} already has a cable in it` };
  // A roll in your arms with its end still wound on: the end comes off and goes in, and you keep the roll.
  const roll = h.run.roll;
  if (h.end === "b" && roll?.tailIn && roll.state === "held") {
    roll.tailIn = false;
    h.run.a = { plug: [owner, jack] };
    Object.assign(roll.rope.pts[0]!, at); Object.assign(roll.rope.prev[0]!, at);
    return { ok: true };
  }
  h.run[h.end] = { plug: [owner, jack] };
  emptied(c, h.side);
  return { ok: true };
}

/** Pull a plug out of `owner`'s `jack` into your hand. */
export function unplug(w: World, c: Cables, owner: string, jack: string): Answer {
  for (const run of c.runs) for (const end of ["a", "b"] as const) {
    const e = run[end];
    if (isPlug(e) && e.plug[0] === owner && e.plug[1] === jack) return grabEnd(w, c, run.key, end);
  }
  return { ok: false, why: `nothing plugged into ${owner} ${jack}` };
}

/** A hand let go: the other one (if it holds something) is now the last to have picked up. */
function emptied(c: Cables, side: Side) {
  if (c.last !== side) return;
  const rest = held(c).find((x) => x.side !== side);
  if (rest) c.last = rest.side; else delete c.last;
}

/** Let go of the end you picked up last (or the one in `side`): it drops where it is, or (the autoCoil assist) with
 * neither end plugged in, it coils itself back into the case. */
export function dropEnd(c: Cables, side?: Side): Answer {
  const h = side ? held(c).find((x) => x.side === side) : inHand(c);
  if (!h) return { ok: false, why: side ? `nothing in your ${side} hand` : "no cable in your hand" };
  h.run[h.end] = { loose: true };
  emptied(c, h.side);
  delete h.run.coiling;
  // A roll you carry is set down at your feet.
  const roll = h.run.roll;
  if (h.end === "b" && roll?.state === "held") { roll.state = "down"; roll.y = CABLE[roll.kind].radius; }
  if (assist("autoCoil") && ![h.run.a, h.run.b].some((e) => isPlug(e) || isMate(e))) stow(h.run, 0);
  return { ok: true };
}

/** Start coiling a cable back into the case: neither end in a jack, and you by the case. Then a `loop` at a time,
 * over and under in turn; the autoCoil assist coils it neatly at once. */
export function coil(w: World, c: Cables, key: string): Answer {
  const run = c.runs.find((r) => r.key === key), top = caseTop(w, c);
  if (!run?.rope) return { ok: false, why: `${key} is already coiled` };
  if (isPlug(run.a) || isPlug(run.b)) return { ok: false, why: `unplug ${key} first` };
  const m = [run.a, run.b].find(isMate);
  if (m) return { ok: false, why: `${mateOf(w, m)?.name ?? "a friend"} has the other end` };
  if (!top || !near(w, top)) return { ok: false, why: "the cable case is out of reach" };
  if (run.coiling) return { ok: false, why: "Q over, E under" };
  if (assist("autoCoil")) return stow(run, 0), { ok: true };
  run.coiling = { ways: [], at: -Infinity };
  return { ok: true };
}

/** The crew room's word on one end of a cable (crew/sync.ts): it comes out of the case as a rope, a loose end lands
 * `at` where it was let go, and with both ends back in the case it is coiled, with the twists it went in with. */
export function setEnd(w: World, c: Cables, key: string, end: "a" | "b", to: EndAt, at?: Vec, twists?: number) {
  const run = c.runs.find((r) => r.key === key);
  if (!run) return;
  const was = run[end];
  // An end the room puts in your hand stays in the hand it is in, or goes to a free one (a roll's coil to the right).
  if (isHand(to)) to = isHand(was) ? was : { hand: end === "b" && coiled(run) ? "right" : held(c).some((h) => h.side === "right") ? "left" : "right" };
  run[end] = to;
  if (!isHand(run.a) && !isHand(run.b)) delete run.coiling;
  if (inCase(run.a) && inCase(run.b)) return stow(run, twists ?? run.twists ?? 0);
  if (!run.roll) unroll(run, caseTop(w, c) ?? at ?? { x: 0, y: 0, z: 0 }, false);
  const rope = run.rope!;
  if (at && "loose" in to && !("loose" in was)) {
    const n = end === "a" ? 0 : rope.pts.length - 1;
    rope.pts[n] = { ...at };
    rope.prev[n] = { ...at };
    if (end === "b" && run.roll && coiled(run)) Object.assign(run.roll, { state: "down", x: at.x, z: at.z, y: CABLE[run.roll.kind].radius });
  }
}

function stow(run: Run, twists: number) {
  Object.assign(run, { rope: null, roll: undefined, a: { case: true }, b: { case: true }, twists });
  delete run.coiling; delete run.bowled; delete run.rnd;
}

/** A loose coil on a run's `b` end as the crew room is told it: the bowl as thrown while it rolls, else where it lies
 * and how much cable is off it. Null when `b` isn't a loose coil. */
export function rollWire(run: Run): WireRoll | null {
  const r = run.roll;
  if (!r || r.state === "out" || !("loose" in run.b)) return null;
  if (r.state === "rolling" && run.bowled) return { state: "rolling", ...run.bowled };
  return { state: "down", x: r3(r.x), z: r3(r.z), paid: r.paid };
}

/** The crew room's word on a loose coil (crew/sync.ts): a friend's bowl rolls here from where it left their hand, with
 * their seed, so it pays out and wanders the same way; a coil lying still is put where it lies, with the cable off it
 * laid in a line to it (or wound back on). A bowl already rolling here is left to roll. */
export function setRoll(c: Cables, key: string, to: WireRoll) {
  const run = c.runs.find((r) => r.key === key), roll = run?.roll;
  if (!run || !roll || !("loose" in run.b)) return;
  if (to.state === "rolling" && run.bowled?.seed === to.seed) return;
  const { pts, prev } = roll.rope, n = pts.length, foot = CABLE[roll.kind].radius;
  const from = roll.state === "out" ? n - 1 : roll.paid, paid = Math.min(to.paid, n - 1), p0 = pts[from]!;
  for (let i = from + 1; i <= paid; i++) {
    const t = (i - from) / (paid - from + 1), at = { x: p0.x + (to.x - p0.x) * t, y: foot, z: p0.z + (to.z - p0.z) * t };
    Object.assign(pts[i]!, at); Object.assign(prev[i]!, at);
  }
  // Wound back on, the rest of the cable goes to the coil on its next tick (stepRoll).
  Object.assign(roll, { paid, tailIn: false, x: to.x, z: to.z, lean: 0 });
  if (to.state === "down") { Object.assign(roll, { state: "down", y: foot, v: 0 }); return; }
  const b = { x: to.x, z: to.z, dir: to.dir ?? 0, v: to.v ?? 0, paid, seed: to.seed ?? 0 };
  Object.assign(roll, { state: "rolling", y: ROLL_R, dir: b.dir, v: b.v });
  run.bowled = b;
  run.rnd = mulberry32(b.seed);
}

/** The cable being coiled now, if any. */
export const coiling = (c: Cables) => c.runs.find((r) => r.coiling) ?? null;

/** One loop onto the coil (Q over, E under): the last one puts it in the case, with a twist for every loop that went
 * the same way as the one before. */
export function loop(w: World, c: Cables, way: Way): Answer {
  const run = coiling(c), top = caseTop(w, c);
  if (!run?.coiling) return { ok: false, why: "no cable being coiled" };
  if (!top || !near(w, top)) return { ok: false, why: "the cable case is out of reach" };
  if (w.t - run.coiling.at < LOOP_S - 1e-3) return { ok: false, why: "steady: one loop at a time" };
  run.coiling.ways.push(way);
  run.coiling.at = w.t;
  if (run.coiling.ways.length >= loopsFor(run)) stow(run, twistsIn(run.coiling.ways));
  return { ok: true };
}

/** Lay a ramp you just set down end to end with one it was put next to: same line, ends touching. */
export function linkRamp(w: World, key: string): boolean {
  const r = w.items.find((i) => i.key === key);
  if (!r || r.gear !== "cable-ramp-2ch" || !assist("rampSnap")) return false;
  const len = dims(r)[0];
  for (const o of w.items) {
    if (o === r || o.gear !== "cable-ramp-2ch" || Math.abs(o.y - r.y) > 0.01) continue;
    const ax = { x: Math.cos(o.rot), z: -Math.sin(o.rot) }, dx = r.x - o.x, dz = r.z - o.z;
    const along = dx * ax.x + dz * ax.z, across = -dx * ax.z + dz * ax.x;
    const turn = Math.abs(Math.sin(r.rot - o.rot));
    if (Math.abs(Math.abs(along) - len) > 0.35 || Math.abs(across) > 0.3 || turn > 0.5) continue;
    const side = Math.sign(along) || 1;
    Object.assign(r, { rot: o.rot, x: o.x + ax.x * side * len, z: o.z + ax.z * side * len });
    return true;
  }
  return false;
}

/** Cables lying across a walkway with no ramp over them: trip hazards, one per cable per walkway. */
/** A cable this low over a walkway trips people, lying on it or strung across it below the knee (metres). */
const TRIP_M = 0.25;
export function hazards(w: World, c: Cables): { cable: string; walkway: string; x: number; z: number }[] {
  const ramps = w.items.filter((i) => i.gear === "cable-ramp-2ch" && i.key !== w.held?.key && dims(i)[1] < LOW);
  const covered = (p: Vec) => ramps.some((r) => {
    const [rw, , rd] = dims(r), cs = Math.cos(r.rot), sn = Math.sin(r.rot), dx = p.x - r.x, dz = p.z - r.z;
    return Math.abs(dx * cs - dz * sn) <= rw / 2 + 0.1 && Math.abs(dx * sn + dz * cs) <= rd / 2 + 0.1;
  });
  const out: { cable: string; walkway: string; x: number; z: number }[] = [];
  for (const run of c.runs) {
    if (!run.rope) continue;
    for (const way of w.level.walkways ?? []) {
      const on = run.rope.pts.filter((p) => p.y < TRIP_M && p.x >= way.x0 && p.x <= way.x1 && p.z >= way.z0 && p.z <= way.z1 && !covered(p));
      if (!on.length) continue;
      const m = on[Math.floor(on.length / 2)]!;
      out.push({ cable: run.key, walkway: way.name, x: cm(m.x), z: cm(m.z) });
    }
  }
  return out;
}

/** The mess: a cable with an end left lying on the floor, and gear left standing in a walkway (a ramp belongs there).
 * The crew room keeps where every piece and cable end is, so each friend's page lists the same mess. */
export function mess(w: World, c: Cables): { key: string; what: string; where: string }[] {
  const out: { key: string; what: string; where: string }[] = [];
  for (const run of c.runs) if (run.rope && (("loose" in run.a) || ("loose" in run.b))) out.push({ key: run.key, what: `${run.kind} cable ${run.key}`, where: "left loose" });
  for (const i of w.items) {
    if (i.hung || i.key === w.held?.key || dims(i)[1] < LOW || w.crew.some((m) => m.holding === i.key)) continue;
    const way = (w.level.walkways ?? []).find((p) => overlap(footprint(i), corners((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, 0, p.x1 - p.x0, p.z1 - p.z0)));
    if (way) out.push({ key: i.key, what: gear(i.gear).what, where: `in ${way.name}` });
  }
  return out;
}

/** What compile reads: the gear with jacks, and every cable with both ends in jacks. */
export function plugged(w: World, c: Cables): { placed: Placed[]; runs: Cable[] } {
  const runs: Cable[] = [];
  for (const r of c.runs) if (isPlug(r.a) && isPlug(r.b)) runs.push({ kind: r.kind, lengthM: r.lengthM, from: r.a.plug, to: r.b.plug });
  return { placed: w.items.filter((i) => jackNames(gear(i.gear)).length).map((i) => ({ id: i.key, gear: i.gear })), runs };
}

/** The free jacks that would take the cable in your hand: what the jackGlow assist lights up. */
export function glowing(w: World, c: Cables): Vec[] {
  const h = inHand(c);
  if (!h || !assist("jackGlow")) return [];
  const used = new Set(c.runs.flatMap((r) => [r.a, r.b].flatMap((e) => isPlug(e) ? [e.plug.join(" ")] : [])));
  return jacks(w).flatMap((j) => takes(w, h, j.owner, j.jack) && !used.has(`${j.owner} ${j.jack}`) ? [j.at] : []);
}

/** A breaker nothing in a small venue can trip, for the stops where breakers don't. */
const NO_TRIP = { volts: 120, amps: 1000 };

/** The patch as @rustybuns/gear reads it: what is fed, and what is wrong (only cables with both ends in jacks count). */
export function patch(w: World, c: Cables) {
  const { placed, runs } = plugged(w, c);
  const outlets = w.level.outlets.map((o) => ({ id: o.key, circuit: o.circuit ?? w.level.name, breaker: !assist("breakersTrip") ? NO_TRIP : o.amps === 20 ? CIRCUIT_20A : CIRCUIT_15A }));
  const { fed, problems } = compile(placed, runs, { outlets });
  return { fed: Object.fromEntries(fed), problems: problems.map((p) => p.message) };
}

/**
 * Who plays, for `hear()`: a speaker switched on with no cable in it plays (the cozy way, a switch is enough); once a
 * cable goes into one of its jacks, the patch must feed it too (power and signal, the amp holding, nothing tripped).
 */
export function fedBy(w: World, c: Cables): Fed {
  const { fed } = patch(w, c);
  const cabled = new Set(c.runs.flatMap((r) => [r.a, r.b]).filter(isPlug).map((e) => e.plug[0]));
  return (world, key, on) => switchedOnIsFed(world, key, on) && (!cabled.has(key) || fed[key] === true);
}

/** The jack you look at, in reach: what a click plugs into or pulls out of. */
export function aimedJack(w: World): { owner: string; jack: string } | null {
  const eye = { x: w.you.x, y: w.you.crouch ? EYE_CROUCH : EYE, z: w.you.z }, f = facing(w.you.yaw), cp = Math.cos(w.you.pitch);
  const look = { x: f.x * cp, y: Math.sin(w.you.pitch), z: f.z * cp };
  let best: { owner: string; jack: string } | null = null, bestDot = 0.96;
  for (const j of jacks(w)) {
    if (j.owner === w.held?.key) continue;
    const dx = j.at.x - eye.x, dy = j.at.y - eye.y, dz = j.at.z - eye.z, d = Math.hypot(dx, dy, dz);
    if (d > REACH + 0.6 || d < 1e-3) continue;
    const dot = (dx * look.x + dy * look.y + dz * look.z) / d;
    if (dot > bestDot) best = { owner: j.owner, jack: j.jack }, bestDot = dot;
  }
  return best;
}

/** The loose end in reach (1 m) you look most nearly at, that a free hand could pick up. */
function aimedEnd(w: World, c: Cables): { run: Run; end: "a" | "b" } | null {
  const eye = { x: w.you.x, y: w.you.crouch ? EYE_CROUCH : EYE, z: w.you.z }, f = facing(w.you.yaw), cp = Math.cos(w.you.pitch);
  const look = { x: f.x * cp, y: Math.sin(w.you.pitch), z: f.z * cp };
  let best: { run: Run; end: "a" | "b" } | null = null, bestDot = -Infinity;
  for (const run of c.runs) for (const end of ["a", "b"] as const) {
    // A roll lying with its end wound on is picked up whole (its `b`), not by the end; a roll needs the right hand.
    const at = run.rope && "loose" in run[end] && !(end === "a" && run.roll?.tailIn) ? endAt(w, c, run, end) : null;
    if (!at || !near(w, at, 1.0) || (end === "b" && coiled(run) && carried(c))) continue;
    const dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z, d = Math.hypot(dx, dy, dz) || 1;
    const dot = (dx * look.x + dy * look.y + dz * look.z) / d;
    if (dot > bestDot) best = { run, end }, bestDot = dot;
  }
  return best;
}

/** The F key for cables: plug an end you hold, else pick something up with a free hand (unplug the jack you look at,
 * the loose end you look at, a roll from the case), else coil it at the case or let go. Null when it's a job for the gear. */
export function use(w: World, c: Cables, aimedItem: Item | null): Answer | null {
  const h = inHand(c), j = aimedJack(w);
  if (!h && w.held) return null;
  const filled = j && c.runs.some((r) => [r.a, r.b].some((e) => isPlug(e) && e.plug[0] === j.owner && e.plug[1] === j.jack));
  if (h && j && !filled && held(c).some((x) => takes(w, x, j.owner, j.jack))) return plug(w, c, j.owner, j.jack);
  const free = freeHand(w, c);
  if (free) {
    if (j && filled) return unplug(w, c, j.owner, j.jack);
    const e = aimedEnd(w, c);
    if (e) return grabEnd(w, c, e.run.key, e.end);
  }
  if (h && aimedItem?.key === c.caseKey && !isPlug(h.run.a) && !isPlug(h.run.b)) return coil(w, c, h.run.key);
  if (free && aimedItem?.key === c.caseKey) {
    const left = c.runs.find((r) => !r.rope);
    if (left && !carried(c)) return takeRoll(w, c);
    const wait = c.runs.find((r) => r.rope && inCase(r.b));
    if (wait && !carried(c)) return grabEnd(w, c, wait.key, "b");
    if (left) return takeCable(w, c);
  }
  if (h) return j ? plug(w, c, j.owner, j.jack) : dropEnd(c);
  return null;
}

const cm = (v: number) => Math.round(v * 100) / 100;
const endName = (w: World, e: EndAt) => (isPlug(e) ? `${e.plug[0]} ${e.plug[1]}` : isHand(e) ? "hand" : isMate(e) ? `${mateOf(w, e)?.name ?? "a friend"}'s hand` : inCase(e) ? "case" : "loose");

/** What `loadIn.state()` says about cables: each run's ends and slack, the hazards, and the patch. */
export function cableState(w: World, c: Cables) {
  return {
    cables: c.runs.map((r) => ({
      key: r.key, kind: r.kind, lengthM: r.lengthM, coiled: !r.rope, a: endName(w, r.a), b: endName(w, r.b), twists: r.twists ?? 0,
      ...(r.coiling ? { coiling: `${r.coiling.ways.length} of ${loopsFor(r)}` } : {}),
      slack: r.rope ? cm(r.lengthM - Math.hypot(...(["x", "y", "z"] as const).map((k) => r.rope!.pts[0]![k] - r.rope!.pts[r.rope!.pts.length - 1]![k]))) : null,
      laid: r.rope ? cm(pathLength(r.rope)) : 0,
      ...(r.roll ? { roll: { kind: r.roll.kind, state: r.roll.state, leftM: cm(leftM(r.roll)), kg: cm(rollKg(r.roll)), x: cm(r.roll.x), z: cm(r.roll.z), pullKg: cm(r.roll.pullKg) } } : {}),
    })),
    cableKg: cm(w.cableKg ?? 0),
    /** What each hand holds: a cable's key and end, or null. */
    hold: Object.fromEntries((["right", "left"] as const).map((s) => { const h = held(c).find((x) => x.side === s); return [s, h ? `${h.run.key} ${h.end}` : null]; })),
    hazards: hazards(w, c),
    mess: mess(w, c),
    ...patch(w, c),
  };
}
