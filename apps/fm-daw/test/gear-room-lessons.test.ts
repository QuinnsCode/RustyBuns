// The gear room's lessons past the basics (src/studio/lessons.ts): an A/B split, an echo in the amp's loop, the sound
// wall played, a build sheet read and its kit downloaded. Each is walked on the room as it starts (startPatch), cable by
// cable, with the mistake a beginner makes and the words that come back; the steps are @rustybuns/gear's checker.
import { expect, test } from "bun:test";
import { startPatch } from "../src/room/room.ts";
import { GEAR_ROOM } from "../src/room/frame.ts";
import { checkLesson, type At, type LessonId, type SheetSeen } from "../src/studio/lessons.ts";
import type { Patch } from "../src/studio.ts";

type End = [string, string];
/** The room as it starts, and moves on it: a cable in, one pulled, a knob set (0 to 1). */
function room() {
  const patch: Patch = startPatch();
  return {
    patch,
    cable: (from: End, to: End) => { patch.cables.push({ from, to }); },
    pull: (id: string, jack: string) => { patch.cables = patch.cables.filter((c) => !(c.from[0] === id && c.from[1] === jack) && !(c.to[0] === id && c.to[1] === jack)); },
    knob: (id: string, knob: string, v: number) => { patch.knobs[id] = { ...patch.knobs[id], [knob]: v }; },
  };
}
const check = (id: LessonId, patch: Patch, sheet: SheetSeen | null = null) => checkLesson(id, { patch, held: null, bounds: GEAR_ROOM, flicks: [], sheet } satisfies At);
const done = (id: LessonId, patch: Patch, sheet?: SheetSeen | null) => check(id, patch, sheet).map((s) => s.done);
const why = (id: LessonId, patch: Patch, sheet?: SheetSeen | null) => check(id, patch, sheet).find((s) => !s.done)?.why ?? null;

test("an A/B split: a dry side is caught, then both sides play through the amp and Blend leans to B", () => {
  const r = room();
  expect(done("split", r.patch)).toEqual([false, false, false, false, false]);
  r.cable(["guitar", "out"], ["split", "in"]);
  // side A cabled straight back: no pedal on it
  r.cable(["split", "send-a"], ["split", "return-a"]);
  expect(why("split", r.patch)).toContain("that side is dry");
  r.pull("split", "send-a");
  r.cable(["split", "send-a"], ["drive", "in"]);
  r.cable(["drive", "out"], ["split", "return-a"]);
  r.cable(["split", "send-b"], ["fuzz", "in"]);
  r.cable(["fuzz", "out"], ["split", "return-b"]);
  expect(done("split", r.patch)).toEqual([true, true, true, false, false]);
  r.cable(["split", "out"], ["brit", "in"]);
  r.cable(["brit", "speaker"], ["cab", "in"]);
  expect(done("split", r.patch)).toEqual([true, true, true, true, false]);
  r.knob("split", "blend", 0.8);
  expect(done("split", r.patch).every(Boolean)).toBe(true);
});

test("an echo in the amp's loop: a pedal in the loop is turned away, Q Tape goes in, its Mix comes down", () => {
  const r = room();
  r.cable(["guitar", "out"], ["brit", "in"]);
  r.cable(["brit", "speaker"], ["cab", "in"]);
  expect(why("loop", r.patch)).toContain("no pedal in front");
  r.pull("guitar", "out");
  r.cable(["guitar", "out"], ["drive", "in"]);
  r.cable(["drive", "out"], ["brit", "in"]);
  expect(done("loop", r.patch)).toEqual([true, false, false, false]);
  // a pedal into the Send
  r.cable(["brit", "send"], ["fuzz", "in"]);
  expect(why("loop", r.patch)).toContain("Pedals go in front of the amp");
  r.pull("brit", "send");
  r.cable(["brit", "send"], ["tape", "in"]);
  r.cable(["tape", "out"], ["brit", "return"]);
  expect(done("loop", r.patch)).toEqual([true, true, true, false]);
  r.knob("tape", "mix", 0.25);
  expect(done("loop", r.patch).every(Boolean)).toBe(true);
});

test("the sound wall played: an envelope into the wrong CV is told where it went", () => {
  const r = room();
  expect(why("wall", r.patch)).toBeNull();
  r.cable(["wall-vco", "saw"], ["wall-vcf", "in"]);
  r.cable(["wall-vcf", "lp"], ["wall-vca", "in"]);
  r.cable(["wall-vca", "out"], ["wall-out", "in-l"]);
  expect(done("wall", r.patch)).toEqual([true, false, false, false, false]);
  r.cable(["wall-seq", "cv"], ["wall-vco", "voct"]);
  r.cable(["wall-seq", "gate"], ["wall-env", "gate"]);
  r.cable(["wall-env", "out"], ["wall-vcf", "cv"]);
  expect(why("wall", r.patch)).toContain("Q Swell's Out goes to Q Filter's CV");
  r.pull("wall-env", "out");
  r.cable(["wall-env", "out"], ["wall-vca", "cv"]);
  r.cable(["wall-lfo", "tri"], ["wall-vcf", "cv"]);
  expect(done("wall", r.patch).every(Boolean)).toBe(true);
});

test("a build sheet read and its kit downloaded: a changed circuit can't be ordered on the stock board", () => {
  const { patch } = room();
  const sheet = (seen: string[], got = false, open: SheetSeen["open"] = { made: true, fits: true }): SheetSeen => ({ open, seen, got });
  expect(check("sheet", patch, null)[0]).toMatchObject({ done: false });
  expect(done("sheet", patch, sheet(["schematic", "pcb", "parts"]))).toEqual([true, true, true, false, false]);
  expect(why("sheet", patch, sheet(["schematic", "pcb", "parts", "files"], false, { made: true, fits: false }))).toContain("stock board does not fit");
  expect(why("sheet", patch, sheet(["schematic", "pcb", "parts", "files"], false, null))).toContain("The sheet is shut");
  expect(done("sheet", patch, sheet(["schematic", "pcb", "parts", "files"], true)).every(Boolean)).toBe(true);
});
