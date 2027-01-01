// closed-chain-ik's two dearest sums, faster and to the last bit the same (#8282). A solve multiplies and inverts matrices
// that are mostly zeros (a foot depends on its own leg only), and the library works through every zero, a column at a
// time. These skip a zero and walk each row in order, adding the same numbers in the same order, so no pose changes.
// The library calls both through its `mat` object, so `quicken` swaps them there, once, for every rig on the page.
// oxlint-disable-next-line typescript/triple-slash-reference -- a .d.ts of `declare module` has no import form, and every project that checks this file needs it
/// <reference path="./closed-chain-ik.d.ts" />
import { mat } from "closed-chain-ik/src/core/utils/matrix.js";

type Rows = ArrayLike<Float64Array>;

/** `out` = `a` times `b`. */
export function multiply(out: Rows, a: Rows, b: Rows) {
  if (a === out || b === out) throw new Error("Matrix: Cannot multiply to a matrix in place.");
  const n = b.length, k = b[0]!.length;
  for (let r = 0; r < a.length; r++) {
    const o = out[r]!, row = a[r]!;
    if (k === 1) { // a vector: nothing to skip along
      let sum = 0;
      for (let i = 0; i < n; i++) { const v = row[i]!; if (v !== 0) sum += v * b[i]![0]!; }
      o[0] = sum;
      continue;
    }
    for (let c = 0; c < k; c++) o[c] = 0;
    for (let i = 0; i < n; i++) {
      const v = row[i]!;
      if (v === 0) continue;
      const from = b[i]!;
      for (let c = 0; c < k; c++) o[c]! += v * from[c]!;
    }
  }
}

const slow = mat.invert;
let work = new Float64Array(0), rows = new Int32Array(0);
/** `out` = the inverse of the square `m`, by the library's own Gauss-Jordan steps. One with no inverse is left to the library. */
export function invert(out: Rows, m: Rows) {
  const n = m.length, w = 2 * n;
  if (work.length < n * w) { work = new Float64Array(n * w); rows = new Int32Array(n); }
  const d = work, at = rows; // each line is a row of `m`, then the same row of the identity; `at` is where line i starts, so a swap moves nothing
  for (let i = 0; i < n; i++) {
    const s = at[i] = i * w, row = m[i]!;
    for (let c = 0; c < n; c++) { d[s + c] = row[c]!; d[s + n + c] = c === i ? 1 : 0; }
  }
  for (let j = 0; j < n; j++) {
    let most = 0, line = 0;
    for (let i = j; i < n; i++) { const v = d[at[i]! + j]!; if (Math.abs(v) > Math.abs(most)) { most = v; line = i; } }
    if (most === 0) { slow(out, m); return; }
    const p = at[line]!, by = 1 / most;
    at[line] = at[j]!; at[j] = p;
    for (let c = j; c < w; c++) d[p + c]! *= by; // nothing reads left of j again
    for (let i = 0; i < n; i++) {
      if (i === j) continue;
      const s = at[i]!, l = -d[s + j]!;
      if (l === 0) continue;
      for (let c = j; c < w; c++) d[s + c] = d[s + c]! + l * d[p + c]!;
    }
  }
  for (let i = 0; i < n; i++) { const o = out[i]!, s = at[i]! + n; for (let c = 0; c < n; c++) o[c] = d[s + c]!; }
}

/** Every solver on the page uses the two above from here on. */
export function quicken() { mat.multiply = multiply; mat.invert = invert; }
