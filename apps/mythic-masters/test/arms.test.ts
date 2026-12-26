import { expect, test } from "bun:test";
import { ArmSwing } from "../src/arms.ts";

const FRAME = 1 / 60;
const wound = (a: ArmSwing, slot: string) => { a.step(FRAME, null, 0, 0); for (let i = 0; i < 20; i++) a.step(FRAME, slot, 1, 0); };

test("jabs take turns between two fists, a slam takes both, and a tail or a horn is never an arm", () => {
  const a = new ArmSwing([{ side: -1, long: 0.4 }, { side: 1, long: 0.4 }, { side: 1, long: 0 }]);
  const lead = () => (a.of(0) > a.of(1) ? 0 : 1);
  wound(a, "light"); const first = lead();
  for (let i = 0; i < 60; i++) a.step(FRAME, null, 0, 0);
  wound(a, "light"); expect(lead()).not.toBe(first);
  for (let i = 0; i < 60; i++) a.step(FRAME, null, 0, 0);
  wound(a, "heavy"); expect(a.of(0)).toBeCloseTo(a.of(1), 5);
  expect(a.of(2)).toBe(0);
});

test("the arm with a club in it does every jab", () => {
  const a = new ArmSwing([{ side: -1, long: 0.25 }, { side: 1, long: 0.45 }]);
  for (let n = 0; n < 3; n++) { wound(a, "light"); expect(a.of(1)).toBeGreaterThan(a.of(0)); for (let i = 0; i < 60; i++) a.step(FRAME, null, 0, 0); }
});
