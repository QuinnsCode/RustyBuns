import { expect, test } from "bun:test";
import { placeLabels } from "../src/ui/labels.ts";

const at = (x: number, y: number, dist: number) => ({ x, y, w: 200, h: 28, dist });

test("a label stays inside the outer 5% on every side, and one already inside does not move", () => {
  expect(placeLabels([at(1200, 700, 1), at(-10, -10, 2), at(500, 300, 3)], 1280, 720)).toEqual([{ x: 1016, y: 656 }, { x: 64, y: 36 }, { x: 500, y: 300 }]);
});

test("of two labels that overlap only the nearest shows, in either order", () => {
  expect(placeLabels([at(807, 254, 181), at(804, 255, 148)], 1280, 720)).toEqual([null, { x: 804, y: 255 }]);
  expect(placeLabels([at(804, 255, 148), at(807, 254, 181)], 1280, 720)).toEqual([{ x: 804, y: 255 }, null]);
});

test("labels the edge pushes together count as overlapping", () => {
  expect(placeLabels([at(1020, 300, 90), at(1240, 300, 50)], 1280, 720)).toEqual([null, { x: 1016, y: 300 }]);
});

test("a hidden label hides nothing itself", () => {
  expect(placeLabels([at(100, 300, 1), at(250, 300, 2), at(400, 300, 3)], 1280, 720)).toEqual([{ x: 100, y: 300 }, null, { x: 400, y: 300 }]);
});
