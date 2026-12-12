// The PT2399 echo chip (src/circuit/machines.ts, #7682): a click comes back after the delay its pin-6 resistor
// gives on the datasheet's curve, and the long delay's repeat is grittier (more above 5 kHz) than the short one's.
import { expect, test } from "bun:test";
import { Biquad, pt2399Delay, Pt2399 } from "../src/circuit/index.ts";

const SR = 48000;

/** A 1 ms click through the chip on `ohms`: where its repeat peaks (s), and that repeat's share of energy above 5 kHz. */
function repeat(ohms: number): { at: number; want: number; hf: number } {
  const chip = new Pt2399(SR, ohms), want = pt2399Delay(ohms);
  const n = Math.round(SR * (want + 0.2)), y = new Float64Array(n);
  for (let i = 0; i < n; i++) y[i] = chip.run(i < SR / 1000 ? 0.8 : 0);
  let peak = 0, at = 0;
  for (let i = Math.round(SR * 0.01); i < n; i++) if (Math.abs(y[i]) > peak) peak = Math.abs(y[i]), at = i;
  // The repeat: 20 ms around its peak, all of it and what a 5 kHz highpass (4 poles) lets through.
  const hp = [Biquad.make("hp", 5000, 0.54, SR), Biquad.make("hp", 5000, 1.31, SR)];
  let all = 0, high = 0;
  for (let i = at - SR / 100; i < at + SR / 100; i++) {
    const h = hp.reduce((v, f) => f.run(v), y[i]);
    all += y[i] * y[i], high += h * h;
  }
  return { at: at / SR, want, hf: high / all };
}

test("a click comes back at the curve's delay for 10k and 50k on pin 6, and the 50k repeat is grittier above 5 kHz", () => {
  expect(pt2399Delay(1e3)).toBeCloseTo(0.034, 2);
  expect(pt2399Delay(27e3)).toBeCloseTo(0.32, 1);
  const short = repeat(10e3), long = repeat(50e3);
  for (const r of [short, long]) expect({ ...r, near: Math.abs(r.at - r.want) < 0.003 }).toEqual({ ...r, near: true });
  expect(long.want).toBeGreaterThan(0.55);
  expect({ short: short.hf, long: long.hf, grittier: long.hf > 2 * short.hf }).toEqual({ short: short.hf, long: long.hf, grittier: true });
});
