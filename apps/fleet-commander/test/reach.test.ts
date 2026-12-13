// Reach as the Chase's refit path (#7704): fight a system, buy the flagship a reach tier between systems, and in the
// next battle her guns hit a hull her stock guns can't, and her gun ring on the table is wider.
import { expect, setDefaultTimeout, test } from "bun:test";
import { buyReach, jump, mark, newChase, reachTier, type Chase } from "../src/chase/campaign.ts";
import { advance, commander, phaseWorld } from "../src/chase/phases.ts";
import { HULL, REACH, addShip, flagship, gunRange, step } from "../src/sim/world.ts";
import { reachRings } from "../src/view/scene.ts";

setDefaultTimeout(60_000); // slow: plays a whole system battle to its end before each refit check

/** Fight the first system to its end, then jump after them, buying `tiers` of reach for the flagship first. */
function nextBattle(tiers: number) {
  const c = newChase(3);
  while (!c.between && !c.outcome) advance(c, commander);
  expect(c.between).toBe(true);
  const rally = c.rally;
  for (let i = 0; i < tiers; i++) expect(buyReach(c, "Relentless")).toBe(true);
  // Each tier costs a watch on their clock.
  expect(c.rally).toBeCloseTo(rally + 0.5 * tiers);
  jump(c, mark(c));
  return { c, w: phaseWorld(c) };
}

/** A station parked just past her stock gun range, alone with her: how much of it her guns take in ten seconds. */
function shotAt(c: Chase, w: ReturnType<typeof phaseWorld>) {
  const fl = flagship(w)!;
  w.ships = [fl]; w.wings = []; w.waves = []; fl.order = { k: "hold" };
  const out = HULL.destroyer.range * w.scale.spread * 1.1;
  const st = addShip(w, "rim", "station", "Mark", fl.x + out, fl.z, 0, false);
  const before = st.hull + st.shield;
  for (let i = 0; i < 100; i++) step(w);
  return { taken: before - (st.hull + st.shield), tier: reachTier(c, "Relentless") };
}

test("a reach tier bought between systems: next battle she fires from further out, and her ring grows", () => {
  const stock = nextBattle(0), refit = nextBattle(1);
  const sf = flagship(stock.w)!, rf = flagship(refit.w)!;
  expect(gunRange(refit.w, rf) / gunRange(stock.w, sf)).toBeCloseTo(1 + REACH.step);

  const gunRing = (w: typeof stock.w, id: number) => reachRings(w, new Set([id]))[0].r;
  expect(gunRing(refit.w, rf.id)).toBeGreaterThan(gunRing(stock.w, sf.id));

  expect(shotAt(stock.c, stock.w)).toEqual({ taken: 0, tier: 0 });
  const hit = shotAt(refit.c, refit.w);
  expect(hit.tier).toBe(1);
  expect(hit.taken).toBeGreaterThan(0);
});
