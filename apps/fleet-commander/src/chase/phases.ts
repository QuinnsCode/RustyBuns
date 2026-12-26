// A system's battle, phase by phase, as data on the seeded sim: what's there, what wins it, and what comes next. Two
// clocks run through all three (campaign.ts holds the system's time): PATCH, when their defences repair (shields,
// then hull and engines, the drive last), and REINFORCE, when a wave comes up the lane. At the anchorage their carrier
// spools its jump drive, and once hurt it runs for the redoubt to buy spool time.
import * as dm from "@rustybuns/util/dmath";
import type { Role, ShipKind } from "../names.ts";
import { brains, sharpMicro, strikeIn } from "../sim/ai.ts";
import type { AnomalyPlan } from "../sim/anomalies.ts";
import { layGround } from "../sim/ground.ts";
import { runPlay, wingsOf, type PlayId } from "../sim/plays.ts";
import type { Fleet } from "../sim/scenarios.ts";
import { CHASE_MAP, HULL, START_SUPPLY, addShip, addWing, alive, boardable, emptyWorld, flagship, fx, hitCraft, hitShip, nextCall, reachAt, say, ship, spool, step, type Brain, type Ship, type Wave, type World } from "../sim/world.ts";
import { CORE, CHAIN, OUR_HULLS, finishPhase, reachTier, phasesAt, type Chase, type MissionId, type PhaseId, type PhaseReport, type Prize, type Quarry } from "./campaign.ts";
import { STAR, coreRules, directorPhase, passOf, type CoreState } from "./core.ts";
import { missionReport, missionRules, missionSetup, type MissionState } from "./mission.ts";

export const PHASE: Record<PhaseId, { name: string; goal: string; limit: number; window: number }> = {
  picket: { name: "Picket", goal: "Break their screen. Leave it alive and its scouts warn the anchorage.", limit: 150, window: 45 },
  line: { name: "The Line", goal: "Break the station. Mines, a bulwark and whatever fell back hold it.", limit: 210, window: 90 },
  anchorage: { name: "Anchorage", goal: "Kill the drive before the jump bar fills, then finish them.", limit: 330, window: 0 },
  director: { name: "The Director", goal: "Hold the Core's edge. The Director is coming, with an order.", limit: 240, window: 0 },
  // The bonus missions between systems (src/chase/mission.ts): about two minutes each.
  convoy: { name: "Convoy raid", goal: "Catch their supply haulers before they make the lane. Each one slows their rally.", limit: 120, window: 0 },
  rescue: { name: "Rescue", goal: "The Steadfast is adrift. Break the corvettes closing on her and she joins you.", limit: 120, window: 0 },
};
/** A phase's name and goal where it is fought: at the Core the anchorage is the Speaker's flagship. */
export const phaseSpec = (system: number, id: PhaseId) => (system === CORE && id === "anchorage" ? { ...PHASE.anchorage, name: "The Speaker", goal: "The Speaker's flagship. Kill her drive, then take her." } : PHASE[id]);
export const PATCH_EVERY = 70;
/** The system clock's reinforcement times: the first, then one every `every` seconds. */
export const REINFORCE = { first: 110, every: 80 };
export const waveAt = (n: number) => REINFORCE.first + REINFORCE.every * n;
/** Seconds the carrier takes to spool, the head start a warning gives it, and what the Speaker adds at the Core. On the
 *  big map a strike is a long trip, so these are tuned with the drive in TUNE against scripts/balance.ts (#6889). */
export const SPOOL = { time: 190, warned: 80, core: 20 };
/** How far out your flagship drops in, on the chart: 1100 everywhere, but closer at the Speaker's anchorage, where the
 *  Core's patch clock otherwise lands on whoever broke its line fastest. */
const DROP = { out: 1100, speaker: 800 };
/** How long after her engines die (and the cornered cat has had its say) a drifting carrier counts as taken. */
const BOARD = 25;
/** How much tougher the carrier you chase is than a line carrier: her hull, shields and drive. A tough drive makes a
 *  drive kill a run of strikes, not one, so sharp stern strikes beat plain ones by a margin, not a few seconds. */
const TUNE = { hull: 2, shield: 3, drive: 3 };
/** The rally at which a bulwark stands over the anchorage. */
const BULWARK_RALLY = 3;
const MINE = { dmg: 380, bypass: 0.45, trigger: 80, craft: 0.6 };

export interface PhaseState {
  id: PhaseId; system: number;
  /** The hulls that have to go for the phase to be cleared. */
  goal: number[];
  quarry: number;
  /** System seconds when this phase began, and how many of its waves had come. */
  from: number; waves: number;
  patches: number;
  mines: { x: number; z: number }[];
  redoubt: { x: number; z: number };
  running: boolean; adrift: number;
  /** Your prizes in this battle. */
  prizes: number[];
  /** The Director's phase at the Core (src/chase/core.ts). */
  core?: CoreState;
  /** A bonus mission between systems (src/chase/mission.ts). */
  mission?: MissionState;
}

/** What is strange about each system down the chain, one new kind in each: the Pyre's heat, the wrecks of Vael, Corvanth's
 *  storm, the dark at Hollow, and the Core's own star. The bonus missions are run past a nebula. */
export const STRANGE = ["thermal", "wreck", "storm", "hole", "flare"] as const;
/** Where it lies, phase by phase, off the straight road at them. */
const STRANGE_AT = [{ x: -250, z: 560 }, { x: -200, z: -900 }, { x: 330, z: 800 }];
/** The convoy runs through its nebula on the way to the lane; the rescue's lies north of the fight, to hide in. */
const PAST: Record<MissionId, { x: number; z: number }> = { convoy: { x: 520, z: -640 }, rescue: { x: -150, z: -700 } };
export function strangeAt(system: number, phase: number, mission: MissionId | null): AnomalyPlan {
  const at = mission ? PAST[mission] : STRANGE_AT[phase % STRANGE_AT.length], kind = mission ? "nebula" : STRANGE[system], sun = kind === "flare";
  return { kind, x: (sun ? STAR.x : at.x * K), z: (sun ? STAR.z : at.z * K), ...(sun ? { r: STAR.core } : {}), nature: kind === "wreck" && phase === 1 ? "salvage" : "live", first: 25, every: 160, ...(kind === "storm" ? { drift: { x: 6, z: phase === 1 ? 12 : -12 } } : {}) };
}

const phases = new WeakMap<World, PhaseState>();
/** A phase's chart, laid out on the big map (#6823): everything a capital ship does is that much bigger. */
const K = CHASE_MAP.spread;
export const phaseOf = (w: World) => phases.get(w);

function theirs(w: World, kind: ShipKind, name: string, x: number, z: number, wings: Role[], auto = true): Ship {
  const s = addShip(w, "rim", kind, name, x * K, z * K, Math.PI, auto);
  wings.forEach((r, i) => addWing(w, s, r, nextCall(w, "rim"), r === "bomber" ? 4 : 5, 4 + i * 3));
  return s;
}

/** The wave that comes `n`th in a system, `at` seconds into a phase: bigger the more they have rallied. */
function wave(n: number, at: number, rally: number): Wave {
  const ships: Wave["ships"] = [{ kind: "corvette", wings: n % 2 ? ["bomber"] : ["interceptor"] }];
  if (n % 2) ships.push({ kind: "cruiser", wings: ["bomber"] });
  for (let i = 0; i < Math.floor(rally / 3); i++) ships.push({ kind: "corvette", wings: ["interceptor"] });
  return { at, done: false, ships };
}

const NAMES = ["Free Wind", "Unbowed", "Kindred", "Long Night", "Last Harvest", "Stonebreak", "Tallowmere", "Open Hand"];

/** The battle for the campaign's current phase. */
export function phaseWorld(c: Chase): World {
  const id = c.mission ?? phasesAt(c.system)[c.phase], spec = phaseSpec(c.system, id), rally = Math.floor(c.rally), core = c.system === CORE;
  const w = emptyWorld((c.seed + c.system * 977 + (c.mission ? 7919 : c.phase * 131)) >>> 0);
  w.scale = CHASE_MAP;
  w.rimTemper = "cagey";
  w.layers = true;
  // The hunt (#6901): decks hold until launched and open space wears a wave, as on every big-map battle.
  w.hunt = true;
  w.limit = spec.limit + 60;
  w.supply = { navy: START_SUPPLY, rim: START_SUPPLY };
  const redoubt = { x: 2100, z: -150 };
  // The planet is only scenery here, and the point their captains fall back round: it has no base worth raking.
  w.planet = { name: CHAIN[c.system], x: 2900 * K, z: -300 * K, r: 420, base: 1e9, baseMax: 1e9 };
  w.lane = { x: -150 * K, z: 1250 * K };
  w.focus = Math.min(100, w.focus + c.bonus);
  muster(w, c, core && id === "anchorage" ? DROP.speaker : DROP.out);
  // Your prizes: low in the water and no hangar, they keep station on the flagship.
  const prizes = c.prizes.map((z, i) => {
    const s = addShip(w, "navy", z.kind, z.name, -1200 * K, (-340 - i * 220) * K, 0, false);
    s.hull = s.hullMax * z.hull;
    s.reach = reachAt(reachTier(c, z.name));
    s.order = { k: "guard", target: w.flagship };
    return s.id;
  });

  const p: PhaseState = { id, system: c.system, goal: [], quarry: 0, from: c.clock, waves: c.waves, patches: Math.floor(c.clock / PATCH_EVERY), mines: [], redoubt: { x: redoubt.x * K, z: redoubt.z * K }, running: false, adrift: 0, prizes };
  let n = 0;
  const name = () => NAMES[n++ % NAMES.length] + (n > NAMES.length ? " II" : "");
  const add = (kind: ShipKind, x: number, z: number, wings: Role[] = [], auto = true) => theirs(w, kind, name(), x, z, wings, auto);

  if (id === "picket") {
    // A thin screen that holds off and shoots: kill it all before it matters.
    const count = 4 + Math.floor(rally / 2);
    for (let i = 0; i < count; i++) p.goal.push(add("corvette", 150 + (i % 3) * 320, (i - (count - 1) / 2) * 360, i < 2 || i % 2 ? ["interceptor"] : [], false).id);
  } else if (id === "line") {
    const station = theirs(w, "station", `Bastion of ${CHAIN[c.system]}`, 750, -100, ["interceptor"]);
    p.goal.push(station.id);
    const bulwark = add("bulwark", 520, 260, ["escort"]);
    if (c.unready) { bulwark.shield = 0; station.shield *= 0.5; }
    else for (let i = 0; i < 5 + rally; i++) p.mines.push({ x: -260 * K + (i % 3) * 110 * K, z: -500 * K + ((i * 230) % 1000) * K });
    add("corvette", 650, -520, ["interceptor"]);
    for (let i = 0; i < Math.floor(rally / 3); i++) add("cruiser", 900, 420 - i * 260, ["bomber"]);
  } else if (c.mission) {
    p.mission = missionSetup(w, c.mission, add);
    p.goal.push(...p.mission.goal);
    p.from = 0; p.patches = 0;
  } else if (id === "director") {
    const d = directorPhase(w, (kind, x, z, wings) => add(kind, x, z, wings), { x: redoubt.x, z: redoubt.z + 260 });
    p.core = d.core; p.goal.push(...d.goal);
  } else {
    const q = theirs(w, "carrier", core ? "Open Hand" : "Hearthfire", core ? 1000 : 850, 150, [], false);
    q.reserve = 4 + rally * 2;
    q.shield = q.shieldMax = q.shieldMax * TUNE.shield * (1 + 0.08 * c.rally);
    q.hullMax *= TUNE.hull;
    q.hull = q.hullMax * c.quarry.hull;
    const k = q.core!;
    k.driveMax *= TUNE.drive;
    k.drive = k.driveMax * c.quarry.drive; k.engine = k.engineMax * c.quarry.engine;
    k.surge = ["interceptor", "bomber", "interceptor"];
    // At the Core there is nowhere further to run, but a drive left alone still takes them out of reach.
    spool(q, SPOOL.time + (core ? SPOOL.core : 0));
    if (c.warned) k.spooled = SPOOL.warned;
    for (const [role, order] of [["interceptor", "guard"], ["bomber", "strike"]] as const) {
      const g = addWing(w, q, role, nextCall(w, "rim"), role === "bomber" ? 4 : 5, order === "guard" ? 2 : 20);
      if (order === "strike") { g.order = { k: "attack", target: w.flagship, targetIs: "ship" }; g.push = "allin"; }
    }
    p.quarry = q.id;
    p.goal.push(q.id);
    if (!core) add("cruiser", 620, -320, ["escort"]);
    if (rally >= BULWARK_RALLY) add("bulwark", 1500, -80, ["interceptor"]);
    if (core) { const keep = theirs(w, "station", "The Core", redoubt.x, redoubt.z + 260, ["interceptor"]); keep.hull = keep.hullMax *= 0.6; keep.shield = keep.shieldMax *= 0.6; }
    for (let i = 0; i < Math.floor(rally / 3); i++) add("cruiser", 900 + i * 90, 480 - i * 300, ["bomber"]);
    for (let i = 0; i < Math.floor(rally / 2); i++) p.mines.push({ x: 1150 * K + (i % 3) * 90 * K, z: -260 * K + ((i * 170) % 520) * K });
  }
  // What was left alive behind you falls back to here.
  c.fallback.forEach((kind, i) => add(kind, 1000 + i * 70, -650 + i * 190));
  // The reinforce clock: waves not yet sent, at their system time (one overdue comes at once).
  const waves: Wave[] = [];
  for (let i = c.waves; !c.mission && waveAt(i) - c.clock < w.limit; i++) waves.push(wave(i, Math.max(2, waveAt(i) - c.clock), c.rally));
  w.waves = waves;
  w.ground = layGround({ exits: null, belts: [], bodies: [], anomalies: [strangeAt(c.system, c.phase, c.mission)] });
  phases.set(w, p);
  say(w, "navy", "Helm", `${CHAIN[c.system]}, ${spec.name}. ${spec.goal}`);
  return w;
}

/** Your destroyer, the Anchor and the wings the campaign still has, `out` west of the middle of the chart, each hull
 *  at the reach its refits bought. */
function muster(w: World, c: Chase, out: number) {
  const fleet = c.fleet, [flag, anc] = OUR_HULLS;
  const fl = addShip(w, "navy", flag.kind, flag.name, -out * K, 0, 0, false);
  fl.reach = reachAt(reachTier(c, flag.name));
  fl.hull = fl.hullMax * fleet.hull;
  fl.reserve = fleet.reserve;
  // Stripped for a pursuit: no bombardment stores, heavier shield banks.
  fl.shield = fl.shieldMax *= 1.7;
  w.flagship = fl.id;
  const anchor = addShip(w, "navy", anc.kind, anc.name, (50 - out) * K, 320 * K, 0, false);
  anchor.reach = reachAt(reachTier(c, anc.name));
  anchor.order = { k: "hold" };
  fleet.wings.forEach((g, i) => { if (g.craft > 0) addWing(w, fl, g.role, nextCall(w, "navy"), g.craft, 1 + i * 1.5); });
}

/** The patch clock: shields back first, then hull and engines, and the drive slowest. What is dead stays dead. */
function patch(w: World) {
  for (const s of w.ships) {
    if (s.side !== "rim" || s.dead || boardable(s)) continue;
    const full = s.shield >= s.shieldMax * 0.9;
    s.shield = Math.min(s.shieldMax, s.shield + s.shieldMax * 0.5);
    if (!full) continue;
    s.hull = Math.min(s.hullMax, s.hull + s.hullMax * 0.12);
    const k = s.core;
    if (k && k.engine > 0 && !k.diesAt) k.engine = Math.min(k.engineMax, k.engine + k.engineMax * 0.3);
    if (k && k.drive > 0) k.drive = Math.min(k.driveMax, k.drive + k.driveMax * 0.15);
  }
  say(w, "navy", "Sensors", "Their damage parties are done: shields back up.");
}

function mines(w: World, p: PhaseState) {
  p.mines = p.mines.filter((m) => {
    const near = (o: { x: number; z: number }, r: number) => dm.hypot(o.x - m.x, o.z - m.z) < r;
    const s = w.ships.find((s) => !s.dead && s.side === "navy" && near(s, HULL[s.kind].r + MINE.trigger * K));
    if (s) { hitShip(w, s, MINE.dmg, m.x, m.z, MINE.bypass, "rim", "mines"); fx(w, "boom", "rim", m.x, m.z); say(w, "navy", "Damage control", `The ${s.name} hit a mine!`); return false; }
    for (const g of w.wings) {
      const craft = g.side === "navy" && g.state === "out" ? alive(g).find((c) => near(c, MINE.trigger * MINE.craft * w.scale.craft)) : undefined;
      if (craft) { hitCraft(w, g, craft, 99); return false; }
    }
    return true;
  });
}

/** The phase's own rules, run before the sim's brains: the clocks, the mines, the picket's orders, the kite, and when
 *  the phase is over. */
export const rules: Brain = (w) => {
  const p = phases.get(w);
  if (!p) return;
  const spec = PHASE[p.id], fl = flagship(w);
  // A bonus mission has no clocks of its own past its length.
  if (p.mission) return missionRules(w, p.mission, spec.limit);
  if (Math.floor((p.from + w.t) / PATCH_EVERY) > p.patches) { p.patches++; patch(w); }
  mines(w, p);
  if (p.core) return coreRules(w, p.core);
  if (p.id === "picket" && fl) for (const s of w.ships) {
    if (s.dead || s.side !== "rim" || !p.goal.includes(s.id)) continue;
    // Scouts: they shoot what comes close and fall back before a gun line.
    const d = dm.hypot(fl.x - s.x, fl.z - s.z);
    s.focus = fl.id;
    s.order = d < 420 * K ? { k: "move", x: s.x + 400 * K, z: s.z } : { k: "engage", target: fl.id, broadside: false };
  }
  const q = p.quarry ? w.ships.find((s) => s.id === p.quarry) : undefined;
  const taken = (id: number) => w.taken.includes(id);
  if (q && !q.dead && !boardable(q) && !taken(q.id)) {
    // Kiting: hurt but still mobile, she runs for the redoubt, where her shields come back under fire.
    if (!p.running && (q.shield < q.shieldMax * 0.5 || q.hull < q.hullMax * 0.8)) {
      p.running = true;
      q.order = { k: "move", x: p.redoubt.x, z: p.redoubt.z };
      say(w, "navy", "Tactical", `${q.name} is running for the redoubt. Hit her before she gets there.`);
    }
    if (p.running && dm.hypot(q.x - p.redoubt.x, q.z - p.redoubt.z) < 220 * K) q.shield = Math.min(q.shieldMax, q.shield + q.shieldMax * 0.02 * 0.1);
  }
  if (w.outcome) return;
  const done = (outcome: "win" | "draw", why: string) => { w.outcome = outcome; w.why = why; };
  if (p.id === "anchorage" && q) {
    if (taken(q.id)) return done("win", `${q.name} is boarded and ours. Caught.`);
    if (q.core!.jumped) return done("draw", `${q.name} has jumped.`);
    if (boardable(q)) p.adrift ||= w.t;
    if (q.dead) return done("win", `${q.name} is broken. Caught.`);
    // Left adrift with no marines on the way, her crew scuttles her: caught, and gone.
    const boarding = w.capture?.target === q.id || w.boarders.some((b) => !b.dead && b.target === q.id);
    if (p.adrift && !boarding && w.t - p.adrift > BOARD) return done("win", `${q.name} is dead in the water. Her crew scuttles her. Caught.`);
    if (w.t >= spec.limit) return done("draw", "They have held you off long enough to slip away.");
  } else {
    if (p.goal.every((id) => !ship(w, id) || taken(id))) return done("win", p.id === "picket" ? "The picket is broken." : "Through the line.");
    if (w.t >= spec.limit) return done("draw", p.id === "picket" ? "You push past the picket. Their scouts are away." : "You force the line. What's left falls back.");
  }
};

/** Everything that thinks in a chase battle: the phase's rules, then the captains and the admiral. */
export const chaseBrains: Brain[] = [rules, ...brains];

/** What a finished phase leaves behind. */
export function report(w: World, fleet: Fleet): PhaseReport {
  const p = phases.get(w)!, fl = flagship(w);
  const q = w.ships.find((s) => s.id === p.quarry);
  const cleared = w.outcome === "win";
  const quarry: Quarry = q?.core
    ? { hull: Math.max(0, q.hull / q.hullMax), drive: q.core.drive / q.core.driveMax, engine: q.core.engine / q.core.engineMax }
    : { hull: 1, drive: 1, engine: 1 };
  // Hulls still alive and able to move fall back with them (the stations stay where they are).
  const fallback = p.id === "anchorage" || p.mission || cleared ? [] : w.ships.filter((s) => s.side === "rim" && !s.dead && s.kind !== "station").map((s) => s.kind).slice(0, 3);
  return {
    seconds: w.t, waves: w.waves.filter((v) => v.done).length, cleared, inWindow: cleared && w.t <= PHASE[p.id].window,
    fleet: carry(w, fleet), fallback, quarry, caught: p.id === "anchorage" && cleared, lost: !fl,
    prizes: afloat(w, p.prizes), taken: afloat(w, w.taken),
    pass: p.core && passOf(p.core),
    mission: p.mission && missionReport(w, p.mission),
  };
}

/** The hulls of these that are still afloat, as prizes. */
const afloat = (w: World, ids: number[]): Prize[] => ids.flatMap((id) => { const s = ship(w, id); return s ? [{ kind: s.kind, name: s.name, hull: s.hull / s.hullMax }] : []; });

/** The fleet as it leaves: the flagship's hull and the wings' living craft, in the campaign's six slots. */
function carry(w: World, before: Fleet): Fleet {
  const fl = flagship(w);
  if (!fl) return before;
  const mine = wingsOf(w, fl.id);
  let i = 0;
  return { hull: Math.max(0.2, fl.hull / fl.hullMax), reserve: fl.reserve, wings: before.wings.map((g) => ({ role: g.role, craft: g.craft > 0 ? alive(mine[i++]).length : 0 })) };
}

// ---------------------------------------------------------------- the commanders (the page's autopilot and the tests)

const bombersFree = (w: World) => wingsOf(w, w.flagship).filter((g) => g.role === "bomber").every((g) => !g.later && (g.state !== "out" || g.order.k !== "attack"));

/** What to go for: the phase's own targets, nearest first. */
function objective(w: World): Ship | undefined {
  const p = phases.get(w)!, fl = flagship(w)!;
  const d = (s: Ship) => dm.hypot(s.x - fl.x, s.z - fl.z);
  return p.goal.map((id) => ship(w, id)).filter((s): s is Ship => !!s && s.side === "rim").sort((a, b) => d(a) - d(b))[0];
}

/** A plain commander, as autoCommander plays a quick battle: a play on the objective when the bombers are free, the
 *  flagship closing broadside, the Anchor on the lane. */
export function commander(w: World, play: PlayId = "torpedo-run") {
  const fl = flagship(w), pick = fl && objective(w);
  if (!fl || !pick) return;
  if (w.t > 6 && Math.round(w.t * 10) % 50 === 0 && bombersFree(w)) { strikeIn(w, wingsOf(w, fl.id), fl, pick); runPlay(w, play, wingsOf(w, fl.id), pick.id); }
  // Their bombers close on the ship: the Darts peel off after them.
  const threat = w.wings.some((g) => g.side === "rim" && g.role === "bomber" && g.state === "out" && alive(g).length && dm.hypot(g.x - fl.x, g.z - fl.z) < 900 * w.scale.craft);
  if (threat && Math.round(w.t * 10) % 30 === 1) runPlay(w, "hunt", wingsOf(w, fl.id).filter((g) => g.role === "interceptor"));
  const anchor = w.ships.find((s) => s.side === "navy" && s.kind === "frigate" && !s.dead);
  if (anchor && anchor.order.k === "hold") anchor.order = { k: "lane" };
  if (fl.order.k !== "engage" || fl.order.target !== pick.id) fl.order = { k: "engage", target: pick.id, broadside: true };
}

/** Sharp micro on the phase's objective (src/sim/ai.ts): stern drive kills, zones on a flood, recalls on time. */
export const sharp: Brain = (w) => sharpMicro(w, objective(w));

/** Fight the current phase to its end with `brain` at the helm. */
export function fight(c: Chase, brain: Brain = commander): PhaseReport {
  const w = phaseWorld(c);
  while (!w.outcome) { brain(w); step(w, chaseBrains); }
  return report(w, c.fleet);
}

/** Fight and file the current phase. */
export const advance = (c: Chase, brain?: Brain) => finishPhase(c, fight(c, brain));
