// The grounds as one sound field (#7574, src/studio/hear.ts): walking between two stages, each is heard by its level
// where you stand, the louder one wins, and the far one stays a bleed under it.
import { expect, test } from "bun:test";
import { MILD_FIELD } from "@rustybuns/gear";
import { BLEED_DB, stageMix, stageSpl } from "../src/studio/hear.ts";
import type { Speaker } from "../src/studio/pa-room.ts";

/** Two stacks 8 m apart at `z`, facing along `yaw`, in a mild night's air. */
const stage = (z: number, yaw: number): Speaker[] => [-4, 4].map((x) => ({ at: [x, z], yaw, side: "mono", field: MILD_FIELD }));
// two equal stages 60 m apart, facing each other across the field
const stages = [stage(0, 0), stage(60, Math.PI)];
/** Each stage as heard at (0, z), dB: its level there plus its share. */
const heard = (z: number) => {
  const db = stages.map((s) => stageSpl(s, { x: 0, z }));
  return stageMix(db).map((g, i) => db[i] + 20 * Math.log10(g));
};

test("midway between two equal stages both are heard within 1 dB; 10 m from one, the other is 12 dB down or more", () => {
  const [a, b] = heard(30);
  expect(Math.abs(a - b)).toBeLessThan(1);
  const [near, far] = heard(10);
  expect(near - far).toBeGreaterThanOrEqual(12);
});

test("the crossfade keeps the loudness, the loudest wins, the far one never drops past the bleed, and only four play", () => {
  // equal power: two equal stages are each 3 dB down, together as loud as one
  const two = stageMix([100, 100]);
  expect(two.reduce((t, g) => t + g * g, 0)).toBeCloseTo(1, 6);
  // 20 dB apart: the near one nearly whole, the far one held at the bleed under it
  const [near, far] = stageMix([100, 80]);
  expect(near).toBeGreaterThan(0.99);
  expect(20 * Math.log10(far / near)).toBeCloseTo(BLEED_DB, 6);
  // a fifth stage past the cap is silent, and so is one with no speakers
  expect(stageMix([90, 95, 100, 85, 80]).map((g) => g > 0)).toEqual([true, true, true, true, false]);
  expect(stageMix([100, -Infinity])).toEqual([1, 0]);
});
