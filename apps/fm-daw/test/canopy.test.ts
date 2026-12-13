import { expect, test } from "bun:test";
import { gust, lift } from "../src/studio/canopy.ts";

test("a kite's tied corners hold in any wind, and its belly fills when a gust comes through", () => {
  let most = 0;
  for (let t = 0; t < 60; t += 0.25) {
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) expect(lift(u, v, 0.3, 8, 5, -12, t)).toBe(0);
    most = Math.max(most, lift(0.5, 0.5, 0.3, 8, 5, -12, t));
    expect(gust(5, -12, t)).toBeGreaterThanOrEqual(0);
    expect(gust(5, -12, t)).toBeLessThanOrEqual(1);
  }
  // an 8 m kite's belly stands a hand to half a metre off where it hangs, never a sail torn loose
  expect(most).toBeGreaterThan(0.2);
  expect(most).toBeLessThan(0.6);
});
