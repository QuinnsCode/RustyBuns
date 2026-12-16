// The PT2399 echo chip (src/circuit/machines.ts, #7682): a click comes back after the delay its pin-6 resistor
// gives on the datasheet's curve, and the long delay's repeat is grittier (more above 5 kHz) than the short one's.
import { expect, test } from "bun:test";
import { Biquad, PT2399_VOLTS, Pt2399, Pt2399Echo, pt2399Delay } from "../src/circuit/index.ts";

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

/** A sine burst then silence through an echo: the loudest swing in each 50 ms after the burst. */
function burst(e: Pt2399Echo, seconds: number): number[] {
  const n = Math.round(SR * seconds), y = new Float64Array(n), win = SR / 20;
  for (let i = 0; i < n; i++) y[i] = e.run(i < SR / 10 ? 0.5 * Math.sin((2 * Math.PI * 220 * i) / SR) : 0);
  const peaks: number[] = [];
  for (let at = SR / 10; at + win <= n; at += win) peaks.push(Math.max(...Array.from(y.subarray(at, at + win), Math.abs)));
  return peaks;
}

test("Repeats past one grow until the chip's squash holds them: the echo pedal never runs away", () => {
  const top = burst(new Pt2399Echo(SR, { ohms: 10e3, repeats: 1.1, mix: 1 }), 4);
  // still ringing at the end, and held under twice the chip's full scale
  expect(top[top.length - 1]).toBeGreaterThan(0.3);
  expect(Math.max(...top)).toBeLessThan(2 * PT2399_VOLTS);
  // at a quarter it dies away
  const low = burst(new Pt2399Echo(SR, { ohms: 10e3, repeats: 0.25, mix: 1 }), 2);
  expect(low[low.length - 1]).toBeLessThan(0.01);
});

test("turning Time moves the delay and keeps what the memory held; Mix 0 is the dry signal alone", () => {
  const e = new Pt2399Echo(SR, { ohms: 10e3, repeats: 0, mix: 0.8 });
  expect(e.delaySeconds).toBeCloseTo(pt2399Delay(10e3), 6);
  for (let i = 0; i < SR / 20; i++) e.run(i < SR / 100 ? 0.5 : 0);
  e.set({ ohms: 30e3, repeats: 0, mix: 0.8 });
  expect(e.delaySeconds).toBeCloseTo(pt2399Delay(30e3), 6);
  // the click written before the turn is still in the chip, and comes out
  let loud = 0;
  for (let i = 0; i < SR; i++) loud = Math.max(loud, Math.abs(e.run(0)));
  expect(loud).toBeGreaterThan(0.1);
  const dry = new Pt2399Echo(SR, { ohms: 10e3, repeats: 0.5, mix: 0 });
  for (let i = 0; i < SR / 2; i++) { const x = 0.3 * Math.sin(i / 7); expect(dry.run(x)).toBe(x); }
});
