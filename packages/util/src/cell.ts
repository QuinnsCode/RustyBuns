// Cell dice: chance that belongs to a place. The same square always rolls the same number, on every machine and in any
// order, so a world can be made as you walk and still be there when you come back, with nothing saved or sent.
// Card: pieces/cell.md.
// Side: shared
import { lerp } from "./index.ts";

/**
 * A number in [0, 1) for square (x, y), whole numbers. `salt` picks which roll: use a new one for each thing you ask of a
 * square (is there a tree, how tall, which kind), or the answers move together.
 */
export function cellDice(x: number, y: number, salt = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The same dice smoothed over the ground between the squares: soft hills, 0 to 1, one hill about a unit wide. */
export function cellNoise(x: number, y: number, salt = 0): number {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(cellDice(i, j, salt), cellDice(i + 1, j, salt), u), lerp(cellDice(i, j + 1, salt), cellDice(i + 1, j + 1, salt), u), v);
}
