// #4663: a prompt to a worker whose agent died with no exit heard used to be typed into a dead terminal and lost.
import { expect, setDefaultTimeout } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { endedClicks, endedManager } from "../scripts/ended.ts";
// @ts-expect-error plain JS shim, no types
import * as pty from "../shim/node-pty/index.js";
import { beforePinned, pinnedTest, unpackPinned } from "./pinned.ts";

// the first run downloads the pinned release into .cache, as rustybunsify.ts does
setDefaultTimeout(30_000);

type Handler = (ctx: unknown, c: unknown, msg: unknown) => void;
let WorkerManager: { prototype: object };
let workerHandlers: Record<string, Handler>;
beforePinned(async () => {
  const srv = path.join(await unpackPinned(), "dist/server/server");
  writeFileSync(path.join(srv, "rb-ended.js"), `export * from ${JSON.stringify(path.join(import.meta.dir, "../live/ended.ts"))};\n`);
  // the release's node_modules aren't installed here: keep only our import, and hand the methods the few names they use
  const strip = (js: string) => js.replace(/^import (?!.*rb-ended).*$/gm, "");
  const manager = path.join(srv, "workers/manager.js");
  writeFileSync(manager, strip(endedManager(readFileSync(manager, "utf8"))));
  const ws = path.join(srv, "ws/handlers/workers.js");
  writeFileSync(ws, strip(endedClicks(readFileSync(ws, "utf8"))));
  Object.assign(globalThis, {
    clockWork: () => {},
    truncate: (s: string, n: number) => s.slice(0, n),
    DESK_BY_ID: new Map(),
    str: (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : ""),
    issueNumber: () => undefined,
    workerOf: (ctx: { floor: { workers: { get(id: string): unknown } } }, id: string) => ({ floor: ctx.floor, info: ctx.floor.workers.get(id), wid: id }),
  });
  ({ WorkerManager } = await import(manager));
  ({ workerHandlers } = await import(ws));
});

/** Sprocket at Desk 3, `done`, holding the terminal of an agent that has already exited (its exit never heard). */
async function deadDesk() {
  const agent = Bun.spawn(["sleep", "30"]);
  agent.kill();
  await agent.exited;
  const typed: string[] = [], screen: string[] = [], toasts: string[] = [], launched: (string | undefined)[] = [];
  const info = { id: "w1", name: "Sprocket", kind: "agent", deskId: "d3", status: "idle", sessionId: "fb618739", activity: "" } as Record<string, unknown>;
  const w = { info, pty: { pid: agent.pid, write: (s: string) => typed.push(s), kill: () => {} }, viewers: new Map(), term: { write: (s: string) => screen.push(s) } };
  const manager = Object.assign(Object.create(WorkerManager.prototype), {
    workers: new Map([["w1", w]]),
    events: { toast: (m: string) => toasts.push(m), update: () => {}, data: () => {} },
    tasks: { notePrompt: () => {} },
    worktrees: { checkLost: () => false },
    persist: () => {},
    // where the real one starts the agent again with --resume and this as its first message
    launch: (_w: unknown, prompt: string | undefined) => launched.push(prompt),
  });
  return { manager, info, typed, screen, toasts, launched };
}

pinnedTest("a prompt typed at a dead worker's desk wakes it with that prompt; a told one gets what tell resumes on", async () => {
  const desk = await deadDesk();
  const sent: { t: string; text?: string }[] = [], warned: unknown[] = [];
  const ctx = { floor: { workers: desk.manager }, warn: (_c: unknown, e: unknown) => e && warned.push(e), sendTo: (_c: unknown, m: { t: string }) => sent.push(m) };
  const prompt = "I need you to lead two workers to spike out and finish out qview3d\nin a form the owner can use";
  workerHandlers["worker.prompt"]!(ctx, { peer: { name: "Ryan" } }, { workerId: "w1", prompt });

  // nothing went into the dead terminal: the session ended, and the whole prompt starts it again
  expect(desk.typed).toEqual([]);
  expect(desk.launched).toEqual([prompt]);
  expect(warned).toEqual([]);
  expect(desk.screen.join("")).toContain("Sprocket's session ended");
  expect(desk.toasts).toEqual(["Sprocket's session had ended"]);
  expect(sent.map((m) => m.text)).toEqual(["Sprocket wasn't running: it is starting again with your prompt"]);
  expect(desk.info.status).toBe("starting");

  // office-workers tell resumes on exactly this answer
  const told = await deadDesk();
  expect(told.manager.prompt("w1", "rebase onto main", "Pixel")).toBe("Worker is not running");
  expect(told.typed).toEqual([]);
  expect(told.info.status).toBe("exited");
});

pinnedTest("a key typed into a dead worker's terminal shows the desk asleep; a live worker is typed into as before", async () => {
  const desk = await deadDesk();
  desk.manager.write("w1", "y", "Ryan");
  expect(desk.typed).toEqual([]);
  expect(desk.info).toMatchObject({ status: "exited", activity: "Session ended" });

  const live = await deadDesk();
  const agent = Bun.spawn(["sleep", "30"]);
  try {
    live.manager.workers.get("w1").pty.pid = agent.pid;
    expect(live.manager.prompt("w1", "carry on", "Ryan")).toBeUndefined();
    expect(live.typed).toEqual(["\x1b[200~carry on\x1b[201~"]);
    expect(live.info.status).toBe("idle");
  } finally {
    agent.kill();
  }
});

// Takes keys as Claude Code does: raw, and on Ctrl+Z it lets go of the terminal until something sends it SIGCONT
const AGENT = `
  const take = () => { process.stdin.setRawMode(true); process.stdin.resume(); };
  process.stdin.on("data", (d) => {
    for (const k of d.toString()) {
      if (k !== "\\x1a") { process.stdout.write("<" + k + ">"); continue; }
      process.stdin.setRawMode(false); process.stdin.pause();
      process.stdout.write("suspended");
      return;
    }
  });
  process.on("SIGCONT", () => { take(); process.stdout.write("back"); });
  setInterval(() => {}, 1000);
  take(); process.stdout.write("ready");`;

pinnedTest("Ctrl+Z in an open terminal doesn't leave the agent deaf: what's typed next still reaches it", async () => {
  const desk = await deadDesk();
  const w = desk.manager.workers.get("w1");
  const proc = pty.spawn(process.execPath, ["-e", AGENT], { cols: 80, rows: 24 });
  let screen = "", drawn = () => {};
  proc.onData((s: string) => { screen += s; drawn(); });
  // resolves on the output that shows it; after 5 s, fails with what the screen last showed
  const shows = async (text: string) => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const late = setTimeout(resolve, 5000);
    drawn = () => { if (screen.includes(text)) resolve(); };
    drawn();
    await promise;
    clearTimeout(late);
    expect(screen).toContain(text);
  };
  try {
    w.pty = proc;
    await shows("ready");
    const ctx = { floor: { workers: desk.manager }, workerFloor: () => ({ workers: desk.manager }) };
    const type = (data: string) => workerHandlers["term.input"]!(ctx, { peer: { name: "Ryan" }, attached: new Set(["w1"]) }, { workerId: "w1", data });
    type("a");
    await shows("<a>");
    type("\x1a");
    type("b");
    await shows("<b>");

    // one already suspended when the office is updated comes back on the next Ctrl+Z
    proc.write("\x1a");
    await shows("suspended");
    screen = "";
    type("\x1a");
    await shows("back");
    type("c");
    await shows("<c>");
  } finally {
    proc.kill("SIGKILL");
  }
});

pinnedTest("R in an ended session's terminal resumes it, as the terminal says; other keys don't", async () => {
  const desk = await deadDesk();
  desk.manager.write("w1", "y", "Ryan");
  expect(desk.screen.join("")).toContain("press R to resume");
  expect(desk.launched).toEqual([]);
  desk.manager.write("w1", "r", "Ryan");
  desk.manager.write("w1", "r", "Ryan");
  expect(desk.launched).toHaveLength(1);
  expect(desk.info.status).toBe("starting");
});
