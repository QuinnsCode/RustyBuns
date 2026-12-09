// The Zener: a diode that, turned round, breaks down at its voltage. Fed through 1 kΩ it holds that voltage
// one way and a forward drop the other; a back-to-back pair holds about Vz + 0.6 V both ways.
import { expect, test } from "bun:test";
import { Circuit, type Part } from "../src/circuit/index.ts";

/** Where `zener` (from "x" to ground) holds `vin` fed through 1 kΩ. */
const held = (zener: Part, vin: number) =>
  new Circuit({ input: "in", output: "x", parts: [{ kind: "R", a: "in", b: "x", ohms: 1000 }, zener] }, 48000).settle(vin);

test("a 4.7 V Zener in a divider clamps near 4.7 V turned round and near 0.7 V forward", () => {
  const z: Part = { kind: "D", a: "gnd", k: "x", bv: 4.7 };
  expect(held(z, 10)).toBeCloseTo(4.7, 1);
  expect(held(z, -10)).toBeCloseTo(-0.68, 1);
  // Under its knee it barely conducts: 3 V passes straight through.
  expect(held(z, 3)).toBeCloseTo(3, 3);
});

test("a back-to-back 4.7 V pair holds about 5.3 V either way, and passes 4 V", () => {
  const pair: Part = { kind: "D", a: "x", k: "gnd", bv: 4.7, pair: true };
  const [up, down] = [held(pair, 10), held(pair, -10)];
  expect(up).toBeGreaterThan(5.1);
  expect(up).toBeLessThan(5.6);
  expect(down).toBeCloseTo(-up, 6);
  expect(held(pair, 4)).toBeCloseTo(4, 3);
});
