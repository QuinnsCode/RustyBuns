import { expect, test } from "bun:test";
import { cellDice, cellNoise } from "../src/cell.ts";
import { treeOn } from "../pieces/samples/grove.ts";

test("a square rolls the number it always has: worlds already out there must not move", () => {
  // Written down from Mythic Masters' own copy before it moved here (#8636).
  for (const [x, y, salt, was] of [
    [1, 0, 0, 0.5081244609318674], [0, 1, 0, 0.7682745542842895], [3, -7, 41, 0.23085921397432685],
    [-120, 4096, 601, 0.7332609372679144], [1e6, -1e6, 9, 0.7568532219156623],
  ] as const) expect(cellDice(x, y, salt)).toBe(was);
  // The world's hills ran from -1 to 1, so twice the noise less one.
  for (const [x, y, salt, was] of [
    [0.5, 0.25, 1, -0.6158868396523758], [-3.7, 12.9, 201, -0.08123937112738211], [101.125, -0.001, 602, 0.18078733162527016],
  ] as const) expect(2 * cellNoise(x, y, salt) - 1).toBe(was);
});

test("the dice are fair, and two salts on one square don't move together", () => {
  let low = 0, both = 0, n = 0;
  for (let x = -50; x < 50; x++) for (let y = -50; y < 50; y++, n++) {
    const a = cellDice(x, y, 1) < 0.5, b = cellDice(x, y, 2) < 0.5;
    if (a) low++;
    if (a && b) both++;
  }
  expect(low / n).toBeCloseTo(0.5, 1);
  expect(both / n).toBeCloseTo(0.25, 1);
});

test("noise meets the dice at each corner and never jumps between", () => {
  for (let x = -5; x < 5; x++) expect(cellNoise(x, 3, 7)).toBe(cellDice(x, 3, 7));
  for (let x = -5; x < 5; x += 0.01) expect(Math.abs(cellNoise(x + 0.01, 2.5, 7) - cellNoise(x, 2.5, 7))).toBeLessThan(0.02);
});

test("the sample's trees are where they were when you come back, and none touch", () => {
  const seen = new Map<string, ReturnType<typeof treeOn>>();
  for (let i = -30; i < 30; i++) for (let j = -30; j < 30; j++) seen.set(`${i},${j}`, treeOn(i, j));
  expect([...seen.values()].filter(Boolean).length).toBeGreaterThan(300);
  for (let i = 29; i >= -30; i--) for (let j = 29; j >= -30; j--) {
    const t = treeOn(i, j), right = seen.get(`${i + 1},${j}`);
    expect(t).toEqual(seen.get(`${i},${j}`) ?? null);
    if (t && right) expect(Math.hypot(right.x - t.x, right.y - t.y)).toBeGreaterThan(0.45);
  }
});
