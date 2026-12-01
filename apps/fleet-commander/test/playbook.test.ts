// The Table's cards in the sim: a card is called on a ship as a codeword, lands in half a second, and the wings fly
// its lines round whatever way that ship faces. And the shapes a stored book may come back in.
import { expect, setDefaultTimeout, test } from "bun:test";
import { brains } from "../src/sim/ai.ts";
import { CARD_LAG, DRILL_SEEDS, callCard, drill, drillWorld, readBook, routesOn, toLocal, toWorld, type Card } from "../src/sim/playbook.ts";
import { wingsOf } from "../src/sim/plays.ts";
import { COMMS_LAG, step, type World } from "../src/sim/world.ts";

setDefaultTimeout(60_000);

const card: Card = {
  id: "c1", name: "Hammer",
  arms: [
    { role: "escort", layer: "level", pts: [{ f: 1100, s: -300 }, { f: 600, s: -100 }] },
    { role: "bomber", layer: "level", pts: [{ f: 200, s: 900 }, { f: -800, s: 400 }] },
  ],
};
const run = (w: World, s: number) => { const end = w.t + s - 1e-6; while (w.t < end && !w.outcome) step(w, brains); };

test("a card called on a ship lands in half a second and the wings of each role fly its arms", () => {
  const w = drillWorld(card, 1);
  run(w, 5);
  const target = w.ships.find((s) => s.side === "rim")!;
  const mine = (role: string) => wingsOf(w, w.flagship).filter((g) => g.role === role);
  const t0 = w.t;
  expect(callCard(w, "c1", target.id)).toBe("");
  expect(w.pending).toEqual([{ at: Math.round((t0 + CARD_LAG) * 10) / 10, k: "card", card: "c1", target: target.id }]);
  expect(CARD_LAG).toBeLessThan(COMMS_LAG);
  run(w, CARD_LAG - 0.1);
  expect(w.pending.length).toBe(1);
  const world = routesOn(card, target);
  run(w, 0.1);
  expect(w.pending.length).toBe(0);
  for (const arm of world) for (const g of mine(arm.role)) {
    expect(g.order).toEqual({ k: "attack", target: target.id, targetIs: "ship" });
    // It makes for the arm's first point, with its last as the place to wait for the other arm.
    expect(g.route[0].x).toBeCloseTo(arm.pts[0].x, -1.5);
    expect(g.waypoint!.x).toBeCloseTo(arm.pts[1].x, -1.5);
  }
  expect(new Set([...mine("bomber"), ...mine("escort")].map((g) => g.group)).size).toBe(1);
  // The interceptors have no arm: they keep what they were doing.
  for (const g of mine("interceptor")) expect(g.route).toEqual([]);
  expect(callCard(w, "nope", target.id)).not.toBe("");
});

test("under Command Voice a card lands at once, as a sketch does", () => {
  const w = drillWorld(card, 2);
  w.voiceUntil = 10;
  callCard(w, "c1", w.ships.find((s) => s.side === "rim")!.id);
  expect(w.pending).toEqual([]);
  expect(wingsOf(w, w.flagship).some((g) => g.route.length)).toBe(true);
});

test("a point stored from the bow comes back where it was, and turns with the ship", () => {
  const t = { x: 400, z: -250, a: 2.1 }, p = { x: -90, z: 610 };
  const back = toWorld(t, toLocal(t, p));
  expect(back.x).toBeCloseTo(p.x, 6);
  expect(back.z).toBeCloseTo(p.z, 6);
  // Ahead of the bow stays ahead of the bow, to starboard stays to starboard.
  const ahead = toWorld({ x: 0, z: 0, a: Math.PI / 2 }, { f: 100, s: 0 });
  expect([Math.round(ahead.x), Math.round(ahead.z)]).toEqual([0, 100]);
  const abeam = toWorld({ x: 0, z: 0, a: Math.PI / 2 }, { f: 0, s: 100 });
  expect([Math.round(abeam.x), Math.round(abeam.z)]).toEqual([-100, 0]);
});

test("a stored book of the wrong shape is empty, and one bad card is left out of a good one", () => {
  const empty = { cards: [], hand: [] };
  for (const bad of [null, "", "{", "7", "[]", `{"cards":7}`]) expect(readBook(bad)).toEqual(empty);
  const text = JSON.stringify({ cards: [card, { id: "c2", name: "No arms", arms: [] }, { ...card, id: "c3", arms: [{ role: "scout", pts: [] }] }], hand: ["c2", "c1", "c1", 9] });
  expect(readBook(text)).toEqual({ cards: [card], hand: ["c1"] });
});

test("the drill is seeded: the same card gives the same result", () => {
  for (const seed of DRILL_SEEDS.slice(0, 2)) expect(drill(card, seed)).toEqual(drill(card, seed));
});
