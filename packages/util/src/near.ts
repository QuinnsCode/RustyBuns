// Who is near me: things filed by the square of floor they stand on, so a question looks at a few squares, not at everyone.
// Flat numbers in any unit; call them x and z or x and y. Card: pieces/near.md.

/**
 * Things on a floor, filed in squares `size` a side. Two ways to use it, and they don't mix:
 * - file each with its own reach, then ask `at` a spot: who might cover this spot (ground, shots, triggers)?
 * - file each as a point, then ask `within` a distance: who might be this close to me (crowds, sight, picking up)?
 * Both give a few too many and never too few, so check the real distance after. Answers come in the order things were filed,
 * square by square, so a game with a seed plays the same every time.
 */
export class Near<T> {
  private readonly cells = new Map<number, T[]>();
  private readonly none: T[] = [];
  /** Squares to a unit: times this is quicker than divided by the size. */
  private readonly per: number;
  constructor(size: number) { this.per = 1 / size; }

  /** File `t` at (x, z), under every square within `reach` of it. */
  add(t: T, x: number, z: number, reach = 0): void { this.addArea(t, x - reach, z - reach, x + reach, z + reach); }

  /** File `t` under every square this area touches: something long, or something that moved. */
  addArea(t: T, x0: number, z0: number, x1: number, z1: number): void {
    const { cells, per } = this, i1 = Math.floor(x1 * per), j0 = Math.floor(z0 * per), j1 = Math.floor(z1 * per);
    for (let i = Math.floor(x0 * per); i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i * 65536 + j, cell = cells.get(k);
      if (cell) cell.push(t); else cells.set(k, [t]);
    }
  }

  /** What was filed under the square (x, z) is in. The grid's own list, so read it and don't change it. */
  at(x: number, z: number): T[] { return this.cells.get(Math.floor(x * this.per) * 65536 + Math.floor(z * this.per)) ?? this.none; }

  /** What was filed under any square within `reach` of (x, z). A thing filed under two of them comes twice. */
  within(x: number, z: number, reach: number): T[] {
    const { cells, per } = this, out: T[] = [], i0 = Math.floor((x - reach) * per), i1 = Math.floor((x + reach) * per), j1 = Math.floor((z + reach) * per);
    for (let j = Math.floor((z - reach) * per); j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cell = cells.get(i * 65536 + j);
      if (cell) for (const t of cell) out.push(t);
    }
    return out;
  }
}
