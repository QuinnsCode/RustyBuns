// The library ships no types for its insides; solver-math.ts swaps two of these functions.
declare module "closed-chain-ik/src/core/utils/matrix.js" {
  type Rows = ArrayLike<Float64Array>;
  export const mat: {
    multiply(out: Rows, a: Rows, b: Rows): void;
    invert(out: Rows, m: Rows): void;
    create(rows: number, cols: number): Float64Array[];
  };
}
