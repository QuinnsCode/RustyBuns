import { expect, test } from "bun:test";
import { JUMP_FEEL } from "../src/jump.ts";
import { PLAIN, RUN, run, runner } from "../pieces/samples/gaps.ts";

const EDGE = (RUN.every - RUN.gap) / RUN.speed;   // when the runner comes to the first gap

/** Falls after 1.8 s, with the button down at each of these times and held `hold` seconds. */
const falls = (at: number[], feel = JUMP_FEEL, hold = 0.5) => {
  const r = runner();
  for (let i = 0; i < 1.8 / RUN.step; i++) { const t = i * RUN.step; run(r, at.some((a) => Math.abs(t - a) < RUN.step / 2), at.some((a) => t >= a - RUN.step / 2 && t < a + hold), feel); }
  return r.falls;
};
/** The highest the runner gets from one press held this long. */
const top = (hold: number) => { const r = runner(); let y = 0; for (let i = 0; i < 40; i++) { run(r, i === 0, i * RUN.step < hold); y = Math.max(y, r.y); } return y; };

test("a press just after the edge still jumps the gap, and one much later doesn't", () => {
  expect([falls([EDGE + 0.08]), falls([EDGE + 0.08], PLAIN)]).toEqual([0, 1]);
  expect(falls([EDGE + 0.2])).toBe(1);
});

test("a press just before landing goes off on touchdown, and the press is spent", () => {
  const first = EDGE - 0.65, again = EDGE - 0.1;   // the second press comes while the first jump is still coming down
  expect([falls([first, again]), falls([first, again], PLAIN)]).toEqual([0, 1]);
  const r = runner();
  let jumps = 0;
  for (let i = 0; i < 90; i++) { const { vy } = r; run(r, i === 0 || i === 30, true); if (r.vy > vy + 3 && r.vy > 3) jumps++; }
  expect(jumps).toBe(2);   // one for each press, though the button stays down
});

test("a tap is a short hop, and a hold goes all the way up", () => {
  expect(top(0.02)).toBeLessThan(top(0.5) * 0.6);
  expect(top(0.5)).toBeGreaterThan(0.95);
});
