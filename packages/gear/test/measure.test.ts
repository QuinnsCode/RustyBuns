// The measurement rig (#7578): a sub standing 2 m behind the tops reads as about 5.8 ms late at the mic, and the delay
// the alignment suggests lines them up (the sum at the crossover comes up by more than 3 dB); a room's reverberant
// field and a quiet sub show on the coherence and the RTA.
import { expect, test } from "bun:test";
import { boxCrossover } from "../src/crossover.ts";
import { alignment, rta, THIRDS, transfer, withDelay, type Rig } from "../src/measure.ts";

const split = boxCrossover(["sub-18", "top-15-passive"]).map((b) => b.dsp);
const behind: Rig = { bands: split, boxes: [{ band: 0, x: 0, y: 1, z: -2 }, { band: 1, x: 0, y: 1, z: 0 }] };
const mic = { x: 0, y: 1, z: 20 };

test("a sub 2 m behind the tops is 5.8 ms late, and the suggested delay on the tops brings the crossover up", () => {
  const a = alignment(behind, mic);
  expect(a.crossoverHz).toBeGreaterThan(60);
  expect(a.crossoverHz).toBeLessThan(100);
  expect(a.misalignMs).toBeCloseTo(5.8, 1);
  // The tops arrive first, so they take the delay.
  expect(a.suggest.band).toBe(1);
  expect(Math.abs(a.suggest.ms - 5.83)).toBeLessThan(0.3);
  expect(a.bestDb - a.sumDb).toBeGreaterThan(3);
  // Set it, and measure again: the traces meet and there is nothing left to gain.
  const fixed = alignment(withDelay(behind, a.suggest.band, a.suggest.ms), mic);
  expect(Math.abs(fixed.misalignMs)).toBeLessThan(0.1);
  expect(Math.abs(fixed.phaseGapDeg)).toBeLessThan(15);
  expect(fixed.sumDb - a.sumDb).toBeGreaterThan(3);
  expect(Math.abs(fixed.suggest.ms)).toBeLessThan(0.2);
});

test("a sub left late on its own delay gets the delay taken off, not added to the tops", () => {
  const level = { ...behind, boxes: [{ band: 0, x: 0, y: 1, z: 0 }, { band: 1, x: 0, y: 1, z: 0 }] };
  const a = alignment(withDelay(level, 0, 5), mic);
  expect(a.misalignMs).toBeCloseTo(5, 1);
  expect(a.suggest.band).toBe(0);
  expect(Math.abs(a.suggest.ms + 5)).toBeLessThan(0.3);
});

test("a sub in front of the tops takes the delay itself", () => {
  const ahead: Rig = { ...behind, boxes: [{ band: 0, x: 0, y: 1, z: 1.5 }, { band: 1, x: 0, y: 1, z: 0 }] };
  const a = alignment(ahead, mic);
  expect(a.misalignMs).toBeCloseTo(-4.4, 1);
  expect(a.suggest.band).toBe(0);
  expect(Math.abs(a.suggest.ms - 4.37)).toBeLessThan(0.3);
});

test("the transfer function: smoothed over 20 Hz to 20 kHz, its coherence falls past the room's critical distance", () => {
  const t = transfer(behind, mic);
  expect(t.hz[0]).toBe(20);
  expect(t.hz.at(-1)).toBeGreaterThan(19000);
  expect(Math.min(...t.coherence)).toBeGreaterThan(0.99);
  const room = { criticalM: 5, noiseDb: -70 };
  const near = transfer(behind, { x: 0, y: 1, z: 3 }, { room }), far = transfer(behind, mic, { room });
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  expect(mean(near.coherence)).toBeGreaterThan(0.6);
  expect(mean(far.coherence)).toBeLessThan(0.2);
});

test("the RTA hears pink noise in 1/3 octaves, and turning the sub down drops only the low bands", () => {
  const all = rta(behind, mic), quiet = rta({ ...behind, boxes: [{ ...behind.boxes[0]!, gainDb: -12 }, behind.boxes[1]!] }, mic);
  expect(all.hz).toEqual(THIRDS);
  const at = (r: typeof all, hz: number) => r.db[THIRDS.findIndex((f) => Math.abs(f - hz) / hz < 0.05)]!;
  expect(at(all, 40) - at(quiet, 40)).toBeGreaterThan(9);
  expect(Math.abs(at(all, 2000) - at(quiet, 2000))).toBeLessThan(0.5);
});
