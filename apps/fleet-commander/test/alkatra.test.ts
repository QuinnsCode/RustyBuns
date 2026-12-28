// Alkatra's two promises: each cover is beaten best by the call that says it beats it, and a wing kept home saves hull.
import { expect, test } from "bun:test";
import { BEATS, CALLS, COVERS } from "../src/sim/alkatra.ts";
import { fight, mean, reader, strike } from "./strike.ts";

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);

// One test a cover and a count of wings home: 72 strikes each.
for (const home of [0, 2]) for (const cover of COVERS) test(`${cover} has one best answer with ${home} home`, () => {
  const took = CALLS.map((call) => ({ call, them: mean(SEEDS.map((s) => strike(call, cover, home, s).them)) })).sort((a, b) => b.them - a.them);
  expect(BEATS[took[0].call]).toBe(cover);
  expect(took[0].them).toBeGreaterThan(took[1].them * 1.2);
});

test("a wing kept home blunts their counter", () => {
  const us = (home: number) => mean(SEEDS.map((s) => strike("hammer", "ground", home, s).us));
  expect(us(1)).toBeLessThan(us(0) / 2);
});

test("the next call opens after the wings kept home have done their job", () => {
  // Seed 5: she is crippled by the first strike and keeps her bombers circling her. The home wings used to wait for them for ever.
  expect(fight(reader, 1, 5).calls).toBeGreaterThan(1);
});

test("over whole battles, keeping a wing home wins more than keeping none", () => {
  const won = (home: number) => SEEDS.filter((s) => fight(reader, home, s).win).length;
  expect(won(1)).toBeGreaterThan(won(0));
});
