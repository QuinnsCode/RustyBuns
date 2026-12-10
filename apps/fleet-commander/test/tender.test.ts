// The supply line (#7706), through a quick battle and its brains: call a tender, it comes out of the lane, docks beside
// the flagship, pays its supply into the yards and fills the racks of the flagship's Mauls; the Liberation calls its own
// when it runs short.
import { expect, setDefaultTimeout, test } from "bun:test";
import { brains } from "../src/sim/ai.ts";
import { quick } from "../src/sim/scenarios.ts";
import { CRAFT, HULL, TENDER, addWing, alive, callTender, flagship, step, type World } from "../src/sim/world.ts";

setDefaultTimeout(30_000);

const run = (w: World, seconds: number, until: () => boolean = () => false) => {
  for (let i = 0; i < seconds * 10 && !w.outcome && !until(); i++) step(w, brains);
};

test("a called tender comes out of the lane, docks, and supply and torpedoes go up", () => {
  const w = quick(1);
  const fl = flagship(w)!;
  fl.order = { k: "hold" };
  expect(callTender(w, "navy")).toBe("");
  expect(callTender(w, "navy")).toContain("already on its way");
  run(w, TENDER.lead - 2);
  expect(w.ships.some((s) => s.kind === "tender")).toBe(false);
  run(w, 3);
  const tender = w.ships.find((s) => s.kind === "tender" && s.side === "navy")!;
  expect(tender).toBeDefined();
  expect(HULL.tender.guns).toBe(0);
  expect(w.comms.some((c) => c.say.includes(`tender ${tender.name} is out of the lane`))).toBe(true);
  // Free to call again once it is out.
  expect(w.tender.navy).toBe(0);

  const before = w.supply.navy;
  run(w, 240, () => !!tender.docked);
  expect(tender.dead).toBe(false);
  expect(tender.docked).toBe(true);
  expect(tender.boss).toBe(fl.id);
  // A Maul wing off the flagship's deck, one torpedo left a craft: the tender beside her fills the racks.
  const mauls = addWing(w, fl, "bomber", "Test", 4, 0);
  run(w, 1);
  for (const c of alive(mauls)) c.torps = 1;
  run(w, 4);
  expect(w.supply.navy).toBeGreaterThan(before + 3);
  expect(tender.load!).toBeLessThan(TENDER.load);
  const racks = alive(mauls).map((c) => c.torps);
  expect(racks.length).toBeGreaterThan(0);
  expect(racks.every((n) => n === CRAFT.bomber.torps)).toBe(true);
});

test("the Liberation calls its own tender when it runs short, and the comms call it out", () => {
  const w = quick(2);
  run(w, 1);
  w.supply.rim = 0;
  run(w, 2.5);
  expect(w.tender.rim).toBeGreaterThan(0);
  run(w, TENDER.lead);
  const theirs = w.ships.find((s) => s.kind === "tender" && s.side === "rim")!;
  expect(theirs).toBeDefined();
  expect(w.comms.some((c) => c.who === "Sensors" && c.say.includes("Liberation tender out of the lane"))).toBe(true);
  // No second one while this one is afloat.
  run(w, 3);
  expect(w.tender.rim).toBe(0);
});
