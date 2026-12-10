// The switching chips run from their parts: a 555 at its datasheet's rate, a 4013 an octave down.
import { expect, test } from "bun:test";
import { Ripple, Timer555 } from "../src/circuit/index.ts";

const RATE = 48_000;

test("a 555 with 10k, 100k and 100 nF runs at 1.44/((R1+2R2)C) to within 2%", () => {
  const t = new Timer555(10_000, 100_000, 100e-9);
  let cycles = 0;
  for (let i = 0; i < RATE * 2; i++) if (t.tick(1 / RATE)) cycles++;
  const datasheet = 1.44 / ((10_000 + 2 * 100_000) * 100e-9);
  expect(Math.abs(cycles / 2 - datasheet) / datasheet).toBeLessThan(0.02);
});

test("a 4013 fed 220 Hz puts out 110 Hz", () => {
  const ff = Ripple.cd4013();
  let rises = 0, was = false;
  for (let i = 0; i < RATE; i++) {
    ff.step(Math.sin((2 * Math.PI * 220 * i) / RATE));
    const q = ff.q(0);
    if (q && !was) rises++;
    was = q;
  }
  expect(rises).toBe(110);
});
