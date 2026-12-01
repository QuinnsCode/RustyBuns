// The bonus mission as a player meets it: a seeded chase with the plain commander to the screen after its second
// system, then a convoy raid, a rescue or a skip, then the jump and the next system.
import { expect, setDefaultTimeout, test } from "bun:test";
import { jump, mark, newChase, offered, skipMission, takeMission, type Chase, type MissionId } from "../src/chase/campaign.ts";
import { STRAY } from "../src/chase/mission.ts";
import { advance, commander, phaseWorld } from "../src/chase/phases.ts";

setDefaultTimeout(60_000);

/** Play `seed` to the screen where the bonus mission is offered. */
function toOffer(seed: number): Chase {
  const c = newChase(seed);
  while (!c.outcome && !offered(c)) {
    if (c.between) jump(c, mark(c) * 0.7);
    else advance(c, commander);
  }
  return c;
}

/** From the offer: take `id` (or skip), fight it with the plain commander, then jump at 0.7 of the mark. */
function after(seed: number, id: MissionId | null, brain = commander) {
  const c = toOffer(seed);
  if (id) { takeMission(c, id); advance(c, brain); } else skipMission(c);
  jump(c, mark(c) * 0.7);
  return c;
}

test("the convoy raid's plan wins and lowers the next system's rally", () => {
  for (const seed of [1, 3]) {
    const c = toOffer(seed);
    expect([seed, c.record.length, c.between]).toEqual([seed, 2, true]);
    const raid = after(seed, "convoy"), skip = after(seed, null);
    expect([seed, raid.log.some((l) => l.startsWith("3 of their haulers caught"))]).toEqual([seed, true]);
    expect([seed, raid.system]).toEqual([seed, skip.system]);
    expect(raid.rally).toBeLessThan(skip.rally);
    // A raid left alone is a watch given away for nothing.
    const idle = after(seed, "convoy", () => {});
    expect(idle.rally).toBeGreaterThan(skip.rally);
  }
});

test("skipping keeps the old timing", () => {
  const seed = 1, skipped = after(seed, null);
  // The same chase jumping straight off the offer, the way it did before there was one.
  const straight = toOffer(seed);
  jump(straight, mark(straight) * 0.7);
  expect([skipped.system, skipped.rally, skipped.fleet, skipped.prizes]).toEqual([straight.system, straight.rally, straight.fleet, straight.prizes]);
  // Offered once: the next screen between systems has no mission on it.
  expect(offered(skipped)).toBe(false);
});

test("the rescue's plan brings the destroyer into the next system", () => {
  const c = after(2, "rescue");
  expect(c.prizes.map((p) => p.name)).toContain(STRAY.name);
  const w = phaseWorld(c), her = w.ships.find((s) => s.name === STRAY.name);
  expect([her?.side, her?.kind, w.ships.filter((s) => s.side === "navy" && s.kind === "destroyer").length]).toEqual(["navy", "destroyer", 2]);
  // Left to the corvettes, she doesn't come.
  expect(after(2, "rescue", () => {}).prizes.map((p) => p.name)).not.toContain(STRAY.name);
});
