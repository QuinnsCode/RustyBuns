// Taking a capital ship down, as a player does it: a torpedo run from astern kills the jump drive with the shields
// still up and her spool stops; with her engines gone a carrier warns first, then goes cornered cat.
import { expect, setDefaultTimeout, test } from "bun:test";
import { levelBrains, levelById, startLevel } from "../src/sim/levels.ts";
import { runPlay, wingsOf } from "../src/sim/plays.ts";
import { boardable, hitShip, step, type World } from "../src/sim/world.ts";

setDefaultTimeout(30_000);

const start = (seed: number) => {
  const w = startLevel(levelById("torpedo-run")!, seed);
  return { w, c: w.ships.find((s) => s.side === "rim")! };
};
const run = (w: World, until: () => unknown, seconds = 120) => { for (let i = 0; i < seconds * 10 && !w.outcome && !until(); i++) step(w, levelBrains(w)); };

test("a stern torpedo run kills the drive with the shields still up, and the bar stops", () => {
  for (const seed of [1, 2, 3, 4]) {
    const { w, c } = start(seed);
    run(w, () => w.t >= 6);
    runPlay(w, "hammer-anvil", wingsOf(w, w.flagship), c.id);
    run(w, () => c.core!.drive <= 0);
    expect([seed, c.core!.drive, c.shield > 0]).toEqual([seed, 0, true]);
    const spooled = c.core!.spooled;
    run(w, () => false, 20);
    expect([seed, c.core!.spooled, c.core!.jumped]).toEqual([seed, spooled, false]);
  }
});

test("engines gone: a warning first, then dead in the water with everything off the deck", () => {
  const { w, c } = start(1);
  c.shield = 0;
  hitShip(w, c, c.core!.driveMax + c.core!.engineMax, c.x - 500, c.z);
  expect(w.comms.at(-1)!.say).toContain("engines are going");
  expect(boardable(c)).toBe(false);
  run(w, () => boardable(c), 10);
  expect(w.t).toBeGreaterThan(5);
  const surge = w.wings.filter((g) => g.side === "rim");
  expect([surge.length, surge.filter((g) => g.dive).length]).toEqual([4, 1]);
  const at = { x: c.x, z: c.z };
  c.order = { k: "move", x: 0, z: 0 };
  run(w, () => false, 5);
  expect({ x: c.x, z: c.z }).toEqual(at);
});
