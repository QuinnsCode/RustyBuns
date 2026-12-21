import { expect, test } from "bun:test";
import { deckOf, GAP, LIFT, onRoad, planksOf } from "../src/world/causeway.ts";
import { TRAILS, WORLD } from "../src/world/trail.ts";
import { heightAt, waterAt } from "../src/world/world.ts";

test("the trail crosses a lake on planks, one after the other from bank to bank, and is bare ground on land", () => {
  const trail = { pts: [{ x: 0, z: 0 }, { x: 100, z: 0 }] }, lake = (x: number) => (x > 30 && x < 70 ? -2 : 1);
  const planks = planksOf(trail, lake, () => 0), deck = deckOf(planks);
  for (let x = 30; x <= 70; x += 0.5) expect(deck(x, 0)).toBeGreaterThanOrEqual(LIFT);
  expect(deck(50, 1.5)).toBeCloseTo(LIFT);
  expect([deck(50, 3), deck(10, 0), deck(90, 0)]).toEqual([undefined, undefined, undefined]);
  for (let i = 1; i < planks.length; i++) expect(planks[i]!.x - planks[i - 1]!.x).toBeLessThan(GAP * 1.1);
  expect([onRoad(trail, 50, 4), onRoad(trail, 50, 9)]).toEqual([true, false]);
});

test("no region's trail leaves you wading", () => {
  const ground = (x: number, z: number) => heightAt(WORLD, x, z), water = (x: number, z: number) => waterAt(WORLD, x, z);
  for (const t of TRAILS.values()) {
    const planks = planksOf(t, ground, water), deck = deckOf(planks);
    for (let i = 0; i + 1 < t.pts.length; i++) for (let u = 0; u < 1; u += 0.01) {
      const x = t.pts[i]!.x + (t.pts[i + 1]!.x - t.pts[i]!.x) * u, z = t.pts[i]!.z + (t.pts[i + 1]!.z - t.pts[i]!.z) * u;
      expect(water(x, z) - Math.max(ground(x, z), deck(x, z) ?? -9)).toBeLessThan(0.1);
    }
  }
});
