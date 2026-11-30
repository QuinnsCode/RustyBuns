// Chase to the Core: the campaign's map and its rules between battles. A chain of systems ends at the Compact's Core;
// each system is one battle in three phases (the picket, the line, the anchorage: src/chase/phases.ts). The Compact
// spools its jump drive the whole time. Catch them and the chase is shortened; let them jump and they rally, and dig
// in at the next system. Between systems you choose how long to refit before jumping after them. Plain data, no DOM.
import { FULL_FLEET, type Fleet } from "../sim/scenarios.ts";
import type { ShipKind } from "../names.ts";

export const CHAIN = ["Pyre", "Vael", "Corvanth", "Hollow", "The Core"] as const;
export const CORE = CHAIN.length - 1;
export const PHASES = ["picket", "line", "anchorage"] as const;
export type PhaseId = (typeof PHASES)[number];
export type Result = "caught" | "crippled" | "escaped";

/** The Compact carrier's hull, drive and engines as shares of full: what a crippled one carries to the next system. */
export interface Quarry { hull: number; drive: number; engine: number }
/** A Compact hull your marines took: it sails with you from the next system on, at `hull` (a share of full). */
export interface Prize { kind: ShipKind; name: string; hull: number }
/** A prize joins at this share of her hull, her hangar empty. */
export const PRIZE_HULL = 0.3;
const WHOLE: Quarry = { hull: 1, drive: 1, engine: 1 };

export interface Chase {
  seed: number; system: number; phase: number;
  /** Seconds fought in this system: both of its clocks (patch and reinforce) run on it, through every phase. */
  clock: number;
  /** Reinforcement waves this system has already sent (or that you made them skip). */
  waves: number;
  fleet: Fleet; quarry: Quarry;
  /** Prizes sailing with you, and those taken in this system (they join at the next). */
  prizes: Prize[]; taken: Prize[];
  /** How strong the Compact has rallied. No ceiling: it adds hulls, mines and shields to every system still ahead. */
  rally: number;
  /** Their scouts got away from the picket: the jump bar at the anchorage starts early. */
  warned: boolean;
  /** You broke the picket inside its window: the line hasn't finished setting up. */
  unready: boolean;
  /** Hulls left alive in a phase you pushed past: they fall back to the next one. */
  fallback: ShipKind[];
  /** Focus a planned phase earned, handed to the next battle. */
  bonus: number;
  /** The system is over and the fleet is choosing when to jump. */
  between: boolean;
  last: Result | null;
  outcome: null | "won" | "lost";
  log: string[];
}

export function newChase(seed: number): Chase {
  return {
    seed, system: 0, phase: 0, clock: 0, waves: 0, fleet: structuredClone(FULL_FLEET), quarry: { ...WHOLE }, prizes: [], taken: [], rally: 0,
    warned: false, unready: false, fallback: [], bonus: 0, between: false, last: null, outcome: null, log: ["The Compact is running for the Core."],
  };
}

/** What a phase leaves behind (src/chase/phases.ts reads it off the battle). */
export interface PhaseReport {
  seconds: number; waves: number;
  /** The phase's objective was met (not timed out). */
  cleared: boolean;
  /** Cleared inside the phase's window. */
  inWindow: boolean;
  fleet: Fleet; fallback: ShipKind[];
  quarry: Quarry;
  /** The anchorage only. */
  caught: boolean;
  /** Your flagship is gone. */
  lost: boolean;
  /** Your prizes still afloat, and the hulls your marines took in this phase. */
  prizes: Prize[]; taken: Prize[];
}

/** How much of a capital ship's drive, engines and hull has to be missing for a jump to count as crippled. */
const CRIPPLED = 0.1;
export const damage = (q: Quarry) => (3 - q.hull - q.drive - q.engine) / 3;

/** The share of the flagship's hull made good on the way from one phase to the next. */
const DAMAGE_CONTROL = 0.15;
/** Fold a finished phase into the campaign. */
export function finishPhase(c: Chase, r: PhaseReport) {
  if (c.outcome) return;
  const here = CHAIN[c.system], phase = PHASES[c.phase];
  c.clock += r.seconds; c.waves += r.waves; c.fleet = r.fleet; c.fallback = r.fallback; c.bonus = 0;
  c.prizes = r.prizes; c.taken.push(...r.taken);
  const note = (s: string) => c.log.unshift(`${here}: ${s}`);
  for (const p of r.taken) note(`boarded the ${p.name}. She joins you in the next system.`);
  if (r.lost) { c.outcome = "lost"; note("the flagship is gone."); return; }
  if (phase === "picket") {
    c.warned = !r.cleared; c.unready = r.inWindow;
    if (r.inWindow) c.bonus = 30;
    note(r.inWindow ? "picket broken fast. The line isn't set." : r.cleared ? "picket broken." : "their scouts got away. The anchorage knows.");
  } else if (phase === "line") {
    if (r.inWindow) { c.waves++; c.bonus = 30; }
    note(r.inWindow ? "line broken fast. A reinforcement wave is cut off." : r.cleared ? "line broken." : "forced the line. What's left falls back.");
  } else {
    const result: Result = r.caught ? "caught" : damage(r.quarry) >= CRIPPLED ? "crippled" : "escaped";
    c.last = result; c.quarry = result === "crippled" ? r.quarry : { ...WHOLE };
    if (c.system === CORE) { c.outcome = result === "caught" ? "won" : "lost"; note(result === "caught" ? "the Compact's Core is yours." : "the Core held. The chase is over."); return; }
    if (result === "escaped") c.rally += 2;
    if (result === "caught") c.rally = Math.max(0, c.rally - 2);
    c.between = true;
    note(result === "caught" ? "caught them. The chase is shorter." : result === "crippled" ? "they jumped, hurt." : "they jumped whole, and will rally.");
    return;
  }
  // Between phases the damage parties get a moment.
  c.fleet = { ...c.fleet, hull: Math.min(1, c.fleet.hull + DAMAGE_CONTROL) };
  c.phase++;
}

// ---------------------------------------------------------------- the race between systems

/** The longest you can wait, in watches. */
export const WAIT_MAX = 8;
/** Rally the Compact gains a watch, and how much of the damage it carries it repairs a watch: engines first, the
 *  hyperdrive slowest. Shields are always back by the next battle. */
const RALLY = 0.5, REPAIR = { engine: 0.14, hull: 0.1, drive: 0.06 };
/** What a watch of their rally costs you, in the same share-of-a-refit units as `refitAt`: where the curves part. */
const THEIR_RATE = 0.08;

/** The system the fleet jumps to next: a catch cuts one out of the chain. */
export const next = (c: Chase) => Math.min(CORE, c.system + (c.last === "caught" ? 2 : 1));

/** How far supply reaches into a system: the share of your losses a long wait would make good. */
const reach = (system: number) => Math.max(0.4, 1.2 - 0.09 * system);

/** The share of your losses made good after `t` watches: fast at first, then slower, and less the deeper you are. */
export const refitAt = (c: Chase, t: number) => reach(next(c)) * (1 - Math.exp(-t));
/** Their rally after `t` watches, on the same scale. Straight, with no ceiling. */
export const rallyAt = (t: number) => THEIR_RATE * t;
/** "Jump in before here": past this many watches they gain more by waiting than you do. */
export const mark = (c: Chase) => Math.max(0, Math.min(WAIT_MAX, Math.log(reach(next(c)) / THEIR_RATE)));

/** Wait `t` watches, then jump after them. */
export function jump(c: Chase, t: number) {
  if (!c.between || c.outcome) return;
  const wait = Math.max(0, Math.min(WAIT_MAX, t)), k = refitAt(c, wait), toward = (v: number, full: number) => v + (full - v) * k;
  const f = c.fleet;
  c.fleet = {
    hull: Math.min(1, toward(f.hull, 1)),
    reserve: Math.round(toward(f.reserve, FULL_FLEET.reserve)),
    wings: f.wings.map((g, i) => ({ role: g.role, craft: Math.round(toward(g.craft, FULL_FLEET.wings[i].craft)) })),
  };
  const q = c.quarry;
  c.quarry = { hull: Math.min(1, q.hull + REPAIR.hull * wait), drive: Math.min(1, q.drive + REPAIR.drive * wait), engine: Math.min(1, q.engine + REPAIR.engine * wait) };
  c.rally += RALLY * wait;
  c.prizes.push(...c.taken.map((p) => ({ ...p, hull: PRIZE_HULL })));
  c.taken = [];
  c.system = next(c);
  c.phase = 0; c.clock = 0; c.waves = 0; c.warned = false; c.unready = false; c.fallback = []; c.bonus = 0; c.between = false;
  c.log.unshift(`The fleet jumps to ${CHAIN[c.system]} after ${wait.toFixed(1)} watches.`);
}

/** Break off: whatever phase you are in, they have the time to jump. */
export function retreat(c: Chase, r: PhaseReport) {
  const q = c.phase === PHASES.indexOf("anchorage") ? r.quarry : c.quarry;
  c.phase = PHASES.indexOf("anchorage");
  finishPhase(c, { ...r, cleared: false, caught: false, quarry: q });
}
