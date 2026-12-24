import { expect, test } from "bun:test";
import { look } from "../src/look.ts";

type Box = [x: number, y: number, w: number, h: number, colour: [number, number, number]];
/** A 160 by 90 picture: a plain background with boxes painted on it, striped like lines of text when `text`. */
function paint(back: [number, number, number], boxes: Box[], text = true) {
  const w = 160, h = 90, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const on = boxes.findLast(([bx, by, bw, bh]) => x >= bx && x < bx + bw && y >= by && y < by + bh && (!text || (x + y) % 3 > 0));
    px.set([...(on?.[4] ?? back), 255], (y * w + x) * 4);
  }
  return { w, h, px };
}
const INK: [number, number, number] = [20, 20, 20], PAPER: [number, number, number] = [250, 250, 250];
const says = (l: ReturnType<typeof look>) => Object.fromEntries(l.says.map((s) => [s.of, s.say]));
const title = { say: "Play now", x: 0.35, y: 0.4, w: 0.3, h: 0.2 };

test("one big title on a plain page: light, roomy, in the middle, and it comes across", () => {
  expect(says(look(paint(PAPER, [[56, 36, 48, 18, INK]]), title))).toEqual({
    "Colour": "Light, with almost no colour", "Space": "Roomy: 91% is empty", "Layout": "Most of it sits halfway down, down the centre", "Main point": "“Play now” comes across first" });
});

test("a pale title beside a wall of loud boxes gets lost, and the read says where the eye goes instead", () => {
  const loud = look(paint(PAPER, [[56, 36, 48, 18, [225, 225, 225]], [104, 0, 56, 88, [220, 20, 20]]]), title);
  expect(says(loud)).toMatchObject({ "Colour": "Light, with red alone to catch the eye", "Main point": "“Play now” gets lost: the eye goes to the middle right first" });
  expect(loud.busy).toBeGreaterThan(look(paint(PAPER, [[56, 36, 48, 18, INK]]), title).busy);
});

test("a screen with nothing on it, or no words, says so", () => {
  expect(says(look(paint(INK, [])))).toEqual({ "Colour": "Dark, with almost no colour", "Space": "Roomy: 100% is empty", "Layout": "Nothing on it", "Main point": "No words stand on it" });
  expect(says(look(paint(INK, []), title))["Main point"]).toBe("“Play now” fades into the background");
});
