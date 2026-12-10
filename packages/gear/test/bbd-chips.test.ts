// The bucket-brigade chip table (src/circuit/machines.ts, #7681): each chip, run at its least and its most clock,
// gives back a step stages / (2 · clock) later, and its knee is the datasheet's distortion point.
import { expect, test } from "bun:test";
import { BBD_CHIPS, bbdChip, bbdKnee, Brigade } from "../src/circuit/index.ts";

const SR = 48000;

/** When a step put into `chip` at this clock comes out, seconds: the first sample past half its height. */
function stepDelay(chip: Brigade, clock: number, seconds: number): number {
  for (let i = 0; i < SR * seconds; i++) if (chip.run(1, clock / SR) > 0.5) return i / SR;
  return Infinity;
}

test("every chip's delay is its stages over twice its clock, at the least and the most clock it is rated for", () => {
  for (const [part, c] of Object.entries(BBD_CHIPS)) {
    for (const clock of c.clockHz) {
      const want = c.stages / (2 * clock);
      const got = stepDelay(Brigade.of(c), clock, want + 0.01);
      // Within two samples of the sample rate, or one clock period, whichever is longer.
      expect({ part, clock, ms: Math.abs(got - want) <= Math.max(2 / SR, 1 / clock) }).toEqual({ part, clock, ms: true });
    }
    expect(Math.abs(c.knee - bbdKnee(...c.swing))).toBeLessThan(0.01);
  }
});

test("a board's part number picks its row, in any case; an unknown chip gets none", () => {
  expect(bbdChip("v3208d")).toBe(BBD_CHIPS.V3208D);
  expect(bbdChip("MN3005")?.stages).toBe(4096);
  expect(bbdChip("SAD1024")).toBeUndefined();
});
