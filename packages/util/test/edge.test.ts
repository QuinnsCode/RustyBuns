import { expect, test } from "bun:test";
import { edgeMarker } from "../src/edge.ts";

const pad = { side: 40, top: 70, bottom: 30 };
const at = (x: number, y: number, z = 0.9) => edgeMarker({ x, y, z }, 800, 600, pad);

test("in view the marker sits on the thing; out of view it waits at the margin, on the line out to it", () => {
  expect(at(0.5, 0.5)).toMatchObject({ x: 600, y: 150, off: false });
  expect(at(3, 0)).toEqual({ x: 760, y: 300, off: true, angle: 0 });
  // A tall margin at the top keeps it clear of a score bar; the bottom has its own.
  expect(at(0, 4).y).toBeCloseTo(70);
  expect(at(0, -4).y).toBeCloseTo(570);
  // Under the bar is on the screen but not clear of it.
  expect(at(0, 0.9)).toMatchObject({ off: true });
});

test("behind you the arrow points the way it really is, not the mirrored way", () => {
  // The camera says left (-0.5) for a thing behind you on the right.
  const m = at(-0.5, 0, 1.1);
  expect(m).toMatchObject({ off: true, x: 760 });
  expect(Math.cos(m.angle)).toBeCloseTo(1);
  // Dead behind: down, and on the margin, never in the middle of the screen.
  expect(at(0, 0, 1.1)).toMatchObject({ off: true, x: 400, y: 570 });
});
