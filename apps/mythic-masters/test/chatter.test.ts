// The Book's chatter (#7209): it speaks only in a dead zone, never close to a fight or a story beat on either side,
// and it does speak once you have walked enough there.
import { expect, test } from "bun:test";
import { BUFFER, chatter, ChatterLines, LINES, PACE, type Hold } from "../src/chatter.ts";

const FRAME = 1 / 30, WALK = 2; // steps a second at a walk
/** Plays `s` seconds of frames: walking, held by `hold`. Returns the seconds at which the Book spoke. */
function play(c: ReturnType<typeof chatter>, s: number, hold: Hold | null, from = 0) {
  const said: number[] = [];
  for (let t = 0; t < s; t += FRAME) if (c.tick({ dt: FRAME, walked: WALK * FRAME, hold }, "normal", () => "Beat the keeper.")) said.push(from + t);
  return said;
}

test("the Book never speaks within the buffer of a fight or a story beat, and does speak after enough steps in a dead zone", () => {
  for (const hold of ["fight", "beat", "foe"] as const) {
    const c = chatter(7);
    // a long walk all spent near danger: plenty of steps, yet not a word
    expect(play(c, PACE.normal.soft * 2, hold)).toEqual([]);
    // the danger passes: still quiet for the whole buffer
    const after = play(c, 60, null);
    expect(after.length).toBe(1);
    expect(after[0]!).toBeGreaterThanOrEqual(BUFFER[hold] - FRAME);
  }
  // a dead-zone walk: it speaks once the steps are in, and it holds the gap before the next line
  const c = chatter(7), said = play(c, 300, null);
  const first = Math.max(PACE.normal.gap, PACE.normal.steps / WALK);
  expect(said[0]!).toBeGreaterThanOrEqual(first - 1);
  expect(said[0]!).toBeLessThan(first + 1);
  for (let i = 1; i < said.length; i++) expect(said[i]! - said[i - 1]!).toBeGreaterThanOrEqual(PACE.normal.gap - FRAME);
});

test("a lines file with too few thirst lines is refused at load", () => {
  expect(() => ChatterLines({ ...LINES, thirst: LINES.thirst.slice(0, 3) })).toThrow();
});
