// The Tone knob over a project that already has both filters set (#8018): it opens as saved, and turning never jumps.
import { expect, test } from "bun:test";
import { toneAt, toneSays, turnTone } from "../src/tone.ts";

test("a track saved with both filters set: the knob shows the difference, stays put until turned, and takes the far side back first", () => {
  const saved = { hicut: 0.5, locut: 0.25 };
  expect(toneAt(saved)).toBe(-0.25);
  expect(toneSays(saved)).toBe("113–640");
  expect(turnTone(saved, toneAt(saved))).toEqual(saved);
  expect(turnTone(saved, -0.375)).toEqual({ hicut: 0.5, locut: 0.125 });
  expect(turnTone(saved, -0.75)).toEqual({ hicut: 0.75, locut: 0 });
  expect(turnTone(saved, 0.5)).toEqual({ hicut: 0, locut: 0.5 });
  expect(turnTone(saved, null)).toEqual({ hicut: 0, locut: 0 });
});
