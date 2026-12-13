// The DSP chips (src/circuit/machines.ts, #7686): a 3-pot chip's reverb follows its decay pot, a brick's modes
// hold their decay times, and whatever comes out is band-limited below the chip's 16 kHz Nyquist.
import { expect, setDefaultTimeout, test } from "bun:test";
import { DSP_CHIPS, dspBlock, dspChip, type DspBlock } from "../src/circuit/index.ts";

setDefaultTimeout(30_000);
const SR = 48000;

/** Reverb time, seconds: a 50 ms noise burst in, Schroeder's backward integral of the tail, T20 times three. */
function measureRt60(b: DspBlock, seconds: number): number {
  let seed = 1;
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 1073741824 - 1) * 0.3;
  const burst = SR * 0.05, n = Math.round(SR * seconds), e = new Float64Array(n);
  for (let i = 0; i < n; i++) { const y = b.run(i < burst ? noise() : 0); e[i] = y * y; }
  for (let i = n - 2; i >= 0; i--) e[i] += e[i + 1];
  const db = (i: number) => 10 * Math.log10(e[i] / e[burst]);
  let t5 = -1, t25 = -1;
  for (let i = burst; i < n; i++) {
    if (t5 < 0 && db(i) <= -5) t5 = i;
    if (db(i) <= -25) { t25 = i; break; }
  }
  return ((t25 - t5) / SR) * 3;
}

test("the 3-pot chip's reverb decays in the time its pot asks, within 20%", () => {
  for (const pot of [0.1, 0.4, 0.75]) {
    const b = dspBlock("FV-1", 0, SR)!;
    b.pots(pot, 0, 1);
    const want = b.rt60()!;
    const got = measureRt60(b, want * 0.8 + 0.5);
    expect({ pot, want, got, near: Math.abs(got - want) / want <= 0.2 }).toEqual({ pot, want, got, near: true });
  }
});

test("the brick's short, medium and long modes hold their decay times, within 20%", () => {
  const times = DSP_CHIPS["BTDR-1"].programs.map((_, i) => {
    const b = dspBlock("btdr-1", i, SR)!, want = b.rt60()!;
    const got = measureRt60(b, want * 0.8 + 0.5);
    expect({ i, want, got, near: Math.abs(got - want) / want <= 0.2 }).toEqual({ i, want, got, near: true });
    return want;
  });
  expect(times).toEqual([...times].sort((a, b) => a - b));
});

test("every program fits the chip's 128 instructions, and nothing above 16 kHz comes out", () => {
  const rms = (b: DspBlock, hz: number) => {
    let s = 0;
    for (let i = 0; i < SR * 0.3; i++) { const y = b.run(Math.sin((2 * Math.PI * hz * i) / SR) * 0.5); if (i > SR * 0.1) s += y * y; }
    return Math.sqrt(s / (SR * 0.2));
  };
  for (const [part, chip] of Object.entries(DSP_CHIPS)) {
    chip.programs.forEach((p, i) => {
      const at = (hz: number) => { const b = dspBlock(part, i, SR)!; b.pots(0.5, 0, 0.5); return rms(b, hz); };
      const pass = at(1000), stop = Math.max(at(17000), at(20000));
      expect({ part, program: p.name, fits: dspBlock(part, i, SR)!.instructions <= 128, cut: stop / pass < 0.03 })
        .toEqual({ part, program: p.name, fits: true, cut: true });
    });
  }
});

test("a board's part number and program number pick the block; an unknown chip or program gets none", () => {
  expect(dspChip("fv1")).toBe(DSP_CHIPS["FV-1"]);
  expect(dspBlock("FV-1", 2, SR)?.program.kind).toBe("pitch");
  expect(dspBlock("SPN1001", 0, SR)).toBeUndefined();
  expect(() => dspBlock("FV-1", 8, SR)).toThrow();
});
