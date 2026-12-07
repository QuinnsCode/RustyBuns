// The numbers the Circuit basics lessons print (#7358), from the maths their figures draw: a capacitor at one and
// five τ, a 2.5 H pickup's peak with its cable and with each amp input, and a ground loop's hum in dB.
import { expect, test } from "bun:test";
import { cableFarads, chargeVolts, humVolts, pickupGain, pickupPeak, reactanceC, reactanceL, resonance } from "../src/learn/figures/circuit-maths.ts";
import { dbVolts } from "../src/learn/figures/ee-maths.ts";

test("a capacitor is 63.2 % full after one RC and 99.3 % after five", () => {
  expect(chargeVolts(9, 1e-3, 1e-3) / 9).toBeCloseTo(0.632, 3);
  expect(chargeVolts(9, 5e-3, 1e-3) / 9).toBeCloseTo(0.993, 3);
});

test("a 2.5 H pickup with 500 pF peaks near 4.5 kHz, where both reactances meet; a 10 kΩ input loses the highs", () => {
  expect(resonance(2.5, 500e-12)).toBeCloseTo(4501.6, 0);
  expect(reactanceL(4501.6, 2.5)).toBeCloseTo(reactanceC(4501.6, 500e-12), -1);
  // the peak the full divider has sits within a few % of f₀, and a longer cable moves it down
  const peak = pickupPeak(500e-12, 1e6);
  expect(Math.abs(peak.hz / 4501.6 - 1)).toBeLessThan(0.03);
  expect(pickupPeak(cableFarads(10), 1e6).hz).toBeLessThan(pickupPeak(cableFarads(3), 1e6).hz);
  // into 10 kΩ: 0.200 of the voltage at 3 kHz (no cable), against 0.992 into 1 MΩ
  expect(pickupGain(3000, 0, 1e4)).toBeCloseTo(0.2, 2);
  expect(pickupGain(3000, 0, 1e6)).toBeCloseTo(0.992, 3);
});

test("10 mA round a 0.1 Ω shield is 1 mV of hum, 40 dB under a 100 mV guitar", () => {
  expect(humVolts(0.01, 0.1)).toBeCloseTo(1e-3, 9);
  expect(dbVolts(humVolts(0.01, 0.1) / 0.1)).toBeCloseTo(-40, 6);
});
