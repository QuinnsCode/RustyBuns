// The test job: a wing in today's Fleet battle picks what to do, every three seconds. The ships, the yards and the rules
// stay as they are; only who gives the wings their orders changes. A test bed, not a change to the game.
import * as dm from "@rustybuns/util/dmath";
import { autoCommander, navyCaptains, rimAdmiral, rimCaptains, rimTenders, rimYards, sharpMicro } from "../../src/sim/ai.ts";
import { groundBrain } from "../../src/sim/ground.ts";
import { courier, runPlay } from "../../src/sim/plays.ts";
import { battle, quickGround } from "../../src/sim/scenarios.ts";
import { CRAFT, alive, flagship, gunRange, onDeck, sees, ship, step, type Ship, type Wing, type World } from "../../src/sim/world.ts";
import { scored, type Choice, type Facts, type Mind, type Option, type Reads, type Rule } from "./decide.ts";

type Side = Ship["side"];
const KINDS = ["strike", "stern", "hunt", "guard", "band", "ride", "home", "wait"] as const;
type Kind = (typeof KINDS)[number];
export const READS: Reads = {
  see: ["size", "armour", "fish", "on deck", "bomber", "escort", "home hurt", "danger", "outnumbered", "late", "we must escape"],
  kinds: KINDS,
  facts: ["near", "worth", "hurt", "helped", "covered", "edge", "same", "our ship near", "their bomber"],
  hidden: 16,
};

const THINK = 3;
/** Where a fact about distance runs out: the width of the battle, near enough. */
const FAR = 2600;
/** How close counts as beside something. */
const BESIDE = 500;
const cap = (v: number) => Math.min(1, Math.max(0, v));
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => dm.hypot(a.x - b.x, a.z - b.z);
const flying = (g: Wing) => g.state === "out" && alive(g).length > 0;
const WORTH: Partial<Record<Ship["kind"], number>> = { carrier: 0.9, destroyer: 0.9, dreadnought: 1, station: 0.6, cruiser: 0.5, bulwark: 0.6, frigate: 0.3, corvette: 0.25 };
/** The ship the battle turns on: a carrier about to jump away, or your flagship. */
const key = (w: World, s: Ship) => s.id === w.flagship || (!!s.core?.spool && s.core.drive > 0 && !s.core.jumped);
/** 1 for that ship, and half of its own worth for the rest while there is one. */
const worth = (w: World, s: Ship) => (key(w, s) ? 1 : (WORTH[s.kind] ?? 0.2) * (w.ships.some((o) => !o.dead && o.side === s.side && key(w, o)) ? 0.5 : 1));

/** What is remembered between thoughts: what each wing is on, by its option's id, and the ships each side has ever seen.
 *  A carrier behind a moon is still there: without that, a strike turned round the moment it lost sight of her. */
interface Memory { doing: Map<number, string>; known: Record<Side, Set<number>> }

/** What a wing can see of itself and its side. */
function look(w: World, g: Wing, home: Ship): Facts {
  const live = alive(g), k = w.scale.spread;
  const foes = w.wings.filter((o) => o.side !== g.side && flying(o) && sees(w, g.side, o.id)), ours = w.wings.filter((o) => o.side === g.side && flying(o));
  const share = (sum: number, full: number) => (g.craft.length ? cap(sum / Math.max(1, live.length * full)) : 1);
  return {
    size: g.craft.length ? cap(live.length / Math.max(1, g.size)) : 1,
    armour: share(live.reduce((a, c) => a + c.hp, 0), CRAFT[g.role].hp),
    fish: g.role === "bomber" ? share(live.reduce((a, c) => a + c.torps, 0), CRAFT.bomber.torps) : 0,
    "on deck": onDeck(g) ? 1 : 0, bomber: g.role === "bomber" ? 1 : 0, escort: g.role === "escort" ? 1 : 0,
    "home hurt": cap(1 - home.hull / home.hullMax),
    danger: cap(foes.filter((o) => gap(o, home) < 2 * BESIDE * k).reduce((a, o) => a + (o.role === "bomber" ? 0.4 : 0.15), 0)),
    outnumbered: foes.length / Math.max(1, foes.length + ours.length),
    late: cap(w.t / w.limit),
    "we must escape": w.ships.some((s) => !s.dead && s.side === g.side && !!s.core?.spool) ? 1 : 0,
  };
}

/** What a wing can do now. Only at wings its side can see, and ships it has seen. */
function options(w: World, g: Wing, home: Ship, { doing, known }: Memory): Option[] {
  const k = w.scale.spread, out: Option[] = [], now = doing.get(g.id);
  const friends = w.wings.filter((o) => o.side === g.side && o.id !== g.id), foes = w.wings.filter((o) => o.side !== g.side && flying(o) && sees(w, g.side, o.id));
  const add = (kind: Kind, target: number, at: { x: number; z: number }, facts: Facts = {}) => {
    const id = `${kind}:${target}`, on = target ? friends.filter((o) => doing.get(o.id)?.endsWith(`:${target}`)).length : 0;
    const cover = foes.filter((o) => o.role !== "bomber" && o.id !== target && gap(o, at) < BESIDE * k).length;
    out.push({ id, kind, facts: { near: 1 - cap(gap(g, at) / (FAR * k)), helped: cap(on / 4), covered: cap(cover / 4), same: id === now ? 1 : 0, "our ship near": 1 - cap((gap(home, at) - gunRange(w, home)) / (2 * BESIDE * k * 1.8)), ...facts } });
  };
  if (g.role === "bomber") {
    const ships = w.ships.filter((s) => !s.dead && s.side !== g.side && known[g.side].has(s.id)).sort((a, b) => worth(w, b) - worth(w, a) || a.id - b.id).slice(0, 5);
    for (const s of ships) {
      const facts = { worth: worth(w, s), hurt: cap(1 - s.hull / s.hullMax) };
      add("strike", s.id, s, facts);
      if (s.core && s.core.drive > 0) add("stern", s.id, s, facts);
    }
  } else {
    for (const o of foes.sort((a, b) => gap(a, g) - gap(b, g) || a.id - b.id).slice(0, 5)) add("hunt", o.id, o, { edge: cap(CRAFT[g.role].vs[o.role] / 1.8), hurt: cap(1 - alive(o).length / Math.max(1, o.size)), "their bomber": o.role === "bomber" ? 1 : 0 });
    for (const o of friends) if (o.role === "bomber" && flying(o)) add("ride", o.id, o);
    add("guard", home.id, home); add("band", 0, home);
  }
  add(onDeck(g) ? "wait" : "home", 0, home);
  return out;
}

/** The order, given the way today's captains give theirs. */
function act(w: World, g: Wing, o: Option) {
  const target = Number(o.id.slice(o.id.indexOf(":") + 1));
  if (o.kind === "strike" || o.kind === "hunt") runPlay(w, "torpedo-run", [g], target);
  else if (o.kind === "stern") runPlay(w, "hammer-anvil", [g], target);
  else if (o.kind === "guard") runPlay(w, "screen", [g]);
  else if (o.kind === "band") runPlay(w, "zone", [g]);
  else if (o.kind === "home") runPlay(w, "recall", [g]);
  else if (o.kind === "ride") { runPlay(w, "screen", [g]); g.order = { k: "escort", target, targetIs: "wing" }; }
}

/** One wing's thought, for whoever is watching. */
export interface Thought { t: number; wing: Wing; see: Facts; can: Option[]; choice: Choice; changed: boolean }
type Watch = (s: Thought) => void;

/** One side's wings think with `mind`: each every `THINK` seconds, in turn. */
function wingsThink(w: World, side: Side, mind: Mind, memory: Memory, watch?: Watch) {
  const { doing, known } = memory;
  for (const s of w.ships) if (s.side !== side && !known[side].has(s.id) && sees(w, side, s.id)) known[side].add(s.id);
  for (const g of w.wings) {
    if (g.side !== side || g.role === "scout" || g.dive) continue;
    const deck = onDeck(g);
    if (g.state === "launching" && !deck) continue;
    if (g.state !== "out" && !deck || (g.craft.length > 0 && !alive(g).length)) { doing.delete(g.id); continue; }
    if (deck) doing.delete(g.id);
    const at = w.t + g.id * 0.7;
    if (Math.floor(at / THINK) === Math.floor((at - 0.1) / THINK)) continue;
    const home = ship(w, g.home) ?? w.ships.find((s) => !s.dead && s.side === side);
    if (!home) continue;
    const see = look(w, g, home), can = options(w, g, home, memory), choice = mind(see, can);
    if (!choice) continue;
    const changed = choice.option.kind !== "wait" && doing.get(g.id) !== choice.option.id;
    watch?.({ t: w.t, wing: g, see, can, choice, changed });
    if (!changed) continue;
    act(w, g, choice.option);
    doing.set(g.id, choice.option.id);
  }
}

/** Who gives the wings their orders: today's code (`book`, or `sharp` for your side), nobody, or a mind. */
export type Hands = "book" | "sharp" | "none" | Mind;
export interface Fight { seed: number; strength: number; temper: World["rimTemper"] }
/** `flagship`: your hull left, 0 to 1. `quarry`: what is left of the carrier's hull and drive, 0 to 1. */
export interface Result { outcome: "win" | "loss" | "draw"; t: number; flagship: number; quarry: number; lost: number; downed: number }

/** One battle to its end. Your ships are moved by today's plain commander (`sharp` moves its own), theirs by today's
 *  captains, who are shown no wings of their own while a mind flies them. */
export function fight(f: Fight, navy: Hands, rim: Hands, watch?: Watch): Result {
  const w = battle({ ...f, kind: "assault", ground: quickGround(f.seed) }), memory: Memory = { doing: new Map(), known: { navy: new Set(), rim: new Set() } };
  const captains = (o: World) => {
    if (rim === "book" || rim === "sharp") return rimCaptains(o);
    const all = o.wings;
    o.wings = all.filter((g) => g.side !== "rim");
    try { rimCaptains(o); } finally { o.wings = all; }
    if (rim !== "none") wingsThink(o, "rim", rim, memory, watch);
  };
  const brains = [groundBrain, courier, rimAdmiral, rimYards, rimTenders, captains, navyCaptains];
  for (let i = 0; i < 6100 && !w.outcome; i++) {
    if (navy === "book") autoCommander(w);
    else if (navy === "sharp") sharpMicro(w);
    else { autoCommander(w, "torpedo-run", "never"); if (navy !== "none") wingsThink(w, "navy", navy, memory, watch); }
    step(w, brains);
  }
  const fl = flagship(w), q = w.ships.find((s) => s.core?.spool), drive = q?.core ? q.core.drive / Math.max(1, q.core.driveMax) : 0;
  return { outcome: w.outcome ?? "draw", t: w.t, flagship: fl ? cap(fl.hull / fl.hullMax) : 0, quarry: !q || q.dead ? 0 : cap((q.hull / q.hullMax + drive) / 2), lost: w.stats.navyCraftLost, downed: w.stats.rimCraftLost };
}

// ---- The hand-written mind: plain rules a maker can read and change.
const BOMBS = ["strike", "stern"], FIGHTS = ["hunt", "guard", "band", "ride"];
export const RULES: Rule[] = [
  { for: BOMBS, why: "torpedoes aboard", by: (me) => me("fish") - 0.4 },
  { for: BOMBS, why: "worth sinking", by: (_, it) => it("worth") * 1.2 },
  { for: BOMBS, why: "nearly gone", by: (_, it) => it("hurt") * 0.4 },
  { for: BOMBS, why: "our ship covers the way in", by: (_, it) => it("our ship near") * 0.5 },
  { for: BOMBS, why: "too far to go alone", by: (_, it) => (it("our ship near") - 1) * 1.6 },
  { for: BOMBS, why: "others are on it too", by: (_, it) => it("helped") * 0.5 },
  { for: BOMBS, why: "their fighters are over it", by: (_, it) => it("covered") * -0.6 },
  { for: ["stern"], why: "its drive is at the stern", by: () => 0.2 },
  { for: ["hunt"], why: "good against that kind", by: (_, it) => it("edge") * 0.6 },
  { for: ["hunt"], why: "it carries torpedoes", by: (_, it) => it("their bomber") * 0.5 },
  { for: ["hunt"], why: "close by", by: (_, it) => it("near") * 0.6 },
  { for: ["hunt"], why: "too far from our ship", by: (_, it) => (it("our ship near") - 1) * 0.6 },
  { for: ["hunt", "ride", "guard"], why: "others have it", by: (_, it) => it("helped") * -0.6 },
  { for: ["guard", "band"], why: "home is in danger", by: (me) => me("danger") * 0.9 },
  { for: ["guard", "band"], why: "home is hurt", by: (me) => me("home hurt") * 0.3 },
  { for: ["ride"], why: "our bombers need company", by: (me, it) => 0.7 + me("escort") * 0.3 + it("covered") * 0.3 },
  { for: FIGHTS, why: "fit to fight", by: (me) => (me("size") + me("armour")) * 0.25 },
  { for: ["home"], why: "shot up", by: (me) => (1 - me("armour")) * 1.4 + (1 - me("size")) * 0.5 },
  { for: ["home"], why: "nothing left to throw", by: (me) => me("bomber") * (1 - me("fish")) * 2 },
  { for: ["wait"], why: "safer on deck until it matters", by: (me) => 0.9 - me("late") * 0.6 + me("bomber") * 0.4 },
  { for: [...BOMBS, ...FIGHTS], why: "already on it", by: (_, it) => it("same") * 0.3 },
];
export const byHand = scored(RULES);
