// The hunt (#6824): a wave crossing open space is under fire all the way, so the further it is launched from, the
// weaker it arrives. The same bomber wing, off the same deck, at the same destroyer: once from near, once from far.
import { expect, test } from "bun:test";
import { runPlay } from "../src/sim/plays.ts";
import { BIG, EXPOSE, ON_DECK, addShip, addWing, alive, emptyWorld, onDeck, step } from "../src/sim/world.ts";

/** The wing's craft and hit points left when it reaches the edge of point defence, launched `out` (small-map units) away. */
function arrive(seed: number, out: number) {
  const w = emptyWorld(seed);
  w.scale = BIG; w.hunt = true;
  const fl = addShip(w, "navy", "destroyer", "Relentless", 0, 0, 0, false);
  w.flagship = fl.id;
  const carrier = addShip(w, "rim", "carrier", "Hearthfire", out * BIG.spread, 0, Math.PI, false);
  const g = addWing(w, carrier, "bomber", "Lantern", 6, ON_DECK);
  for (let i = 0; i < 50; i++) step(w);
  expect(onDeck(g)).toBe(true);
  runPlay(w, "torpedo-run", [g], fl.id);
  while (Math.hypot(g.x - fl.x, g.z - fl.z) > EXPOSE.close * BIG.spread && w.t < 300) step(w);
  return alive(g).reduce((a, c) => a + c.hp, 0);
}

test("a wave launched from far arrives weaker than the same wave launched from near", () => {
  const seeds = [1, 2, 3, 4, 5];
  const near = seeds.reduce((a, s) => a + arrive(s, 800), 0), far = seeds.reduce((a, s) => a + arrive(s, 2400), 0);
  expect(far).toBeLessThan(near * 0.8);
});
