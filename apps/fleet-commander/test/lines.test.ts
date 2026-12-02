// Wings fight in lines on the big map (#6823): two wings sent at each other meet head to head as lines and hold them
// through first contact, not a ball of craft round one point.
import { expect, test } from "bun:test";
import { BIG, LINE, addShip, addWing, alive, emptyWorld, step, type Wing } from "../src/sim/world.ts";

/** How wide `g`'s craft sit across the axis `a`, and where its middle is. */
function across(g: Wing, a: number) {
  const live = alive(g), px = -Math.sin(a), pz = Math.cos(a);
  const side = live.map((c) => c.x * px + c.z * pz);
  return { width: Math.max(...side) - Math.min(...side), x: live.reduce((s, c) => s + c.x, 0) / live.length, z: live.reduce((s, c) => s + c.z, 0) / live.length };
}

test("two wings ordered at each other keep a wide line through first contact", () => {
  const w = emptyWorld(1);
  w.scale = BIG;
  const fl = addShip(w, "navy", "destroyer", "Relentless", -6000, 0, 0, false);
  w.flagship = fl.id;
  const deck = addShip(w, "rim", "carrier", "Open Hand", 6000, 0, Math.PI, false);
  const ours = addWing(w, fl, "escort", "Blue", 5, 0), theirs = addWing(w, deck, "escort", "Gold", 5, 0);
  ours.order = { k: "attack", target: theirs.id, targetIs: "wing" };
  theirs.order = { k: "attack", target: ours.id, targetIs: "wing" };
  for (const g of [ours, theirs]) { g.formation = "screen"; g.stance = "attack"; }
  const hurt = () => [ours, theirs].some((g) => g.craft.some((c) => c.hp < 44));
  for (let i = 0; i < 1200 && !hurt(); i++) step(w, []);
  expect(hurt()).toBe(true);
  // From first contact on for ten seconds: each wing a line across the way to the other (five craft `LINE.space`
  // apart is four gaps wide), and the two lines apart, not one ball.
  const wide = 4 * LINE.space * BIG.craft;
  for (let i = 0; i < 100; i++) {
    step(w, []);
    if (alive(ours).length < 3 || alive(theirs).length < 3) break;
    const a = across(ours, 0), b = across(theirs, 0), axis = Math.atan2(b.z - a.z, b.x - a.x);
    expect(across(ours, axis).width).toBeGreaterThan(wide * 0.6);
    expect(across(theirs, axis).width).toBeGreaterThan(wide * 0.6);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(LINE.stand * BIG.craft * 0.5);
  }
});
