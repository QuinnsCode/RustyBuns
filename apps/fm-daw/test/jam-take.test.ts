// Jam | Record's corners (src/studio/jam-take.ts): a take longer than the loop grows the loop and the groove repeats into
// it, so it sounds as it did; the room's Record message and QDAW's way back only take their own shape.
import { expect, test } from "bun:test";
import { apply, decodeClient, loopBeats } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { NoteTape, backToRoom, dawHref, takeOps, trackAsked } from "../src/studio/jam-take.ts";

test("a take three loops long grows the loop to three copies, every other track's notes repeating into it", () => {
  const p = demoProject(), L = loopBeats(p), drums = p.tracks.findIndex((t) => t.kind === "drum" && t.notes.length);
  const keys = p.tracks.findIndex((t, i) => i !== drums && t.kind === "synth");
  const tape = new NoteTape(), at = 10 * L; // played well into the shared clock, two and a half loops long
  tape.down(2, keys, 60, 0.8, at + 1); tape.up(2, keys, 60, at + 2);
  tape.down(2, keys, 64, 0.7, at + 2.5 * L); tape.up(2, keys, 64, at + 2.5 * L + 1);
  const r = takeOps(p, tape.between(-Infinity, at + 3 * L), at + 3 * L);
  if (typeof r === "string") throw new Error(r);
  const after = r.ops.reduce(apply, p);
  expect(after.bars).toBe(p.bars * 3);
  expect(r.grew).toBe(true);
  expect(after.tracks[drums].notes.length).toBe(p.tracks[drums].notes.length * 3);
  // the take sits from the top of the loop it began in: its first note a beat in, as played
  const mine = after.tracks[keys].notes.filter((n) => n.m === 60 || n.m === 64).map((n) => [n.s, n.m]);
  expect(mine).toContainEqual([1, 60]);
  expect(mine).toContainEqual([2.5 * L, 64]);
  // landed: the next Keep doesn't take those notes again, but a note played in Jam before a Record is still there
  tape.down(2, keys, 67, 0.6, at - 1); tape.up(2, keys, 67, at - 0.5);
  tape.land(at, at + 3 * L);
  expect(tape.between(-Infinity, at + 4 * L).map((h) => h.midi)).toEqual([67]);
});

test("the room's Record message passes with a beat and is turned away without one; QDAW's back link only goes to a jam room", () => {
  expect(decodeClient({ t: "live", e: { t: "rec", on: true, b: 128 } })).toEqual({ t: "live", e: { t: "rec", on: true, b: 128 } });
  expect(decodeClient({ t: "live", e: { t: "rec", on: "yes" } })).toBeNull();
  const href = dawHref("my-studio-ab12", "/jam.html?room=my-studio-ab12&studio=live-room&name=My+studio&sit=keys");
  expect(backToRoom(new URL(href, "https://x").search)).toBe("/jam.html?room=my-studio-ab12&studio=live-room&name=My+studio&sit=keys");
  expect(backToRoom("?back=https%3A%2F%2Fevil.example%2Fjam.html%3Froom%3Dx")).toBeNull();
  expect(backToRoom("?back=%2F%2Fevil.example%2Fjam.html")).toBeNull();
  // sat at a track, QDAW opens on it; a track the sesh hasn't got opens nothing
  expect(trackAsked(new URL(dawHref("r", "/jam.html?room=r", 6), "https://x").search, 12)).toBe(6);
  expect([trackAsked("?track=12", 12), trackAsked("?track=-1", 12), trackAsked("?track=", 12), trackAsked("", 12)]).toEqual([null, null, null, null]);
});
