// The ground a battle is fought over: what makes open space something to fight through.
//   - Lane exits: one behind each side's line. A ship that jumps, jumps from its own side's exit.
//   - Mine belts: a strip of mines with one or two safe paths. Any hull that crosses it elsewhere strikes mines and is
//     slowed. The side that laid it knows its paths; the other learns one by sweeping it with a scout or a sensor ship,
//     or by seeing an enemy hull use it. Craft fly over: only hulls set mines off.
//   - Blind spots: a planet or moon blocks sensors. A hull no enemy eye has a clear line to is hidden until it fires.
//   - Anomalies: nebulas, storms, wrecks, thermal layers, black holes and flaring suns (anomalies.ts).
//
// Plain data on `World.ground`, laid by the battle's setup (`layGround`); null where a battle has none.
import * as dm from "@rustybuns/util/dmath";
import { clamp } from "@rustybuns/util";
import type { Side } from "../names.ts";
import { blinded, flareHides, layAnomaly, stepAnomalies, veiled, veilsOf, wellsOf, type Anomaly, type AnomalyPlan, type Lookout } from "./anomalies.ts";
import { CRAFT_SENSOR, POINT_BLANK, SENSOR } from "./sensors.ts";
import { DT, HULL, alive, fx, hitShip, say, type Ship, type Veil, type Well, type World } from "./world.ts";

interface Point { x: number; z: number }
/** A gap in a belt: its middle, `at` of the way from the belt's `a` to its `b`, and half its width. */
export interface Path { at: number; half: number; known: Record<Side, boolean> }
/** A strip of mines from `a` to `b`, `half` deep each way. */
export interface Belt { side: Side; a: Point; b: Point; half: number; paths: Path[] }
/** A planet or moon that blocks sensors (and hulls: they go round it). */
export interface Body { name: string; x: number; z: number; r: number }

/** What a battle's setup says about its ground. The planet it is fought over blocks sensors too, unlisted. */
export interface GroundPlan {
  /** Null where a ship jumps from wherever it is (the Chase). */
  exits: Record<Side, Point> | null;
  belts: { side: Side; a: Point; b: Point; half?: number; paths: { at: number; half?: number }[] }[];
  bodies: Body[];
  anomalies?: AnomalyPlan[];
}
export interface Ground {
  exits: Record<Side, Point> | null;
  belts: Belt[];
  bodies: Body[];
  anomalies: Anomaly[];
  /** What the anomalies hide things in, and what things fall along: the Theater's own two (world.ts). */
  veils: Veil[]; wells: Well[];
  /** The enemy hulls each side can't see now (twice a second), and in a flare its wings too. */
  hidden: Record<Side, Set<number>>;
}

/** A mine every `gap` of way made, each `share` of the hull's own strength and `bypass` of it past the shields; a hull
 *  in a belt makes `slow` of its speed. A helm that knows a way round takes it when it costs less than `worth` extra. */
export const BELT = { half: 600, path: 900, gap: 200, share: 0.07, bypass: 0.8, slow: 0.45, worth: 9000, mouth: 1500 };
/** How near its lane exit a ship must be to jump. */
export const EXIT = { r: 900 };
/** How far behind a body its shadow counts, in the body's own radii. */
export const SHADOW = 5;

const other = (s: Side): Side => (s === "navy" ? "rim" : "navy");
const dist = (a: Point, b: Point) => dm.hypot(b.x - a.x, b.z - a.z);
const SIDES = ["navy", "rim"] as const;

export function layGround(plan: GroundPlan): Ground {
  const anomalies = (plan.anomalies ?? []).map(layAnomaly);
  return {
    exits: plan.exits, bodies: plan.bodies, anomalies, veils: veilsOf(anomalies), wells: wellsOf(anomalies), hidden: { navy: new Set(), rim: new Set() },
    belts: plan.belts.map((b) => ({ side: b.side, a: b.a, b: b.b, half: b.half ?? BELT.half, paths: b.paths.map((p) => ({ at: p.at, half: p.half ?? BELT.path, known: { navy: b.side === "navy", rim: b.side === "rim" } })) })),
  };
}

// ---------------------------------------------------------------- the belts

/** A belt's own frame: `p` along it from `a`, `q` across it. */
export function frame(b: Belt) {
  const len = Math.max(1, dist(b.a, b.b)), ux = (b.b.x - b.a.x) / len, uz = (b.b.z - b.a.z) / len;
  return {
    len,
    to: (o: Point) => ({ p: (o.x - b.a.x) * ux + (o.z - b.a.z) * uz, q: (o.z - b.a.z) * ux - (o.x - b.a.x) * uz }),
    from: (p: number, q: number) => ({ x: b.a.x + ux * p - uz * q, z: b.a.z + uz * p + ux * q }),
  };
}

/** Where a point lies in a belt: outside it, among its mines, or in one of its paths. */
export function inBelt(b: Belt, o: Point): "out" | "mines" | Path {
  const f = frame(b), { p, q } = f.to(o);
  if (Math.abs(q) > b.half || p < 0 || p > f.len) return "out";
  return b.paths.find((g) => Math.abs(p - g.at * f.len) < g.half) ?? "mines";
}
export const mined = (g: Ground, o: Point) => g.belts.some((b) => inBelt(b, o) === "mines");

/** A firing position moved out of the mines: to the belt's edge on the side the ship is on. */
export function offMines(g: Ground, from: Point, to: Point): Point {
  const b = g.belts.find((b) => inBelt(b, to) === "mines");
  if (!b) return to;
  const f = frame(b);
  return f.from(f.to(to).p, (f.to(from).q < 0 ? -1 : 1) * (b.half + 300));
}

/** Where the helm points on its way to `to`: the mouth of the best way through or round the first belt in the way that
 *  its side knows, or null to steer straight there (nothing in the way, or every known way is too long). */
export function wayRound(g: Ground, side: Side, from: Point, to: Point): Point | null {
  let first: { near: number; at: Point | null } | null = null;
  for (const b of g.belts) {
    const f = frame(b), s = f.to(from), t = f.to(to);
    // In the way: the goal lies across the belt, or in a gap or off an end of it. A ship already among the mines, or
    // sent into them, goes straight.
    if (inBelt(b, to) === "mines") continue;
    const across = Math.abs(t.q) > b.half ? Math.sign(t.q) : t.q > s.q ? 1 : -1;
    if (s.q * across > b.half) continue;
    const inside = Math.abs(s.q) <= b.half && s.p >= 0 && s.p <= f.len;
    const on = (q: number) => s.p + (t.p - s.p) * clamp((q - s.q) / (t.q - s.q), 0, 1);
    const p0 = on(-across * b.half), p1 = on(across * b.half), lo = Math.min(p0, p1), hi = Math.max(p0, p1);
    if (hi < 0 || lo > f.len) continue;
    // Every way this side knows: its known paths, and round either end.
    const ways = [...b.paths.filter((w) => w.known[side]).map((w) => ({ p: w.at * f.len, half: w.half })), { p: -BELT.path, half: BELT.path }, { p: f.len + BELT.path, half: BELT.path }];
    const near = Math.max(0, -s.q * across - b.half);
    let at: Point | null = null;
    if (!ways.some((w) => lo > w.p - w.half && hi < w.p + w.half)) {
      let best = dist(from, to) + BELT.worth;
      for (const w of ways) {
        const lined = Math.abs(s.p - w.p) < w.half * 0.5;
        if (inside && Math.abs(s.p - w.p) > w.half) continue;
        const go = f.from(w.p, -across * (b.half + BELT.mouth)), out = f.from(w.p, across * (b.half + BELT.mouth));
        const cost = lined || inside ? dist(from, out) + dist(out, to) : dist(from, go) + dist(go, out) + dist(out, to);
        if (cost < best) { best = cost; at = lined || inside ? out : go; }
      }
    }
    if (!first || near < first.near) first = { near, at };
  }
  return first?.at ?? null;
}

// ---------------------------------------------------------------- blind spots

/** What blocks sensors here: the ground's bodies and the planet the battle is over. */
export const blockers = (w: World): Body[] => (w.ground ? [...w.ground.bodies, w.planet] : []);

/** Every eye `side` has: a hull sees to the horizon of whatever is in its way, a wing only as far as craft do here. */
export function lookouts(w: World, side: Side): Lookout[] {
  const k = w.scale.craft;
  const out = w.ships.filter((s) => !s.dead && s.side === side).map((s) => ({ x: s.x, z: s.z, r: Infinity, tier: SENSOR[s.kind].tier, deep: SENSOR[s.kind].range * k }));
  for (const g of w.wings) if (g.side === side && g.state === "out" && alive(g).length) out.push({ x: g.x, z: g.z, r: CRAFT_SENSOR[g.role].range * k, tier: CRAFT_SENSOR[g.role].tier, deep: CRAFT_SENSOR[g.role].range * k });
  return out;
}

/** Whether a body stands on the line from `e` to `o`. */
function behind(b: Body, e: Point, o: Point) {
  const dx = o.x - e.x, dz = o.z - e.z, k = ((b.x - e.x) * dx + (b.z - e.z) * dz) / Math.max(1, dx * dx + dz * dz);
  return k > 0 && k < 1 && dm.hypot(e.x + dx * k - b.x, e.z + dz * k - b.z) < b.r;
}

/** Whether a point is in body `b`'s shadow from every one of `eyes` (with none left to look, nothing is hidden). */
export const shadowed = (b: Body, eyes: ReturnType<typeof lookouts>, o: Point) =>
  dist(b, o) < b.r * (1 + SHADOW) && eyes.length > 0 && eyes.every((e) => { const d = dist(e, o); return d > POINT_BLANK && (d > e.r || behind(b, e, o)); });

/** Refresh which hulls each side can't see. Firing gives one away (`loudUntil`). */
export function lookAround(w: World) {
  const g = w.ground;
  if (!g) return;
  const bodies = blockers(w), blind = blinded(w);
  for (const side of SIDES) {
    const eyes = lookouts(w, side);
    if (blind) { g.hidden[side] = new Set(flareHides(w, side, eyes)); continue; }
    g.hidden[side] = new Set(w.ships.filter((s) => !s.dead && s.side !== side && w.t >= s.loudUntil && (bodies.some((b) => shadowed(b, eyes, s)) || veiled(w, eyes, s))).map((s) => s.id));
  }
}

// ---------------------------------------------------------------- the tick

/** A hull among the mines: it strikes one every `BELT.gap` it makes. */
function strike(w: World, s: Ship, b: Belt) {
  s.mined = (s.mined ?? BELT.gap / 2) + s.v * BELT.slow * DT;
  if (s.mined < BELT.gap) return;
  s.mined -= BELT.gap;
  const x = s.x + dm.cos(s.a) * HULL[s.kind].r, z = s.z + dm.sin(s.a) * HULL[s.kind].r;
  if (!s.struck) say(w, "navy", s.side === "navy" ? "Damage control" : "Tactical", `The ${s.name} is among the mines!`);
  s.struck = true;
  hitShip(w, s, s.hullMax * BELT.share, x, z, BELT.bypass, other(s.side), "mines");
  fx(w, "torphit", b.side, x, z);
}

/** Which paths each side has found out: swept by a scout wing or a sensor ship, or seen in use. */
function learnPaths(w: World, g: Ground) {
  for (const b of g.belts) {
    const foe = other(b.side), f = frame(b);
    for (const p of b.paths) {
      if (p.known[foe]) continue;
      const mid = f.from(p.at * f.len, 0), k = w.scale.craft;
      const swept = w.wings.some((v) => v.side === foe && v.role === "scout" && v.state === "out" && alive(v).length > 0 && dist(v, mid) < CRAFT_SENSOR.scout.range * k)
        || w.ships.some((s) => !s.dead && s.side === foe && s.kind === "sensor" && dist(s, mid) < SENSOR.sensor.range * k);
      const used = !swept && w.ships.some((s) => !s.dead && s.side === b.side && !g.hidden[foe].has(s.id) && inBelt(b, s) === p);
      if (!swept && !used) continue;
      p.known[foe] = true;
      if (foe === "navy") say(w, "navy", "Sensors", swept ? "Swept: a safe path through their mines. It's on the table." : "They're coming through their own mines. That's a safe path: it's on the table.");
    }
  }
}

/** The ground's tick, before the captains think. */
export function groundBrain(w: World) {
  const g = w.ground;
  if (!g) return;
  stepAnomalies(w, g);
  if (Math.round(w.t * 10) % 5 === 0) { lookAround(w); learnPaths(w, g); }
  for (const s of w.ships) {
    if (s.dead || s.kind === "station" || s.v < 1) continue;
    const b = g.belts.find((b) => inBelt(b, s) === "mines");
    if (b) strike(w, s, b);
  }
}
