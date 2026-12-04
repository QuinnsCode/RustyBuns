// Saved play cards ("The Table"): a play you drew, kept. An arm is a route and the role that flies it, its points
// stored from the target's bow, so a card works on any ship from any side. Calling one sends a codeword (card id,
// target id, tick: all a lockstep game has to carry, given both ends hold the hand) that the wings hear in `CARD_LAG`
// s, half a sketch's radio time. The arms wait for each other and strike together, as drawn routes do. No DOM here.
import * as dm from "@rustybuns/util/dmath";
import { Bad, arr, maybe, num, obj, oneOf, or, str, type Of } from "@rustybuns/util/guard";
import type { Role } from "../names.ts";
import { brains } from "./ai.ts";
import { landsAt, runRoute, send, wingsOf, zones } from "./plays.ts";
import { Defense } from "./shape.ts";
import { DT, LAYERS, addShip, addWing, alive, emptyWorld, flagship, layerOf, nextCall, say, setLayer, ship, step, type LayerName, type Push, type Ship, type Wing, type World } from "./world.ts";

declare module "./world.ts" {
  interface World {
    /** The cards brought into this battle: what a card order's id names. */
    hand?: Card[];
  }
}

/** A called card is a codeword, not a sketch: it lands this long after you give it (Command Voice: at once). */
export const CARD_LAG = 0.5;
export const HAND_SIZE = 4;
export const HAND_KEYS = ["7", "8", "9", "0"];
export const ARM_ROLES = ["bomber", "escort", "interceptor"] as const;
export type ArmRole = (typeof ARM_ROLES)[number];
export const MAX_ARMS = 6;
export const MAX_CARDS = 40;
const MAX_POINTS = 64;

// ---------------------------------------------------------------- the shapes

const Local = obj({ f: num(-20_000, 20_000), s: num(-20_000, 20_000) });
/** An arm flies its route in one layer (a card kept before there were layers flies level). */
const Arm = obj({ role: oneOf(ARM_ROLES), pts: arr(Local, MAX_POINTS, { min: 1 }), layer: or(oneOf(LAYERS), "level") });
/** A card can carry a defense (its shape, line and triggers): the wings it leaves behind hold it. A bad one is left off. */
export const Card = obj({ id: str(24), name: str(24), arms: arr(Arm, MAX_ARMS, { min: 1 }), defense: maybe(Defense) });
/** A point from the target: `f` toward its bow, `s` toward its starboard. */
export type Local = Of<typeof Local>;
export type Arm = Of<typeof Arm>;
export type Card = Of<typeof Card>;

/** Every card you have kept, the ids of the ones in your hand (keys 7 8 9 0, in order), and the defense last set at
 *  the Table (what Zone puts out). */
export interface Book { cards: Card[]; hand: string[]; defense?: Defense | undefined }

const Stored = obj({ cards: arr(Card, MAX_CARDS, { drop: true }), hand: arr(str(24), HAND_SIZE, { drop: true }), defense: maybe(Defense) });

/** The book as stored text. Anything unreadable is an empty book; a bad card is left out and the rest kept. */
export function readBook(text: string | null): Book {
  let raw: unknown;
  try { raw = JSON.parse(text ?? "null"); } catch { return { cards: [], hand: [] }; }
  try {
    const b = Stored(raw);
    return { cards: b.cards, hand: b.hand.filter((id, i) => b.hand.indexOf(id) === i && b.cards.some((c) => c.id === id)), defense: b.defense };
  } catch (e) {
    if (!(e instanceof Bad)) throw e;
    return { cards: [], hand: [] };
  }
}

export const handCards = (b: Book) => b.hand.map((id) => b.cards.find((c) => c.id === id)).filter((c): c is Card => !!c);

/** Keep a card (the same id replaces it). A new one goes into the hand while there is room. */
export function keep(b: Book, card: Card): Book {
  const c = Card(card), had = b.cards.some((o) => o.id === c.id);
  const cards = had ? b.cards.map((o) => (o.id === c.id ? c : o)) : [...b.cards, c].slice(-MAX_CARDS);
  const hand = !had && b.hand.length < HAND_SIZE ? [...b.hand, c.id] : b.hand;
  return { ...b, cards, hand: hand.filter((id) => cards.some((o) => o.id === id)) };
}

/** A name and an id no card in the book has yet. */
export function fresh(b: Book): { id: string; name: string } {
  let n = 1;
  while (b.cards.some((c) => c.id === `c${n}` || c.name === `Play ${n}`)) n++;
  return { id: `c${n}`, name: `Play ${n}` };
}

// ---------------------------------------------------------------- round the target

type Point = { x: number; z: number };
type Facing = { x: number; z: number; a: number };

export function toLocal(t: Facing, p: Point): Local {
  const dx = p.x - t.x, dz = p.z - t.z, c = dm.cos(t.a), s = dm.sin(t.a);
  return { f: dx * c + dz * s, s: dz * c - dx * s };
}

export function toWorld(t: Facing, l: Local): Point {
  const c = dm.cos(t.a), s = dm.sin(t.a);
  return { x: t.x + l.f * c - l.s * s, z: t.z + l.f * s + l.s * c };
}

/** A stroke as route points: its start, then one every 220 units. */
export function thinRoute(stroke: Point[]): Point[] {
  const pts = stroke.slice(0, 1);
  let run = 0;
  for (let i = 1; i < stroke.length; i++) {
    run += dm.hypot(stroke[i].x - stroke[i - 1].x, stroke[i].z - stroke[i - 1].z);
    if (run >= 220) { pts.push(stroke[i]); run = 0; }
  }
  return pts;
}

/** Drop the points on top of the target (the attack goes there anyway), keeping at least the first. */
export function trimToTarget(pts: Point[], t: Point): Point[] {
  const out = pts.slice();
  while (out.length > 1 && dm.hypot(out[out.length - 1].x - t.x, out[out.length - 1].z - t.z) < 260) out.pop();
  return out;
}

/** A route on a ship as arms of a card: one for each role that flew it, all in `layer`. */
export function armsFrom(t: Facing, route: Point[], roles: Role[], layer: LayerName = "level"): Arm[] {
  const step = Math.max(1, Math.ceil(route.length / MAX_POINTS));
  const pts = route.filter((_, i) => i % step === 0 || i === route.length - 1).slice(-MAX_POINTS).map((p) => toLocal(t, p));
  return pts.length ? ARM_ROLES.filter((r) => roles.includes(r)).map((role) => ({ role, pts, layer })) : [];
}

/** A card's arms as world routes on `t`. */
export const routesOn = (card: Card, t: Facing) => card.arms.map((a) => ({ role: a.role, layer: a.layer, pts: a.pts.map((p) => toWorld(t, p)) }));

// ---------------------------------------------------------------- calling it

/** Call a card in your hand on a ship. Answers why not, or "". */
export function callCard(w: World, id: string, target: number, push?: Push): string {
  const card = w.hand?.find((c) => c.id === id), t = ship(w, target);
  if (!card) return "That card isn't in your hand.";
  if (!t || t.side !== "rim") return `${card.name}: mark a Lumidian ship first.`;
  send(w, { at: landsAt(w, CARD_LAG), k: "card", card: id, target, push });
  w.comms.push({ t: w.t, side: "navy", who: "You", say: `${card.name} on the ${t.name}.` });
  return "";
}

/** Already doing something it was told to: flying a route, waiting its turn, or heading home. */
const busy = (g: Wing) => g.state === "returning" || !!g.later || g.route.length > 0 || (!g.staged && !!g.waypoint);

/** Your wings for each arm: the flagship's (in the Armada, any of ours), by role. Each arm takes the nearest free
 *  wing of its role (a busy one only if none is free), and the free ones left over join the nearest such arm. */
export function assign(w: World, card: Card, t: Ship) {
  const able = (g: Wing) => g.side === "navy" && (alive(g).length > 0 || !g.craft.length);
  const own = wingsOf(w, w.flagship).filter(able), pool = own.length ? own : w.wings.filter(able);
  const arms = routesOn(card, t).map((a) => ({ ...a, wings: [] as Wing[] }));
  const far = (g: Wing, p: Point) => dm.hypot(g.x - p.x, g.z - p.z);
  const taken = new Set<number>();
  for (const a of arms) {
    const g = pool.filter((g) => g.role === a.role && !taken.has(g.id)).sort((p, q) => Number(busy(p)) - Number(busy(q)) || far(p, a.pts[0]) - far(q, a.pts[0]) || p.id - q.id)[0];
    if (g) { a.wings.push(g); taken.add(g.id); }
  }
  for (const g of pool) {
    if (taken.has(g.id) || busy(g)) continue;
    const a = arms.filter((a) => a.role === g.role).sort((p, q) => far(g, p.pts[0]) - far(g, q.pts[0]))[0];
    if (a) a.wings.push(g);
  }
  return arms;
}

/** The codeword arrives: the wings take their arms. */
export function flyCard(w: World, id: string, target: number, push?: Push) {
  const card = w.hand?.find((c) => c.id === id), t = ship(w, target);
  if (!card) return;
  if (!t) return say(w, "navy", "Tactical", `${card.name}: the target is gone.`);
  const arms = assign(w, card, t).filter((a) => a.wings.length);
  if (!arms.length) return say(w, "navy", "Tactical", `${card.name}: no wings to fly it.`);
  const group = ++w.groupN;
  for (const a of arms) { runRoute(w, a.wings, a.pts, { k: "attack", target, targetIs: "ship" }, group, push); for (const g of a.wings) setLayer(g, layerOf(a.layer)); }
  // Its defense: the fighters it leaves behind take the shape.
  const home = flagship(w);
  if (card.defense && home) {
    w.defense = { ...w.defense, navy: card.defense };
    const flying = new Set(arms.flatMap((a) => a.wings));
    const rest = wingsOf(w, home.id).filter((g) => (g.role === "escort" || g.role === "interceptor") && !flying.has(g) && g.state === "out");
    if (rest.length) zones(w, rest, home);
  }
  say(w, "navy", arms[0].wings[0].name, `${card.name}. Going.`);
}

// ---------------------------------------------------------------- the test run

export const DRILL_SEEDS = [1, 2, 3, 4, 5];

/** The practice battle a card is tried in: your six wings against a carrier with a screen up and bombers coming at
 *  you. It faces a different way each seed. */
export function drillWorld(card: Card, seed: number): World {
  const w = emptyWorld(seed);
  w.rimTemper = "cagey"; w.limit = 180;
  w.planet = { name: "Thessaly", x: 3200, z: 0, r: 420, base: 9000, baseMax: 9000 };
  w.lane = { x: 2400, z: 1600 };
  w.goal = { onTime: "loss", why: "The carrier jumps out." };
  const fl = addShip(w, "navy", "destroyer", "Relentless", -1300, 0, 0, false);
  w.flagship = fl.id;
  (["bomber", "bomber", "escort", "escort", "interceptor", "interceptor"] as const).forEach((r, i) => addWing(w, fl, r, nextCall(w, "navy"), 5, 1 + i * 0.5));
  const c = addShip(w, "rim", "carrier", "Open Hand", 900, 0, Math.PI + ((seed % 5) - 2) * 0.5, false);
  addWing(w, c, "interceptor", nextCall(w, "rim"), 5, 2);
  addWing(w, c, "escort", nextCall(w, "rim"), 4, 3);
  const raid = addWing(w, c, "bomber", nextCall(w, "rim"), 4, 8);
  raid.order = { k: "attack", target: fl.id, targetIs: "ship" };
  w.hand = [card];
  return w;
}

/** Fly a card in the drill, calling it again each time its bombers (or, with none on it, its wings) are free. */
export function drill(card: Card, seed: number): { win: boolean; t: number; hull: number } {
  const w = drillWorld(card, seed), target = w.ships.find((s) => s.side === "rim")!.id;
  const roles = new Set<Role>(card.arms.map((a) => a.role));
  const lead: Role[] = roles.has("bomber") ? ["bomber"] : [...roles];
  while (!w.outcome) {
    if (w.t > 4 && Math.round(w.t / DT) % 50 === 0 && !w.pending.length && wingsOf(w, w.flagship).filter((g) => lead.includes(g.role)).every((g) => !busy(g) && (g.state !== "out" || g.order.k !== "attack"))) callCard(w, card.id, target);
    step(w, brains);
  }
  const fl = flagship(w);
  return { win: w.outcome === "win", t: w.t, hull: fl ? fl.hull / fl.hullMax : 0 };
}
