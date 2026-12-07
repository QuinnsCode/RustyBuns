// The Circuit basics figures' maths (#7358) gives the numbers the lessons print, and the corner cases a slider reaches.
import { expect, test } from "bun:test";
import { dbPower, dbuToVolts, dbVolts, loadRatio, ohm, parallel, potDivider, splToPascals, wireOhms } from "../src/learn/figures/ee-maths.ts";

test("the lessons' worked numbers", () => {
  // 100 W into 8 Ω is 28.3 V RMS and 3.54 A RMS
  const v = Math.sqrt(100 * 8);
  expect(v).toBeCloseTo(28.28, 2);
  expect(ohm(v, 8).amps).toBeCloseTo(3.536, 3);
  // a 7 kΩ pickup loses 0.06 dB into 1 MΩ and 4.6 dB into 10 kΩ
  expect(dbVolts(loadRatio(7e3, 1e6))).toBeCloseTo(-0.0606, 3);
  expect(dbVolts(loadRatio(7e3, 10e3))).toBeCloseTo(-4.61, 2);
  // two 8 Ω cabs in parallel make 4 Ω; 100 W against 50 W is 3 dB; +4 dBu is 1.228 V; 120 dB SPL is 20 Pa
  expect(parallel(8, 8)).toBe(4);
  expect(dbPower(2)).toBeCloseTo(3.01, 2);
  expect(dbuToVolts(4)).toBeCloseTo(1.228, 3);
  expect(splToPascals(120)).toBeCloseTo(20, 6);
  // 20 m of 0.75 mm² copper (0.977 mm across) is 0.448 Ω
  const d = 2 * Math.sqrt(0.75 / Math.PI);
  expect(wireOhms(20, d, 20, { rho: 1.68e-8, alpha: 0.00393 })).toBeCloseTo(0.448, 3);
});

test("a pot at its ends and with no load", () => {
  // all the way down is silence, all the way up is the whole signal, whatever the load
  expect(potDivider(0, 500e3, 10e3).ratio).toBe(0);
  expect(potDivider(1, 500e3, 10e3).ratio).toBe(1);
  // an open output (Infinity) is the plain divider: 50 kΩ of 500 kΩ is a tenth
  expect(potDivider(0.1, 500e3, Infinity).ratio).toBeCloseTo(0.1, 9);
  // a 1 MΩ load pulls it to 0.0957
  expect(potDivider(0.1, 500e3, 1e6).ratio).toBeCloseTo(0.0957, 4);
  // a hotter wire resists more
  expect(wireOhms(1, 0.3, 600)).toBeGreaterThan(wireOhms(1, 0.3, 20));
});
