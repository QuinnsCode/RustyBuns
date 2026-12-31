// Every story scene as the page plays it: its names are ones the stage knows, and the Director gets through it.
// A renamed anchor or a take's seconds changed in one place shows up here.
import { expect, test } from "bun:test";
import { Director } from "@rustybuns/util/director";
import { compile, problems, shotList, type ShotScene } from "@rustybuns/util/lab/shotlist";
import { FILMS } from "../src/cinema/films/index.ts";
import { FACING, STORY } from "../src/story/anchors.ts";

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

/** The camera stays this near to straight behind their head: past it a cheek shows, then the nose. */
const CONE = (40 * Math.PI) / 180;
// The scenes that stay behind the Commander. The three career scenes are on issue #8672, waiting on the owner.
const BEHIND = ["bridge-establish", "byrne-book", "core-arrival", "corvanth-question", "datrino-broadcast", "datrino-right-call", "debrief-lost", "debrief-won",
  "director-audience", "film-study", "hail", "last-order", "orders-hurt", "orders-line", "orders-open", "orders-shields", "orders-wing-lost"];

test("the bridge scenes stay behind the Commander: whenever they are in the picture, it is from the back, to the last frame", async () => {
  for (const id of BEHIND) {
    const c = compile(await read(`${id}.json`), STORY.resolve), d = new Director<ShotScene>(), anchor = c.list.assets?.["cast.commander"] ?? "";
    d.play(c.scene);
    let seen = 0;
    for (let t = 0; t < c.list.seconds - 0.05; t += 1 / 30) {
      const { from, at } = d.step(1 / 30).shot!, them = c.where(anchor, t), faces = (FACING[anchor] ?? 0) + c.turned(anchor, t);
      const x = from.x - them.x, z = from.z - them.z, lx = from.x - at.x, lz = from.z - at.z;
      // On the deck's plan: in the picture is inside a wide lens (cos 0.7, 45 degrees either way).
      if ((x * lx + z * lz) / (Math.hypot(x, z) * Math.hypot(lx, lz)) < 0.7) continue;
      seen++;
      const off = Math.acos(Math.min(1, -(x * Math.sin(faces) + z * Math.cos(faces)) / Math.hypot(x, z)));
      expect([id, t.toFixed(2), off < CONE]).toEqual([id, t.toFixed(2), true]);
    }
    expect([id, seen > 60]).toEqual([id, true]);
  }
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
