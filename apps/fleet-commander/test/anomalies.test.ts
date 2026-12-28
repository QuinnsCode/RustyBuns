// The anomalies: a test for each kind's rule, that it holds for both sides, that a contact has to be read, what is found
// in one, that their captains act only on what they have read, and that a seed lays and plays the same battle twice.
import { expect, setDefaultTimeout, test } from "bun:test";
import { autoCommander, brains } from "../src/sim/ai.ts";
import { ANOMALIES, FLARE, HOLE, NEBULA, SALVAGE, STORM, WRECK, setTraps, type AnomalyPlan } from "../src/sim/anomalies.ts";
import { EXIT, groundBrain, layGround, lookAround } from "../src/sim/ground.ts";
import { STRANGE, phaseWorld } from "../src/chase/phases.ts";
import { newChase } from "../src/chase/campaign.ts";
import { landsAt } from "../src/sim/plays.ts";
import { TEMPERS, armada, armadaGround, battle, quick, quickGround } from "../src/sim/scenarios.ts";
import { BIG, COMMS_LAG, addShip, addWing, emptyWorld, sees, step, type World } from "../src/sim/world.ts";
import type { ShipKind, Side } from "../src/names.ts";

setDefaultTimeout(30_000);

/** Open space with these in it, your flagship at the west and a station of theirs far east. */
function space(...anomalies: AnomalyPlan[]) {
  const w = emptyWorld(1);
  w.scale = BIG; w.planet.x = 90000;
  w.ground = layGround({ exits: null, belts: [], bodies: [], anomalies });
  const fl = addShip(w, "navy", "destroyer", "Relentless", -12000, 0, 0, false);
  w.flagship = fl.id;
  addShip(w, "rim", "station", "Bastion", 60000, 0, Math.PI, false);
  return { w, fl, hull: (side: Side, kind: ShipKind, x: number, z: number) => addShip(w, side, kind, "Kindred", x, z, side === "navy" ? 0 : Math.PI, false) };
}
const run = (w: World, seconds: number) => { for (let i = 0; i < seconds * 10 && !w.outcome; i++) step(w, [groundBrain]); };

test("a nebula hides either side's hull until a scout or its own guns show it, and holds its shields to half", () => {
  const { w, fl, hull } = space({ kind: "nebula", x: 0, z: 0 });
  const theirs = hull("rim", "corvette", 0, 0), eye = hull("rim", "corvette", 12000, 0);
  lookAround(w);
  expect([sees(w, "navy", theirs.id), sees(w, "navy", eye.id), sees(w, "rim", fl.id)]).toEqual([false, true, true]);
  theirs.loudUntil = 1; lookAround(w);
  expect(sees(w, "navy", theirs.id)).toBe(true);
  theirs.loudUntil = 0;
  const scout = addWing(w, fl, "scout", "Scob", 3, 0); Object.assign(scout, { state: "out", x: -4000, z: 0 }); scout.craft.push({ ...scout.craft[0]!, id: 9999, dead: false, hp: 10 });
  lookAround(w);
  expect(sees(w, "navy", theirs.id)).toBe(true);
  const ours = hull("navy", "frigate", 0, 300);
  theirs.x = 9000;
  lookAround(w);
  expect(sees(w, "rim", ours.id)).toBe(false);
  run(w, 20);
  expect(ours.shield / ours.shieldMax).toBeCloseTo(NEBULA.keeps, 1);
});

test("an ion storm drifts, strips the shields of either side, and doubles the radio from a flagship in it", () => {
  const { w, fl, hull } = space({ kind: "storm", x: -12000, z: 0, drift: { x: 0, z: 100 } }), theirs = hull("rim", "corvette", -11500, 900);
  run(w, 8);
  expect([w.ground!.anomalies[0]!.z, fl.shield < fl.shieldMax * 0.5, theirs.shield < theirs.shieldMax * 0.5]).toEqual([800, true, true]);
  expect(landsAt(w) - w.t).toBeCloseTo(COMMS_LAG * STORM.radio, 5);
  run(w, 25);
  expect(landsAt(w) - w.t).toBeCloseTo(COMMS_LAG, 5);
});

test("wrecks take half of what is shot through them, either way, and slow a hull", () => {
  const volley = (side: Side, wrecked: boolean) => {
    const { w, fl, hull } = space(...(wrecked ? [{ kind: "wreck", x: -9500, z: 0 } as const] : [])), foe = hull("rim", "cruiser", -7000, 0);
    fl.a = foe.a = Math.PI / 2;
    fl.gunCd = side === "navy" ? 0 : 99; foe.gunCd = side === "rim" ? 0 : 99;
    fl.order = { k: "hold" };
    run(w, 1);
    const hit = side === "navy" ? foe : fl;
    return hit.shieldMax + hit.hullMax - hit.shield - hit.hull;
  };
  for (const side of ["navy", "rim"] as const) expect([side, Math.round((volley(side, true) / volley(side, false)) * 100) / 100]).toEqual([side, WRECK.cover]);
  const far = (plan: AnomalyPlan[]) => { const { w, fl } = space(...plan); fl.order = { k: "move", x: 0, z: 0 }; fl.v = 128; run(w, 10); return fl.x + 12000; };
  expect(far([{ kind: "wreck", x: -12000, z: 0 }]) / far([])).toBeCloseTo(WRECK.slow, 1);
});

test("a thermal layer blinds long sensors across its edge both ways, and not on one side of it", () => {
  const { w, fl, hull } = space({ kind: "thermal", x: 0, z: 0 }), theirs = hull("rim", "corvette", 0, 0);
  const look = () => { lookAround(w); return [sees(w, "navy", theirs.id), sees(w, "rim", fl.id)]; };
  // The far station of theirs would see you in the open.
  w.ships.find((s) => s.kind === "station")!.dead = true;
  expect(look()).toEqual([false, false]);
  fl.x = -1500; expect(look()).toEqual([true, true]);
  fl.x = -3300; expect(look()).toEqual([true, true]);
  fl.x = -5000; expect(look()).toEqual([false, false]);
  theirs.x = 5000; expect(look()).toEqual([true, true]);
});

test("round a black hole beats the open road, past its lip nothing gets out, and a helm left alone stays clear", () => {
  const cross = (plan: AnomalyPlan[]) => { const { w, fl } = space(...plan); fl.x = -4000; fl.z = 300; fl.v = 128; fl.order = { k: "move", x: 4500, z: 300, via: [{ x: 0, z: 1300 }] }; let near = 1e9; while (fl.x < 3500 && !fl.dead && w.t < 200) { step(w, [groundBrain]); near = Math.min(near, Math.hypot(fl.x, fl.z)); } return { t: w.t, near, dead: fl.dead }; };
  const round = cross([{ kind: "hole", x: 0, z: 0 }]), open = cross([]);
  expect([round.dead, round.near > HOLE.lip]).toEqual([false, true]);
  expect(round.t).toBeLessThan(open.t * 0.85);
  // Straight past it on the far side: the helm swings wide by itself.
  const { w, fl, hull } = space({ kind: "hole", x: 0, z: 0 });
  fl.x = -4000; fl.order = { k: "move", x: 5000, z: 0 };
  while (fl.x < 3000 && !fl.dead && w.t < 200) step(w, [groundBrain]);
  expect(fl.dead).toBe(false);
  // Theirs, over the lip and ordered out at full way.
  const lost = hull("rim", "corvette", 0, HOLE.lip - 20);
  lost.order = { k: "move", x: 0, z: 9000 }; lost.a = Math.PI / 2; lost.v = 320;
  run(w, 30);
  expect(lost.dead).toBe(true);
});

test("a flare is counted down for whoever has read the sun, then blinds both sides at once, even to guns that have fired", () => {
  const { w, fl, hull } = space({ kind: "flare", x: 0, z: -15000, first: 20 }), theirs = hull("rim", "corvette", 0, 0);
  w.ground!.anomalies[0]!.read.navy = true;
  run(w, 10.1);
  expect(w.comms.some((c) => c.say.includes(`Blind in ${FLARE.warn}`))).toBe(true);
  expect([sees(w, "navy", theirs.id), sees(w, "rim", fl.id)]).toEqual([true, true]);
  run(w, 11);
  theirs.loudUntil = 999; lookAround(w);
  expect([sees(w, "navy", theirs.id), sees(w, "rim", fl.id)]).toEqual([false, false]);
  run(w, FLARE.blind);
  expect([sees(w, "navy", theirs.id), sees(w, "rim", fl.id)]).toEqual([true, true]);
});

test("a contact is unknown until your side reads it; salvage goes to who stays, a trap springs, a burnt-out one does nothing", () => {
  const { w, fl, hull } = space({ kind: "wreck", x: -4000, z: 0, nature: "salvage" }, { kind: "nebula", x: 9000, z: 9000, nature: "trap" }, { kind: "storm", x: -12000, z: 0, nature: "harmless" });
  setTraps(w);
  const [wreck, trap, dud] = w.ground!.anomalies;
  run(w, 1);
  expect([wreck!.read.navy, trap!.read, dud!.read.navy]).toEqual([false, { navy: false, rim: true }, true]);
  run(w, 10);
  expect(fl.shield).toBe(fl.shieldMax);
  const them = hull("rim", "corvette", -4000, 500), had = { ...w.supply };
  run(w, SALVAGE.takes + 2);
  expect([wreck!.read, wreck!.taken, w.supply.rim - had.rim, w.supply.navy - had.navy]).toEqual([{ navy: false, rim: true }, "rim", SALVAGE.supply, 0]);
  expect(them.dead).toBe(false);
  // The ambusher lies hidden until something of yours comes near.
  const lurker = w.ships.find((s) => s.id === trap!.ambusher)!;
  expect([lurker.side, sees(w, "navy", lurker.id)]).toEqual(["rim", false]);
  Object.assign(fl, { x: 5500, z: 9000 });
  for (let i = 0; i < 100; i++) step(w, brains);
  expect([lurker.focus, sees(w, "navy", lurker.id)]).toEqual([fl.id, true]);
});

test("their captains use what their side has read, and not before", () => {
  const hurt = (read: boolean) => {
    const { w, hull } = space({ kind: "nebula", x: 6000, z: 3000 }), c = hull("rim", "corvette", 3600, 1500);
    Object.assign(c, { auto: true, shield: 0, lastHit: 0 }); w.ground!.anomalies[0]!.read.rim = read;
    step(w, brains);
    return c.order.k;
  };
  expect([hurt(true), hurt(false)]).toEqual(["move", "engage"]);
  const lane = (read: boolean) => {
    const { w, hull } = space({ kind: "storm", x: 0, z: 0 }), c = hull("rim", "corvette", 6000, 0);
    c.order = { k: "move", x: -6000, z: 0 }; w.ground!.anomalies[0]!.read.rim = read;
    let into = 1e9; while (c.x > -4000 && w.t < 120) { step(w, [groundBrain]); into = Math.min(into, Math.hypot(c.x, c.z)); if (!read) w.ground!.anomalies[0]!.read.rim = false; }
    return into < 1000;
  };
  expect([lane(true), lane(false)]).toEqual([false, true]);
});

test("their carrier still leaves on time when your flagship is hidden from it", () => {
  const w = quick(9), her = w.ships.find((s) => s.core?.spool)!, fl = w.ships.find((s) => s.id === w.flagship)!;
  Object.assign(fl, { hull: 1e9, hullMax: 1e9 });
  const fog = w.ground!.anomalies.find((a) => a.kind === "nebula")!;
  let away = Infinity;
  while (!w.outcome && w.t < 470) { Object.assign(fl, { x: fog.x, z: fog.z, v: 0, gunCd: 9, loudUntil: 0 }); for (const g of w.wings) if (g.side === "navy") g.state = "docked"; for (const s of w.ships) if (s.side === "navy" && s !== fl) s.dead = true; step(w, brains); away = Math.hypot(her.x - w.ground!.exits!.rim.x, her.z - w.ground!.exits!.rim.z); }
  expect([her.core!.jumped, away < EXIT.r]).toEqual([true, true]);
});

test("a fleet that never launches wins nothing, whatever road the anomalies send her down", () => {
  // Seeds 8 and 9 once let the flagship's guns walk into reach of a carrier that kept off the frigate alone.
  for (const seed of [8, 9]) for (const temper of TEMPERS) {
    const w = battle({ seed, kind: "assault", strength: 2, temper, ground: quickGround(seed) });
    while (!w.outcome) { autoCommander(w, "torpedo-run", "never"); step(w, brains); }
    expect([seed, temper, w.outcome === "win"]).toEqual([seed, temper, false]);
  }
});

// Seeds 20 and 28 burned the base seconds before she could jump; in 25 a thermal layer hid the flagship until its guns
// were on her (#8449).
for (const [seed, temper] of [...TEMPERS.map((t) => [20, t] as const), ...TEMPERS.map((t) => [28, t] as const), [25, "zealot"] as const])
  test(`a fleet that never launches lets her jump: seed ${seed}, ${temper}`, () => {
    const w = battle({ seed, kind: "assault", strength: 2, temper, ground: quickGround(seed) });
    while (!w.outcome) { autoCommander(w, "torpedo-run", "never"); step(w, brains); }
    expect([w.outcome, w.ships.some((s) => s.core?.jumped)]).toEqual(["loss", true]);
  });

test("a seed lays two or three different kinds, every kind and every find turns up, and it plays the same twice", () => {
  const kinds = new Set<string>(), finds = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) for (const g of [quickGround(seed), armadaGround(seed)]) {
    const a = g.anomalies!;
    expect([2, 3]).toContain(a.length);
    expect(new Set(a.map((x) => x.kind)).size).toBe(a.length);
    expect(new Set(a.map((x) => `${x.x},${x.z}`)).size).toBe(a.length);
    for (const x of a) { kinds.add(x.kind); finds.add(x.nature!); }
  }
  expect([kinds.size, finds.size]).toEqual([ANOMALIES.length, 4]);
  for (const make of [quick, armada]) {
    const play = () => { const w = make(8); for (let i = 0; i < 1500 && !w.outcome; i++) { autoCommander(w); step(w, brains); } return JSON.stringify([w.t, w.rng, w.ships, w.ground!.anomalies]); };
    expect(play()).toBe(play());
  }
});

test("each system down the Chase has a kind of its own", () => {
  const met = STRANGE.map((_, system) => { const c = newChase(1); c.system = system; return phaseWorld(c).ground!.anomalies.map((a) => a.kind); });
  expect(met).toEqual(STRANGE.map((k) => [k]));
  expect(new Set(STRANGE).size).toBe(5);
});
