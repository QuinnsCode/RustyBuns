// The physics C figures' numbers (src/learn/figures/physics-c.ts) agree with what the lessons teach.
import { expect, test } from "bun:test";
import { bjtPoint, harmonics, mosfetId, ONSET, runStage, STAGES, triodeCurrent } from "../src/learn/figures/physics-c.ts";

test("a square wave has only odd harmonics, the third 9.5 dB under the first", () => {
  const sq = Array.from({ length: 96 }, (_, i) => (i < 48 ? 1 : -1));
  const h = harmonics(sq);
  expect(20 * Math.log10(h[2]! / h[0]!)).toBeCloseTo(-9.54, 0);
  expect(h[1]!).toBeLessThan(1e-9);
});

test("the BJT stays at β·Ib until it saturates, and the MOSFET follows its square law", () => {
  const a = bjtPoint(4e-6), s = bjtPoint(20e-6);
  expect(a.region).toBe("active");
  expect(a.ic / 4e-6).toBeGreaterThan(150);
  expect(s.region).toBe("saturation");
  expect(s.ic).toBeLessThan(9 / 4.7e3);
  expect(mosfetId(4, 5)).toBeCloseTo(4e-3, 6);
  expect(mosfetId(1.5, 5)).toBe(0);
  expect(triodeCurrent(-1)).toBeGreaterThan(triodeCurrent(-3));
});

test("pushed equally hard, the transistor stage makes far stronger high harmonics than the tube stage", () => {
  const tube = runStage(STAGES.tube, ONSET.tube * 2), bjt = runStage(STAGES.bjt, ONSET.bjt * 2);
  expect(bjt.db[8]!).toBeGreaterThan(tube.db[8]! + 30);
});
