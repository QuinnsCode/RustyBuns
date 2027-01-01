import { expect, test } from "bun:test";
import { clearLine, inCone, type Cover } from "../src/sight.ts";
import { BUSH, GUARD, look } from "../pieces/samples/guard.ts";

/** What the guard says with its eyes right on you. */
const at = (x: number, y: number, crouched = false) => look(Math.atan2(y - GUARD.y, x - GUARD.x), x, y, crouched);

test("a guard sees what is near, in front and in the open, and says why not", () => {
  expect(at(14, 14)).toBe("seen");
  expect(at(26, 14)).toBe("too far");
  expect(look(Math.PI, 14, 14, false)).toBe("behind its back");
  expect(at(15, 12.5)).toBe("hidden behind something");   // the tall pillar
});

test("low crates hide you only when you crouch, and a bush beats any distance", () => {
  expect([at(14.9, 8.4), at(14.9, 8.4, true)]).toEqual(["seen", "hidden behind something"]);
  expect([at(BUSH.x, BUSH.y), at(BUSH.x, BUSH.y, true)]).toEqual(["seen", "too far"]);
});

test("a cone works across the seam, and a hill, or cover you aren't told to look past, stops the line", () => {
  expect([inCone(3.1, -3.1, 0.2), inCone(3.1, -2.8, 0.2)]).toEqual([true, false]);
  const sign: Cover = { x: 5, y: 0, r: 0.5, tall: 3 }, flat = { height: () => 0, near: () => [sign] }, hill = { height: (x: number) => (Math.abs(x - 5) < 2 ? 3 : 0), near: () => [] };
  expect([clearLine(flat, 0, 0, 1.6, 10, 0, 1.1), clearLine(flat, 0, 0, 1.6, 10, 0, 1.1, (c) => c === sign), clearLine(hill, 0, 0, 1.6, 10, 0, 1.1), clearLine(hill, 0, 0, 5, 10, 0, 5)]).toEqual([false, true, false, true]);
});
