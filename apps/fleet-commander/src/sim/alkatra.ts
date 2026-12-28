// Alkatra: the call battle (DESIGN.md, "The call"). The command carrier hangs back, two destroyer carriers launch six
// wings, and you call one of three plays against one of three covers while it all runs in real time. Each call is built
// to beat one cover. The wings you keep home decide how badly their counter hurts. No DOM here.
import * as dm from "@rustybuns/util/dmath";
import { runPlay, runRoute, wingsOf } from "./plays.ts";
import { BIG, ON_DECK, TORP, addShip, addWing, alive, emptyWorld, hitShip, launchWings, nextCall, onDeck, rand, say, sees, ship, spool, type Brain, type Ship, type Wing, type World } from "./world.ts";

export const CALLS = ["hammer", "apart", "flood"] as const;
export type CallId = (typeof CALLS)[number];
export const COVERS = ["ground", "shadow", "handoff"] as const;
export type CoverId = (typeof COVERS)[number];
/** The most wings you can keep home. */
export const HOME_MAX = 2;
/** The most each call can spare: Pull apart needs three fighter wings out, or nobody is pulled anywhere. */
export const SPARE: Record<CallId, number> = { hammer: 2, apart: 1, flood: 2 };

/** What each call is built to beat. */
export const BEATS: Record<CallId, CoverId> = { hammer: "ground", apart: "shadow", flood: "handoff" };

export interface CallState {
  /** The ship you are after, and your two launching carriers. */
  prey: number; decks: number[];
  /** The cover their fighters fly, when it was set, and when your sensors will have read it. */
  cover: CoverId; readAt: number;
  /** Your last call and when it went; "" before the first. */
  last: CallId | ""; calledAt: number; calls: number;
  /** When their bombers go next (Infinity: they wait for your next call). */
  counterAt: number;
  /** The wings covering the decks this call. */
  watch: number[];
  /** The call on which Hand-off last committed to a side. */
  side: number;
  /** Craft in her hangar. A wing shot down stays down until the strike is over. */
  spares: number;
  /** Torpedoes counted so far on each of your decks. */
  torps: number[];
}
declare module "./world.ts" { interface World { call?: CallState } }

export const ALKATRA = {
  /** Seconds their shape takes to read. */ read: 4,
  /** How long after your call their bombers go. */ counter: 14,
  /** Craft in each of her fighter wings, and in each bomber wing. */ guard: 5, raid: 7,
  /** How many stock torpedoes one of theirs is worth on your decks: two raids nobody meets can sink one. */ bite: 4,
  /** Spare craft in her hangar: what keeps a cover whole from one strike to the next. */ hangar: 120,
  /** Seconds until she jumps. */ jump: 300,
  /** Times a stock carrier's strength that the one you are after has. */ tough: 0.75,
  /** On Hammer, how long the bombers wait for the fighters to open the middle. */ door: 16,
  /** On Flood and slip, how long after the loud side the last bombers leave: the loud side has to be seen first. */ late: 22,
  /** How far to each side a wing swings on Pull apart, and the wide way round on Flood and slip. */ wide: 4600, slip: 5200,
};

const K = BIG.spread;
/** Fighter wings on the loud side of Flood and slip. */
const BAIT = 2;

export function alkatra(seed: number): World {
  const w = emptyWorld(seed);
  w.scale = BIG; w.hunt = true; w.limit = 420;
  w.planet = { name: "Alkatra", x: 3400 * K, z: -1500 * K, r: 420, base: 1, baseMax: 1 };
  w.lane = { x: -3000 * K, z: 2500 * K };
  const lead = addShip(w, "navy", "dreadnought", "Sovereign", -1150 * K, 0, 0, false);
  w.flagship = lead.id;
  const decks = ["Relentless", "Vigil"].map((name, i) => {
    const d = addShip(w, "navy", "destroyer", name, -650 * K, (i ? 1 : -1) * 260 * K, 0, false);
    d.boss = lead.id; d.reserve = 40;
    for (const role of ["interceptor", "bomber", "escort"] as const) addWing(w, d, role, nextCall(w, "navy"), 5, ON_DECK);
    return d.id;
  });
  const prey = addShip(w, "rim", "carrier", "Open Hand", 700 * K, 0, Math.PI, false);
  prey.hull = prey.hullMax *= ALKATRA.tough; prey.shield = prey.shieldMax *= ALKATRA.tough;
  spool(prey, ALKATRA.jump);
  for (const role of ["escort", "interceptor", "interceptor", "escort", "bomber", "bomber"] as const) addWing(w, prey, role, nextCall(w, "rim"), role === "bomber" ? ALKATRA.raid : ALKATRA.guard, ON_DECK);
  w.call = { prey: prey.id, decks, cover: COVERS[Math.floor(rand(w) * 3)], readAt: ALKATRA.read, last: "", calledAt: -99, calls: 0, counterAt: Infinity, watch: [], side: 0, spares: ALKATRA.hangar, torps: decks.map(() => 0) };
  say(w, "navy", "Commander", "She jumps in five minutes. Break the Open Hand, your way.");
  return w;
}

const guards = (w: World) => wingsOf(w, w.call!.prey).filter((g) => g.role !== "bomber");
/** Your six wings, in roster order. */
export const strikers = (w: World) => w.call!.decks.flatMap((id) => (ship(w, id) ? wingsOf(w, id) : []));
/** Wings on deck, racks full, that can fly the next call. */
export const racked = (w: World) => strikers(w).filter((g) => onDeck(g) && (alive(g).length || !g.craft.length));
/** All the strike is home: the next call can go with everything. Wings on watch over the decks are not waited for. Pressing sooner sends what is there. */
export const ready = (w: World) => { const ws = strikers(w), on = new Set(racked(w)); return on.size > 0 && ws.every((g) => on.has(g) || w.call!.watch.includes(g.id)); };

/** Which wings stay home: fighters only, one from each deck before a second from either. */
export function homeWings(w: World, home: number): Wing[] {
  const fs = w.call!.decks.map((id) => wingsOf(w, id).filter((g) => g.role !== "bomber").sort((a, b) => Number(a.role === "escort") - Number(b.role === "escort")));
  return [fs[0]?.[0], fs[1]?.[0]].filter((g): g is Wing => !!g).slice(0, Math.min(HOME_MAX, home));
}

/** Send a call: `home` wings cover the decks, the rest fly it. Answers the line the wing leader says. */
export function makeCall(w: World, id: CallId, home: number): string {
  const c = w.call, t = c && ship(w, c.prey);
  if (!c || !t || w.outcome) return "";
  const stay = homeWings(w, Math.min(home, SPARE[id])), ws = strikers(w).filter((g) => !stay.includes(g) && (alive(g).length || !g.craft.length));
  const bombers = ws.filter((g) => g.role === "bomber"), fighters = ws.filter((g) => g.role !== "bomber");
  for (const g of ws) g.layer = 0;
  launchWings(w, stay);
  for (const g of stay) runPlay(w, "zone", [g]);
  const from = { x: w.call!.decks.reduce((n, d) => n + (ship(w, d)?.x ?? t.x) / 2, 0), z: 0 };
  /** A point `along` the way to her (1: her) and `side` across it. */
  const pt = (along: number, side: number) => ({ x: from.x + (t.x - from.x) * along, z: from.z + (t.z - from.z) * along + side });
  const hit = { k: "attack", target: t.id, targetIs: "ship" } as const;
  let line: string;
  if (id === "hammer") {
    // One fist: every fighter up the middle to break the door, and the bombers through it right behind them.
    const door = pt(0.86, 0);
    runRoute(w, fighters, [], { k: "patrol", ...door }, 0, "allin");
    launchWings(w, bombers);
    for (const g of bombers) { g.order = { k: "patrol", ...pt(0.25, 0) }; g.route = []; g.waypoint = null; g.later = { at: w.t + ALKATRA.door, order: hit, approach: "direct", push: "allin" }; }
    line = "Everyone up the middle.";
  } else if (id === "apart") {
    // The fighters swing wide first, one side then the other, and whoever shadows them goes too. The bombers wait for the gap.
    fighters.forEach((g, i) => { const s = i % 2 ? 1 : -1; const end = pt(0.95, s * ALKATRA.wide); runRoute(w, [g], [pt(0.5, s * ALKATRA.wide * 0.5), end], { k: "patrol", ...end }, 0, "probe"); });
    launchWings(w, bombers);
    for (const g of bombers) { g.order = { k: "patrol", ...pt(0.3, 0) }; g.route = []; g.waypoint = null; g.later = { at: w.t + 22, order: hit, approach: "direct", push: "allin" }; }
    line = "Fighters wide. Bombers, wait for the gap.";
  } else {
    // Bait on one side: two fighter wings, loud. Every bomber goes the long way round the other, low, under her guns, and
    // leaves later: the loud side has to be seen first. Any fighters left over cover the decks.
    fighters.sort((a, b) => Number(b.role === "escort") - Number(a.role === "escort"));
    const side = rand(w) < 0.5 ? -1 : 1, far = -side * ALKATRA.slip, rest = fighters.slice(BAIT);
    launchWings(w, rest);
    for (const g of rest) runPlay(w, "zone", [g]);
    runRoute(w, fighters.slice(0, BAIT), [pt(0.2, side * ALKATRA.wide * 0.6), pt(0.75, side * ALKATRA.wide * 0.6)], { k: "patrol", ...pt(0.92, side * ALKATRA.wide * 0.6) }, ++w.groupN, "allin");
    runRoute(w, bombers, [pt(0.45, far), pt(1.05, far), pt(1.12, far * 0.45)], hit, ++w.groupN, "allin");
    for (const g of bombers) { g.layer = -1; if (g.state === "launching") g.launchAt = w.t + ALKATRA.late; }
    line = "Make noise on one side. Bombers, the long way round.";
  }
  c.watch = [...stay, ...(id === "flood" ? fighters.slice(BAIT) : [])].map((g) => g.id);
  c.spares += t.reserve; t.reserve = 0;
  c.last = id; c.calledAt = w.t; c.calls++; c.counterAt = w.t + ALKATRA.counter;
  const lead = ws[0];
  if (lead) say(w, "navy", lead.name, line);
  return line;
}

/** Their captain sets the cover for the next call: half the time the one that stops what you just did. */
function setCover(w: World) {
  const c = w.call!, others = COVERS.filter((x) => c.last && x !== BEATS[c.last]);
  c.cover = c.last && rand(w) < 0.5 ? others[Math.floor(rand(w) * others.length)] : COVERS[Math.floor(rand(w) * 3)];
  c.readAt = w.t + ALKATRA.read;
}

/** Where each guard stands on Hold ground: the bearing off the line to you, and how far out. One up the middle, one on each side, one back. */
const POSTS = [[0, 700], [1.1, 1000], [-1.1, 1000], [0, 350]] as const;
/** How near her a wing of yours must be before a guard goes for it. */
const NOTICE = 7000, JUMP_AT = 11000, SIDE = 2500;

/** Fly the cover with whatever fighters they have up. */
function flyCover(w: World) {
  const c = w.call!, t = ship(w, c.prey);
  if (!t) return;
  const gs = guards(w);
  launchWings(w, gs);
  const up = gs.filter((g) => g.state === "out" && alive(g).length);
  const far = (o: { x: number; z: number }) => dm.hypot(o.x - t.x, o.z - t.z);
  const ours = w.wings.filter((o) => o.side === "navy" && o.state === "out" && !c.watch.includes(o.id) && alive(o).length > 0 && sees(w, "rim", o.id) && far(o) < (c.cover === "handoff" ? JUMP_AT : NOTICE)).sort((a, b) => far(a) - far(b) || a.id - b.id);
  const post = (g: Wing) => { const [off, out] = POSTS[gs.indexOf(g) % POSTS.length]; if (g.order.k !== "zone") { g.order = { k: "zone", a: t.a + off, out, axis: t.a, on: 0 }; g.push = "steady"; } };
  const on = (g: Wing, f: Wing) => { if (g.order.k !== "man" || g.order.target !== f.id) { g.order = { k: "man", target: f.id }; g.push = "steady"; } };
  /** Which side of her our fighters are crowding, by wings: 0 when they come up the middle or on both. */
  const lean = ours.reduce((n, o) => n + (o.role !== "bomber" && Math.abs(o.z - t.z) > 1200 ? Math.sign(o.z - t.z) : 0), 0);
  if (c.cover === "ground") {
    // The back guard slides to whichever side is crowded.
    return up.forEach((g) => {
      const slide = gs.indexOf(g) === 3 && Math.abs(lean) >= 2;
      // Facing you is minus x, so a positive side is a negative turn.
      if (slide) { g.order = { k: "zone", a: t.a - Math.sign(lean) * 0.95, out: 800, axis: t.a, on: g.order.k === "zone" ? g.order.on : 0 }; g.push = "steady"; }
      else {
        post(g);
        // A side guard dips for bombers sneaking by low on its own side, and goes out to them.
        const low = ours.find((o) => o.role === "bomber" && o.layer < 0 && Math.sign(o.z - t.z) === Math.sign(g.z - t.z) && dm.hypot(o.x - g.x, o.z - g.z) < 4500);
        if (g.order.k === "zone" && gs.indexOf(g) !== 0) { g.order.layer = low ? -1 : 0; if (low) g.order.on = low.id; }
      }
    });
  }
  if (c.cover === "handoff") {
    // They pass the job along: everyone closes on a crowded side, or on the first bombers they see. That commits them to a side: from then on
    // they fight what is near them there, bombers first, and with nothing left there they hold it until the strike is over.
    const held = up.flatMap((g) => (g.order.k === "man" ? [g.order.target] : []))[0];
    const mid = { x: up.reduce((n, g) => n + g.x, 0) / Math.max(1, up.length), z: up.reduce((n, g) => n + g.z, 0) / Math.max(1, up.length) };
    const by = (o: Wing) => dm.hypot(o.x - mid.x, o.z - mid.z), here = c.side === c.calls ? ours.filter((o) => by(o) < SIDE).sort((a, b) => by(a) - by(b)) : ours;
    const f = ours.find((o) => o.id === held) ?? (c.side !== c.calls && Math.abs(lean) >= 2 ? here.find((o) => Math.sign(o.z - t.z) === Math.sign(lean)) : undefined) ?? here.find((o) => o.role === "bomber") ?? (c.side === c.calls ? here[0] : undefined);
    if (f && c.calls) c.side = c.calls;
    return up.forEach((g) => { if (f) on(g, f); else if (c.side !== c.calls || !c.calls) post(g); else if (g.order.k === "man") g.order = { k: "patrol", x: g.x, z: g.z }; });
  }
  // Shadow: one each, and they stay on them wherever they go. Bombers flying with no company are taken first.
  const alone = (o: Wing) => o.role === "bomber" && !w.wings.some((m) => m !== o && m.side === o.side && m.state === "out" && alive(m).length > 0 && dm.hypot(m.x - o.x, m.z - o.z) < 1500);
  const taken = new Set<number>();
  const free = up.filter((g) => { const m = g.order.k === "man" ? g.order.target : 0; if (!ours.some((o) => o.id === m)) return true; taken.add(m); return false; });
  const next = ours.filter((o) => !taken.has(o.id)).sort((a, b) => Number(alone(b)) - Number(alone(a)));
  // Bombers nobody has pull a shadow off its fighter: any guard close by, or the nearest one of all if they fly alone.
  if (!free.length) for (const b of next.filter((o) => o.role === "bomber")) {
    const g = up.filter((g) => g.order.k === "man" && w.wings.find((o) => o.id === (g.order.k === "man" ? g.order.target : 0))?.role !== "bomber")
      .sort((x, y) => dm.hypot(x.x - b.x, x.z - b.z) - dm.hypot(y.x - b.x, y.z - b.z))[0];
    if (g && (alone(b) || dm.hypot(g.x - b.x, g.z - b.z) < 3000)) on(g, b);
  }
  // Bombers with no fighters by them are anyone's: a free guard close enough joins in on them.
  const bare = ours.filter((o) => o.role === "bomber" && !w.wings.some((m) => m.side === o.side && m.role !== "bomber" && m.state === "out" && alive(m).length > 0 && dm.hypot(m.x - o.x, m.z - o.z) < 1500));
  for (const g of free.splice(next.length)) { const b = bare.find((o) => dm.hypot(g.x - o.x, g.z - o.z) < 4500); if (b) on(g, b); else post(g); }
  free.forEach((g, i) => (next[i] ? on(g, next[i]) : post(g)));
}

const rearm = (g: Wing) => { if (g.state === "out") { g.order = { k: "return" }; g.state = "returning"; g.route = []; g.waypoint = null; g.later = null; } };

/** How near a deck their bombers must be before the wings covering it go for them. */
const WATCH = 5000;
/** The wings you kept home go out to meet their bombers, one wing each, and come back to the decks after. */
function deckWatch(w: World) {
  const c = w.call!, coming = w.wings.filter((o) => o.side === "rim" && o.role === "bomber" && o.state === "out" && alive(o).length > 0 && o.order.k === "attack");
  const raid = coming.filter((o) => c.decks.some((id) => { const d = ship(w, id); return d && dm.hypot(o.x - d.x, o.z - d.z) < WATCH; }));
  // Home to rearm once none are on their way. A crippled Open Hand keeps her bombers circling her: those are nobody's to wait for.
  if (c.readAt > c.calledAt && !coming.length) { for (const g of strikers(w)) if (c.watch.includes(g.id)) rearm(g); return; }
  c.watch.forEach((id, i) => {
    const g = w.wings.find((o) => o.id === id), f = raid[i % Math.max(1, raid.length)];
    if (!g || g.state !== "out") return;
    if (f && (g.order.k !== "man" || !raid.some((o) => g.order.k === "man" && o.id === g.order.target))) { g.order = { k: "man", target: f.id }; g.push = "steady"; }
    else if (!f && g.order.k === "man") runPlay(w, "zone", [g]);
  });
}

/** Their torpedoes are ship killers: each one that lands on a deck does the rest of its `bite` here. */
function bite(w: World, from: Ship) {
  const c = w.call!;
  c.decks.forEach((id, i) => {
    const d = ship(w, id), n = (d?.torped ?? 0) - c.torps[i];
    if (!d || n <= 0) return;
    hitShip(w, d, n * TORP.dmg * (ALKATRA.bite - 1), from.x, from.z, TORP.bypass, "rim", "torps");
    c.torps[i] = d.torped ?? 0;
  });
}

/** Their captain: the cover, and the bombers that come over once yours are committed. */
export const theirCaptain: Brain = (w) => {
  const c = w.call;
  if (!c || w.outcome || Math.round(w.t * 10) % 5) return;
  const t = ship(w, c.prey), decks = c.decks.map((id) => ship(w, id)).filter((s): s is Ship => !!s);
  if (!t) { w.outcome = "win"; w.why = "The Open Hand is broken. She never jumped."; return; }
  if (!decks.length) { w.outcome = "loss"; w.why = "Both your carriers are gone."; return; }
  flyCover(w);
  deckWatch(w);
  bite(w, t);
  if (w.t >= c.counterAt) {
    c.counterAt = Infinity;
    // On deck, or circling her: a crippled carrier can't hold them below.
    const bs = wingsOf(w, t.id).filter((g) => g.role === "bomber" && (onDeck(g) || (g.state === "out" && g.order.k === "escort" && alive(g).length > 0)));
    // The weaker deck: they go where it hurts.
    const at = decks.sort((a, b) => a.hull + a.shield - b.hull - b.shield)[0];
    // Round the outside: the middle is where your strike is.
    const out = (Math.sign(at.z) || 1) * ALKATRA.slip;
    if (bs.length) { runRoute(w, bs, [{ x: (t.x + at.x) / 2, z: out }], { k: "attack", target: at.id, targetIs: "ship" }, ++w.groupN, "allin"); say(w, "navy", "Sensors", `Their bombers are up, going for the ${at.name}.`); }
  }
  // The strike is spent: your fighters come home to rearm; they shuffle, and rebuild what they lost from the hangar.
  const live = strikers(w).filter((g) => g.role === "bomber" && g.state === "out" && alive(g).length);
  if (c.last && c.readAt < c.calledAt && w.t > c.calledAt + ALKATRA.late + 8 && !live.length) {
    setCover(w); t.reserve += c.spares; c.spares = 0;
    for (const g of strikers(w)) if (!c.watch.includes(g.id)) rearm(g);
  }
};
