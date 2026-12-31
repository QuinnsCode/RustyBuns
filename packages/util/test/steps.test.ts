import { expect, test } from "bun:test";
import { mulberry32 } from "../src/index.ts";
import { Steps } from "../src/steps.ts";
import { HOP, hop } from "../pieces/samples/hop.ts";

/** How high the sample's ball gets in `secs` of play when the screen draws `fps` frames a second. */
function highest(fps: number, secs: number): { top: number; steps: number } {
  const steps = new Steps(HOP.step, 0.25), ball = { y: 0, vy: 0 };
  let top = 0, n = 0, jump = true;
  for (let i = 0; i < fps * secs; i++) {
    steps.add(1 / fps);
    while (steps.next()) { hop(ball, jump); jump = false; top = Math.max(top, ball.y); n++; }
  }
  return { top, steps: n };
}

test("a jump is as high on a slow phone as on a fast monitor", () => {
  const at60 = highest(60, 2);
  expect(at60.top).toBeGreaterThan(1);
  for (const fps of [8, 24, 30, 75, 144, 240]) {
    const it = highest(fps, 2);
    expect(it.top).toBe(at60.top);
    expect(Math.abs(it.steps - at60.steps)).toBeLessThanOrEqual(1);
  }
});

test("a tab that slept comes back without a sprint, and a rewind owes nothing", () => {
  const steps = new Steps(0.1, 0.25);
  steps.add(600);
  let n = 0;
  while (steps.next()) n++;
  expect(n).toBe(2);
  expect(steps.part).toBeCloseTo(0.5);
  steps.clear();
  expect(steps.next()).toBe(false);
  expect(steps.part).toBe(0);
});

test("the games that moved onto it play the same steps on the same frames as their own loops did", () => {
  // Each game's loop as it was before (#8636): the frame capped, then steps taken off until less than one is owed.
  for (const [step, most, unit] of [[1 / 30, 0.25, 1], [1000 / 30, 250, 1000], [1 / 60, 0.1, 1]] as const) {
    const rand = mulberry32(8636), steps = new Steps(step, most);
    let acc = 0;
    for (let i = 0; i < 20_000; i++) {
      const dt = (rand() < 0.01 ? rand() * 2 : 0.004 + rand() * 0.03) * unit;
      acc += Math.min(dt, most);
      steps.add(dt);
      let was = 0, now = 0;
      while (acc >= step) { was++; acc -= step; }
      while (steps.next()) now++;
      expect(now).toBe(was);
      expect(steps.owed).toBe(acc);
    }
  }
});
