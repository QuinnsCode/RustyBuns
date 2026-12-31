// Every story scene as the page plays it: its names are ones the stage knows, and the Director gets through it.
// A renamed anchor or a take's seconds changed in one place shows up here.
import { expect, test } from "bun:test";
import { Director } from "@rustybuns/util/director";
import { compile, problems, shotList, type ShotScene } from "@rustybuns/util/lab/shotlist";
import { FILMS } from "../src/cinema/films/index.ts";
import { STORY } from "../src/story/anchors.ts";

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
    for (; steps < (c.list.seconds + 1) * 30 && d.scene; steps++) {
      const s = d.step(1 / 30).shot;
      if (s) expect([f, [s.from.x, s.from.y, s.from.z, s.at.x, s.at.y, s.at.z, s.fov ?? 45].every(Number.isFinite)]).toEqual([f, true]);
    }
    expect([f, Math.abs(steps / 30 - c.list.seconds) < 0.2]).toEqual([f, true]);
  }
});

test("the hail stays behind the Commander: whenever they are in the picture, it is from the back, to the last frame", async () => {
  const c = compile(await read("hail.json"), STORY.resolve), d = new Director<ShotScene>(), him = c.where("bridge.commander", 0);
  d.play(c.scene);
  let seen = 0;
  for (let t = 0; t < c.list.seconds - 0.05; t += 1 / 30) {
    const { from, at } = d.step(1 / 30).shot!, to = [him.x - from.x, him.z - from.z], look = [at.x - from.x, at.z - from.z];
    // On the deck's plan: in the picture is inside a wide lens (cos 0.7, 45 degrees either way); they face +z, down the bridge.
    if ((to[0]! * look[0]! + to[1]! * look[1]!) / (Math.hypot(...to) * Math.hypot(...look)) < 0.7) continue;
    seen++;
    expect([t.toFixed(2), from.z < him.z]).toEqual([t.toFixed(2), true]);
  }
  expect(seen).toBeGreaterThan(100);
});

test("a staged film shows what it is about: the camera is on a ship as it breaks, and nobody calls a loss before it", async () => {
  let seen = 0;
  for (const [id, film] of Object.entries(FILMS)) {
    const c = compile(await read(`${id}.json`), STORY.resolve);
    // Only what breaks while the film runs, by the world's clock (a slow take runs it slow).
    for (const a of film.actors) {
      if (!a.breaks || a.breaks.at < 0) continue;
      let t = 0;
      while (c.world(t) < a.breaks.at + 0.05 && t < c.list.seconds) t += 1 / 30;
      expect([id, a.id, t < c.list.seconds]).toEqual([id, a.id, true]);
      const d = new Director<ShotScene>();
      d.play(c.scene);
      const shot = d.step(t).shot!, p = c.where(`war.${id}.${a.id}`, t);
      const to = [p.x - shot.from.x, p.y - shot.from.y, p.z - shot.from.z], look = [shot.at.x - shot.from.x, shot.at.y - shot.from.y, shot.at.z - shot.from.z];
      const cos = to.reduce((n, v, i) => n + v * look[i]!, 0) / (Math.hypot(...to) * Math.hypot(...look));
      expect([id, a.id, cos > 0.8]).toEqual([id, a.id, true]);
      seen++;
    }
  }
  expect(seen).toBeGreaterThanOrEqual(5);
});
