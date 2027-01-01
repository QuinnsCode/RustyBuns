import { expect, test } from "bun:test";
import { turnAtMost, turnToward, wrapAngle } from "../src/angle.ts";

const deg = (d: number) => (d * Math.PI) / 180;

test("a turn across the seam goes the short way", () => {
  // From 170 degrees to -170 is 20 on, not 340 back.
  expect(turnToward(deg(170), deg(-170), 0.5)).toBeCloseTo(deg(180));
  expect(turnToward(deg(-170), deg(170), 0.5)).toBeCloseTo(deg(-180));
  expect(turnToward(deg(10), deg(370), 1)).toBeCloseTo(deg(10));
  for (let from = -720; from <= 720; from += 37) for (let to = -720; to <= 720; to += 41) {
    const by = turnToward(deg(from), deg(to), 1) - deg(from);
    expect(Math.abs(by)).toBeLessThanOrEqual(Math.PI + 1e-9);
    expect(wrapAngle(deg(from) + by - deg(to))).toBeCloseTo(0);
  }
});

test("a turn speed is a limit: a big turn takes its time, a small one lands exactly", () => {
  let yaw = deg(170), steps = 0;
  while (Math.abs(wrapAngle(deg(-100) - yaw)) > 1e-9 && steps < 100) {
    const was = yaw;
    yaw = turnAtMost(yaw, deg(-100), deg(12));
    expect(yaw).toBeGreaterThan(was);
    expect(yaw - was).toBeLessThanOrEqual(deg(12) + 1e-9);
    steps++;
  }
  expect(steps).toBe(8); // 90 degrees, 12 at a time
});
