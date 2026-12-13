// The compander chip table (src/circuit/machines.ts, #7684): a 20 dB step into a 2:1 compressor moves its output
// 10 dB, and the expander is the mirror image, a 10 dB step coming out as 20, for the SA571/NE570 and the THAT4301.
import { expect, test } from "bun:test";
import { CellHalf, COMPANDER_CHIPS, companderChip, compressSlope, expandSlope, VcaCompander } from "../src/circuit/index.ts";

const SR = 48000;
const db = (a: number, b: number) => 20 * Math.log10(a / b);

/** The settled RMS out of `run` for a 1 kHz sine of `amp` volts: two seconds in, the last half second measured. */
function settled(run: (u: number) => number, amp: number, t0: number): number {
  let sum = 0, n = 0;
  for (let i = 0; i < SR * 2; i++) {
    const y = run(amp * Math.sin((2 * Math.PI * 1000 * (t0 + i)) / SR));
    if (i >= SR * 1.5) { sum += y * y; n++; }
  }
  return Math.sqrt(sum / n);
}

/** How many dB the output moves for a step of `stepDb` at the input, run straight on, the way a board sees it. */
function moves(run: (u: number) => number, amp: number, stepDb: number): number {
  const lo = settled(run, amp, 0);
  return db(settled(run, amp * 10 ** (stepDb / 20), SR * 2), lo);
}

const SA571_SWING: [number, number] = [-1e3, 1e3];

test("the SA571 and NE570 compress a 20 dB step to 10 dB, and expand a 10 dB step to 20", () => {
  for (const part of ["SA571", "NE570"]) {
    const chip = companderChip(part);
    if (chip?.kind !== "cell") throw new Error(`${part} isn't a gain-cell chip`);
    const comp = new CellHalf(chip, "compress", 2.2e-6, SR, SA571_SWING);
    const exp = new CellHalf(chip, "expand", 2.2e-6, SR, SA571_SWING);
    expect(Math.abs(moves((u) => comp.run(u), 0.05, 20) - 10)).toBeLessThan(0.5);
    expect(Math.abs(moves((u) => exp.run(u), 0.05, 10) - 20)).toBeLessThan(0.5);
  }
});

test("the THAT4301 at 2:1 compresses a 20 dB step to 10 dB, and its mirror expands a 10 dB step to 20", () => {
  const chip = COMPANDER_CHIPS.THAT4301;
  // The detector's timing: 10 uF and 7.5 uA, about 35 ms; 0 dBu its reference.
  const opts = { ct: 10e-6, it: 7.5e-6, ref: 0.775 };
  const comp = new VcaCompander(chip, compressSlope(2), opts, SR);
  const exp = new VcaCompander(chip, expandSlope(2), opts, SR);
  expect(Math.abs(moves((u) => comp.run(u), 0.1, 20) - 10)).toBeLessThan(0.5);
  expect(Math.abs(moves((u) => exp.run(u), 0.1, 10) - 20)).toBeLessThan(0.5);
});

test("a board's part number picks its row, suffixes and all; an unknown chip gets none", () => {
  expect(companderChip("ne570n")).toBe(COMPANDER_CHIPS.NE570);
  expect(companderChip("THAT4301P16-U")).toBe(COMPANDER_CHIPS.THAT4301);
  expect(companderChip("NE571")).toBeUndefined();
});
