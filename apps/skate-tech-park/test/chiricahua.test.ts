// Chiricahua's line up into the rock stacks (src/levels/chiricahua.ts), ridden end to end: ramp, ledge, ramp, the gap between
// two stacks, and down. A rider who only holds the line's heading and pops at the lip finishes it at any speed a player holds.
import { expect, test } from "bun:test";
import { trackRun } from "../src/levels/goals.ts";
import type { ParkLevel } from "../src/levels/park.ts";
import { PARKS } from "../src/levels/parks.ts";
import { IDLE, start, step } from "../src/sim.ts";
import { level } from "./parks.ts";

const park = (await level("chiricahua")) as ParkLevel, gap = park.gaps[0]!, sp = park.spawns.find((p) => p.name === `${gap.name} run`)!;

/** Rides the line's heading at `line` m/s until 30 m past its foot (or 30 s), popping at the lip unless told not to. */
function ride(line: number, pop = true) {
  const s = start(sp.x, sp.z, sp.yaw, park), run = trackRun(park), foot = park.routes[0]!.points.at(-1)!, floor = s.y;
  let top = 0, bails = 0;
  for (let i = 0; i < 30 * 60 && s.x < foot.x + 30; i++) {
    const err = Math.atan2(200, gap.a.z - s.z) - s.yaw, along = s.x - gap.a.x;
    step(s, { ...IDLE, throttle: s.speed < line ? 1 : -1, boost: !s.air && s.speed < line, steer: s.air ? 0 : Math.max(-1, Math.min(1, err * 3)), jump: pop && along > 3 && along < 8 && !s.air }, park);
    run.update(s);
    top = Math.max(top, s.y - floor);
    if (s.bail > 0) bails++;
  }
  return { s, run, top, bails, floor };
}

test.each([24, 28, 32])("at %d m/s the rider climbs the stacks in stages, clears the gap and rides back down to the ground", (line) => {
  const { s, run, top, bails, floor } = ride(line);
  expect(bails).toBe(0);
  expect(run.done({ kind: "line", name: "Up the Stacks" })).toBe(true);
  expect(run.gaps.get(gap.name)).toBe(1);
  expect(top).toBeGreaterThan(22); // five boards up
  expect(Math.abs(s.y - floor)).toBeLessThan(8); // and back on the ground
});

test("a slow roll off the lip drops into the void: the gap is a real one", () => {
  const { run } = ride(14, false);
  expect(run.gaps.size).toBe(0);
  expect(run.done({ kind: "line", name: "Up the Stacks" })).toBe(false);
});

test("tall columns and balanced rocks crowd the line, and none stands within a board of it", () => {
  const rocks = park.pieces.filter((p) => p.look?.kind === "column" || p.look?.kind === "balanced"), z = park.routes[0]!.points[0]!.z;
  expect(rocks.length).toBeGreaterThan(60);
  expect(rocks.filter((p) => p.height(0, 0) - park.ground.height(p.x, p.z) > 20).length).toBeGreaterThan(30);
  const beside = rocks.filter((p) => Math.abs(p.z - z) > 1); // all but the rock standing in the void, under the flight
  expect(rocks.length - beside.length).toBe(1);
  for (const p of beside) expect(Math.abs(p.z - z) - p.w / 2).toBeGreaterThan(6.5 + 2.2);
  expect(PARKS.length).toBe(64);
});
