// The ground: mines cost a hull that crosses them and nothing in a safe path, a path has to be found, a moon hides a
// ship until it fires, their quarry leaves by its own lane exit, and a fleet that flanks through a path does better
// than one that ploughs through the belt.
import { expect, setDefaultTimeout, test } from "bun:test";
import { autoCommander, brains } from "../src/sim/ai.ts";
import { EXIT, groundBrain, layGround, lookAround, type GroundPlan } from "../src/sim/ground.ts";
import { battle, quick } from "../src/sim/scenarios.ts";
import { BIG, addShip, addWing, emptyWorld, flagship, sees, step, type World } from "../src/sim/world.ts";

setDefaultTimeout(30_000);

const K = BIG.spread;
/** A belt of theirs across the whole field, its one path a third of the way along. */
const WALL: GroundPlan = {
  exits: { navy: { x: -1750 * K, z: 0 }, rim: { x: 1750 * K, z: 640 * K } },
  belts: [{ side: "rim", a: { x: -450 * K, z: -2600 * K }, b: { x: -450 * K, z: 2600 * K }, paths: [{ at: 0.42 }] }],
  bodies: [],
};
function field(seed: number, plan: GroundPlan = WALL) {
  const w = emptyWorld(seed);
  w.scale = BIG; w.ground = layGround(plan);
  const fl = addShip(w, "navy", "destroyer", "Relentless", -9000, 0, 0, false);
  w.flagship = fl.id;
  addShip(w, "rim", "station", "Bastion", 40000, 0, Math.PI, false);
  return { w, fl };
}
const run = (w: World, seconds: number) => { for (let i = 0; i < seconds * 10 && !w.outcome; i++) step(w, [groundBrain]); };

test("crossing the belt outside a path costs hull and time; the path costs neither", () => {
  for (const seed of [1, 2, 3]) {
    // Straight across, at the path's own z and well off it.
    const cross = (z: number) => {
      const { w, fl } = field(seed);
      fl.z = z; fl.order = { k: "move", x: 4000, z };
      while (fl.x < -2600 && w.t < 300) step(w, [groundBrain]);
      return { hull: fl.hull / fl.hullMax, t: w.t };
    };
    const path = cross((-2600 + 0.42 * 5200) * K), mines = cross(4000);
    expect(path.hull).toBe(1);
    expect(mines.hull).toBeLessThan(0.8);
    expect(mines.t).toBeGreaterThan(path.t + 5);
  }
});

test("a path shows once a scout sweeps it or one of theirs is seen using it, and the helm then takes it", () => {
  const { w, fl } = field(1), path = w.ground!.belts[0].paths[0], z = (-2600 + 0.42 * 5200) * K;
  Object.assign(fl, { x: -7500, z });
  run(w, 2);
  expect(path.known).toEqual({ navy: false, rim: true });
  addWing(w, fl, "scout", "Scob", 3, w.t);
  run(w, 10);
  expect(path.known.navy).toBe(true);
  fl.order = { k: "move", x: 4000, z: 0 };
  while (fl.x < 0 && w.t < 300) step(w, [groundBrain]);
  expect(fl.x).toBeGreaterThanOrEqual(0);
  expect(fl.hull).toBe(fl.hullMax);

  const used = field(1);
  const c = addShip(used.w, "rim", "corvette", "Unbowed", -3600, z, Math.PI, false);
  run(used.w, 1);
  expect(c.dead).toBe(false);
  expect(used.w.ground!.belts[0].paths[0].known.navy).toBe(true);
});

test("a moon hides a ship from every eye on its far side until it fires", () => {
  const { w } = field(1, { ...WALL, belts: [], bodies: [{ name: "Moon", x: 0, z: 0, r: 1300 }] });
  const c = addShip(w, "rim", "corvette", "Unbowed", 2500, 0, Math.PI, false);
  lookAround(w);
  expect(sees(w, "navy", c.id)).toBe(false);
  c.loudUntil = w.t + 4;
  lookAround(w);
  expect(sees(w, "navy", c.id)).toBe(true);
  c.loudUntil = 0;
  lookAround(w);
  expect(sees(w, "navy", c.id)).toBe(false);
  // An eye round the side sees it.
  addShip(w, "navy", "frigate", "Anchor", 2500, 6000, 0, false);
  lookAround(w);
  expect(sees(w, "navy", c.id)).toBe(true);
});

test("left alone, their quarry runs to its own lane exit and jumps from there", () => {
  const w = quick(1), her = w.ships.find((s) => s.core?.spool)!, exit = w.ground!.exits!.rim;
  // Your flagship out of the fight, so nothing stops her.
  const fl = flagship(w)!;
  fl.hull = fl.hullMax = 1e9;
  let away = Infinity;
  while (!w.outcome && w.t < 470) { step(w, brains); away = Math.hypot(her.x - exit.x, her.z - exit.z); }
  expect(her.core!.jumped).toBe(true);
  expect(away).toBeLessThan(EXIT.r);
});

test("a fleet that flanks through the path comes out well ahead of one that ploughs through the mines", () => {
  const fight = (seed: number, scouted: boolean) => {
    const w = battle({ seed, kind: "assault", strength: 2, temper: "pragmatist", ground: WALL });
    if (scouted) w.ground!.belts[0].paths[0].known.navy = true;
    // With no scout out and their own ships' use of it unseen, the other fleet never learns the path.
    while (!w.outcome && w.t < 480) { autoCommander(w); step(w, brains); if (!scouted) w.ground!.belts[0].paths[0].known.navy = false; }
    const fl = flagship(w);
    return { won: w.outcome === "win" ? 1 : 0, hull: fl ? fl.hull / fl.hullMax : 0, struck: !fl || fl.struck ? 1 : 0 };
  };
  const seeds = [1, 2, 3, 4, 5, 6], sum = (rs: ReturnType<typeof fight>[], k: "won" | "hull" | "struck") => rs.reduce((a, r) => a + r[k], 0);
  const flank = seeds.map((s) => fight(s, true)), plough = seeds.map((s) => fight(s, false));
  expect([sum(flank, "struck"), sum(plough, "struck")]).toEqual([0, seeds.length]);
  expect(sum(flank, "hull")).toBeGreaterThan(sum(plough, "hull") * 2);
  expect(sum(flank, "won")).toBeGreaterThanOrEqual(5);
});
