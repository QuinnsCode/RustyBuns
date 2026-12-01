// The Liberation holds shapes too, each captain by its temper: a zealot's high line out toward you, pressing on
// everything, a cagey one deep with a danger man on your bombers. A long ball over the line (bombers swung wide round
// the flank) beats a high line and dies on a deep one. On fixed seeds.
import { expect, setDefaultTimeout, test } from "bun:test";
import { brains } from "../src/sim/ai.ts";
import { runPlay, wingsOf } from "../src/sim/plays.ts";
import { addShip, addWing, alive, emptyWorld, nextCall, step, type World } from "../src/sim/world.ts";

setDefaultTimeout(60_000);

/** Your carrier and four bomber flights; a Lumidian carrier 4200 out with three fighter wings, its captain a `temper`. */
function battle(seed: number, temper: World["rimTemper"]) {
  const w = emptyWorld(seed);
  w.rimTemper = temper; w.limit = 400;
  w.planet = { name: "Thessaly", x: 0, z: 9000, r: 420, base: 9000, baseMax: 9000 };
  const fl = addShip(w, "navy", "carrier", "Keel", 0, 0, 0, false);
  w.flagship = fl.id;
  for (let i = 0; i < 4; i++) addWing(w, fl, "bomber", nextCall(w, "navy"), 4, 1);
  const foe = addShip(w, "rim", "carrier", "Open Hand", 4200, 0, Math.PI, true);
  (["escort", "escort", "interceptor"] as const).forEach((r, i) => addWing(w, foe, r, nextCall(w, "rim"), 3, 1 + i));
  return { w, fl, foe };
}

/** The long ball: at 20 s every bomber on a torpedo run at the carrier, swung wide round its flank first. Answers the
 *  hull the carrier lost and the bombers still flying. */
function longBall(seed: number, temper: World["rimTemper"]) {
  const { w, fl, foe } = battle(seed, temper);
  for (let i = 0; i < 1200 && !w.outcome; i++) {
    if (i === 200) {
      runPlay(w, "torpedo-run", wingsOf(w, fl.id), foe.id);
      for (const g of wingsOf(w, fl.id)) { g.waypoint = { x: 3400, z: 2000 }; g.staged = false; g.groupAt = w.t; }
    }
    step(w, brains);
  }
  return { lost: foe.hullMax - (foe.dead ? 0 : foe.hull), bombers: wingsOf(w, fl.id).reduce((a, g) => a + alive(g).length, 0) };
}

test("each temper's captain holds its own shape", () => {
  for (const [temper, line, shape] of [["zealot", "high", "1-1-1"], ["pragmatist", "mid", "1-2"], ["cagey", "deep", "2-1"]] as const) {
    const { w, foe } = battle(1, temper);
    for (let i = 0; i < 100; i++) step(w, brains);
    expect(foe.defense).toMatchObject({ line, shape });
    expect(wingsOf(w, foe.id).filter((g) => g.order.k === "zone").length).toBeGreaterThan(0);
  }
});

test("a long ball beats a zealot's high line and dies on a cagey deep one", () => {
  for (const seed of [1, 2, 3]) {
    const zealot = longBall(seed, "zealot"), cagey = longBall(seed, "cagey");
    expect(zealot.lost).toBeGreaterThan(1000);
    expect(zealot.bombers).toBeGreaterThan(8);
    expect(cagey.lost).toBeLessThan(300);
    expect(cagey.bombers).toBeLessThan(4);
  }
});

test("a hurt captain drops its line deep, and its wings move with it", () => {
  const { w, foe } = battle(1, "zealot");
  for (let i = 0; i < 100; i++) step(w, brains);
  const out = () => wingsOf(w, foe.id).flatMap((g) => (g.order.k === "zone" ? [g.order.out] : []));
  const high = Math.max(...out());
  expect(foe.defense?.line).toBe("high");
  foe.hull = foe.hullMax * 0.4;
  step(w, brains);
  expect(foe.defense?.line).toBe("deep");
  expect(Math.max(...out())).toBeLessThan(high);
});
