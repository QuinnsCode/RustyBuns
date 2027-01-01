// A wood with no end, for the cell sample and its test: what grows on a square comes from its dice alone.
import { cellDice, cellNoise } from "../../src/cell.ts";

export interface Tree { x: number; y: number; r: number }

/** The tree on square (i, j), or null. Somewhere in the middle half of its square, and none out in the clearings. */
export function treeOn(i: number, j: number): Tree | null {
  if (cellNoise(i / 6, j / 6, 1) < 0.45 || cellDice(i, j, 2) > 0.6) return null;
  return { x: i + 0.25 + 0.5 * cellDice(i, j, 3), y: j + 0.25 + 0.5 * cellDice(i, j, 4), r: 0.18 + 0.2 * cellDice(i, j, 5) };
}
