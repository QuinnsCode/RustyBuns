// The values resistors and capacitors are sold in (IEC 60063): 24 steps a decade, each about 10 % past the last.
export const E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];

/** The buyable value `steps` away from the one nearest `v` (0 is the nearest itself), on a log scale. */
export function eValue(v: number, steps = 0, series = E24): number {
  const decade = Math.floor(Math.log10(v)) - 1;
  const m = v / 10 ** decade;
  const near = series.reduce((best, s, i) => (Math.abs(Math.log(s / m)) < Math.abs(Math.log(series[best] / m)) ? i : best), 0);
  // 10 rounds up to the next decade's 10, so 9.6k lands on 10k, not 91 of this decade.
  const top = Math.abs(Math.log(100 / m)) < Math.abs(Math.log(series[near] / m));
  const k = (top ? series.length : near) + steps + series.length * 4;
  const d = decade + Math.floor(k / series.length) - 4;
  return Number((series[k % series.length] * 10 ** d).toPrecision(3));
}
