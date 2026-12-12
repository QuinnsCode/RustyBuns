// An agent at an event over MCP: the field fills its own places to go (the stage, the crowd, the door) beside the one
// the host named, the bot walks there by name, and the sesh hears one `go` for the trip, from which someone else's
// page walks it there on its own. A routine runs a few steps from one call.
import { expect, setDefaultTimeout, test } from "bun:test";
import { mulberry32 } from "@rustybuns/util";
import { randomAvatar } from "@rustybuns/util/avatar";
import { mcpAnswer } from "@rustybuns/util/mcp";
import { arr, check, obj, str } from "@rustybuns/util/guard";
import { setup, useWorld } from "./world-kit.ts";
import { decodeServer, type Live } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { edit } from "../src/studio/builder.ts";
import { newArena } from "../src/studio/stage-build.ts";
import { body, hear, newJam, RADIUS, step, walkOthers } from "../src/studio/jam.ts";
import { trips, type TripEnd } from "../src/studio/marks.ts";
import { remotePlayer, studioTools } from "../src/studio/agent.ts";
import { eventTools } from "../src/studio/event-tools.ts";
import type { StudioDef } from "../src/studio/room.ts";

setDefaultTimeout(20_000);
useWorld();

function field(): StudioDef {
  let def = newArena({ outdoor: true, w: 60, d: 40 });
  for (const e of [
    { t: "stage", at: [0, -12], yaw: 0, w: 10, d: 7 },
    { t: "mark", id: "bar", label: "the bar", at: [18, 8], yaw: Math.PI / 2 },
  ] as const) {
    const out = edit(def, { ...e, at: [e.at[0], e.at[1]] });
    expect(out).toMatchObject({ ok: true });
    def = out.def;
  }
  return def;
}

test("an agent walks a festival field by name: one go per trip, and a routine from one call", async () => {
  const def = field();
  const { world, join } = await setup({}, "event-agent-walks");
  const amyWs = (await join({}, "a".repeat(32))).ws;
  world.webSocketMessage(amyWs, JSON.stringify({ t: "init", project: demoProject() }));
  const botWs = (await join()).ws;
  const bot = remotePlayer({ base: def, name: "Bot", avatar: randomAvatar(mulberry32(7)), wait: async () => {},
    send: (m) => world.webSocketMessage(botWs, JSON.stringify(m)) });
  const pump = () => { for (const m of botWs.sent.splice(0)) bot.hear(m); };
  pump();
  const studio = studioTools(bot.player), tools = [...studio, ...eventTools(bot.player, studio)];
  const call = async (name: string, args: object = {}) => {
    const r = await mcpAnswer(tools, { id: 1, method: "tools/call", params: { name, arguments: args } }, { name: "qollab-studio", version: "0.1.0" });
    pump();
    return JSON.parse((r as { result: { content: { text: string }[] } }).result.content[0].text);
  };
  const fromBot = () => amyWs.sent.splice(0).flatMap((m) => { const d = decodeServer(m); return d?.t === "live" ? [d.e] : []; });
  fromBot();

  // the places: the door, the stage and the crowd in front of it, filled in; the bar, named by the host
  const marks: { id: string; kind: string }[] = await call("event_marks");
  expect(marks.map((m) => m.id)).toEqual(expect.arrayContaining(["door", "stage", "crowd", "bar"]));
  expect(marks.find((m) => m.id === "bar")?.kind).toBe("host");

  // to the bar by its name: there, facing the way the host set, and the sesh heard one go
  expect(await call("event_travel", { to: "The Bar" })).toMatchObject({ ok: true, at: "the bar" });
  expect(Math.hypot(bot.player.jam.me.x - 18, bot.player.jam.me.z - 8)).toBeLessThan(0.3);
  expect(bot.player.jam.me.yaw).toBeCloseTo(Math.PI / 2, 2);
  const heard: Live[] = fromBot(), goes = heard.filter((e) => e.t === "go");
  expect(goes).toEqual([{ t: "go", to: [18, 8], yaw: 1.57 }]);

  // a page that heard only that go walks the bot there by itself
  const watcher = newJam(def);
  hear(watcher, 1, goes[0]!);
  for (let i = 0; i < 60 * 30; i++) walkOthers(watcher, 1 / 60);
  expect(watcher.others.get(1)).toMatchObject({ at: [18, 8], yaw: 1.57, go: null });

  // a routine: crowd, a wait, face the stage, back to the door, from one call; it runs on after answering
  expect(await call("event_routine", { steps: [
    { tool: "event_travel", args: { to: "crowd" } }, { wait: 1 }, { tool: "event_face", args: { to: "stage" } }, { tool: "event_travel", args: { to: "door" } },
  ] })).toEqual({ ok: true, started: true, steps: 4, laps: 1 });
  // the bot's waits resolve at once, so the routine runs out on promises alone: wait for its "finished", no timers
  const routineLog = () => check(obj({ routine: obj({ log: arr(str(200), 6, { min: 0 }) }) }), tools.find((x) => x.name === "event_state")!.execute({}, "agent"))?.routine.log ?? [];
  for (let i = 0; i < 200_000 && !routineLog().includes("finished"); i++) await Promise.resolve();
  const state = await call("event_state");
  expect(state.routine.log).toEqual(["1.1 event_travel: done", "1.3 event_face: done", "1.4 event_travel: done", "finished"]);
  expect(state.you.near).toBe("door");

  // the wrong shapes are turned away, and say why
  expect(await call("event_travel", { to: 5 })).toMatchObject({ ok: false });
  expect(await call("event_travel", { to: "the moon" })).toMatchObject({ ok: false, why: expect.stringContaining("event_marks") });
  expect(await call("event_routine", { steps: [{ tool: "rm_rf" }] })).toMatchObject({ ok: false, why: "There's no rm_rf tool here" });
});

test("on a big field, a bot 70 m out still reaches the other player", async () => {
  let def = newArena({ outdoor: true, w: 150, d: 100 });
  const out = edit(def, { t: "mark", id: "far", label: "the far tent", at: [70, 30], yaw: 0 });
  expect(out).toMatchObject({ ok: true });
  def = out.def;
  const { world, join } = await setup({}, "event-agent-far");
  const amyWs = (await join({}, "a".repeat(32))).ws;
  world.webSocketMessage(amyWs, JSON.stringify({ t: "init", project: demoProject() }));
  const botWs = (await join()).ws;
  const bot = remotePlayer({ base: def, name: "Bot", avatar: randomAvatar(mulberry32(7)), wait: async () => {},
    send: (m) => world.webSocketMessage(botWs, JSON.stringify(m)) });
  const pump = () => { for (const m of botWs.sent.splice(0)) bot.hear(m); };
  pump();
  const studio = studioTools(bot.player), tools = [...studio, ...eventTools(bot.player, studio)];
  amyWs.sent.splice(0);
  const r = await mcpAnswer(tools, { id: 1, method: "tools/call", params: { name: "event_travel", arguments: { to: "far" } } }, { name: "qollab-studio", version: "0.1.0" });
  pump();
  expect(JSON.parse((r as { result: { content: { text: string }[] } }).result.content[0].text)).toMatchObject({ ok: true });
  const heard = amyWs.sent.splice(0).flatMap((m) => { const d = decodeServer(m); return d?.t === "live" ? [d.e] : []; });
  expect(heard).toContainEqual({ t: "go", to: [70, 30], yaw: 0 });
  // the last body is past the old 50 m cut-off, within the walk's arrival step of the mark
  const last = heard.findLast((e) => e.t === "body");
  if (last?.t !== "body") throw new Error("no body reached the other player");
  expect(Math.hypot(last.at[0] - 70, last.at[2] - 30)).toBeLessThan(0.3);
});

test("someone watching a trip sees the walker go round a wall, not through it, with a body a second", async () => {
  // a wall square across the way to the bar; the walker steps round it, and so does their figure on another screen
  const def = { ...field(), walls: [{ from: [5, -1], to: [5, 1] }] } satisfies StudioDef;
  const me = newJam(def), watcher = newJam(def), heard: Live[] = [];
  Object.assign(me.me, { x: 0, z: 0, yaw: -Math.PI / 2 });
  hear(watcher, 1, body(me));
  const walker = trips(me, (e) => heard.push(e));
  let end: TripEnd | null = null;
  void walker.go({ to: [10, 0], yaw: null, run: false, label: "past the wall" }).then((r) => { end = r; });
  const inWall = ([x, z]: readonly number[]) => Math.abs(x! - 5) < RADIUS && Math.abs(z!) < 1;
  let since = 0;
  for (let i = 0; i < 60 * 30 && (walker.now() || heard.length || watcher.others.get(1)?.go); i++) {
    for (const e of heard.splice(0)) hear(watcher, 1, e);
    const w = walker.input(1 / 60);
    if (w) step(me, 1 / 60, { ...w, turn: 0 });
    if (walker.now() && (since += 1 / 60) >= 1) { heard.push(body(me)); since = 0; }
    walkOthers(watcher, 1 / 60);
    expect(inWall(watcher.others.get(1)!.at)).toBe(false);
  }
  await Promise.resolve();
  expect(end).toMatchObject({ ok: true });
  const seen = watcher.others.get(1)!;
  expect(seen.go).toBeNull();
  expect(Math.hypot(seen.at[0] - me.me.x, seen.at[1] - me.me.z)).toBeLessThan(0.3);
});
