// The three layers as a player meets them: a torpedo run from low, under a carrier's belly, beats a screen held only
// at level, and a screen that also covers low stops it. Seeded, so each run is the same battle.
import { expect, setDefaultTimeout, test } from "bun:test";
import { runPlay, wingsOf, zones } from "../src/sim/plays.ts";
import { addShip, addWing, emptyWorld, setLayer, step, type Layer, type World } from "../src/sim/world.ts";

setDefaultTimeout(30_000);

/** Your destroyer's three bomber wings against a carrier whose two fighter wings hold zones in `bands`, one a wing.
 *  Her takedown stages are left off: this is about getting torpedoes in, not what they break. */
function screened(seed: number, bands: Layer[]): World {
  const w = emptyWorld(seed);
  w.limit = 150;
  w.planet = { name: "Thessaly", x: 4000, z: 0, r: 420, base: 1e9, baseMax: 1e9 };
  w.goal = { onTime: "loss", why: "The carrier lives." };
  const fl = addShip(w, "navy", "destroyer", "Relentless", -1500, 0, 0, false);
  w.flagship = fl.id;
  for (const at of [1, 2, 3]) addWing(w, fl, "bomber", `Maul ${at}`, 5, at);
  const c = addShip(w, "rim", "carrier", "Open Hand", 900, 0, Math.PI, false);
  c.core = null;
  const fighters = [0, 1].map((i) => addWing(w, c, "interceptor", `Hornet ${i}`, 5, 1));
  zones(w, fighters, c);
  fighters.forEach((g, i) => setLayer(g, bands[i % bands.length]));
  return w;
}

/** Your bombers in `layer`, a torpedo run on the carrier whenever they are home. */
function strike(w: World, layer: Layer) {
  const c = w.ships.find((s) => s.side === "rim")!;
  while (!w.outcome) {
    const bombers = wingsOf(w, w.flagship);
    if (w.t > 3 && Math.round(w.t * 10) % 50 === 0 && bombers.every((g) => g.state !== "out" || g.order.k !== "attack")) {
      for (const g of bombers) setLayer(g, layer);
      runPlay(w, "torpedo-run", bombers, c.id);
    }
    step(w);
  }
  return w.outcome;
}

test("a low torpedo run slips a screen held at level; a screen that also covers low stops it", () => {
  for (const seed of [1, 2, 3]) {
    expect([seed, "level run, level screen", strike(screened(seed, [0]), 0)]).toEqual([seed, "level run, level screen", "loss"]);
    expect([seed, "low run, level screen", strike(screened(seed, [0]), -1)]).toEqual([seed, "low run, level screen", "win"]);
    expect([seed, "low run, level and low screen", strike(screened(seed, [0, -1]), -1)]).toEqual([seed, "low run, level and low screen", "loss"]);
  }
});
