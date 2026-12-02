// The defense's shape, as a commander plays it: a formation number in bands down the threat axis, a line that sits
// deep or high, press triggers that send a band's wing chasing and bring it back, a danger man on their bombers.
// Against a bomber flood fanning in from three carriers, on fixed seeds.
import * as dm from "@rustybuns/util/dmath";
import { expect, setDefaultTimeout, test } from "bun:test";
import { brains } from "../src/sim/ai.ts";
import { readBook } from "../src/sim/playbook.ts";
import { moveLine, runPlay, wingsOf } from "../src/sim/plays.ts";
import { Defense, type Line } from "../src/sim/shape.ts";
import { ZONE, addShip, addWing, emptyWorld, nextCall, step, type Wing, type World, type ZoneOrder } from "../src/sim/world.ts";

setDefaultTimeout(30_000);

/** Your carrier with two Wardens and a Dart, nine bomber flights coming at it from three carriers fanned 90 degrees. */
function flood(seed: number, d?: Defense) {
  const w = emptyWorld(seed);
  w.rimTemper = "cagey"; w.limit = 400;
  w.planet = { name: "Thessaly", x: 9000, z: 0, r: 420, base: 9000, baseMax: 9000 };
  const fl = addShip(w, "navy", "carrier", "Keel", 0, 0, 0, false);
  w.flagship = fl.id;
  (["escort", "escort", "interceptor"] as const).forEach((r, i) => addWing(w, fl, r, nextCall(w, "navy"), 5, 1 + i));
  const cs = [0, -0.8, 0.8].map((a, k) => addShip(w, "rim", "carrier", `Open Hand ${k}`, 4200 * dm.cos(a), 4200 * dm.sin(a), Math.PI + a, false));
  for (let i = 0; i < 9; i++) addWing(w, cs[i % 3], "bomber", nextCall(w, "rim"), 4, 12 + i * 3).order = { k: "attack", target: fl.id, targetIs: "ship" };
  if (d) w.defense = { navy: d };
  return { w, fl, mine: () => wingsOf(w, fl.id) };
}
/** Fly it: Zone at 5 s, then to the end. Answers the most hull the carrier lost at any point (it patches between). */
function fly(f: ReturnType<typeof flood>, each?: (w: World) => void) {
  let lo = f.fl.hull;
  for (let i = 0; i < 1800 && !f.w.outcome; i++) {
    if (i === 50) runPlay(f.w, "zone", f.mine());
    each?.(f.w);
    step(f.w, brains);
    lo = Math.min(lo, f.fl.dead ? 0 : f.fl.hull);
  }
  return f.fl.hullMax - lo;
}
const shape = (line: Line, more: Partial<Defense> = {}) => Defense({ shape: "1-1-1", line, press: [], ...more });
const zoneOf = (g: Wing) => (g.order.k === "zone" ? g.order : null);

test("a high line loses more of the carrier than a deep one", () => {
  for (const seed of [1, 2, 3]) {
    const deep = fly(flood(seed, shape("deep"))), high = fly(flood(seed, shape("high")));
    expect([seed, high > deep + 400]).toEqual([seed, true]);
  }
});

test("a shape is its bands down the threat axis, and the line moves them all", () => {
  const f = flood(1, shape("deep"));
  for (let i = 0; i < 60; i++) step(f.w, brains);
  runPlay(f.w, "zone", f.mine());
  const outs = () => f.mine().map((g) => Math.round(zoneOf(g)!.out));
  expect(outs()).toEqual([120, 470, 820]);
  moveLine(f.w, 1);
  expect(outs()).toEqual([300, 650, 1000]);
  moveLine(f.w, 1); moveLine(f.w, 1);
  expect(outs()).toEqual([750, 1100, 1450]);
});

test("the bomber trigger sends a wing chasing, and it comes back to its band", () => {
  const f = flood(1, shape("deep", { press: ["bomber"] }));
  let went: { g: Wing; band: ZoneOrder; at: number; on: Wing | undefined } | null = null, back = 0;
  fly(f, (w) => {
    for (const g of f.mine()) {
      if (!went && g.order.k === "man" && g.order.back) { const t = g.order.target; went = { g, band: g.order.back, at: w.t, on: w.wings.find((o) => o.id === t) }; }
      if (went && !back && g === went.g && g.order.k === "zone") back = w.t;
    }
  });
  expect(went).not.toBeNull();
  const { g, band, at, on } = went!;
  expect(on?.role).toBe("bomber");
  expect(back - at).toBeGreaterThan(0);
  expect(back - at).toBeLessThanOrEqual(6.05);
  // Its own band again: the same anchor, resting before the next press.
  const o = zoneOf(g)!;
  expect([o.a, o.out]).toEqual([band.a, band.out]);
});

test("the danger man marks their bombers while the rest hold the shape", () => {
  const f = flood(2, shape("mid", { danger: true }));
  const seen = new Set<string>();
  fly(f, () => { for (const g of f.mine()) seen.add(`${g.role}:${g.order.k === "man" ? (g.order.back?.danger ? "danger" : "man") : g.order.k}`); });
  expect(seen.has("interceptor:danger")).toBe(true);
  expect([...seen].some((s) => s.startsWith("escort:") && s.includes("danger"))).toBe(false);
});

test("with no shape, the old zone and man calls are as they were", () => {
  const f = flood(1);
  for (let i = 0; i < 60; i++) step(f.w, brains);
  runPlay(f.w, "zone", f.mine());
  const gap = (Math.PI * 2) / 3;
  expect(f.mine().map(zoneOf)).toEqual([-1, 0, 1].map((k) => ({ k: "zone", a: k * gap, out: ZONE.out, axis: 0, on: 0 })));
  for (let i = 0; i < 160; i++) step(f.w, brains);
  runPlay(f.w, "man", f.mine());
  expect(f.mine().map((g) => g.order)).toEqual(f.mine().map((g) => ({ k: "man", target: g.order.k === "man" ? g.order.target : -1 })));
  // A shapeless ring at a mid line is the old ring: the same fight to the tick.
  expect(fly(flood(3, Defense({ line: "mid", press: [] })))).toBe(fly(flood(3)));
});

test("a kept card carries its defense; a bad one is left off and the card kept", () => {
  const arms = [{ role: "bomber", pts: [{ f: 100, s: 0 }] }];
  const book = readBook(JSON.stringify({
    cards: [{ id: "c1", name: "Wall", arms, defense: { shape: "1-2", line: "high", press: ["launch"], danger: true } }, { id: "c2", name: "Odd", arms, defense: { shape: "4-4-2" } }],
    hand: ["c1", "c2"], defense: { line: "sideways" },
  }));
  expect(book.cards.map((c) => c.defense)).toEqual([{ shape: "1-2", line: "high", press: ["launch"], danger: true }, undefined]);
  expect(book.hand).toEqual(["c1", "c2"]);
  expect(book.defense).toBeUndefined();
});
