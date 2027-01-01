// The leg solver's quick sums (src/solver-math.ts, #8282) are the library's own to the last bit, so no creature's pose changes.
import { expect, test } from "bun:test";
import { mat } from "closed-chain-ik/src/core/utils/matrix.js";
import { invert, multiply } from "../src/solver-math.ts";

const own = { multiply: mat.multiply, invert: mat.invert }; // before ik.ts swaps them
const { IkRig } = await import("../src/ik.ts");

/** The same numbers every run. */
function dice(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
/** A matrix that is mostly zeros, as a rig's is. */
function sparse(roll: () => number, r: number, c: number, full: number) {
  const m = mat.create(r, c);
  for (const row of m) for (let i = 0; i < c; i++) row[i] = roll() < full ? roll() * 2 - 1 : 0;
  return m;
}
const flat = (m: Float64Array[]) => m.map((r) => Array.from(r, (v) => v + 0)); // + 0: a zero has no sign that matters

test("a product and an inverse are the library's own, bit for bit", () => {
  const roll = dice(7);
  for (let k = 0; k < 60; k++) {
    const r = 3 + Math.floor(roll() * 24), c = 6 + Math.floor(roll() * 60), a = sparse(roll, r, c, 0.3), b = sparse(roll, c, k % 3 ? r : 1, 0.5);
    const [p, q] = [mat.create(r, b[0]!.length), sparse(roll, r, b[0]!.length, 1)]; // q starts dirty, as a pooled one does
    own.multiply(p, a, b); multiply(q, a, b);
    expect(flat(q)).toEqual(flat(p));
    const t = mat.create(c, r), jjt = mat.create(r, r);
    a.forEach((row, i) => row.forEach((v, j) => { t[j]![i] = v; }));
    own.multiply(jjt, a, t); jjt.forEach((row, i) => { row[i]! += 0.01; });
    const [x, y] = [mat.create(r, r), mat.create(r, r)];
    own.invert(x, jjt); invert(y, jjt);
    expect(flat(y)).toEqual(flat(x));
  }
});

test("a four-legged rig walks through the very same poses", () => {
  // a spine of three, and four legs of three bones off its ends
  const at: number[] = [], up: number[] = [], add = (x: number, y: number, z: number, p: number) => { at.push(x, y, z); return up.push(p) - 1; };
  const root = add(0, 1, 0, -1), chest = add(0.6, 1.05, 0, root), hips = add(-0.6, 1, 0, root), feet: number[] = [];
  add(1.1, 1.5, 0, chest);
  for (const [from, x] of [[chest, 0.6], [hips, -0.6]] as const) for (const z of [-0.2, 0.2]) feet.push(add(x, 0, z, add(x + 0.05, 0.3, z, add(x - 0.08, 0.65, z, from))));
  const walk = (sums: typeof own) => {
    Object.assign(mat, sums);
    const rig = new IkRig(new Float32Array(at), new Int32Array(up)), poses: number[][] = [];
    for (let t = 0; t < 90; t++) {
      rig.moveRoot(t * 0.02, 1 + Math.sin(t / 5) * 0.05, 0);
      feet.forEach((f, i) => { const s = Math.sin(t / 6 + i * 1.6); rig.moveGoal(f, at[f * 3]! + t * 0.02 + s * 0.25, Math.max(0, s) * 0.2, at[f * 3 + 2]!); });
      rig.solve(3);
      poses.push(up.flatMap((_, j) => Array.from(rig.matrixWorld(j))));
    }
    return poses;
  };
  const [quick, plain] = [walk({ multiply, invert }), walk(own)];
  Object.assign(mat, { multiply, invert });
  expect(plain[0]).not.toEqual(plain[89]); // it did walk
  expect(quick).toEqual(plain);
});
