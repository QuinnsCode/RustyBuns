import { expect, test } from "bun:test";
import { type Box, pickNext, rumble } from "../src/index.ts";

// A wide tile over two half tiles over a wide one, and a lone button far down the right.
const top: Box = { x: 0, y: 0, w: 200, h: 40 }, left: Box = { x: 0, y: 50, w: 95, h: 40 }, right: Box = { x: 105, y: 50, w: 95, h: 40 };
const foot: Box = { x: 0, y: 100, w: 200, h: 40 }, far: Box = { x: 500, y: 300, w: 40, h: 40 };
const at = (from: Box, dir: "up" | "down" | "left" | "right") => {
  const all = [top, left, right, foot, far].filter((b) => b !== from);
  return all[pickNext(from, all, dir)];
};

test("focus goes to the nearest box the way you pressed, and a row keeps left and right to itself", () => {
  expect(at(left, "right")).toBe(right);
  expect(at(right, "left")).toBe(left);
  expect(at(right, "down")).toBe(foot);
  expect(at(right, "up")).toBe(top);
  expect(at(foot, "down")).toBe(far);
  // Nothing beside the wide tile, and nothing above it: focus stays.
  expect(at(top, "right")).toBeUndefined();
  expect(at(top, "up")).toBeUndefined();
});

test("a pad with no motor is left alone, and one with a motor gets both strengths", () => {
  const pad = { connected: true, axes: [], buttons: [] };
  expect(() => rumble(1, 1, 50, pad)).not.toThrow();
  const got: object[] = [];
  rumble(0.5, 0.25, 80, { ...pad, vibrationActuator: { playEffect: async (_t, p) => got.push(p) } });
  expect(got).toEqual([{ duration: 80, strongMagnitude: 0.5, weakMagnitude: 0.25 }]);
});
