import { expect, test } from "bun:test";
import { type Project, sanitize } from "../src/project.ts";
import { fromAddress } from "../src/songs.ts";

test("?song= opens that song, ?track= selects the track as numbered on screen", () => {
  const got = fromAddress("?song=wobble-lab&track=6");
  expect([got?.project.bpm, got?.project.tracks[got.track]?.name]).toEqual([140, "Wobble"]);
  expect(fromAddress("?song=wobble-lab&track=99")?.track).toBe(0);
  expect(fromAddress("?song=nope")).toBeNull();
  expect(fromAddress("")).toBeNull();
});

test("?song=trailer opens the trailer's score in the desk, every note and lane kept by the project loader", () => {
  const p = fromAddress("?song=trailer")!.project, kept = sanitize(JSON.parse(JSON.stringify(p)))!;
  expect(p.bpm).toBe(66);
  const shape = (x: Project) => x.tracks.map((t) => [t.notes.length, (t.auto ?? []).map((l) => l.pts.length)]);
  expect(shape(kept)).toEqual(shape(p));
});
