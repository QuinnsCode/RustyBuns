// Chase to the Core as a player walks it: system by system, three phases each, with a commander at the helm. A chase
// that jumps after them at once wins and one that waits to refit loses; and a bad start is still winnable by hand.
import { expect, setDefaultTimeout, test } from "bun:test";
import { CHAIN, CORE, damage, finishPhase, jump, mark, newChase, type Chase, type PhaseReport } from "../src/chase/campaign.ts";
import { advance, commander, phaseOf, phaseWorld } from "../src/chase/phases.ts";
import { playSystem } from "../scripts/balance.ts";

setDefaultTimeout(60_000);

/** Play a whole chase, waiting `wait` watches between systems. */
function chase(seed: number, wait: (c: Chase) => number) {
  const c = newChase(seed);
  while (!c.outcome) {
    if (c.between) jump(c, wait(c));
    else advance(c, commander);
  }
  return c;
}

test("a fast chase wins, a turtle loses", () => {
  for (const seed of [1, 5, 6]) {
    const fast = chase(seed, (c) => mark(c) * 0.7), slow = chase(seed, () => 8);
    expect([seed, fast.outcome, CHAIN[fast.system]]).toEqual([seed, "won", CHAIN[CORE]]);
    expect([seed, slow.outcome]).toEqual([seed, "lost"]);
    expect(slow.rally).toBeGreaterThan(fast.rally);
  }
});

test("slow on the picket: the plain commander lets her jump, sharp micro still catches her", () => {
  // The balance script's runs (scripts/balance.ts) on seeds 1-8 in every system, counted with room for a seed to tip
  // either way (a single seed can sit on the edge, and tip with the runtime's floating point).
  for (let system = 0; system < CHAIN.length; system++) {
    // The Core is close to even for a sharp player (11 of 24 before its star flared, 13 with), so it takes more seeds to tell.
    const wins = (plan: "bad" | "bad+sharp", seeds = 8) => Array.from({ length: seeds }, (_, i) => i + 1).filter((seed) => playSystem(seed, system, plan)).length;
    const bad = wins("bad"), keen = wins("bad+sharp", system === CORE ? 24 : 8);
    expect([system, bad <= 3, keen >= (system === CORE ? 8 : 5)]).toEqual([system, true, true]);
  }
});

test("what one phase leaves behind is what the next one fights", () => {
  const c = newChase(1);
  const base: PhaseReport = { seconds: 150, waves: 1, cleared: false, inWindow: false, fleet: c.fleet, fallback: ["corvette"], quarry: { hull: 1, drive: 1, engine: 1 }, caught: false, lost: false, prizes: [], taken: [] };
  finishPhase(c, base);
  const line = phaseWorld(c);
  expect([c.warned, line.ships.some((s) => s.kind === "station"), line.ships.filter((s) => s.kind === "corvette").length]).toEqual([true, true, 2]);
  // The line broken inside its window cuts off a wave; she then jumps hurt, and carries it.
  finishPhase(c, { ...base, seconds: 80, waves: 0, cleared: true, inWindow: true, fallback: [] });
  expect(c.waves).toBe(2);
  const anchorage = phaseWorld(c), her = anchorage.ships.find((s) => s.id === phaseOf(anchorage)!.quarry)!;
  expect(her.core!.spooled).toBeGreaterThan(0);
  finishPhase(c, { ...base, quarry: { hull: 0.5, drive: 0.4, engine: 0.6 } });
  expect([c.last, c.between]).toEqual(["crippled", true]);
  const hurt = damage(c.quarry);
  jump(c, 1);
  expect([c.system, c.phase, c.clock]).toEqual([1, 0, 0]);
  expect(damage(c.quarry)).toBeLessThan(hurt);
  expect(damage(c.quarry)).toBeGreaterThan(0);
});
