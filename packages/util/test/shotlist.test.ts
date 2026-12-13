// A scene written as JSON, compiled and played by the Director the way a page does it, and what a wrong file says.
import { expect, test } from "bun:test";
import { Director } from "../src/director.ts";
import { compile, problems, shotListSchema, type Place, type SceneStage, type ShotScene } from "../src/lab/shotlist.ts";

const anchors: { [name: string]: Place } = {
  you: { x: 0, y: 0, z: 0 },
  them: { x: 0, y: 0, z: 10 },
  // A runner: stands until "go" fires, then 4 m a second of the world.
  runner: (_t, since) => ({ x: 4 * since("go"), y: 0, z: 0 }),
};
const stage: SceneStage = { resolve: (a) => anchors[a], assets: ["cast.you"], cues: ["go"] };
const scene = () => ({
  id: "demo",
  seconds: 8,
  cast: { you: "you", them: "them", runner: "runner" },
  assets: { "cast.you": "you" },
  takes: [
    { shot: "dolly", seconds: 2, from: [0, 2, -8], to: [0, 2, -4], look: "them" },
    { shot: "overShoulder", seconds: 2, subject: "you", look: "them" },
    { shot: "track", seconds: 4, subject: "runner", offset: [0, 1, -5], lag: 0, slow: 0.5, into: { flash: 0.4 } },
  ],
  events: [
    { at: 1, line: { who: "Captain", text: "Turn round." }, seconds: 1.5 },
    { at: 0.5, card: { text: "The Table" }, seconds: 2 },
    { at: 4, cue: "go" },
    { at: 5, look: "dip", seconds: 1 },
  ],
});

test("a shot list compiles and the Director plays it: camera, lines, cards, cues and slow motion at their seconds", () => {
  const c = compile(scene(), stage.resolve);
  const d = new Director<ShotScene>();
  d.play(c.scene);
  const to = (t: number) => { d.seek(t); return d.frame; };

  // The dolly starts at `from`, ends at `to`, and looks at the other end of the room.
  expect(to(0).shot).toMatchObject({ from: { x: 0, y: 2, z: -8 }, at: { x: 0, y: 0, z: 10 }, mix: 1 });
  expect(to(1.999).shot!.from.z).toBeCloseTo(-4, 1);
  expect(to(1.5).line).toEqual({ who: "Captain", text: "Turn round." });
  expect(to(1.5).cards.map((k) => k.card.text)).toEqual(["The Table"]);
  // Over your shoulder: behind you, to one side, on them.
  const shoulder = to(3).shot!;
  expect(shoulder.from.z).toBeLessThan(0);
  expect(shoulder.from.x).not.toBe(0);
  expect(shoulder.at).toEqual({ x: 0, y: 1.45, z: 10 });
  expect([to(3).line, to(3).cards]).toEqual([null, []]);
  // The flash straddles the join; the dip is at its darkest half way through.
  expect(to(4).look.flash).toBeCloseTo(1, 1);
  expect(to(5.5).look.dip).toBeCloseTo(1, 5);
  // Two seconds after the cue, in a half-speed take, the runner has gone one second's worth, and the camera with it.
  expect(c.since("go", 6)).toBeCloseTo(1, 5);
  expect(to(6).shot!.from.x).toBeCloseTo(4, 5);
  expect(to(6).look.slow).toBe(0.5);

  // And played through, it ends by itself.
  d.cut();
  d.play(c.scene);
  let ended = false;
  for (let i = 0; i < 100 && !ended; i++) ended = d.step(0.1).ended?.id === "demo";
  expect(ended).toBe(true);
});

test("a wrong file says where it is wrong", () => {
  const wrong = (change: (s: ReturnType<typeof scene>) => unknown) => problems(change(scene()), stage);
  expect(problems(scene(), stage)).toEqual([]);
  expect(wrong((s) => ({ ...s, seconds: 9 }))).toEqual(["seconds: the takes add up to 8 s, not 9"]);
  expect(wrong((s) => ({ ...s, takes: [s.takes[0], { shot: "overShoulder", seconds: 6, subject: "yuo", look: "them" }] }))).toEqual(['takes.1.subject: no cast name "yuo" (you, them, runner)']);
  expect(wrong((s) => ({ ...s, takes: [{ shot: "zoom", seconds: 8 }] }))[0]).toStartWith("takes.0.shot: one of truck");
  // A misspelt optional field is an error, not silently the default.
  expect(wrong((s) => ({ ...s, takes: [{ ...s.takes[0], sloww: 0.2 }, ...s.takes.slice(1)] }))[0]).toStartWith("takes.0.sloww: not a field here");
  expect(wrong((s) => ({ ...s, cast: { ...s.cast, them: "nobody" }, events: [{ at: 1, cue: "stop" }] }))).toEqual(['cast.them: the game has no anchor "nobody"', 'events.0.cue: the game has no cue "stop"']);
  expect(() => compile({ id: "x" }, stage.resolve)).toThrow("seconds: a number");

  // The schema comes from the same definition, so it names the same fields.
  expect(shotListSchema).toMatchObject({ type: "object", additionalProperties: false, required: ["id", "seconds", "cast", "takes"] });
});

test("a scene's look is data: its lights stand at points and follow them; a wrong look says where", () => {
  const lit = { ...scene(), look: { sky: "#02040a", sun: { intensity: 1.6, from: [40, 80, 55] }, lights: [{ name: "chase", at: { on: "runner", offset: [0, 2, 0] }, color: "#ffd8a0", intensity: 40 }] } };
  expect(problems(lit, stage)).toEqual([]);
  const c = compile(lit, stage.resolve);
  // The runner sets off when "go" fires at 4 s; the light rides 2 m over it.
  const at = c.list.look?.lights?.[0]?.at;
  if (!at) throw new Error("the light should survive compile");
  expect(c.point(at, 0)).toEqual({ x: 0, y: 2, z: 0 });
  expect(c.point(at, 6).x).toBeGreaterThan(0);
  expect(c.list.look?.sun?.from).toEqual([40, 80, 55]);
  // A file with no look still reads: the game keeps its own lights.
  expect(compile(scene(), stage.resolve).list.look).toBeUndefined();

  const wrong = (look: unknown) => problems({ ...scene(), look }, stage);
  expect(wrong({ sky: "red" })[0]).toStartWith("look.sky:");
  expect(wrong({ sunn: { intensity: 1, from: [0, 1, 0] } })[0]).toStartWith("look.sunn: not a field here");
  expect(wrong({ lights: [{ name: "a", at: "yuo", color: "#ffffff", intensity: 1 }] })).toEqual(['look.lights.0.at: no cast name "yuo" (you, them, runner)']);
  expect(shotListSchema).toMatchObject({ properties: { look: { type: "object", additionalProperties: false } } });
});
