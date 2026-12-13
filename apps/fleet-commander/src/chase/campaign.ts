// Chase to the Core: the campaign's map and its rules between battles. A chain of systems ends at the Liberation's Core;
// each system is one battle in three phases (the picket, the line, the anchorage: src/chase/phases.ts). The Core is
// its own three: the line, the Speaker's flagship (an anchorage), then the Director's arrival (src/chase/core.ts). The Liberation
// spools its jump drive the whole time. Catch them and the chase is shortened; let them jump and they rally, and dig
// in at the next system. Between systems you choose how long to refit before jumping after them. Plain data, no DOM.
import * as dm from "@rustybuns/util/dmath";
import { FULL_FLEET, type Fleet } from "../sim/scenarios.ts";
import type { ShipKind } from "../names.ts";
import { REACH } from "../sim/world.ts";

export const CHAIN = ["Pyre", "Vael", "Corvanth", "Hollow", "The Core"] as const;
export const CORE = CHAIN.length - 1;
export const PHASES = ["picket", "line", "anchorage"] as const;
/** The Core's phases: no picket, the Speaker's flagship in the anchorage, and the Director last. */
export const CORE_PHASES = ["line", "anchorage", "director"] as const;
/** The bonus missions offered once between systems (src/chase/mission.ts). */
export const MISSIONS = ["convoy", "rescue"] as const;
export type MissionId = (typeof MISSIONS)[number];
export type PhaseId = (typeof PHASES)[number] | (typeof CORE_PHASES)[number] | MissionId;
/** The phases of a system, in order. */
export const phasesAt = (system: number): readonly PhaseId[] => (system === CORE ? CORE_PHASES : PHASES);
/** The Director's order at the Core: fly the close pass by the star with them, cover it from the star side, or not. */
export const PASSES = ["obey", "cover", "refuse"] as const;
export type Pass = (typeof PASSES)[number];
/** How the chase ends at the Core: what you chose, and whether the record leaves you in command or blamed. */
export interface Ending { pass: Pass; clean: boolean; slips: string[] }
export type Result = "caught" | "crippled" | "escaped";

/** The Liberation carrier's hull, drive and engines as shares of full: what a crippled one carries to the next system. */
export interface Quarry { hull: number; drive: number; engine: number }
/** A hull sailing with you from the next system on, at `hull` (a share of full): one your marines took, or one you
 *  rescued. */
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
  /** How strong the Liberation has rallied. No ceiling: it adds hulls, mines and shields to every system still ahead. */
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
  /** How each system before the Core ended. */
  record: Result[];
  /** What went wrong on the way, one short line each: the record the Duskwing Fleet reads after the Core. */
  slips: string[];
  /** The bonus mission taken and not yet fought. */
  mission: MissionId | null;
  /** The bonus mission has been offered and settled (fought or skipped). */
  missionDone: boolean;
  /** Rally their convoy lost: the next wait gains them this much less. */
  cut: number;
  /** Reach tiers bought at refits, by hull name (`buyReach`): each one grows that hull's guns next battle. */
  reach: Record<string, number>;
  /** Set once the Director is dead. */
  ending: Ending | null;
  outcome: null | "won" | "lost";
  log: string[];
}

export function newChase(seed: number): Chase {
  return {
    seed, system: 0, phase: 0, clock: 0, waves: 0, fleet: structuredClone(FULL_FLEET), quarry: { ...WHOLE }, prizes: [], taken: [], rally: 0,
    warned: false, unready: false, fallback: [], bonus: 0, between: false, last: null, record: [], slips: [], mission: null, missionDone: false, cut: 0, reach: {}, ending: null, outcome: null, log: ["The Liberation is running for the Core."],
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
  /** The Director's phase only: what you chose, and whether you kept the star-side zone if you covered. */
  pass?: { choice: Pass; kept: boolean } | undefined;
  /** A bonus mission only: haulers killed, and the stray if she came out alive. */
  mission?: { kills: number; saved: Prize | null } | undefined;
}

/** Slips a chase can carry and still leave you in command: none. A clean chase is a clean one. */
export const SLIPS_FORGIVEN = 0;

/** How much of a capital ship's drive, engines and hull has to be missing for a jump to count as crippled. */
const CRIPPLED = 0.1;
export const damage = (q: Quarry) => (3 - q.hull - q.drive - q.engine) / 3;

/** The share of the flagship's hull made good on the way from one phase to the next. */
const DAMAGE_CONTROL = 0.15;
/** Fold a finished phase into the campaign. */
export function finishPhase(c: Chase, r: PhaseReport) {
  if (c.outcome) return;
  if (c.mission) return finishMission(c, r);
  const here = CHAIN[c.system], phase = phasesAt(c.system)[c.phase];
  c.clock += r.seconds; c.waves += r.waves; c.fleet = r.fleet; c.fallback = r.fallback; c.bonus = 0;
  c.prizes = r.prizes; c.taken.push(...r.taken);
  const note = (s: string) => c.log.unshift(`${here}: ${s}`);
  for (const p of r.taken) note(`boarded the ${p.name}. She joins you in the next system.`);
  if (r.lost) { c.outcome = "lost"; note("the flagship is gone."); return; }
  const slip = (s: string) => c.slips.push(`${here}: ${s}`);
  if (phase === "director") {
    const pass = r.pass ?? { choice: "refuse", kept: false };
    if (!r.cleared) slip("left before the pass was over");
    if (pass.choice === "cover" && !pass.kept) slip("dropped the star-side zone");
    c.ending = { pass: pass.choice, clean: c.slips.length <= SLIPS_FORGIVEN, slips: [...c.slips] };
    c.outcome = "won";
    note("the Sovereign is gone, and the Director with it.");
    return;
  }
  if (phase === "picket") {
    c.warned = !r.cleared; c.unready = r.inWindow;
    if (!r.cleared) slip("their scouts got away");
    if (r.inWindow) c.bonus = 30;
    note(r.inWindow ? "picket broken fast. The line isn't set." : r.cleared ? "picket broken." : "their scouts got away. The anchorage knows.");
  } else if (phase === "line") {
    if (r.inWindow) { c.waves++; c.bonus = 30; }
    if (!r.cleared) slip("forced the line");
    note(r.inWindow ? "line broken fast. A reinforcement wave is cut off." : r.cleared ? "line broken." : "forced the line. What's left falls back.");
  } else {
    const result: Result = r.caught ? "caught" : damage(r.quarry) >= CRIPPLED ? "crippled" : "escaped";
    c.last = result; c.quarry = result === "crippled" ? r.quarry : { ...WHOLE };
    if (c.system === CORE) {
      // The Speaker's flagship: caught, and the Director comes to see it. Anything less and the Core holds.
      if (result !== "caught") { c.outcome = "lost"; note("the Speaker got away. The Core held."); return; }
      note("the Speaker's flagship is taken. The Director is coming.");
      c.fleet = { ...c.fleet, hull: Math.min(1, c.fleet.hull + DAMAGE_CONTROL) };
      c.phase++;
      return;
    }
    c.record.push(result);
    if (result === "escaped") { c.rally += 2; slip("they jumped whole"); }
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
/** Rally the Liberation gains a watch, and how much of the damage it carries it repairs a watch: engines first, the
 *  hyperdrive slowest. Shields are always back by the next battle. */
const RALLY = 0.5, REPAIR = { engine: 0.14, hull: 0.1, drive: 0.06 };
/** What a watch of their rally costs you, in the same share-of-a-refit units as `refitAt`: where the curves part. */
const THEIR_RATE = 0.08;

/** The system the fleet jumps to next: a catch cuts one out of the chain. */
export const next = (c: Chase) => Math.min(CORE, c.system + (c.last === "caught" ? 2 : 1));

/** How far supply reaches into a system: the share of your losses a long wait would make good. */
const reach = (system: number) => Math.max(0.4, 1.2 - 0.09 * system);

/** The share of your losses made good after `t` watches: fast at first, then slower, and less the deeper you are. */
export const refitAt = (c: Chase, t: number) => reach(next(c)) * (1 - dm.exp(-t));
/** Their rally after `t` watches, on the same scale. Straight, with no ceiling. */
export const rallyAt = (t: number) => THEIR_RATE * t;
/** "Jump in before here": past this many watches they gain more by waiting than you do. */
export const mark = (c: Chase) => Math.max(0, Math.min(WAIT_MAX, dm.log(reach(next(c)) / THEIR_RATE)));

// ---------------------------------------------------------------- the bonus mission between systems

/** The bonus mission is offered once you have fought this many systems. */
export const MISSION_AFTER = 2;
/** Rally each convoy hauler you kill takes off their next wait: half a watch of it. */
export const CONVOY_CUT = 0.5;
/** Between systems, with a bonus mission yours to take or skip. */
export const offered = (c: Chase) => c.between && !c.outcome && !c.mission && !c.missionDone && c.record.length >= MISSION_AFTER;

/** Take the bonus mission: it costs a watch, one more tick of their rally before the next system. */
export function takeMission(c: Chase, id: MissionId) {
  if (!offered(c)) return false;
  c.mission = id; c.rally += RALLY;
  c.log.unshift(id === "convoy" ? "After their convoy. They get a watch to rally." : "After the stray. They get a watch to rally.");
  return true;
}
export function skipMission(c: Chase) { if (offered(c)) c.missionDone = true; }

function finishMission(c: Chase, r: PhaseReport) {
  const id = c.mission!, m = r.mission ?? { kills: 0, saved: null };
  c.mission = null; c.missionDone = true;
  c.fleet = r.fleet; c.prizes = r.prizes; c.taken.push(...r.taken);
  if (r.lost) { c.outcome = "lost"; c.log.unshift("The flagship is gone."); return; }
  if (id === "convoy") {
    c.cut = CONVOY_CUT * m.kills;
    c.log.unshift(m.kills ? `${m.kills} of their haulers caught. Their rally slows.` : "The convoy made the lane.");
  } else if (m.saved) {
    c.prizes.push(m.saved);
    c.log.unshift(`The ${m.saved.name} is ours again. She sails with you.`);
  } else c.log.unshift("The stray is lost.");
}

// ---------------------------------------------------------------- reach, the refit path between systems (#7704)

/** The hulls that sail every battle of the chase: your destroyer and the Anchor (src/chase/phases.ts musters them). */
export const OUR_HULLS = [{ name: "Relentless", kind: "destroyer" }, { name: "Anchor", kind: "frigate" }] as const satisfies readonly { name: string; kind: ShipKind }[];
/** The hulls a refit can grow the reach of: ours, and every prize sailing with us. */
export const refitHulls = (c: Chase): { name: string; kind: ShipKind }[] => [...OUR_HULLS, ...c.prizes.map((p) => ({ name: p.name, kind: p.kind }))];
/** A hull's reach tier (0 to `REACH.top`). */
export const reachTier = (c: Chase, name: string) => c.reach[name] ?? 0;
/** Buy a hull its next reach tier between systems. It costs a watch on their clock: they rally, and patch the
 *  carrier, as if you had waited one more. False when it can't be bought (not between systems, at the top, no hull). */
export function buyReach(c: Chase, name: string) {
  const tier = reachTier(c, name);
  if (!c.between || c.outcome || c.mission || tier >= REACH.top || !refitHulls(c).some((h) => h.name === name)) return false;
  c.reach[name] = tier + 1;
  c.rally += RALLY;
  const q = c.quarry;
  c.quarry = { hull: Math.min(1, q.hull + REPAIR.hull), drive: Math.min(1, q.drive + REPAIR.drive), engine: Math.min(1, q.engine + REPAIR.engine) };
  c.log.unshift(`The ${name}'s guns refit to reach ${"I".repeat(tier + 1)}. They get a watch.`);
  return true;
}

/** Wait `t` watches, then jump after them. */
export function jump(c: Chase, t: number) {
  if (!c.between || c.outcome || c.mission) return;
  skipMission(c);
  const wait = Math.max(0, Math.min(WAIT_MAX, t)), k = refitAt(c, wait), toward = (v: number, full: number) => v + (full - v) * k;
  const f = c.fleet;
  c.fleet = {
    hull: Math.min(1, toward(f.hull, 1)),
    reserve: Math.round(toward(f.reserve, FULL_FLEET.reserve)),
    wings: f.wings.map((g, i) => ({ role: g.role, craft: Math.round(toward(g.craft, FULL_FLEET.wings[i].craft)) })),
  };
  const q = c.quarry;
  c.quarry = { hull: Math.min(1, q.hull + REPAIR.hull * wait), drive: Math.min(1, q.drive + REPAIR.drive * wait), engine: Math.min(1, q.engine + REPAIR.engine * wait) };
  c.rally = Math.max(0, c.rally + RALLY * wait - c.cut); c.cut = 0;
  c.prizes.push(...c.taken.map((p) => ({ ...p, hull: PRIZE_HULL })));
  c.taken = [];
  c.system = next(c);
  c.phase = 0; c.clock = 0; c.waves = 0; c.warned = false; c.unready = false; c.fallback = []; c.bonus = 0; c.between = false;
  // The Core has no picket to warn it: its line goes up in a hurry, as one is caught unready, and the fleet comes in
  // with the focus a fast picket earns.
  if (c.system === CORE) { c.unready = true; c.bonus = 30; }
  c.log.unshift(`The fleet jumps to ${CHAIN[c.system]} after ${wait.toFixed(1)} watches.`);
}

/** Break off: whatever phase you are in, they have the time to jump. */
export function retreat(c: Chase, r: PhaseReport) {
  if (c.mission) return finishMission(c, { ...r, cleared: false, mission: { kills: r.mission?.kills ?? 0, saved: null } });
  // Leaving the Director's pass: the Liberation still gets them, and the record says you left.
  if (phasesAt(c.system)[c.phase] === "director") return finishPhase(c, { ...r, cleared: false });
  const at = phasesAt(c.system).indexOf("anchorage"), q = c.phase === at ? r.quarry : c.quarry;
  c.phase = at;
  finishPhase(c, { ...r, cleared: false, caught: false, quarry: q });
}
