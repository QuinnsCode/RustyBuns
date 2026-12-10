// Power chips set a board's rails: the same TL072 ×10 stage clips later on a doubled 18 V rail than on the 9 V adapter,
// and the regulators and pumps give their datasheet outputs (dropout, LM317's formula, a pump sagging under load).
import { expect, test } from "bun:test";
import { boardSupply, Circuit, type PowerSupply, supplyRail } from "../src/circuit/index.ts";

/** Peak to peak out of an inverting ×10 TL072 stage on `s`, driven by a 1 kHz sine of 2 V peak. */
function swing(s: PowerSupply) {
  const { rail } = boardSupply(s);
  const c = new Circuit({ input: "in", output: "out", parts: [
    { kind: "R", a: "in", b: "inv", ohms: 10_000 },
    { kind: "R", a: "inv", b: "out", ohms: 100_000 },
    { kind: "Opamp", plus: "gnd", minus: "inv", out: "out", rail, chip: "TL072" },
  ] }, 48_000);
  c.settle(0);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 4800; i++) {
    const v = c.step(2 * Math.sin((2 * Math.PI * 1000 * i) / 48_000));
    if (i > 960) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  return hi - lo;
}

test("a TL072 ×10 stage swings about 16 V peak to peak on a doubled rail, about 7 V on 9 V", () => {
  const nine = swing({ adapter: 9 }), doubled = swing({ adapter: 9, chip: "ICL7660", mode: "double", amps: 0.002 });
  expect(nine).toBeGreaterThan(6.3);
  expect(nine).toBeLessThan(7.7);
  expect(doubled).toBeGreaterThan(15);
  expect(doubled).toBeLessThan(17);
});

test("regulators drop out, the LM317 follows its resistors, pumps sag through their output resistance", () => {
  // A 78L09 on a 9 V adapter can't make 9 V: it sits a dropout under and lets the ripple through.
  expect(supplyRail({ adapter: 9, chip: "78L09" })).toEqual({ volts: 7.3, ripple: 0.05, span: 7.3 });
  const five = supplyRail({ adapter: 9, chip: "78L05" });
  expect(five.volts).toBe(5);
  expect(five.ripple).toBeLessThan(0.0001);
  expect(supplyRail({ adapter: 12, chip: "LM317", r1: 240, r2: 1500 }).volts).toBeCloseTo(9.06, 2);
  // An inverter beside the adapter: −9 V, less 10 mA through 55 Ω; the LT1054 sags far less.
  expect(boardSupply({ adapter: 9, chip: "ICL7660", mode: "invert", amps: 0.01 }).supplies).toEqual({ V_PLUS: 9, V_MINUS: -8.45 });
  expect(supplyRail({ adapter: 9, chip: "LT1054", mode: "double", amps: 0.01 }).volts).toBeCloseTo(17.9, 6);
  expect(() => supplyRail({ adapter: 12, chip: "ICL7660", mode: "double" })).toThrow();
});
