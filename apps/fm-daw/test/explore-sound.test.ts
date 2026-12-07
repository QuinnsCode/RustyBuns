// Make it loud (#7422): the toys' sound stays under the 0.3 cap at every setting. The filter toy is the one whose
// output can peak above its input (a lows-cut buzz does), so its every corner and kind is run through the same
// one-resistor, one-capacitor filter the sound plays, at the two usual sample rates.
import { expect, test } from "bun:test";
import { CORNERS, LEVEL, soundPeak, type Kind } from "../src/learn/figures/toy-filter.ts";
import { TOY_LOUD } from "../src/learn/figures/toy-kit.ts";

test("the filter toy never plays louder than 0.3, at any corner, either kind, or off", () => {
  let worst = 0;
  for (const rate of [44100, 48000])
    for (const kind of ["off", "low", "high"] as const satisfies readonly Kind[])
      for (const fc of CORNERS) worst = Math.max(worst, TOY_LOUD * LEVEL * soundPeak(kind, fc, rate));
  expect(worst).toBeGreaterThan(0.1);
  expect(worst).toBeLessThanOrEqual(0.3);
});
