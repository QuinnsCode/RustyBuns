import { expect, test } from "bun:test";
import { ground, shore, WATER } from "../src/studio/lakeside.ts";

test("the canopy's floor is level and dry, the lake is a short walk off, and the meadow holds no ponds", () => {
  // the canopy is 45 m across: every pole foot stands on y = 0
  for (let a = 0; a < Math.PI * 2; a += 0.1) for (let d = 0; d <= 24; d += 3) expect(Math.abs(ground(Math.sin(a) * d, Math.cos(a) * d))).toBeLessThan(0.01);
  // north of the floor, within a stone's throw, you are in the water
  expect(ground(0, -60)).toBeLessThan(WATER - 1);
  expect(shore(0)).toBeGreaterThan(-60);
  // inland of the beach the ground never dips under the lake's surface
  for (let x = -400; x <= 400; x += 7) for (let z = shore(x) + 6; z <= 400; z += 7) expect(ground(x, z)).toBeGreaterThan(WATER);
});
