// What comes up beside the planks (src/world/undertow.ts): only over water, spread out, and never on top of you.
import { expect, test } from "bun:test";
import { LASTS, pose, risesOf, UNDER } from "../src/world/undertow.ts";
import { pointAt, TRAILS, WORLD } from "../src/world/trail.ts";
import { dry } from "../src/world/world.ts";
import { HALF } from "../src/world/causeway.ts";

test("every crossing has something under it, over water, never two at once", () => {
  expect(risesOf(1).length).toBeGreaterThan(3); // the Pine Barrens' long crossing, the first one anybody meets
  for (const [n, t] of TRAILS) {
    const rises = risesOf(n);
    for (const [i, r] of rises.entries()) {
      const p = pointAt(t, r.s);
      expect(dry(WORLD, p.x, p.z)).toBe(false);
      if (i) expect(r.s - rises[i - 1]!.s).toBeGreaterThan(100);
    }
  }
});

test("a back keeps clear of the boards; a shadow goes right under them", () => {
  const sides = (kind: (typeof UNDER)[number]) => Array.from({ length: 60 }, (_, i) => pose(kind, 1, (i / 59) * LASTS[kind]).across);
  expect(Math.min(...sides("back"))).toBeGreaterThan(HALF * 3);
  expect(Math.min(...sides("shade"))).toBeLessThan(-20);
  expect(Math.max(...sides("shade"))).toBeGreaterThan(20);
});
