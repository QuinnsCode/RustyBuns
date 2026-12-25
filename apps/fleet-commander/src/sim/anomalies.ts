// The anomalies: six kinds of weather and wreckage a battle is fought through. Plain data on `World.ground`, laid by the
// battle's `GroundPlan`, on the Theater's own veils (what sensors can't see into) and wells (what things fall along).
//   nebula   hides the hulls in it from all but scouts and the sensor ship; shields in it hold half.
//   storm    drifts. Shields in it bleed away, and orders from a ship in it take twice as long.
//   wreck    old hulls and rock: guns shooting through it do half, and a hull in it is slow. Hides like a nebula.
//   thermal  a layer long sensors can't see across, from either side: out of it, or into it.
//   hole     a black hole: round it is the fast way (the slingshot), and inside its lip nothing gets out.
//   flare    a sun about to flare: a warning count, then every sensor is blind for a few seconds.
// Each does the same to both sides. It starts as an unknown contact, and each side reads it for itself: with a scout wing
// or a sensor ship, or by flying a hull into it. What was read says what it is: some are harmless, some hold salvage
// for whoever stays by it, some hide an ambusher. The other side's captains use only what their side has read.
import * as dm from "@rustybuns/util/dmath";
import { nextRandom } from "@rustybuns/util";
import type { Side } from "../names.ts";
import type { Ground } from "./ground.ts";
import { CRAFT_SENSOR, POINT_BLANK, SENSOR, veilDepth } from "./sensors.ts";
import { DT, HULL, ON_DECK, addShip, addSupply, addWing, alive, hitCraft, hullSpeed, nextCall, say, sink, type Ship, type Veil, type Well, type World } from "./world.ts";

interface Point { x: number; z: number }
export const ANOMALIES = ["nebula", "storm", "wreck", "thermal", "hole", "flare"] as const;
export type AnomalyKind = (typeof ANOMALIES)[number];
/** What reading one finds: the real thing, nothing at all, the real thing with salvage in it, or with an ambusher in it. */
export type Nature = "live" | "harmless" | "salvage" | "trap";

/** What a battle's setup says about one: where, how big (its kind's `r` when left out), and what is in it. */
export interface AnomalyPlan { kind: AnomalyKind; x: number; z: number; r?: number; nature?: Nature; /** Units a second. */ drift?: Point; /** A sun's first flare, seconds in, and the seconds from one to the next. */ first?: number; every?: number }
export interface Anomaly {
  kind: AnomalyKind; nature: Nature; x: number; z: number; r: number;
  from: Point; drift: Point; first: number; every: number;
  /** Whether each side has read it. */
  read: Record<Side, boolean>;
  /** Seconds each side has worked its salvage, and who took it. */
  worked: Record<Side, number>; taken: Side | null;
  /** The hull lying in wait in it. */
  ambusher: number;
  /** The line about the point of no return has been said. */
  warned?: boolean;
}

/** Each kind's name and what it does, for the table, the log and the tests. */
export const ANOMALY: Record<AnomalyKind, { name: string; does: string; r: number }> = {
  nebula: { name: "Nebula", does: "It hides a ship, and thins its shields.", r: 2200 },
  storm: { name: "Ion storm", does: "It strips shields, and slows our orders.", r: 2000 },
  wreck: { name: "Wreck field", does: "Good cover from guns, and slow going.", r: 1700 },
  thermal: { name: "Thermal layer", does: "Long sensors can't see across its edge.", r: 3000 },
  hole: { name: "Black hole", does: "Round it is fast. Inside the ring, nothing gets out.", r: 3000 },
  flare: { name: "Unstable sun", does: "When it flares, every sensor goes blind.", r: 1500 },
};
const FOUND: Record<Nature, string> = { live: "", harmless: "It has burnt out: nothing there to fear.", salvage: "There is salvage in it for whoever stays.", trap: "Someone is waiting in it!" };

/** A nebula: the share of its shields a hull keeps in it, and how fast the rest goes (share of full a second). */
export const NEBULA = { keeps: 0.5, bleed: 0.06 };
/** A storm: shields lost a second (a share of full), and how much longer an order from inside takes. */
export const STORM = { bleed: 0.1, radio: 2 };
/** Wrecks: what is left of a volley shot through them, and of a hull's speed among them. */
export const WRECK = { cover: 0.5, slow: 0.6 };
/** How far a sensor still reaches across a thermal layer's edge. */
export const THERMAL = { reach: 3600 };
/** The black hole: the dark itself, the lip nothing climbs out of (falling at `fall` times a hull's own best speed), how
 *  wide a helm swings round it, and its pull. */
export const HOLE = { core: 260, lip: 620, berth: 1050, fall: 1.5, pull: 70 };
/** A sun: seconds from one flare to the next, the warning a side that has read it gets (`cold`: one that has not), and
 *  how long every sensor is blind. */
export const FLARE = { every: 80, warn: 10, cold: 3, blind: 6 };
/** Salvage: seconds a side has to stay by it with none of the other side there, and the supply it is worth. */
export const SALVAGE = { takes: 12, supply: 10 };
/** An ambusher goes for what comes this near its post. */
export const AMBUSH = { leash: 6500 };
/** A captain's hull hurt under `in` of its shields goes to ground in what its side has read, if it is within `reach`,
 *  and comes out over `out`. */
export const SHELTER = { in: 0.2, out: 0.45, reach: 5200 };

const SIDES = ["navy", "rim"] as const;
const other = (s: Side): Side => (s === "navy" ? "rim" : "navy");
const dist = (a: Point, b: Point) => dm.hypot(b.x - a.x, b.z - a.z);
export const within = (a: Anomaly, o: Point) => dist(a, o) < a.r;
export const live = (a: Anomaly) => a.nature !== "harmless";
/** The anomaly of a kind (a real one) that a point lies in, if any. */
export const inside = (g: Ground | null | undefined, kind: AnomalyKind, o: Point) => g?.anomalies.find((a) => a.kind === kind && live(a) && within(a, o));

export function layAnomaly(p: AnomalyPlan): Anomaly {
  const nature = p.nature ?? "live";
  return {
    kind: p.kind, nature, x: p.x, z: p.z, r: p.r ?? ANOMALY[p.kind].r, from: { x: p.x, z: p.z }, drift: p.drift ?? { x: 0, z: 0 }, first: p.first ?? 55, every: p.every ?? FLARE.every,
    // Whoever laid the trap knows it is there.
    read: { navy: false, rim: nature === "trap" }, worked: { navy: 0, rim: 0 }, taken: null, ambusher: 0,
  };
}
/** The veils and the wells a set of anomalies make: the Theater's own, so its sensors and its slingshot rules hold here. */
export const veilsOf = (as: Anomaly[]): Veil[] => as.flatMap((a) => (live(a) && (a.kind === "nebula" || a.kind === "wreck") ? [{ kind: a.kind, x: a.x, z: a.z, r: a.r, depth: 1 }] : []));
export const wellsOf = (as: Anomaly[]): Well[] => as.flatMap((a) => (live(a) && a.kind === "hole" ? [{ kind: "hole" as const, name: ANOMALY.hole.name, x: a.x, z: a.z, core: HOLE.core, r: a.r, pull: HOLE.pull }] : []));

/** Put the ambushers in: a Liberation corvette with a flight aboard, waiting in the dark. Called once the fleets are. */
export function setTraps(w: World) {
  for (const a of w.ground?.anomalies ?? []) {
    if (a.nature !== "trap") continue;
    const s = addShip(w, "rim", "corvette", "Tallowmere", a.x, a.z, Math.PI, true);
    s.post = { x: a.x, z: a.z };
    a.ambusher = s.id;
    addWing(w, s, "bomber", nextCall(w, "rim"), 3, w.hunt ? ON_DECK : 4);
  }
}

// ---------------------------------------------------------------- picking them

/** Where a chart has room for one, and where its sun would hang. */
export interface Chart { spots: Point[]; sun: Point }
/** Two or three by seed: different kinds, each in its own place, and what is in it. It has its own dice, so laying the
 *  ground moves nothing else in the battle. */
export function pickAnomalies(seed: number, chart: Chart): AnomalyPlan[] {
  const r = { n: (seed ^ 0x5bd1e995) >>> 0 }, roll = () => nextRandom(r, "n");
  roll(); roll();
  const draw = <T>(from: T[]) => from.splice(Math.floor(roll() * from.length), 1)[0];
  const kinds: AnomalyKind[] = [...ANOMALIES], spots = [...chart.spots];
  return Array.from({ length: 2 + Math.floor(roll() * 2) }, () => {
    const kind = draw(kinds), at = kind === "flare" ? chart.sun : draw(spots), n = roll(), a = roll() * Math.PI * 2, first = 45 + roll() * 25;
    const nature: Nature = kind === "nebula" ? (n < 0.45 ? "live" : n < 0.6 ? "harmless" : n < 0.8 ? "salvage" : "trap")
      : kind === "wreck" ? (n < 0.3 ? "live" : n < 0.7 ? "salvage" : "trap")
      : kind === "hole" || n < 0.8 ? "live" : "harmless";
    return { kind, x: at.x, z: at.z, nature, first, ...(kind === "storm" ? { drift: { x: dm.cos(a) * 14, z: dm.sin(a) * 14 } } : {}) };
  });
}

// ---------------------------------------------------------------- what they do to sight

/** Where a sun is in its round: whether it is blinding now, and the seconds until it next does. */
export function flareClock(a: Anomaly, t: number) {
  const into = t - a.first, at = into < 0 ? -1 : into % a.every;
  return { blind: at >= 0 && at < FLARE.blind, left: into < 0 ? -into : a.every - at };
}
const suns = (g: Ground | null | undefined) => (g?.anomalies ?? []).filter((a) => a.kind === "flare" && live(a));
/** Whether a flare has every sensor blind now. */
export const blinded = (w: World) => suns(w.ground).some((a) => flareClock(a, w.t).blind);
/** The flare `side` has been warned of: seconds until it, or null. A side that has not read the sun hears late. */
export function flareWarning(w: World, side: Side): number | null {
  for (const a of suns(w.ground)) { const c = flareClock(a, w.t); if (!c.blind && c.left <= (a.read[side] ? FLARE.warn : FLARE.cold)) return c.left; }
  return null;
}

export interface Lookout extends Point { /** How far it sees in the open. */ r: number; tier: number; /** How far it sees into a veil it can see into. */ deep: number }
/** Whether an anomaly keeps a hull from every one of `eyes`. */
export function veiled(w: World, eyes: Lookout[], o: Point) {
  const g = w.ground, near = POINT_BLANK * w.scale.spread;
  if (!g?.anomalies.length || !eyes.length) return false;
  const depth = veilDepth(g, o.x, o.z), layers = g.anomalies.filter((a) => a.kind === "thermal" && live(a));
  const across = (e: Point) => layers.some((a) => within(a, e) !== within(a, o));
  if (!depth && !eyes.some(across)) return false;
  return !eyes.some((e) => { const d = dist(e, o); return d < near || (d < e.r && (!depth || (e.tier >= depth && d < e.deep)) && (d < THERMAL.reach || e.tier >= 2 || !across(e))); });
}

/** What of `side`'s enemy a flare hides: every hull but one at point blank, and every wing not right on top of an eye. */
export function flareHides(w: World, side: Side, eyes: Lookout[]) {
  const far = (o: Point, r: number) => !eyes.some((e) => dist(e, o) < r);
  return [
    ...w.ships.filter((s) => !s.dead && s.side !== side && far(s, POINT_BLANK * w.scale.spread)).map((s) => s.id),
    ...w.wings.filter((v) => v.state === "out" && v.side !== side && far(v, POINT_BLANK * w.scale.craft)).map((v) => v.id),
  ];
}

// ---------------------------------------------------------------- what they do to hulls and helms

/** What is left of a volley from `from` at `to`: half, through a field of wrecks. */
export function coverAt(g: Ground | null, from: Point, to: Point) {
  const dx = to.x - from.x, dz = to.z - from.z, l2 = Math.max(1, dx * dx + dz * dz);
  return g?.anomalies.some((a) => {
    if (a.kind !== "wreck" || !live(a)) return false;
    const k = Math.max(0, Math.min(1, ((a.x - from.x) * dx + (a.z - from.z) * dz) / l2));
    return dm.hypot(from.x + dx * k - a.x, from.z + dz * k - a.z) < a.r * 0.85;
  }) ? WRECK.cover : 1;
}

/** Where a helm points to swing round what it knows to keep out of: a black hole always (no chart is needed to feel it),
 *  a storm once its side has read it. Null to go straight. `goal` in the thing itself is flown to, unless `keep`: a
 *  captain, or a hull closing on a target, stops at the hole's berth. */
export function skirt(g: Ground, side: Side, from: Point, goal: Point, keep: boolean): Point | null {
  let best: { d: number; at: Point } | null = null;
  for (const a of g.anomalies) {
    if (!live(a) || (a.kind !== "hole" && !(a.kind === "storm" && a.read[side]))) continue;
    const berth = a.kind === "hole" ? HOLE.berth : a.r + 250, d = Math.max(1, dist(a, from));
    let to = goal;
    if (dist(a, goal) < berth) {
      if (a.kind !== "hole" || !keep) continue;
      const k = (berth * 1.05) / d;
      to = { x: a.x + (from.x - a.x) * k, z: a.z + (from.z - a.z) * k };
      if (d < berth * 1.4) { if (!best || d < best.d) best = { d, at: to }; continue; }
    }
    const dx = to.x - from.x, dz = to.z - from.z, l2 = Math.max(1, dx * dx + dz * dz), k = ((a.x - from.x) * dx + (a.z - from.z) * dz) / l2;
    // Already in a storm: straight out the way it was going.
    if (k <= 0 || k >= 1 || (a.kind === "storm" && d < a.r) || dm.hypot(from.x + dx * k - a.x, from.z + dz * k - a.z) >= berth) { if (to !== goal && (!best || d < best.d)) best = { d, at: to }; continue; }
    // Round the side its goal lies on: the point on the berth where a line from here just touches it, or a step further round.
    const out = dm.atan2(from.z - a.z, from.x - a.x), turn = (from.x - a.x) * (to.z - a.z) - (from.z - a.z) * (to.x - a.x) >= 0 ? 1 : -1;
    const lean = d > berth * 1.02 ? dm.atan2(Math.sqrt(d * d - berth * berth), berth) : 0.5, at = out + turn * Math.max(0.5, lean), r = berth * 1.12;
    if (!best || d < best.d) best = { d, at: { x: a.x + dm.cos(at) * r, z: a.z + dm.sin(at) * r } };
  }
  return best?.at ?? null;
}

/** Where a hurt captain goes to ground: the nearest nebula or wreck its side has read, while it needs one. */
export function shelter(w: World, s: Ship): Point | null {
  const g = w.ground, share = s.shield / s.shieldMax;
  if (!g || share > SHELTER.out || (share > SHELTER.in && !inside(g, "nebula", s) && !inside(g, "wreck", s))) return null;
  let best: Anomaly | null = null;
  for (const a of g.anomalies) if ((a.kind === "nebula" || a.kind === "wreck") && live(a) && a.read[s.side] && dist(a, s) < SHELTER.reach && (!best || dist(a, s) < dist(best, s))) best = a;
  return best && { x: best.x, z: best.z };
}

// ---------------------------------------------------------------- the tick

/** Each side reads what its scouts and sensor ships reach, what its hulls fly into, and a sun once it has flared. */
function readAnomalies(w: World, g: Ground) {
  const k = w.scale.craft;
  for (const a of g.anomalies) for (const side of SIDES) {
    if (a.read[side]) continue;
    const swept = w.wings.some((v) => v.side === side && v.role === "scout" && v.state === "out" && alive(v).length > 0 && dist(v, a) < Math.max(a.r, CRAFT_SENSOR.scout.range * k))
      || w.ships.some((s) => !s.dead && s.side === side && dist(s, a) < (s.kind === "sensor" ? Math.max(a.r, SENSOR.sensor.range * k) : a.r))
      || (a.kind === "flare" && live(a) && w.t > a.first + FLARE.blind);
    if (!swept) continue;
    a.read[side] = true;
    if (side === "navy") say(w, "navy", "Sensors", `${ANOMALY[a.kind].name}. ${live(a) ? ANOMALY[a.kind].does : ""}${live(a) && FOUND[a.nature] ? " " : ""}${FOUND[a.nature]}`);
  }
}

/** Salvage goes to the side that stays by it, with none of the other side there. */
function salvage(w: World, a: Anomaly) {
  if (a.nature !== "salvage" || a.taken) return;
  const here = (side: Side) => w.ships.some((s) => !s.dead && s.side === side && within(a, s)) || w.wings.some((v) => v.side === side && v.role === "scout" && v.state === "out" && alive(v).length > 0 && within(a, v));
  for (const side of SIDES) {
    if (!a.read[side] || !here(side) || here(other(side))) continue;
    a.worked[side] += DT;
    if (a.worked[side] < SALVAGE.takes) continue;
    a.taken = side;
    addSupply(w, side, SALVAGE.supply);
    if (side === "navy" || a.read.navy) say(w, "navy", side === "navy" ? "Deck" : "Tactical", side === "navy" ? `Salvage aboard: ${SALVAGE.supply} supply.` : "They have stripped that salvage before us.");
    return;
  }
}

/** The black hole takes whatever crosses into the dark, and pulls down any hull past its lip. */
function swallow(w: World, a: Anomaly) {
  for (const s of w.ships) {
    if (s.dead || s.kind === "station") continue;
    const d = dist(a, s);
    if (d < HOLE.lip) { const k = Math.min(1, (hullSpeed(w, s) * HOLE.fall * DT) / Math.max(1, d)); s.x += (a.x - s.x) * k; s.z += (a.z - s.z) * k; }
    else if (d < HOLE.berth && s.side === "navy" && !a.warned && s.v > 2 && (a.x - s.x) * dm.cos(s.a) + (a.z - s.z) * dm.sin(s.a) > d * 0.8) { a.warned = true; say(w, "navy", "Helm", `The ${s.name} is close to the ring. Past it, we don't come back.`); }
    if (dist(a, s) < HOLE.core) { say(w, "navy", "Tactical", `The ${s.name} went past the ring. The dark has her.`); sink(w, s); }
  }
  for (const v of w.wings) if (v.state === "out" || v.state === "returning") for (const c of alive(v)) if (dist(a, c) < HOLE.core) hitCraft(w, v, c, 999);
  for (const t of w.torps) if (dist(a, t) < HOLE.core) t.dead = true;
}

/** The anomalies' tick, before the captains think. */
export function stepAnomalies(w: World, g: Ground) {
  if (!g.anomalies.length) return;
  if (Math.abs(w.t - DT) < 1e-6) say(w, "navy", "Sensors", `${g.anomalies.length === 1 ? "One unknown contact" : `${["", "", "Two", "Three"][g.anomalies.length] ?? g.anomalies.length} unknown contacts`} on the table. A Scob can read ${g.anomalies.length === 1 ? "it" : "them"}.`);
  if (Math.round(w.t * 10) % 5 === 0) readAnomalies(w, g);
  for (const a of g.anomalies) {
    a.x = a.from.x + a.drift.x * w.t; a.z = a.from.z + a.drift.z * w.t;
    salvage(w, a);
    if (!live(a)) continue;
    if (a.kind === "hole") swallow(w, a);
    if (a.kind === "flare") {
      const c = flareClock(a, w.t), at = (left: number) => Math.abs(c.left - left) < DT / 2;
      if (!c.blind && at(a.read.navy ? FLARE.warn : FLARE.cold)) say(w, "navy", "Sensors", `That sun is about to flare. Blind in ${a.read.navy ? FLARE.warn : FLARE.cold}.`);
    }
    if (a.kind !== "nebula" && a.kind !== "storm") continue;
    for (const s of w.ships) {
      if (s.dead || !within(a, s)) continue;
      const floor = a.kind === "nebula" ? s.shieldMax * NEBULA.keeps : 0;
      if (s.shield > floor) s.shield = Math.max(floor, s.shield - s.shieldMax * (a.kind === "nebula" ? NEBULA.bleed : STORM.bleed) * DT);
    }
  }
}
