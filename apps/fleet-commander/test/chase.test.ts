// Chase to the Core as a player walks it: system by system, three phases each, with a commander at the helm. A chase
// that jumps after them at once wins and one that waits to refit loses; and a bad start is still winnable by hand.
import { expect, setDefaultTimeout, test } from "bun:test";
import { CHAIN, CORE, PHASES, damage, finishPhase, jump, mark, newChase, type Chase, type PhaseReport } from "../src/chase/campaign.ts";
import { advance, commander, fight, phaseOf, phaseWorld, sharp } from "../src/chase/phases.ts";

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
  for (const seed of [1, 4, 5]) {
    const fast = chase(seed, (c) => mark(c) * 0.7), slow = chase(seed, () => 8);
    expect([seed, fast.outcome, CHAIN[fast.system]]).toEqual([seed, "won", CHAIN[CORE]]);
    expect([seed, slow.outcome]).toEqual([seed, "lost"]);
    expect(slow.rally).toBeGreaterThan(fast.rally);
  }
});

test("a bad start: the plain commander lets her jump, sharp micro still catches her", () => {
  for (const seed of [3, 4, 5]) {
    // Dawdled through the picket and the line, two systems in: scouts away, the jump bar early, a wave already here.
    const late = (): Chase => ({ ...newChase(seed), system: 2, phase: PHASES.indexOf("anchorage"), warned: true, clock: 200, waves: 1, rally: 2 });
    const plain = fight(late(), commander), keen = fight(late(), sharp);
    expect([seed, plain.caught, plain.quarry.drive > 0]).toEqual([seed, false, true]);
    expect([seed, keen.caught, keen.quarry.drive]).toEqual([seed, true, 0]);
  }
});

test("what one phase leaves behind is what the next one fights", () => {
  const c = newChase(1);
  const base: PhaseReport = { seconds: 150, waves: 1, cleared: false, inWindow: false, fleet: c.fleet, fallback: ["corvette"], quarry: { hull: 1, drive: 1, engine: 1 }, caught: false, lost: false };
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
