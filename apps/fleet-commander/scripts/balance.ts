// Seeded balance runs for Chase to the Core: does planning pay, and can sharp micro still save a bad start?
// For each system in the chain, over a run of seeds, how often the carrier is caught there by
//   good       the plain commander, straight at the picket;
//   bad        slow on the picket: it runs out its clock unbroken (scouts away, a wave up, its corvettes fall
//              back to the line), then the plain commander;
//   bad+sharp  the same slow picket, then the sharp-micro brain (sharpMicro in src/sim/ai.ts).
// Each system starts the way a quick chase arrives there: off a crippling jump with the fleet worn (hull 0.6, a
// third of the craft gone), the Liberation rallied half a step per system so far, then a jump at 0.7 of the mark.
//
//
// --mission: the bonus mission instead. A chase played by the plain commander to the offer after its second system,
// then skipped, or taken and won (the commander) or lost (an empty helm), then the jump at 0.7 of the mark and the
// next system played out: their rally there, how often she is caught there, and the flagship's hull going in; then
// the rest of the chase the same way, and how often it is won.
//
// --battles: the hunt outside the chase. The plain commander (autoCommander) by the book, all at once and never
// launching, in the quick battle (assault, strength 2) against each temper and in the Armada: wins out of the seeds.
// By the book should win most of each; never should win none.
//
//   bun apps/fleet-commander/scripts/balance.ts [--seeds 20] [--from 1] [--system 0..4] [--mission] [--battles] [--json]
import { CHAIN, CORE, MISSIONS, finishPhase, jump, mark, newChase, offered, skipMission, takeMission, type Chase, type MissionId } from "../src/chase/campaign.ts";
import { PHASE, advance, commander, fight, sharp, waveAt } from "../src/chase/phases.ts";
import { autoCommander, brains, type Launch } from "../src/sim/ai.ts";
import { TEMPERS, armada, battle, quickGround } from "../src/sim/scenarios.ts";
import { step, type World } from "../src/sim/world.ts";

/** One battle fought out by the plain commander launching `launch`, ten minutes at most: did it win? */
export function fightOut(w: World, launch: Launch) {
  for (let i = 0; i < 6000 && !w.outcome; i++) { autoCommander(w, "torpedo-run", launch); step(w, brains); }
  return w.outcome === "win";
}

function battleTable(seeds: number, from: number) {
  const fields = [...TEMPERS.map((t) => ({ name: `quick battle, ${t}`, make: (s: number) => battle({ seed: s, kind: "assault", strength: 2, temper: t, ground: quickGround(s) }) })), { name: "Armada", make: armada }];
  const wins = (f: (typeof fields)[number], l: Launch) => Array.from({ length: seeds }, (_, i) => fightOut(f.make(from + i), l)).filter(Boolean).length;
  const rows = fields.map((f) => ({ field: f.name, timed: wins(f, "timed"), now: wins(f, "now"), never: wins(f, "never") }));
  if (process.argv.includes("--json")) { console.log(JSON.stringify({ seeds, from, rows })); return; }
  console.log(`| Field | by the book | all at once | never launch |\n|---|---|---|---|`);
  for (const r of rows) console.log(`| ${r.field} | ${r.timed}/${seeds} | ${r.now}/${seeds} | ${r.never}/${seeds} |`);
  console.log(`\n${seeds} seeds from ${from}.`);
}

export type Plan = "good" | "bad" | "bad+sharp";
export const PLANS: Plan[] = ["good", "bad", "bad+sharp"];

/** A chase arriving at `system` the way a quick one does. */
export function arrive(seed: number, system: number): Chase {
  const c = newChase(seed);
  if (!system) return c;
  const worn = { hull: 0.6, reserve: Math.round(c.fleet.reserve * 0.6), wings: c.fleet.wings.map((g) => ({ ...g, craft: Math.round(g.craft * 0.67) })) };
  Object.assign(c, { system: system - 1, between: true, last: "crippled", rally: 0.5 * system, fleet: worn });
  jump(c, mark(c) * 0.7);
  return c;
}

/** The picket left to run out its clock: what the campaign files when you push past it unbroken. The Core has no
 *  picket: slow there is a line that had the time to set, and a flagship that knows you are coming. */
export function slowPicket(c: Chase) {
  if (c.system === CORE) { Object.assign(c, { unready: false, bonus: 0, warned: true, fallback: ["corvette", "corvette", "corvette"] }); return; }
  const seconds = PHASE.picket.limit;
  const waves = [0, 1, 2, 3].filter((i) => waveAt(i) <= seconds).length;
  finishPhase(c, { seconds, waves, cleared: false, inWindow: false, fleet: c.fleet, fallback: ["corvette", "corvette", "corvette"], quarry: { hull: 1, drive: 1, engine: 1 }, caught: false, lost: false, prizes: c.prizes, taken: [] });
}

/** Fight one system's three phases with a plan; true if the carrier was caught there. */
export function playSystem(seed: number, system: number, plan: Plan): boolean {
  const c = arrive(seed, system);
  if (plan !== "good") slowPicket(c);
  const brain = plan === "bad+sharp" ? sharp : commander;
  while (!c.between && !c.outcome) finishPhase(c, fight(c, brain));
  return c.last === "caught" || c.outcome === "won";
}

/** The bonus mission's branches: skip it, or take one and win it (the commander) or lose it (nobody at the helm). */
export const BRANCHES = ["skip", ...MISSIONS.flatMap((m) => [`${m} won`, `${m} lost`])] as const;
export type Branch = (typeof BRANCHES)[number];

/** Play `seed` to the bonus mission's offer, take `branch`, jump, and play the next system out. */
export function playMission(seed: number, branch: Branch) {
  const c = newChase(seed);
  while (!c.outcome && !offered(c)) { if (c.between) jump(c, mark(c) * 0.7); else advance(c, commander); }
  if (!offered(c)) return null;
  const [id, how] = branch.split(" ") as [MissionId | "skip", string?];
  if (id === "skip") skipMission(c);
  else { takeMission(c, id); advance(c, how === "won" ? commander : () => {}); }
  jump(c, mark(c) * 0.7);
  const rally = c.rally, hull = c.fleet.hull, escorts = c.prizes.length;
  while (!c.between && !c.outcome) advance(c, commander);
  const caught = c.last === "caught" || c.outcome === "won";
  while (!c.outcome) { if (c.between) jump(c, mark(c) * 0.7); else advance(c, commander); }
  return { rally, hull, escorts, caught, won: c.outcome === "won" };
}

function missionTable(seeds: number, from: number) {
  const rows = BRANCHES.map((b) => {
    const runs = Array.from({ length: seeds }, (_, i) => playMission(from + i, b)).filter((r) => !!r);
    const mean = (f: (r: (typeof runs)[number]) => number) => runs.reduce((a, r) => a + f(r), 0) / Math.max(1, runs.length);
    return { branch: b, runs: runs.length, rally: mean((r) => r.rally), hull: mean((r) => r.hull), escorts: mean((r) => r.escorts), caught: mean((r) => (r.caught ? 1 : 0)), won: mean((r) => (r.won ? 1 : 0)) };
  });
  if (process.argv.includes("--json")) { console.log(JSON.stringify({ seeds, from, rows })); return; }
  console.log(`| Branch | their rally next | hull going in | escorts | caught next | chase won |\n|---|---|---|---|---|---|`);
  for (const r of rows) console.log(`| ${r.branch} | ${r.rally.toFixed(2)} | ${Math.round(r.hull * 100)}% | ${r.escorts.toFixed(1)} | ${Math.round(r.caught * 100)}% | ${Math.round(r.won * 100)}% |`);
  console.log(`\n${seeds} seeds from ${from}.`);
}

function main() {
  const arg = (name: string, d: number) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const seeds = arg("seeds", 20), from = arg("from", 1), only = arg("system", -1);
  if (process.argv.includes("--mission")) return missionTable(seeds, from);
  if (process.argv.includes("--battles")) return battleTable(seeds, from);
  const systems = CHAIN.map((_, i) => i).filter((i) => only < 0 || i === only);
  const rows = systems.map((system) => {
    const wins = Object.fromEntries(PLANS.map((p) => [p, 0])) as Record<Plan, number>;
    for (let s = from; s < from + seeds; s++) for (const p of PLANS) if (playSystem(s, system, p)) wins[p]++;
    return { system: CHAIN[system], ...wins };
  });
  if (process.argv.includes("--json")) { console.log(JSON.stringify({ seeds, from, rows })); return; }
  const pct = (n: number) => `${Math.round((100 * n) / seeds)}%`;
  console.log(`| System | good (≥70%) | bad (≤30%) | bad + sharp (≥50%) |\n|---|---|---|---|`);
  for (const r of rows) console.log(`| ${r.system} | ${pct(r.good)} | ${pct(r.bad)} | ${pct(r["bad+sharp"])} |`);
  console.log(`\n${seeds} seeds from ${from}.`);
}

if (import.meta.main) main();
