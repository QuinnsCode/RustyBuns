// Alkatra's two promises: each cover is beaten best by the call that says it beats it, and a wing kept home saves hull.
import { expect, test } from "bun:test";
import { BEATS, CALLS, COVERS } from "../src/sim/alkatra.ts";
import { mean, strike } from "./strike.ts";

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);

// One test a cover: 72 strikes each, a third of the time all three take together.
for (const cover of COVERS) test(`${cover} has one best answer`, () => {
  const took = CALLS.map((call) => ({ call, them: mean(SEEDS.map((s) => strike(call, cover, 0, s).them)) })).sort((a, b) => b.them - a.them);
  expect(BEATS[took[0].call]).toBe(cover);
  expect(took[0].them).toBeGreaterThan(took[1].them * 1.2);
});

test("a wing kept home blunts their counter", () => {
  const us = (home: number) => mean(SEEDS.map((s) => strike("hammer", "ground", home, s).us));
  expect(us(1)).toBeLessThan(us(0) / 2);
});
