// Every story scene as the page plays it: its names are ones the stage knows, and the Director gets through it.
// A renamed anchor or a take's seconds changed in one place shows up here.
import { expect, test } from "bun:test";
import { Director } from "@rustybuns/util/director";
import { compile, problems, shotList, type ShotScene } from "@rustybuns/util/lab/shotlist";
import { STORY, TORPEDO_FLIGHT } from "../src/story/anchors.ts";

const files = [...new Bun.Glob("*.json").scanSync(`${import.meta.dir}/../scenes`)];
const read = (f: string) => Bun.file(`${import.meta.dir}/../scenes/${f}`).json();

test("the story scenes check clean and play to their ends", async () => {
  expect(files.length).toBeGreaterThanOrEqual(8);
  for (const f of files) {
    const json = await read(f);
    expect([f, problems(json, STORY)]).toEqual([f, []]);
    expect(`${shotList(json).id}.json`).toBe(f);
    const c = compile(json, STORY.resolve), d = new Director<ShotScene>();
    d.play(c.scene);
    let steps = 0;
    for (; steps < 2000 && d.scene; steps++) {
      const s = d.step(1 / 30).shot;
      if (s) expect([f, [s.from.x, s.from.y, s.from.z, s.at.x, s.at.y, s.at.z, s.fov ?? 45].every(Number.isFinite)]).toEqual([f, true]);
    }
    expect([f, Math.abs(steps / 30 - c.list.seconds) < 0.2]).toEqual([f, true]);
  }
});

test("the drive kill's torpedo is at the stern when the hit is called", async () => {
  const c = compile(await read("drive-kill.json"), STORY.resolve);
  const hit = c.scene.cues.find(([, cue]) => cue === "drive.hit")![0];
  // The scene file times the cue, slow motion and all; the flight is the anchor's.
  expect(c.since("torpedo.fire", hit)).toBeGreaterThan(TORPEDO_FLIGHT * 0.9);
  expect(Math.abs(c.where("drive.torpedo", hit).z - c.where("drive.stern", hit).z)).toBeLessThan(3);
});
