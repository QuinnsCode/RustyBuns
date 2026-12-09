// QDAW's quick start (src/quick-start.ts): someone who just wants to record lands on a free track, never over the groove.
import { expect, test } from "bun:test";
import { demoProject } from "../src/presets.ts";
import { apply, type Project } from "../src/project.ts";
import { quickAsked, quickTrack } from "../src/quick-start.ts";

test("a guitar, then a synth, then a MIDI keyboard each land on a free synth track, and a full sesh keeps the one picked", () => {
  let p: Project = demoProject();
  const name = (i: number) => p.tracks[i].name;
  // the guitar takes the last free track, so the synth after it still has its own
  const guitar = quickTrack(p, "guitar");
  expect(name(guitar)).toBe("Bells");
  p = apply(p, { t: "take", track: guitar, take: { id: "t1", beat: 0, frames: 48000 } });
  const synth = quickTrack(p, "synth");
  expect(name(synth)).toBe("Lead");
  expect(p.tracks[synth].notes).toHaveLength(0);
  p = apply(p, { t: "notes", track: synth, notes: [{ s: 0, l: 1, m: 60, v: 0.8 }] });
  expect(name(quickTrack(p, "midi"))).toBe("Strings");
  // every track holds something: the selected track, not one over someone's groove at random
  for (let i = 0; i < p.tracks.length; i++) if (!p.tracks[i].notes.length) p = apply(p, { t: "notes", track: i, notes: [{ s: 0, l: 1, m: 60, v: 0.8 }] });
  expect(quickTrack(p, "synth", 3)).toBe(3);
});

test("only the three picks are read off a link", () => {
  expect(quickAsked("?play=guitar")).toBe("guitar");
  expect(quickAsked("?play=midi&back=x")).toBe("midi");
  expect(quickAsked("?play=drums")).toBeNull();
  expect(quickAsked("")).toBeNull();
});
