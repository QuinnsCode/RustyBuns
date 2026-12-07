// The physics B lessons' numbers (#7359), the ones a reader checks by hand: the junction's built-in voltage and width,
// the temperature rules, the Zener's resistor, avalanche multiplication, and the toy junction that grows and then holds.
import { expect, test } from "bun:test";
import { bareBand, builtInVoltage, depletionWidthUm, dropPerKelvin, junctionSim, leakGrowth, multiplication, peakField, photonNm, stepJunction, toyField, zenerFeed } from "../src/learn/figures/physics-b-maths.ts";

test("a junction doped 10¹⁶ per cm³ on each side: Vbi about 0.72 V, W about 0.43 µm, and W grows as √(Vbi − V)", () => {
  expect(builtInVoltage(1e16, 1e16)).toBeCloseTo(0.716, 3);
  expect(depletionWidthUm(1e16, 1e16, 0)).toBeCloseTo(0.43, 2);
  expect(depletionWidthUm(1e16, 1e16, -9)).toBeCloseTo(1.59, 2);
  expect(depletionWidthUm(1e16, 1e16, 1)).toBe(0); // past Vbi the abrupt-junction formula has nothing to say
  expect(peakField(1e16, 1e16, 0)).toBeCloseTo(3.33e4, -2);
});

test("the temperature rules: leakage from the depletion region doubles in about 10 K, the drop falls about 2 mV per K", () => {
  expect(leakGrowth(10, "generation")).toBeCloseTo(2.16, 2);
  expect(leakGrowth(10, "ideal")).toBeCloseTo(4.68, 2);
  expect(dropPerKelvin(0.6) * 1000).toBeCloseTo(-1.99, 2);
});

test("a 5.6 V Zener at 5 mA from 9 V wants 680 Ω; a red LED's 1.9 eV is about 650 nm; M blows up near V_BR", () => {
  const z = zenerFeed(9, 5.6, 5e-3);
  expect(z.ohms).toBeCloseTo(680, 6);
  expect(z.resistorW).toBeCloseTo(0.017, 6);
  expect(z.zenerW).toBeCloseTo(0.028, 6);
  expect(photonNm(1.9)).toBeCloseTo(652.5, 1);
  expect(multiplication(0.9, 1)).toBeCloseTo(2.91, 2);
  expect(multiplication(2, 1)).toBe(1000);
});

test("the toy junction: the bare band grows, then holds, and is narrower when the doping is higher", () => {
  const run = (doping: number, seconds: number) => {
    const s = junctionSim(90, 7, toyField(doping));
    for (let i = 0; i < seconds * 60; i++) stepJunction(s, 1 / 60);
    const b = bareBand(s);
    return b.to - b.from;
  };
  const early = run(1e16, 1), settled = run(1e16, 20), later = run(1e16, 30);
  expect(settled).toBeGreaterThan(early);
  expect(Math.abs(later - settled)).toBeLessThan(0.06);
  expect(run(3e16, 20)).toBeLessThan(run(3e15, 20) / 2);
});
