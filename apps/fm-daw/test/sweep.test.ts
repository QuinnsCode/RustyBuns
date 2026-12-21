// The room card's Look around (src/studio/jam.ts sweepPose): in every studio we ship, the camera's lap stays clear of the
// walls and under the ceiling, and glides: no jump from one frame to the next.
import { expect, test } from "bun:test";
import { studios } from "../src/studio/door.ts";
import { SWEEP, sweepOf, sweepPose, walled } from "../src/studio/jam.ts";

test.each(studios().map((s) => [s.id, s.def] as const))("Look around laps %s without a wall or a jump", (_, def) => {
  const path = sweepOf(def), bad: string[] = [];
  let was = sweepPose(path, 1, 0), jump = 0, far = 0;
  for (let i = 0; i <= SWEEP.lap * 60; i++) {
    const s = sweepPose(path, 1, i / 60);
    if (walled(def, s.at[0], s.at[2], 0.05)) bad.push(`${i}: ${s.at.map((v) => v.toFixed(2))}`);
    jump = Math.max(jump, Math.hypot(s.at[0] - was.at[0], s.at[2] - was.at[2]));
    far = Math.max(far, Math.hypot(s.at[0] - path.at[0], s.at[2] - path.at[1]));
    was = s;
  }
  expect(bad).toEqual([]);
  expect(jump).toBeLessThan(0.1); // 6 m/s
  expect(far).toBeGreaterThan(1);
  if (!def.outdoor) expect(path.up).toBeLessThan(def.size.h);
});
