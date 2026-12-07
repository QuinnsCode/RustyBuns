// Circuits advanced B's figure maths (#7358): the numbers the four lessons print, and the ends a slider reaches.
import { expect, test } from "bun:test";
import { classBWorstHeat, efficiency, impedance, inParallel, inSeries, qesOf, sinePower, stageOut, stagePower, temperatures, turnsRatio } from "../src/learn/figures/amp-maths.ts";

test("the lessons' worked numbers", () => {
  // 100 W into 8 Ω: 28.3 V RMS, 40 V peak, 3.54 A RMS, 5 A peak
  const p = sinePower(100, 8);
  expect([p.vRms, p.vPeak, p.iRms, p.iPeak].map((x) => Number(x.toFixed(2)))).toEqual([28.28, 40, 3.54, 5]);
  // ideal class B on ±40 V: π/4 at full, 40.5 W worst heat at part volume, more than at full power
  const full = stagePower("B", 1, 40, 8), worst = stagePower("B", 2 / Math.PI, 40, 8);
  expect(efficiency(full)).toBeCloseTo(Math.PI / 4, 9);
  expect(worst.heat).toBeCloseTo(classBWorstHeat(40, 8), 9);
  expect(worst.heat).toBeGreaterThan(full.heat);
  expect(classBWorstHeat(40, 8)).toBeCloseTo(40.53, 2);
  // class A at best 25 %, class D over 90 %
  expect(efficiency(stagePower("A", 1, 40, 8))).toBeCloseTo(0.25, 9);
  expect(efficiency(stagePower("D", 1, 40, 8))).toBeGreaterThan(0.9);
  // the worked heatsink: 1.2 °C/W, 40.53 W in the sink, junctions 106.9 °C
  const sink = temperatures(classBWorstHeat(40, 8), 40, { jc: 0, cs: 0, sa: 1.2 }).sink;
  expect(sink + (classBWorstHeat(40, 8) / 2) * 0.9).toBeCloseTo(106.88, 1);
  // Q Amp's 100 W head: 2150 Ω on 8 Ω is 16.39 : 1; the 8" plan driver peaks at 125.9 Ω
  expect(turnsRatio(2150, 8)).toBeCloseTo(16.39, 2);
  const whizzer = { re: 6.8, fs: 42, qes: qesOf(0.27, 5), qms: 5, le: 0.5e-3 };
  expect(impedance(whizzer, 42)).toBeCloseTo(125.9, 1);
  expect(inParallel(inSeries(16, 16), inSeries(16, 16))).toBeCloseTo(16, 9);
  expect(inParallel(8, 8)).toBe(4);
});

test("class B's notch, and the ends of the volume slider", () => {
  expect(stageOut("B", 0.5)).toBe(0);
  expect(stageOut("B", -2)).toBeCloseTo(-1.35, 9);
  expect(stageOut("AB", 0.5)).toBe(0.5);
  // silence: no output, class B draws nothing, class A still draws all of it
  expect(stagePower("B", 0, 40, 8).supply).toBe(0);
  expect(stagePower("A", 0, 40, 8).heat).toBe(400);
  expect(efficiency(stagePower("B", 0, 40, 8))).toBe(0);
  // the speaker model is Re plus the coil far from resonance
  expect(impedance({ re: 6.8, fs: 42, qes: 0.3, qms: 5, le: 0 }, 5000)).toBeCloseTo(6.8, 0);
});
