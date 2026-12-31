// Alkatra's two promises: each cover is beaten best by the call that says it beats it, and a wing kept home saves hull.
import { expect, test } from "bun:test";
import { BEATS, CALLS, COVERS } from "../src/sim/alkatra.ts";
import { fight, mean, reader, strike } from "./strike.ts";

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);

/** Runs `f` once a key, so tests that compare the same battles share them, and each still runs alone. */
function once(f: (key: string) => number) {
  const had = new Map<string, number>();
  return (key: string) => { const n = had.get(key) ?? f(key); had.set(key, n); return n; };
}

// The call that beats a cover takes 1.2 times what each other call does. One test a wrong call, so each fits its limit on a slow runner.
for (const home of [0, 2]) for (const cover of COVERS) {
  const took = once((k) => mean(SEEDS.map((s) => strike(CALLS.find((c) => c === k)!, cover, home, s).them)));
  const right = CALLS.find((c) => BEATS[c] === cover)!;
  for (const wrong of CALLS.filter((c) => c !== right)) test(`${cover} with ${home} home: ${right} beats ${wrong}`, () => {
    expect(took(right)).toBeGreaterThan(took(wrong) * 1.2);
  });
}

test("a wing kept home blunts their counter", () => {
  const us = (home: number) => mean(SEEDS.map((s) => strike("hammer", "ground", home, s).us));
  expect(us(1)).toBeLessThan(us(0) / 2);
});

test("the next call opens after the wings kept home have done their job", () => {
  // Seed 5: she is crippled by the first strike and keeps her bombers circling her. The home wings used to wait for them for ever.
  expect(fight(reader, 1, 5).calls).toBeGreaterThan(1);
});

// 24 whole battles a test: the second compares its own with the first's.
const won = once((home) => SEEDS.filter((s) => fight(reader, Number(home), s).win).length);
test("over whole battles, keeping no wing home loses some", () => {
  expect(won("0")).toBeLessThan(SEEDS.length);
});
test("over whole battles, keeping a wing home wins more than keeping none", () => {
  expect(won("1")).toBeGreaterThan(won("0"));
});
