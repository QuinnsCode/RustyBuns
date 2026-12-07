// Boards B's lessons (#7360) print these numbers: the sums behind them, and the matrix ghost the microcontroller
// figure shows. Behaviour only: each value is the one a lesson's worked example or problem states.
import { describe, expect, test } from "bun:test";
import { aliasOf, copperHeatJ, keyLatencyMs, keysDiv, keysPitchCode, keysVelCode, ledOhms, meterReads, qDistPower, ringArea, snrDb, stepV } from "../src/learn/figures/boards-b-maths.ts";
import { seenOnRow } from "../src/learn/figures/mcu-inside.ts";

describe("Boards B numbers", () => {
  test("Q Dist on first power: D3's drop, V9, VREF and the current agree", () => {
    const on = qDistPower(9, true), off = qDistPower(9, false);
    expect(on.drop).toBeCloseTo(0.22, 2);
    expect(on.v9).toBeCloseTo(8.78, 2);
    expect(on.vref).toBeCloseTo(4.39, 2);
    expect(on.ma).toBeCloseTo(3.32, 2);
    expect(off.ma).toBeCloseTo(1.84, 2);
    expect(on.ledV).toBeCloseTo(1.81, 2);
    // U1's + input, fed from VREF through R1 = 1 MΩ, on a 10 MΩ meter and on a 1 MΩ one
    expect(meterReads(on.vref, 1e6)).toBeCloseTo(3.99, 2);
    expect(meterReads(on.vref, 1e6, 1e6)).toBeCloseTo(2.195, 3);
  });
  test("a pad's heat, an LED's resistor, a converter's step and SNR, an alias", () => {
    expect(ringArea(1.6, 0.8)).toBeCloseTo(1.508, 3);
    expect(copperHeatJ(ringArea(1.6, 0.8), 200)).toBeCloseTo(0.036, 3);
    expect(copperHeatJ(100, 200)).toBeCloseTo(2.41, 2);
    expect(ledOhms(3.3, 2.0, 5)).toBeCloseTo(260, 6);
    expect(stepV(3.3, 12) * 1000).toBeCloseTo(0.806, 3);
    expect(snrDb(12)).toBeCloseTo(74.0, 2);
    expect(snrDb(16)).toBeCloseTo(98.08, 2);
    expect(aliasOf(30000, 48000)).toBe(18000);
    expect(aliasOf(25000, 44100)).toBe(19100);
  });
  test("Q Keys' firmware sums and a key's latency", () => {
    expect([keysPitchCode(48), keysPitchCode(52), keysPitchCode(60)]).toEqual([500, 667, 1000]);
    expect(keysVelCode(100)).toBe(3224);
    expect([keysDiv(341), keysDiv(342), keysDiv(512), keysDiv(683)]).toEqual([24, 12, 12, 6]);
    expect(keyLatencyMs(1, 5)).toEqual({ best: 5.96, worst: 6.96, wire: 0.96 });
    expect(keyLatencyMs(2, 5).worst).toBeCloseTo(8.96, 9);
  });
  test("three keys in an L make a ghost without diodes, and none with them", () => {
    const L: [number, number][] = [[0, 0], [0, 2], [2, 0]];
    expect(seenOnRow(L, 2, false)).toEqual([true, false, true, false]);
    expect(seenOnRow(L, 2, true)).toEqual([true, false, false, false]);
  });
});
