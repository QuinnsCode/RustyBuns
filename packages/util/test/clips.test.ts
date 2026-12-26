// What a scene's clips do at any second: which play, how far through, how they stack, and where a move has carried
// someone, with the camera on them, in slow motion too.
import { expect, test } from "bun:test";
import { compile, problems, shotListSchema, type ClipSpec, type Place, type SceneStage } from "../src/lab/shotlist.ts";

const anchors: { [name: string]: Place } = { gate: { x: 0, y: 0, z: 0 }, post: { x: 2, y: 0, z: 0 }, sky: { x: 0, y: 90, z: 0 } };
const clips: { [asset: string]: { [clip: string]: ClipSpec } } = {
  "set.gate": { open: { seconds: 2, hold: true }, close: { seconds: 2, hold: true } },
  "cast.guard": { wave: { seconds: 1 } },
};
const stage: SceneStage = {
  resolve: (a) => anchors[a],
  assets: ["set.gate", "cast.guard", "set.sky"], cues: [],
  clips: (id) => clips[id],
};
const scene = (clips: unknown) => ({
  id: "gate", seconds: 10, cast: { gate: "gate", guard: "post", sky: "sky" },
  assets: { "set.gate": "gate", "cast.guard": "post", "set.sky": "sky" },
  takes: [{ shot: "still", seconds: 4, from: [0, 2, 9], at: "guard" }, { shot: "still", seconds: 6, from: [0, 2, 9], at: "guard", slow: 0.5 }],
  clips,
});
const says = (c: ReturnType<typeof compile>, anchor: string, t: number) =>
  c.playing(anchor, t).filter((h) => h.group === "upper").map((h) => [h.region.clip, Math.round(h.clipTime * 100) / 100, Math.round(h.weight * 100) / 100]);

test("a held door stays as its clips leave it, before the first and after each, whatever order the file lists them in", () => {
  const c = compile(scene([
    { on: "gate", clip: "close", at: 3, seconds: 1, hold: true },
    { on: "gate", clip: "open", at: 1, seconds: 1, hold: true },
  ]), stage.resolve);
  expect(says(c, "gate", 0)).toEqual([["open", 0, 1]]);
  expect(says(c, "gate", 1.5)).toEqual([["open", 0.5, 1]]);
  expect(says(c, "gate", 2.5)).toEqual([["open", 1, 1]]);
  expect(says(c, "gate", 3.5)).toEqual([["close", 0.5, 1]]);
  expect(says(c, "gate", 9)).toEqual([["close", 1, 1]]);
  expect(says(c, "post", 1.5)).toEqual([]);
});

test("a clip that isn't held fades in and out, plays through as many times as it says, and runs slow in a slow take", () => {
  const c = compile(scene([{ on: "guard", clip: "wave", at: 3, seconds: 2, times: 2, fadeIn: 0.5, fadeOut: 0.5 }]), stage.resolve);
  expect(says(c, "post", 2.9)).toEqual([]);
  expect(says(c, "post", 3.25)).toEqual([["wave", 0.25, 0.5]]);
  // One second of the world to second 4, then two seconds of the scene for the other one.
  expect(says(c, "post", 5)).toEqual([["wave", 1.5, 1]]);
  expect(c.after(3, 2)).toBeCloseTo(6, 5);
  expect(c.after(3, 60)).toBe(10);
  expect(says(c, "post", 6.1)).toEqual([]);
});

test("a move carries someone from their anchor, turns them, and leaves them there; the camera goes with them", () => {
  const c = compile(scene([{ on: "guard", move: [0, 0, -4], turn: 1, at: 1, seconds: 2 }, { on: "guard", move: [3, 0, 0], at: 3, seconds: 1 }]), stage.resolve);
  expect(c.where("post", 0.5)).toEqual({ x: 2, y: 0, z: 0 });
  expect(c.where("post", 2)).toEqual({ x: 2, y: 0, z: -2 });
  expect(c.turned("post", 2)).toBeCloseTo(0.5, 5);
  expect(c.where("post", 8)).toEqual({ x: 5, y: 0, z: -4 });
  expect(c.reel.at(8).at).toEqual({ x: 5, y: 0, z: -4 });
  expect(c.where("gate", 8)).toEqual({ x: 0, y: 0, z: 0 });
});

test("a clip that can't play is said with its path", () => {
  const say = (clip: unknown) => problems(scene([clip]), stage);
  expect(say({ on: "guard", clip: "wave", at: 1, seconds: 1 })).toEqual([]);
  expect(say({ on: "guard", clip: "open", at: 1, seconds: 1 })).toEqual(['clips.0.clip: "guard" has no clip "open" (wave)']);
  expect(say({ on: "sky", move: [0, 1, 0], at: 1, seconds: 1 })).toEqual(['clips.0.on: nothing that takes clips stands at "sky" (sky)']);
  expect(say({ on: "ghost", clip: "wave", at: 1, seconds: 1 })[0]).toContain('no cast name "ghost"');
  expect(say({ on: "guard", clip: "wave", at: 10, seconds: 1 })[0]).toContain("before the scene ends");
  expect(say({ on: "guard", clip: "wave", at: 1, seconds: 1, mvoe: 2 })[0]).toContain("not a field here");
  expect(say({ on: "guard", at: 1, seconds: 1 })[0]).toContain("a clip or a move");
  expect(JSON.stringify(shotListSchema)).toContain('"clips":{"type":"array"');
});
