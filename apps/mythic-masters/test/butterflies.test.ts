// A butterfly's wings (src/world/butterflies.ts): they beat both ways past level, glide held a little up between bursts,
// and never fold through each other or jump from one frame to the next.
import { expect, test } from "bun:test";
import { beat } from "../src/world/butterflies.ts";

test("wings beat in bursts with a glide between, and never fold through each other", () => {
  const at = Array.from({ length: 2600 }, (_, i) => beat(i / 1000));
  expect(Math.max(...at)).toBeLessThan(Math.PI / 2);
  expect(Math.min(...at)).toBeLessThan(-0.3);
  expect(beat(2.2)).toBeCloseTo(0.28);
  expect(beat(2.5)).toBeCloseTo(0.28);
  for (let i = 1; i < at.length; i++) expect(Math.abs(at[i]! - at[i - 1]!)).toBeLessThan(0.03);
  expect(beat(-1)).toBeCloseTo(beat(1.6)); // a clock before zero flies too
});
