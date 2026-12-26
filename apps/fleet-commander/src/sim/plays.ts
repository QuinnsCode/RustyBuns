// The playbook: a play is a set of orders for a handful of wings, given at once, with the timing between them built
// in (a pincer's two arms arrive together, a feint's real strike waits). The player calls them from the bridge, a
// captain AI calls the same plays for its own wings, and an admiral calls ship plays for its captains: one
// vocabulary at every level of command.
import * as dm from "@rustybuns/util/dmath";
import type { Role } from "../names.ts";
import { flyCard } from "./playbook.ts";
import { LINE_WORD, dangerMan, defenseOf, nudgeLine, shapeZones } from "./shape.ts";
import { STORM, inside } from "./anomalies.ts";
import { COMMS_LAG, alive, approachPoint, flagship, launchWings, nearestShip, say, sees, ship, wing, type Approach, type Formation, type Push, type Ship, type Wing, type World, type WingOrder } from "./world.ts";

export type PlayId = "torpedo-run" | "pincer" | "hammer-anvil" | "screen" | "hunt" | "feint" | "zone" | "man" | "recall";

export interface Play {
  id: PlayId; key: string; name: string; needsTarget: boolean;
  /** One line for the play card. */
  blurb: string;
  /** What it does, step by step, for the tooltip. */
  steps: string;
}

export const PLAYS: Play[] = [
  { id: "torpedo-run", key: "Z", name: "Torpedo run", needsTarget: true, blurb: "Bombers straight in, escorts riding with them.", steps: "Bombers attack the target head-on, tight formation. Escorts guard the bombers. Interceptors hunt their fighters near the target." },
  { id: "pincer", key: "X", name: "Pincer", needsTarget: true, blurb: "Two arms round both flanks, arriving at once: split shields.", steps: "Half the strike swings left, half right. Each arm waits at its flank until both are there, then both run in. Hits from two sides split the target's shields." },
  { id: "hammer-anvil", key: "C", name: "Hammer and anvil", needsTarget: true, blurb: "Pin their fighters up front, bombers hit the stern.", steps: "Escorts and interceptors attack the fighters round the target (the anvil). Bombers loop round to its rear, where shields are weakest, and strike (the hammer)." },
  { id: "screen", key: "R", name: "Screen", needsTarget: false, blurb: "Every fighter home, a wall in front of the flagship.", steps: "Interceptors and escorts escort the flagship, screen formation, on a probe unless you say harder. Bombers return to rearm." },
  { id: "hunt", key: "T", name: "Hunt", needsTarget: false, blurb: "Fighters off the leash: kill their bombers first.", steps: "Interceptors and escorts attack the nearest enemy wings, bombers first, all in unless you say otherwise, loose formation." },
  { id: "feint", key: "Y", name: "Feint", needsTarget: true, blurb: "A loud attack on the wrong ship, then the real one.", steps: "Escorts hit the nearest other enemy ship hard and loud. Twelve seconds later, bombers and interceptors strike the real target from the rear." },
  { id: "zone", key: "U", name: "Zone", needsTarget: false, blurb: "Each fighter wing covers a field of space.", steps: "Interceptors and escorts spread round the flagship, each covering a field stretched toward the enemy. Where fields are thick an enemy is picked up fast; at the edges and in the seams it can slip through. Fields overlap and add up." },
  { id: "man", key: "I", name: "Man", needsTarget: false, blurb: "Each fighter wing shadows one enemy wing.", steps: "Interceptors and escorts each take an enemy wing, bombers first, and follow it anywhere. One that loses sight of its wing holds a zone where it is. Beats fast strikes; chases wherever its wing leads." },
  { id: "recall", key: "H", name: "Recall", needsTarget: false, blurb: "All wings home to rearm and repair.", steps: "Every wing returns to its ship's hangar, rearms and relaunches." },
];

export const playById = (id: PlayId) => PLAYS.find((p) => p.id === id)!;

function order(g: Wing, o: WingOrder, push: Push, formation: Formation, approach: Approach = "direct", breaks = false) {
  g.order = o; g.push = push; g.breaks = breaks; g.formation = formation; g.approach = approach; g.later = null; g.route = [];
  if (g.state === "returning") g.state = "out";
}

function runAt(w: World, g: Wing, target: Ship, how: Approach, group: number) {
  g.approach = how;
  const wp = approachPoint(w, g, target, how);
  g.waypoint = wp; g.staged = !wp; g.group = group; g.groupAt = w.t;
}

const byRole = (ws: Wing[], r: Role) => ws.filter((g) => g.role === r);

/** A play run at one of their wings or at a place, not at a ship: no shields to split and no stern to find, so what
 *  is left of it is the shape. At a wing, the fighters go for it and the bombers (with nothing to torpedo) ride behind
 *  them; at a place, the whole group goes there. A pincer or a hammer comes at it from both sides. */
function playAt(pl: Play, ws: Wing[], at: Wing | { x: number; z: number }, p: (d: Push) => Push, breaks: boolean): string {
  const go = (g: Wing, o: WingOrder, q: Push, f: Formation) => order(g, o, q, f, "direct", breaks);
  const foe = "craft" in at ? at : null;
  const fighters = ws.filter((g) => g.role !== "bomber");
  const split = pl.id === "pincer" || pl.id === "hammer-anvil";
  const form: Formation = pl.id === "hunt" || pl.id === "feint" ? "loose" : "screen";
  ws.forEach((g, i) => {
    if (foe && g.role === "bomber") {
      const lead = fighters[i % Math.max(1, fighters.length)];
      return go(g, lead ? { k: "escort", target: lead.id, targetIs: "wing" } : { k: "patrol", x: g.x, z: g.z }, p("probe"), "tight");
    }
    go(g, foe ? { k: "attack", target: foe.id, targetIs: "wing" } : { k: "patrol", x: at.x, z: at.z }, p("allin"), g.role === "bomber" ? "tight" : form);
    // Both sides of a place: a flank point off the line in, left for the even wings and right for the odd.
    if (!foe && split) {
      const b = dm.atan2(at.z - g.z, at.x - g.x), side = i % 2 ? -1 : 1, d = Math.min(500, dm.hypot(at.x - g.x, at.z - g.z) / 2);
      g.route = [{ x: at.x - dm.cos(b) * d - dm.sin(b) * d * side, z: at.z - dm.sin(b) * d + dm.cos(b) * d * side }];
      g.waypoint = null; g.staged = true;
    }
  });
  return foe ? `${pl.name} on ${foe.name}.` : `${pl.name}: to the mark.`;
}

/** What a play goes at: one of their ships or wings (its id; 0 for none), or a place on the table. */
export type PlayTarget = number | { x: number; z: number };

/** Run a play with `wings` (only the ones in the air or ready count) on `target`, every wing going at it as hard as
 *  `push` says. With no push (a captain's own call), each wing takes the play's own for its part: the bombers all
 *  in, the escorts riding with them on a probe. Returns the line the wing leader says, or why it can't. */
export function runPlay(w: World, id: PlayId, wings: Wing[], target: PlayTarget = 0, push?: Push): string {
  const ws = wings.filter((g) => alive(g).length || !g.craft.length);
  const t = typeof target === "number" && target ? ship(w, target) : undefined;
  const pl = playById(id);
  const p = (d: Push) => push ?? d;
  const go = (g: Wing, o: WingOrder, q: Push, f: Formation, a: Approach = "direct") => order(g, o, q, f, a, !!push);
  if (pl.needsTarget && !t) {
    const tw = typeof target === "number" && target ? wing(w, target) : undefined;
    const at = typeof target === "object" ? target : tw && tw.state === "out" && alive(tw).length ? tw : undefined;
    if (!at) return `${pl.name} needs a target.`;
    if (!ws.length) return "No wings to fly it.";
    launchWings(w, ws);
    return playAt(pl, ws, at, p, !!push);
  }
  if (!ws.length) return "No wings to fly it.";
  // In the hunt a play sent to wings on deck is their launch (a captain decides when by what it sends them); a
  // recall leaves them where they are.
  if (id !== "recall") launchWings(w, ws);
  const group = ++w.groupN;
  const bombers = byRole(ws, "bomber"), escorts = byRole(ws, "escort"), inters = byRole(ws, "interceptor");
  const home = ship(w, ws[0].home);
  switch (id) {
    case "torpedo-run": {
      for (const g of bombers) { go(g, { k: "attack", target: t!.id, targetIs: "ship" }, p("allin"), "tight"); runAt(w, g, t!, "direct", group); }
      escorts.forEach((g, i) => go(g, bombers.length ? { k: "escort", target: bombers[i % bombers.length].id, targetIs: "wing" } : { k: "attack", target: t!.id, targetIs: "ship" }, p("probe"), "screen"));
      for (const g of inters) go(g, { k: "patrol", x: t!.x, z: t!.z }, p("allin"), "loose");
      return `Torpedo run on the ${t!.name}.`;
    }
    case "pincer": {
      const strike = [...bombers, ...escorts, ...inters];
      strike.forEach((g, i) => {
        const how: Approach = i % 2 ? "right" : "left";
        go(g, { k: "attack", target: t!.id, targetIs: "ship" }, p(g.role === "bomber" ? "allin" : "steady"), g.role === "bomber" ? "tight" : "screen", how);
        runAt(w, g, t!, how, group);
      });
      return `Pincer on the ${t!.name}: arms left and right, in on my mark.`;
    }
    case "hammer-anvil": {
      const guard = w.wings.find((o) => o.side !== ws[0].side && o.state === "out" && alive(o).length && o.order.k === "escort" && o.order.target === t!.id);
      for (const g of [...escorts, ...inters]) go(g, guard ? { k: "attack", target: guard.id, targetIs: "wing" } : { k: "patrol", x: t!.x, z: t!.z }, p("allin"), "screen");
      for (const g of bombers) { go(g, { k: "attack", target: t!.id, targetIs: "ship" }, p("allin"), "tight", "rear"); runAt(w, g, t!, "rear", group); }
      return `Anvil up front, hammer to the ${t!.name}'s stern.`;
    }
    case "screen": {
      const fl = home;
      for (const g of [...escorts, ...inters]) go(g, { k: "escort", target: fl?.id ?? 0, targetIs: "ship" }, p("probe"), "screen");
      for (const g of bombers) { go(g, { k: "return" }, p("probe"), "tight"); g.state = "returning"; }
      return "All fighters, screen the ship.";
    }
    case "hunt": {
      const foes = w.wings.filter((o) => o.side !== ws[0].side && o.state === "out" && alive(o).length);
      const pick = (g: Wing) => foes.slice().sort((a, b) => (a.role === "bomber" ? -1 : 0) - (b.role === "bomber" ? -1 : 0) || dm.hypot(a.x - g.x, a.z - g.z) - dm.hypot(b.x - g.x, b.z - g.z))[0];
      for (const g of [...inters, ...escorts]) {
        const f = pick(g);
        go(g, f ? { k: "attack", target: f.id, targetIs: "wing" } : { k: "patrol", x: g.x, z: g.z }, p("allin"), "loose");
      }
      return foes.length ? "Fighters free, hunt their bombers." : "Nothing in the air to hunt; holding.";
    }
    case "feint": {
      const decoy = nearestShip(w, t!.side, t!.x, t!.z, (s) => s.id !== t!.id) ?? t!;
      for (const g of escorts.length ? escorts : inters.slice(0, 1)) go(g, { k: "attack", target: decoy.id, targetIs: "ship" }, p("allin"), "screen");
      const real = [...bombers, ...(escorts.length ? inters : inters.slice(1))];
      const wait = home ? { x: (home.x + t!.x) / 2 + (t!.z - home.z) * 0.3, z: (home.z + t!.z) / 2 - (t!.x - home.x) * 0.3 } : { x: t!.x, z: t!.z };
      for (const g of real) {
        go(g, { k: "patrol", x: wait.x, z: wait.z }, p("probe"), "loose");
        g.later = { at: w.t + 12, order: { k: "attack", target: t!.id, targetIs: "ship" }, approach: "rear", push: p("allin") };
        g.group = group; g.waypoint = null; g.staged = false;
      }
      return `Feint on the ${decoy.name}; the real blow lands on the ${t!.name} in twelve.`;
    }
    case "zone": {
      const fighters = [...escorts, ...inters];
      if (!fighters.length || !home) return "No fighters to hold a zone.";
      zones(w, fighters, home, p("steady"));
      return "Zone: hold your own space.";
    }
    case "man": {
      const fighters = [...inters, ...escorts];
      if (!fighters.length || !home) return "No fighters to shadow anyone.";
      const near = (o: Wing) => dm.hypot(o.x - home.x, o.z - home.z);
      const foes = w.wings.filter((o) => o.side !== home.side && o.state === "out" && alive(o).length && sees(w, home.side, o.id))
        .sort((a, b) => Number(b.role === "bomber") - Number(a.role === "bomber") || near(a) - near(b));
      if (!foes.length) { zones(w, fighters, home, p("steady")); return "Nothing to shadow; holding zones."; }
      fighters.forEach((g, i) => go(g, { k: "man", target: foes[i % foes.length].id }, p("steady"), "screen"));
      return "Man up: one each, stay on them.";
    }
    case "recall": {
      for (const g of ws) if (g.state === "out") { go(g, { k: "return" }, push ?? g.push, g.formation); g.state = "returning"; }
      return "All wings, return to the hangar.";
    }
  }
}

/** Put `fighters` in `home`'s defense (else its side's) round it, on the threat axis (the bearing to the nearest
 *  enemy ship), every lobe stretched along it. No shape: anchors a third of a turn apart (closer past three). A shape: its bands
 *  down the axis, and the danger man on their bombers from its band. See `shape.ts`. */
export function zones(w: World, fighters: Wing[], home: Ship, push: Push = "steady") {
  const foe = nearestShip(w, home.side === "navy" ? "rim" : "navy", home.x, home.z);
  const axis = foe ? dm.atan2(foe.z - home.z, foe.x - home.x) : home.a;
  const d = home.defense ?? defenseOf(w, home.side), at = shapeZones(d, fighters, axis), danger = d.danger ? dangerMan(fighters) : undefined;
  fighters.forEach((g, i) => order(g, g === danger ? { ...at[i], danger: true } : at[i], push, "screen"));
}

export const wingsOf = (w: World, shipId: number) => w.wings.filter((g) => g.home === shipId);
/** `home`'s wings in its shape: holding a zone, or out on a press with a band to go back to. */
export const holding = (w: World, home: Ship) => wingsOf(w, home.id).filter((g) => g.state === "out" && (g.order.k === "zone" || (g.order.k === "man" && !!g.order.back)));
export { wing };

/** The same plays one level up: the ships are a dreadnought's destroyers, and each one's captain then runs its own
 *  wings with the doctrine the play gives it. A pincer of destroyers splits shields the way a pincer of wings does. */
export function runFleetPlay(w: World, id: PlayId, ships: Ship[], target = 0): string {
  const ss = ships.filter((s) => !s.dead && s.kind !== "dreadnought" && s.auto);
  const t = target ? ship(w, target) : undefined;
  const p = playById(id);
  if (p.needsTarget && !t) return `${p.name} needs a target ship.`;
  if (!ss.length) return "No destroyers to fly it.";
  const boss = ship(w, ss[0].boss);
  const press = (s: Ship, doctrine: Ship["doctrine"], focus: number) => { s.doctrine = doctrine; s.focus = focus; s.order = { k: "engage", target: focus, broadside: doctrine === "press" }; };
  const flank = (s: Ship, how: Approach) => { const wp = approachPoint(w, s, t!, how)!; s.order = { k: "flank", target: t!.id, wx: wp.x, wz: wp.z, reached: false }; s.focus = t!.id; s.doctrine = "press"; };
  switch (id) {
    case "torpedo-run": for (const s of ss) press(s, "press", t!.id); return `All destroyers, close on the ${t!.name} and launch everything.`;
    case "pincer": ss.forEach((s, i) => flank(s, i % 2 ? "right" : "left")); return `Destroyers, split round the ${t!.name}.`;
    case "hammer-anvil": ss.forEach((s, i) => (i === 0 ? press(s, "steady", t!.id) : flank(s, "rear"))); return `${ss[0].name} holds the ${t!.name}'s eye; the rest, round its stern.`;
    case "screen": for (const s of ss) { s.doctrine = "shield"; s.order = { k: "guard", target: boss?.id ?? 0 }; } return "Destroyers, form on the Sovereign. Shields to the enemy.";
    case "hunt": for (const s of ss) { s.doctrine = "steady"; s.focus = 0; } return "Captains, your choice of targets.";
    case "feint": {
      const decoy = nearestShip(w, t!.side, t!.x, t!.z, (o) => o.id !== t!.id) ?? t!;
      ss.forEach((s, i) => (i === 0 ? press(s, "press", decoy.id) : flank(s, "rear")));
      return `${ss[0].name} makes noise at the ${decoy.name}; the others slip round to the ${t!.name}.`;
    }
    case "zone": for (const s of ss) s.order = { k: "guard", target: boss?.id ?? 0 }; return "Destroyers, take your stations round the Sovereign.";
    case "man": for (const s of ss) { const near = nearestShip(w, s.side === "navy" ? "rim" : "navy", s.x, s.z); if (near) { s.focus = near.id; s.order = { k: "engage", target: near.id, broadside: false }; } } return "Captains, one each. Stay on them.";
    case "recall":
      for (const s of ss) for (const g of wingsOf(w, s.id)) if (g.state === "out") { g.order = { k: "return" }; g.state = "returning"; }
      return "All wings, home to your decks.";
  }
}

/** An order on the radio: a play for wings (or, `fleet`, for destroyers), or a route drawn on the table. Plain data
 *  (ids and points), so a lockstep game can send it as it is. */
export type Pending =
  | { at: number; k: "play"; id: PlayId; wings: number[]; ships: number[]; target: number; fleet: boolean; place?: { x: number; z: number } | undefined; push?: Push | undefined }
  | { at: number; k: "route"; wings: number[]; route: { x: number; z: number }[]; end: WingOrder; group: number; push?: Push }
  | { at: number; k: "card"; card: string; target: number; push?: Push | undefined }
  /** The line one step deeper (-1) or higher (+1): every wing holding a zone moves with it. */
  | { at: number; k: "line"; by: -1 | 1 }
  /** The hunt (#6824): these wings off the deck now, with the orders they hold (an escort of their ship: our line). */
  | { at: number; k: "launch"; wings: number[] };

/** When an order given now lands: `lag` s from now (the radio's `COMMS_LAG`; a saved card's is shorter), or at once
 *  under Command Voice. Rounded as the clock is, so it lands on its tick. */
export const landsAt = (w: World, lag = COMMS_LAG) => (w.t < w.voiceUntil ? w.t : Math.round((w.t + radioLag(w, lag)) * 1000) / 1000);
/** How long an order takes now: longer with your flagship in an ion storm. */
export const radioLag = (w: World, lag = COMMS_LAG) => { const fl = flagship(w); return lag * (fl && inside(w.ground, "storm", fl) ? STORM.radio : 1); };

/** Put an order on the radio. One that lands now (Command Voice) runs at once. */
export function send(w: World, p: Pending) {
  if (p.at <= w.t) deliver(w, p); else w.pending.push(p);
}

/** The brain that hands the wings their orders as they arrive. */
export function courier(w: World) {
  if (!w.pending.length) return;
  const due = w.pending.filter((p) => p.at <= w.t);
  if (!due.length) return;
  w.pending = w.pending.filter((p) => p.at > w.t);
  for (const p of due) deliver(w, p);
}

const ACK = ["Copy.", "Wilco.", "Understood, moving.", "On our way.", "Heard you, going."];

function deliver(w: World, p: Pending) {
  if (p.k === "card") return flyCard(w, p.card, p.target, p.push);
  if (p.k === "line") return moveLine(w, p.by);
  const ws = p.wings.map((id) => wing(w, id)).filter((g): g is Wing => !!g);
  if (p.k === "launch") { if (launchWings(w, ws)) say(w, "navy", "Deck", "Wings launching."); return; }
  if (p.k === "route") { runRoute(w, ws, p.route, p.end, p.group, p.push); }
  else if (p.fleet) { runFleetPlay(w, p.id, p.ships.map((id) => ship(w, id)).filter((s): s is Ship => !!s), p.target); return; }
  else {
    const line = runPlay(w, p.id, ws, p.place ?? p.target, p.push);
    // The target died on the way, or no wing is left to fly it.
    if (line.includes(" needs a target") || line.startsWith("No wings")) { say(w, "navy", "Tactical", line); return; }
  }
  const lead = ws.find((g) => alive(g).length);
  if (lead) say(w, "navy", lead.name, ACK[(lead.id + w.groupN) % ACK.length]);
}

/** A route drawn on the table: the wings fly through its points in order, then do `end` (attack, escort, patrol).
 *  An attack waits at the route's last point until every wing of its `group` is there (draw two arms with the same
 *  group and they strike together, like a pincer you drew yourself). `push`: how hard (left out, each
 *  keeps its own). */
export function runRoute(w: World, wings: Wing[], route: { x: number; z: number }[], end: WingOrder, group: number, push?: Push) {
  launchWings(w, wings);
  for (const g of wings) {
    if (g.craft.length && !alive(g).length) continue;
    if (push) g.push = push;
    g.breaks = !!push;
    if (g.state === "returning") g.state = "out";
    g.order = end; g.later = null; g.approach = "direct";
    const pts = route.map((p) => ({ x: p.x, z: p.z }));
    if (end.k === "attack" && end.targetIs === "ship" && pts.length) {
      g.waypoint = pts.pop()!; g.staged = false; g.group = group; g.route = pts;
      g.groupAt = pts.length ? 1e9 : w.t;
    } else { g.waypoint = null; g.staged = true; g.group = 0; g.route = pts; }
  }
}

/** Move your line: the defense steps deeper or higher, and the wings holding a zone (or out on a press) take their
 *  new bands. */
export function moveLine(w: World, by: -1 | 1) {
  const home = flagship(w);
  const d = nudgeLine(defenseOf(w, "navy"), by);
  w.defense = { ...w.defense, navy: d };
  const held = home ? holding(w, home) : [];
  if (home && held.length) zones(w, held, home);
  say(w, "navy", "Tactical", `Line ${LINE_WORD[d.line]}.`);
}
