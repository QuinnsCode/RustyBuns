// Seeded balance runs for Chase to the Core: does planning pay, and can sharp micro still save a bad start?
// For each system in the chain, over a run of seeds, how often the carrier is caught there by
//   good       the plain commander, straight at the picket;
//   bad        slow on the picket: it runs out its clock unbroken (scouts away, a wave up, its corvettes fall
//              back to the line), then the plain commander;
//   bad+sharp  the same slow picket, then the sharp-micro brain (sharpMicro in src/sim/ai.ts).
// Each system starts the way a quick chase arrives there: off a crippling jump with the fleet worn (hull 0.6, a
// third of the craft gone), the Compact rallied half a step per system so far, then a jump at 0.7 of the mark.
//
//   bun apps/fleet-commander/scripts/balance.ts [--seeds 20] [--from 1] [--system 0..4] [--json]
import { CHAIN, CORE, finishPhase, jump, mark, newChase, type Chase } from "../src/chase/campaign.ts";
import { PHASE, commander, fight, sharp, waveAt } from "../src/chase/phases.ts";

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

function main() {
  const arg = (name: string, d: number) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const seeds = arg("seeds", 20), from = arg("from", 1), only = arg("system", -1);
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
