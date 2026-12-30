// The studio outboard (packages/gear/src/circuit/outboard.ts), played as a track plays it: a board with the one pedal on.
import { expect, test } from "bun:test";
import { OptoLeveler } from "@rustybuns/gear/circuit";
import { bounceRig } from "../src/amp/insert.ts";
import { BOXES, newBoard, type BoxId } from "../src/amp/pedals.ts";
import { frontRig } from "../src/amp/stack-rig.ts";

const SR = 48000;
/** One side of `n` samples of `at` through a track's board with just `box` on it, at `knobs` (its own when left out). */
function through(box: BoxId, at: (i: number) => number, n: number, knobs?: number[]): Float32Array {
  const pcm = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) pcm[2 * i] = pcm[2 * i + 1] = at(i);
  const b = newBoard("Test", [box], () => "p"), board = { ...b, pedals: b.pedals.map((p) => ({ ...p, knobs: knobs ?? p.knobs })) };
  const rig = frontRig({ stack: [{ id: "d", on: true, kind: "pedals", board }] });
  if (!rig) throw new Error("nothing to play");
  return bounceRig(rig, pcm, SR).filter((_, i) => i % 2 === 0);
}
const tone = (hz: number, level: number) => (i: number) => level * Math.sin((2 * Math.PI * hz * i) / SR);
/** How much of `hz` is in `x`, as a peak level, once it has settled. */
function level(x: Float32Array, hz: number): number {
  const from = x.length >> 1;
  let a = 0, b = 0;
  for (let i = from; i < x.length; i++) { const w = (2 * Math.PI * hz * i) / SR, v = x[i] ?? 0; a += v * Math.sin(w); b += v * Math.cos(w); }
  return (2 * Math.hypot(a, b)) / (x.length - from);
}
const db = (r: number) => 20 * Math.log10(r);

test("the exciter makes treble that wasn't there, more with Drive, leaves the bass be, and folds nothing back", () => {
  const made = (drive: number) => { const y = through("exciter", tone(4000, 0.2), SR, [5, drive, 10]); return Math.hypot(level(y, 8000), level(y, 12000), level(y, 16000)); };
  expect(db(made(5) / 0.2)).toBeGreaterThan(-30);
  expect(made(9)).toBeGreaterThan(made(1) * 1.5);
  expect(level(through("exciter", tone(4000, 0.2), SR, [5, 5, 0]), 8000)).toBeLessThan(1e-5);   // Mix down: as it came in

  const bass = through("exciter", tone(100, 0.3), SR, [5, 5, 10]);
  expect(db(level(bass, 100) / 0.3)).toBeCloseTo(0, 1);
  expect(db(level(bass, 200) / 0.3)).toBeLessThan(-70);
  // 11 kHz's third harmonic, 33 kHz, would fold to 15 kHz
  expect(db(level(through("exciter", tone(11000, 0.2), SR, [5, 10, 10]), 15000) / 0.2)).toBeLessThan(-60);
});

test("the leveler evens out loud and quiet, and Squeeze at 0 holds nothing down", () => {
  const out = (v: number, squeeze: number) => level(through("opto", tone(220, v), 2 * SR, [squeeze, 4]), 220);
  expect(db(out(0.5, 6) / out(0.05, 6))).toBeLessThan(13);                    // 20 dB apart going in
  expect(db(out(0.5, 6) / out(0.05, 6))).toBeGreaterThan(3);
  expect(Math.abs(db(out(0.05, 0) / 0.05))).toBeLessThan(0.1);
  // a new one on a track doesn't jump the level
  const at = BOXES.opto.knobs.map((k) => k.dflt);
  expect(Math.abs(db(level(through("opto", tone(220, 0.2), 2 * SR, at), 220) / 0.2))).toBeLessThan(3);
});

test("the leveler lets go of a short hit fast and of a long phrase slowly", () => {
  const left = (seconds: number) => {
    const m = new OptoLeveler(SR);
    m.set({ kind: "opto", squeeze: 7, level: 4 });
    const say = tone(220, 0.3);
    for (let i = 0; i < seconds * SR; i++) m.run(say(i));
    const held = m.reduction;
    for (let i = 0; i < 0.5 * SR; i++) m.run(0);
    return m.reduction / held;                                                // the share still held half a second on
  };
  expect(left(0.05)).toBeLessThan(0.5);
  expect(left(4)).toBeGreaterThan(left(0.05) * 1.5);
});
