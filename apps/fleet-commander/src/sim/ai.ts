// The minds on the other side of the table, and the ones under you. A captain runs one ship and its wings with a
// doctrine (press, steady, shield) by calling plays from the same playbook you use. The Liberation admiral sets its captains'
// doctrines from its temper and what you are doing: rake its world and a zealot throws hulls in the way, a
// pragmatist turns every gun on your flagship. Foresight shows you its next call before it makes it.
import * as dm from "@rustybuns/util/dmath";
import { CRAFT, HOLD, YARD, alive, atExit, builds, callTender, phase, coverage, queueWing, flagship, gunRange, hullSpeed, launchWings, nearestShip, onDeck, say, sees, setLayer, ship, type Doctrine, type Layer, type Push, type Ship, type Wing, type World } from "./world.ts";
import { AMBUSH, STORM, inside, shelter } from "./anomalies.ts";
import { EXIT, groundBrain } from "./ground.ts";
import { courier, holding, runPlay, wingsOf, zones, type PlayId } from "./plays.ts";
import { captainDefense } from "./shape.ts";
import type { Role } from "../names.ts";

declare module "./world.ts" {
  interface World {
    /** A cagey Lumidian captain probes and falls back here (`TEMPER_PUSH`): the quick battle's, not the Chase's (#6892). */
    cageyProbes?: boolean;
  }
}

const THINK = 3;
/** How far from its hiding place an ambusher will chase what it sees. */
const LEASH = 3200;
const plays = new WeakMap<World, Map<number, PlayId>>();
const lastPlays = (w: World) => plays.get(w) ?? plays.set(w, new Map()).get(w)!;
/** Battles where the plain commander's counter has gone: their wave reached our line, and from then on it strikes. */
const countered = new WeakSet<World>();

/** Each Lumidian temper flies its strikes in its own layer, a zealot high and loud, a cagey captain low under your
 *  belly; its bands hold the layers it watches, one a band in turn. */
export const TEMPER_LAYERS: Record<World["rimTemper"], { strike: Layer; bands: Layer[] }> = {
  zealot: { strike: 1, bands: [1, 0] },
  pragmatist: { strike: 0, bands: [0] },
  cagey: { strike: -1, bands: [0, -1] },
};

/** How hard each temper goes at you (`PUSH` in world.ts): a zealot all in, a pragmatist steady. A wave that breaks off
 *  pays for it: under fire with its back turned on the way home (`EXPOSE.back`), then on deck for the turnaround
 *  (`REGROUP`) while your strike flies in. A cagey captain probes and falls back, but only where its battle lets it
 *  (`World.cageyProbes`: the quick battle). Everywhere else it keeps each play's own step and never breaks off: in the
 *  Chase the probing hunters give up on your strikes, so a slow start catches her as often as sharp micro does (#6892). */
export const TEMPER_PUSH: Record<World["rimTemper"], Push> = { zealot: "allin", pragmatist: "steady", cagey: "probe" };
const temperPush = (w: World): Push | undefined => (w.rimTemper === "cagey" && !w.cageyProbes ? undefined : TEMPER_PUSH[w.rimTemper]);
/** Your captains in the Armada, by the doctrine you give them. */
const DOCTRINE_PUSH: Record<Doctrine, Push> = { press: "allin", steady: "steady", shield: "probe" };
/** When a captain sends its deck out in the hunt (#6824): once the ship it goes for is within this (small-map units,
 *  times the map's spread). A zealot launches far and early, a pragmatist at middle range, and a cagey captain lets
 *  you come close, so its wave has little open space to cross. Yours in the Armada launch by doctrine the same way. */
export const TEMPER_LAUNCH: Record<World["rimTemper"], number> = { zealot: 3000, pragmatist: 2000, cagey: 1400 };
/** A cagey captain that probes launches a little further out: 1500 to 1800 all read 35-39 of 40 by the book (#6892). */
const PROBE_LAUNCH = 1600;
const temperLaunch = (w: World) => (w.rimTemper === "cagey" && w.cageyProbes ? PROBE_LAUNCH : TEMPER_LAUNCH[w.rimTemper]);
const DOCTRINE_LAUNCH: Record<Doctrine, number> = { press: 3000, steady: 2000, shield: 1400 };
/** Any captain scrambles its deck once the other side's wings come this close: a deck can't sit still under a strike. */
export const SCRAMBLE = 1000;

/** What of `s`'s deck its captain sends out now, going for `focus`: all of it, the fighters alone (a captain of
 *  yours scrambled before you have launched: its bombers wait for you), or none. */
function launchNow(w: World, s: Ship, focus: Ship): "all" | "fighters" | "none" {
  const k = w.scale.spread, reach = s.side === "rim" ? temperLaunch(w) : DOCTRINE_LAUNCH[s.doctrine];
  // Your captains in the Armada launch when you do: until the dreadnought's own deck has gone up, only a scramble
  // sends theirs. Then each goes at its doctrine's range.
  const lead = s.side === "navy" && s.boss ? wingsOf(w, s.boss) : [];
  const led = !lead.length || !lead.every(onDeck);
  if (led && dm.hypot(focus.x - s.x, focus.z - s.z) < reach * k) return "all";
  const scramble = w.wings.some((g) => g.side !== s.side && g.state === "out" && alive(g).length > 0 && dm.hypot(g.x - s.x, g.z - s.z) < SCRAMBLE * k);
  return !scramble ? "none" : led ? "all" : "fighters";
}

/** How far, in the gun range of the ship hunting it, a spooling quarry keeps off. */
const KEEP = 1.25;

/** Where each quarry last saw their flagship. */
const lastSeen = new WeakMap<Ship, { x: number; z: number; t: number }>();
/** Where a quarry takes their flagship to be: where she sees it, or, once something hides it, straight at her from where
 *  she last did at full way. No nearer than its guns reach: from there it would have fired and shown itself (#8449). */
function reckon(w: World, s: Ship, fl: Ship) {
  if (sees(w, s.side, fl.id)) { lastSeen.set(s, { x: fl.x, z: fl.z, t: w.t }); return fl; }
  const at = lastSeen.get(s);
  if (!at) return undefined;
  const d = Math.max(1, dm.hypot(s.x - at.x, s.z - at.z)), k = Math.max(0, Math.min(hullSpeed(w, fl) * (w.t - at.t), d - gunRange(w, fl))) / d;
  return { kind: fl.kind, reach: fl.reach, x: at.x + (s.x - at.x) * k, z: at.z + (s.z - at.z) * k };
}

/** Whether a spooling quarry has to leave now to be at its lane exit when the drive is full, with `DASH` to spare. */
const DASH = 1.4;
function dash(w: World, s: Ship) {
  const c = s.core!, e = w.ground!.exits![s.side];
  return c.spool - c.spooled < (dm.hypot(e.x - s.x, e.z - s.z) / hullSpeed(w, s)) * DASH + 10;
}

/** Seconds after a wing breaks off before its captain sends it again: home, and then the turnaround on deck. A wave
 *  that fell back sits on its deck while it does, so a probe leaves the carrier bare for a while (#6892). */
const REGROUP = 45;

function temperLayers(w: World, ws: Wing[]) {
  const t = TEMPER_LAYERS[w.rimTemper];
  let i = 0;
  for (const g of ws) if (g.role === "bomber") setLayer(g, t.strike); else if (g.order.k === "zone") setLayer(g, t.bands[i++ % t.bands.length]);
}

/** Coverage this close between two layers is a tie. */
const EVEN = 0.15;
/** The layer a strike from `from` on `t` flies: the one `t`'s side covers least on the way in. A tie goes to `tie`:
 *  level for a plain hand, low (under her belly) for a sharp one. */
export function strikeLayer(w: World, from: { x: number; z: number }, t: Ship, tie: Layer = 0): Layer {
  const on = (l: Layer) => [0.25, 0.5, 0.75, 1].reduce((a, k) => a + coverage(w, t.side, from.x + (t.x - from.x) * k, from.z + (t.z - from.z) * k, l), 0);
  const cost = new Map(([-1, 0, 1] as const).map((l) => [l, on(l)]));
  const best = Math.min(...cost.values());
  return cost.get(tie)! <= best + EVEN ? tie : [...cost].find(([, c]) => c === best)![0];
}

/** Your bombers into the strike's layer, when the battle flies layers. */
export function strikeIn(w: World, ws: Wing[], from: { x: number; z: number }, t: Ship, tie: Layer = 0) {
  if (!w.layers) return;
  const l = strikeLayer(w, from, t, tie);
  for (const g of ws) if (g.role === "bomber") setLayer(g, l);
}

/** One captain's turn: move the ship and call a play for its wings, every few seconds. */
export function captain(w: World, s: Ship) {
  if (s.dead || !s.auto) return;
  const foeSide = s.side === "navy" ? "rim" : "navy";
  const boss = s.boss ? ship(w, s.boss) : undefined;
  // A captain goes for the enemy flagship unless something else is a lot closer. In the theater it only goes for
  // what its side can see, and an ambusher only for what comes within LEASH of the post it hides at.
  const seen = (o?: Ship) => !!o && sees(w, s.side, o.id) && (!s.post || dm.hypot(o.x - s.post.x, o.z - s.post.z) < (w.field ? LEASH : AMBUSH.leash));
  const near = nearestShip(w, foeSide, s.x, s.z, (o) => o.kind !== "station" && seen(o)) || nearestShip(w, foeSide, s.x, s.z, seen);
  const head = foeSide === "navy" ? flagship(w) : undefined;
  const d = (o?: Ship) => (o ? dm.hypot(o.x - s.x, o.z - s.z) : Infinity);
  const kept = s.focus ? ship(w, s.focus) : undefined;
  const focus = (seen(kept) && kept) || (head && seen(head) && d(near) > d(head) * 0.6 ? head : near);
  // The quarry whose drive is nearly full runs for her lane exit, hunter or no hunter, in sight or out of it.
  const quarry = w.hunt && s.side === "rim" && !!s.core?.spool && s.core.drive > 0;
  const run = quarry && !!w.ground?.exits && dash(w, s);
  if (run) {
    const e = w.ground!.exits![s.side];
    s.order = atExit(w, s) && dm.hypot(e.x - s.x, e.z - s.z) < EXIT.r / 2 ? { k: "hold" } : { k: "move", x: e.x, z: e.z };
  }
  if (!focus) {
    // It has lost what it was after: on to where that was last, no further.
    const lost = !w.field && !run && (s.order.k === "engage" || s.order.k === "flank") ? ship(w, s.order.target) : undefined;
    if (lost) s.order = { k: "move", x: lost.x, z: lost.z };
    // Nothing in sight: back to the hiding place, and wait.
    s.focus = 0;
    if (s.post && s.kind !== "station" && (s.order.k !== "move" || s.order.x !== s.post.x)) s.order = { k: "move", x: s.post.x, z: s.post.z };
    return;
  }
  s.focus = focus.id;
  // The ship: press closes and broadsides, steady engages at range, shield puts the hull in front of its charge.
  // In the hunt the quarry spooling its jump keeps out of your guns' reach (backing off once you close to `KEEP` of
  // it): its fighters are what hold you off. A captain of yours hunting one stands off just outside that and sends
  // its wings: guns don't take a quarry, strikes do.
  // Hurt, with its shields gone, a captain goes to ground in a nebula or a wreck field its side has read.
  const ground = quarry || s.kind === "station" || s.post ? null : shelter(w, s);
  if (run) { /* On her way out already. */ }
  else if (ground) s.order = { k: "move", x: ground.x, z: ground.z };
  else if (quarry) {
    // Off whichever hull is nearest to having her in reach, not only the one she is after: those she can see, and the
    // flagship where she reckons it is.
    type Hunter = Pick<Ship, "kind" | "reach" | "x" | "z">;
    const slack = (o: Hunter) => dm.hypot(s.x - o.x, s.z - o.z) - gunRange(w, o) * KEEP;
    let hunter: Hunter = focus;
    for (const o of w.ships) if (!o.dead && o.side === foeSide && seen(o) && slack(o) < slack(hunter)) hunter = o;
    const stalker = head && reckon(w, s, head);
    if (stalker && slack(stalker) < slack(hunter)) hunter = stalker;
    const keep = gunRange(w, hunter) * KEEP, d = Math.max(1, dm.hypot(s.x - hunter.x, s.z - hunter.z));
    s.order = d < keep ? { k: "move", x: hunter.x + ((s.x - hunter.x) / d) * keep * 1.2, z: hunter.z + ((s.z - hunter.z) / d) * keep * 1.2 } : { k: "hold" };
  }
  else if (w.hunt && s.side === "navy" && !!focus.core?.spool && focus.core.drive > 0) {
    const stand = gunRange(w, s) * KEEP * 1.1, d = Math.max(1, dm.hypot(s.x - focus.x, s.z - focus.z));
    s.order = { k: "move", x: focus.x + ((s.x - focus.x) / d) * stand, z: focus.z + ((s.z - focus.z) / d) * stand };
  }
  else if (s.kind !== "station") {
    if (s.doctrine === "shield") {
      const charge = s.side === "rim" ? -1 : boss?.id ?? flagship(w)?.id ?? 0;
      if (s.order.k !== "guard" || s.order.target !== charge) s.order = { k: "guard", target: charge };
    } else if (s.order.k !== "flank" || s.order.target !== focus.id) {
      s.order = { k: "engage", target: focus.id, broadside: s.doctrine === "press" };
    }
  }
  // A Lumidian captain's shape is its temper's, and it drops the line deep the moment its ship is hurt.
  if (s.side === "rim") {
    const d = captainDefense(w.rimTemper, s), moved = !!s.defense && s.defense.line !== d.line;
    s.defense = d;
    if (moved) { const held = holding(w, s); if (held.length) zones(w, held, s); }
  }
  // The wings, once every THINK seconds per ship (staggered by id so captains don't all think on one tick).
  // In an ion storm its orders take as much longer as yours do.
  const think = THINK * (inside(w.ground, "storm", s) ? STORM.radio : 1);
  if (Math.floor((w.t + s.id * 0.7) / think) === Math.floor((w.t + s.id * 0.7 - 0.1) / think)) return;
  // A cornered carrier's rammers have their own mind.
  // A wing that has just broken off is let get home first.
  let ws = wingsOf(w, s.id).filter((g) => !g.dive && (alive(g).length || !g.craft.length) && !(g.state !== "out" && w.t - g.brokeAt < REGROUP));
  // In the hunt the deck holds until the captain's temper says launch: until then it plays with what is out.
  const go = w.hunt ? launchNow(w, s, focus) : "all";
  if (go !== "all") ws = ws.filter((g) => !onDeck(g) || (go === "fighters" && g.role !== "bomber"));
  // A Lumidian captain goes at it as hard as its temper; yours, as its doctrine says.
  const push = s.side === "rim" ? temperPush(w) : DOCTRINE_PUSH[s.doctrine];
  if (!ws.length) return;
  if (w.layers && s.side === "rim") temperLayers(w, ws);
  const bombersOut = ws.some((g) => g.role === "bomber" && g.state === "out" && g.order.k === "attack");
  // A Lumidian captain plays its shape when its fighters have no strike to fly with: steady with its bombers already
  // away (on their way in or striking), or with none and wings enough to make bands (a lone wing rides out), or
  // shielding with no station to screen. The fighters hold their bands, and its press triggers send them out.
  const station = w.ships.some((o) => !o.dead && o.side === "rim" && o.kind === "station");
  const strike = ws.some((g) => g.role === "bomber"), bands = ws.filter((g) => g.role !== "bomber").length >= 2;
  if (s.side === "rim" && ((s.doctrine === "steady" && (bombersOut || (!strike && bands))) || (s.doctrine === "shield" && !station))) {
    const fighters = ws.filter((g) => g.role !== "bomber" && !(g.order.k === "man" && g.order.back));
    if (fighters.some((g) => g.order.k !== "zone")) runPlay(w, "zone", fighters, 0, push);
    if (s.doctrine === "shield") runPlay(w, "recall", ws.filter((g) => g.role === "bomber" && g.state === "out"));
    return;
  }
  const busy = ws.some((g) => g.waypoint || g.later);
  if (busy) return;
  const play: PlayId | null =
    s.doctrine === "shield" ? "screen"
    : s.doctrine === "press" ? (bombersOut ? null : w.t % 30 < 15 ? "pincer" : "torpedo-run")
    : bombersOut ? "hunt" : "hammer-anvil";
  if (!play) return;
  // A shield captain only screens a ship it is guarding; a Lumidian shield captain screens the station.
  const target = play === "screen" || play === "hunt" ? 0 : focus.id;
  if (s.side === "rim" && play === "screen") {
    const station = w.ships.find((o) => !o.dead && o.side === "rim" && o.kind === "station");
    for (const g of ws.filter((g) => g.role !== "bomber")) if (station) { g.order = { k: "escort", target: station.id, targetIs: "ship" }; g.push = "probe"; }
    for (const g of ws.filter((g) => g.role === "bomber" && g.state === "out")) runPlay(w, "torpedo-run", [g], flagship(w)?.id ?? 0, push);
    return;
  }
  const lastPlay = lastPlays(w);
  const line = runPlay(w, play, ws, target, push);
  // Your captains report the play they call, once per change.
  if (s.side === "navy" && lastPlay.get(s.id) !== play) { lastPlay.set(s.id, play); say(w, "navy", s.name, line); }
}

/** What the Liberation admiral will do next, in plain words, for Foresight. */
function intentLine(d: Doctrine, temper: World["rimTemper"]) {
  const when = temper === "zealot" ? "If you rake the world, every hull they have will throw itself in the way." : temper === "pragmatist" ? "If you rake the world, they will forget the land and broadside your flagship." : "They will hold back, bleed you with bombers, and wait for the lane.";
  const now = d === "press" ? "Now: all guns on your flagship, bombers on its flanks." : d === "shield" ? "Now: hulls between you and the planet, fighters guarding the bastion." : "Now: trading at range, fighters hunting your bombers.";
  return `${now} ${when}`;
}

/** The Liberation admiral: picks its doctrine from its temper and the battle, and hands it to every Lumidian captain. */
export function rimAdmiral(w: World) {
  if (w.t < w.rimNext) return;
  w.rimNext = w.t + 2;
  const fl = flagship(w);
  if (!fl) return;
  const raking = fl.order.k === "rake";
  const hurt = w.ships.filter((s) => s.side === "rim" && !s.dead && s.kind !== "station").reduce((a, s) => a + s.hull / s.hullMax, 0);
  let d: Doctrine = "steady";
  if (raking) d = w.rimTemper === "zealot" ? "shield" : w.rimTemper === "pragmatist" ? "press" : "steady";
  else if (fl.hull / fl.hullMax < 0.45) d = "press";
  else if (hurt < 1) d = "shield";
  if (d !== w.rimDoctrine) {
    w.rimDoctrine = d;
    say(w, "rim", "Lumidian admiral", d === "shield" ? "Protect the world! Put yourselves between them and our people." : d === "press" ? "All ships, their flagship. Break it and they break." : "Hold at range. Bleed them.");
  }
  w.rimIntent = intentLine(d, w.rimTemper);
  for (const s of w.ships) if (s.side === "rim" && !s.dead) s.doctrine = d;
}

/** Your subordinate captains in the Armada: each runs its doctrine on its focus, under your dreadnought. */
export function navyCaptains(w: World) {
  for (const s of w.ships) if (s.side === "navy" && s.auto && !s.dead) captain(w, s);
}

/** Every Lumidian captain. */
export function rimCaptains(w: World) {
  for (const s of w.ships) if (s.side === "rim" && !s.dead) captain(w, s);
}

/** What a Liberation yard builds, by its admiral's temper: a zealot strikes, a pragmatist mixes, a cagey one screens. */
export const TEMPER_YARD: Record<World["rimTemper"], Role[]> = {
  zealot: ["bomber", "bomber", "interceptor"], pragmatist: ["interceptor", "bomber", "escort"], cagey: ["escort", "interceptor", "interceptor"],
};

/** The wings the Liberation started each battle with: its yards build back up to that many, no more. */
const rimDeck = new WeakMap<World, number>();

/** The Liberation's yards: every 2 s each idle yard queues a wing by temper while it can pay, to replace what it has
 *  lost (it has the supply, not the pilots: never more wings than it started with, nor a dozen). A carrier spooling
 *  its jump drive builds nothing, the drive takes the power. Without both, a cagey admiral spent its starting stock on
 *  a screen round its escape and the plain commander could not win (#7728). */
export function rimYards(w: World) {
  const flying = w.wings.filter((g) => g.side === "rim" && (alive(g).length || !g.craft.length)).length;
  const deck = rimDeck.get(w) ?? rimDeck.set(w, flying).get(w)!;
  if (w.supply.rim <= 0 || Math.round(w.t * 10) % 20 !== 0) return;
  if (flying >= Math.min(12, deck)) return;
  const pick = TEMPER_YARD[w.rimTemper];
  for (const s of w.ships) if (s.side === "rim" && !s.queue.length && builds(w, s) && !s.core?.spool) queueWing(w, s, pick[(s.id + flying) % pick.length]);
}

/** Whether the Liberation started this battle with supply: a lesson starts with none, and calls no tenders. */
const rimStock = new WeakMap<World, boolean>();

/** The Liberation's supply line (#7706): every 2 s, short of the price of a Lancer wing with a yard left to feed and
 *  no tender of its own on the way or afloat, it calls one in through the lane. */
export function rimTenders(w: World) {
  const stocked = rimStock.get(w) ?? rimStock.set(w, w.supply.rim > 0).get(w)!;
  if (!stocked || Math.round(w.t * 10) % 20 !== 0 || w.tender.rim || w.supply.rim >= YARD.bomber.cost) return;
  if (w.ships.some((s) => !s.dead && s.side === "rim" && s.kind === "tender")) return;
  if (w.ships.some((s) => s.side === "rim" && builds(w, s))) callTender(w, "rim");
}

/** The brains a battle runs every tick: the Liberation side, and your captains when you have any. */
export const brains = [groundBrain, courier, rimAdmiral, rimYards, rimTenders, rimCaptains, navyCaptains];


/** What the plain commander and sharp micro build, in turn: torpedoes for their plays, fighters to cover them. */
const BOOK_YARD: Role[] = ["bomber", "interceptor"];

/** A plain commander for your side, played by the book: the interdictor to the lane, a play on the carrier (then the
 *  bastion, then whatever is left) whenever the bombers are free, the flagship broadside to the nearest gun line, and
 *  a rake once the bastion is down and the flagship can afford it. The tests, the menu's backdrop and an empty co-op
 *  seat run it; a player should beat it. */
/** When a plain commander launches in the hunt (#6824). `timed`, by the book: the fighters go up to hold the line once
 *  their wave closes, and the strike goes once the flagship has closed to `STRIKE` of its target or their wave has
 *  reached our line (the counter: their deck is out at us, so their carrier is bare), and from then on whenever the
 *  bombers are free. `now` launches everything at once; `never` holds the deck all battle. `STRIKE` sat on a plateau
 *  in the tuning (1900 to 2100 read alike on 80 seeds, #6909); at 2400 and up it is `now`, the quick battle's opening range. */
export type Launch = "timed" | "now" | "never";
export const STRIKE = 2000;

export function autoCommander(w: World, play: PlayId = "torpedo-run", launch: Launch = "timed") {
  const fl = flagship(w);
  if (!fl) return;
  const rim = w.ships.filter((s) => s.side === "rim" && !s.dead);
  const bastion = rim.find((s) => s.kind === "station");
  const pick = rim.find((s) => s.kind === "carrier") ?? bastion ?? rim.find((s) => s.kind === "cruiser") ?? rim[0];
  const all = wingsOf(w, fl.id), k = w.scale.spread;
  // In the Armada your captains go for what you go for, as you would set them.
  if (pick) for (const s of w.ships) if (s.boss === fl.id && !s.dead) s.focus = pick.id;
  const gap = pick ? dm.hypot(pick.x - fl.x, pick.z - fl.z) : Infinity;
  if (w.hunt && launch === "timed" && phase(w) === "hold") countered.add(w);
  const strike = !w.hunt || launch === "now" || (launch === "timed" && !!pick && (gap < STRIKE * k || countered.has(w)));
  // Their wave on its way in: the fighters up into zones round the flagship to meet it.
  const wave = w.wings.some((g) => g.side === "rim" && g.state === "out" && alive(g).length > 0 && dm.hypot(g.x - fl.x, g.z - fl.z) < HOLD * 2 * k);
  if (w.hunt && launch === "timed" && !strike && wave) { const up = all.filter((g) => onDeck(g) && g.role !== "bomber"); if (up.length) runPlay(w, "zone", up); }
  // All at once is the whole fleet: in the Armada your captains' decks go up with yours.
  if (w.hunt && launch === "now") launchWings(w, [...all, ...w.ships.filter((s) => s.boss === fl.id && !s.dead).flatMap((s) => wingsOf(w, s.id))]);
  const ws = strike ? all : [];
  const free = ws.filter((g) => g.role === "bomber").every((g) => !g.later && (g.state !== "out" || g.order.k !== "attack"));
  if (pick && ws.length && w.t > 8 && free && Math.round(w.t * 10) % 50 === 0) { strikeIn(w, ws, fl, pick); runPlay(w, play, ws, pick.id); }
  // By the book the flagship's yard is never idle while there is supply: a Maul wing, then a Dart wing, in turn.
  if (!fl.queue.length) queueWing(w, fl, BOOK_YARD[all.length % BOOK_YARD.length]);
  const warden = w.ships.find((s) => s.side === "navy" && s.kind === "frigate" && !s.dead);
  if (warden && warden.order.k === "hold") warden.order = { k: "lane" };
  const guns = rim.find((s) => s.kind === "cruiser") ?? rim.find((s) => s.kind === "corvette") ?? bastion;
  if (!bastion && (!guns || fl.hull / fl.hullMax > 0.5)) { if (fl.order.k !== "rake") fl.order = { k: "rake" }; }
  else if (guns && (fl.order.k === "hold" || fl.order.k === "rake")) fl.order = { k: "engage", target: guns.id, broadside: true };
}

/** How near the flagship has to be before the sharp brain strikes: its guns cover the bombers' way in. */
const REACH = 1400;
/** What is left of a wing's armour, across the craft still flying. */
const armour = (g: Wing) => { const live = alive(g); return live.length ? live.reduce((a, c) => a + c.hp, 0) / (live.length * CRAFT[g.role].hp) : 1; };

/** Sharp micro, as a cracked player flies it: what autoCommander does with its hands, done on time.
 *  - Stern drive kills: while a carrier's drive lives, every strike on it is a hammer and anvil, bombers in from
 *    astern where torpedoes slip past the shields to the drive, sent once the flagship's guns cover their way in.
 *    With the drive dead, straight torpedo runs.
 *  - Zone on a flood: when a carrier's engines go (the cornered-cat warning), its rammers come, or three bomber
 *    wings close, the fighters spread into zones round the flagship and the bombers come home out of the way.
 *  - Timely recalls: a wing whose craft are shot to under half their armour goes home to patch up before it is
 *    wiped, not after (the hangar mends craft; it can't replace the dead).
 *  `pick` is what to go for (the nearest Lumidian carrier, else autoCommander's choice, when left out). */
export function sharpMicro(w: World, pick?: Ship) {
  const fl = flagship(w);
  if (!fl) return;
  const rim = w.ships.filter((s) => s.side === "rim" && !s.dead);
  const t = pick ?? rim.find((s) => s.kind === "carrier") ?? rim.find((s) => s.kind === "station") ?? rim[0];
  if (!t) return;
  const ws = wingsOf(w, fl.id), tick = Math.round(w.t * 10);
  // A sharp player keeps the yard busy too: Mauls and Darts in turn, as the book does.
  if (!fl.queue.length) queueWing(w, fl, BOOK_YARD[ws.length % BOOK_YARD.length]);
  const near = (g: { x: number; z: number }, r: number) => dm.hypot(g.x - fl.x, g.z - fl.z) < r * w.scale.craft;
  const foes = w.wings.filter((g) => g.side === "rim" && g.state === "out" && alive(g).length);
  const flood = rim.some((s) => s.core?.diesAt) || foes.some((g) => g.dive) || foes.filter((g) => g.role === "bomber" && near(g, 800)).length >= 3;
  // In the hunt a deck holds until launched: a wave closing on the flagship, or a flood, sends the fighters up.
  const wave = w.hunt && foes.some((g) => dm.hypot(g.x - fl.x, g.z - fl.z) < HOLD * 2 * w.scale.spread);
  if (wave && !flood) { const up = ws.filter((g) => onDeck(g) && g.role !== "bomber"); if (up.length) runPlay(w, "zone", up); }
  if (flood) {
    const fighters = ws.filter((g) => g.role !== "bomber" && (g.state === "out" || onDeck(g)));
    if (fighters.some((g) => g.order.k !== "zone")) runPlay(w, "zone", fighters);
    for (const g of ws) if (g.role === "bomber" && g.state === "out" && g.order.k !== "return") runPlay(w, "recall", [g]);
  } else {
    // Hurt wings home before they are gone; the hangar repairs and relaunches them.
    for (const g of ws) if (g.role !== "bomber" && g.state === "out" && !near(g, 300) && armour(g) < 0.5) runPlay(w, "recall", [g]);
    const bombers = ws.filter((g) => g.role === "bomber");
    const free = bombers.every((g) => !g.later && (g.state !== "out" || g.order.k !== "attack"));
    const astern = !!t.core && t.core.drive > 0;
    // Out of the flagship's reach a strike dies in her screen: the bombers wait until its guns cover their way in.
    if (w.t > 6 && free && tick % 50 === 0 && dm.hypot(t.x - fl.x, t.z - fl.z) < REACH * w.scale.spread) {
      const up = ws.filter((g) => g.state !== "returning");
      strikeIn(w, up, fl, t, -1);
      runPlay(w, astern ? "hammer-anvil" : "torpedo-run", up, t.id);
      // The hammer goes in escorted: escorts ride with the bombers round her stern, interceptors hunt what rises.
      const hammer = bombers.filter((g) => alive(g).length || !g.craft.length);
      if (astern && hammer.length) {
        up.filter((g) => g.role === "escort").forEach((g, i) => { g.order = { k: "escort", target: hammer[i % hammer.length].id, targetIs: "wing" }; g.push = "probe"; });
        runPlay(w, "hunt", up.filter((g) => g.role === "interceptor"));
      }
    }
    const threat = foes.some((g) => g.role === "bomber" && near(g, 900));
    if (threat && tick % 30 === 1) runPlay(w, "hunt", ws.filter((g) => g.role === "interceptor" && g.state === "out"));
  }
  const warden = w.ships.find((s) => s.side === "navy" && s.kind === "frigate" && !s.dead);
  if (warden && warden.order.k === "hold") warden.order = { k: "lane" };
  if (fl.order.k !== "engage" || fl.order.target !== t.id) fl.order = { k: "engage", target: t.id, broadside: true };
}
