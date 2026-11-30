// flow.ts as a table: from a state, one signal, the state it leaves you in.
import { expect, test } from "bun:test";
import { begin, type Flow, mcp, next, type Signal, type State, STUCK_MS } from "../src/flow.ts";
import { ACTIVE_MS, GONE_MS, STALE_MS } from "../src/tools.ts";

const T = 10_000_000;
const walk = (...signals: Signal[]) => signals.reduce(next, begin(false));
const copied: Signal = { type: "copied", via: "line" };
const tick = (ms: number): Signal => ({ type: "tick", now: T + ms });
const heard = (live: boolean | null = true, ago = 0, ms = 0): Signal => ({ type: "heard", now: T + ms, ago, live, agent: "Claude Code" });
const left: Signal = { type: "left", now: T };
const wrote: Signal = { type: "wrote" };
const frame = (what: "start" | "error" | "loaded"): Signal => ({ type: "frame", what });

const AT: Record<State, Flow> = {
  "need-agent": begin(false),
  waiting: walk(copied, tick(0)),
  help: walk(copied, tick(0), tick(STUCK_MS)),
  connected: walk(heard()),
  building: walk(heard(), wrote),
  made: walk(heard(), wrote, frame("start"), frame("loaded")),
  lost: walk(heard(), left),
};

test.each<[State, string, Signal, State]>([
  ["need-agent", "Copy", copied, "waiting"],
  ["need-agent", "a hello", heard(), "connected"],
  ["need-agent", "a call", { type: "call" }, "connected"],
  ["need-agent", "time", tick(STUCK_MS * 9), "need-agent"],
  ["need-agent", "a frame load", frame("loaded"), "need-agent"],
  ["need-agent", "an old hello: it was here and went", heard(false, GONE_MS), "lost"],
  ["waiting", "59 s", tick(STUCK_MS - 1), "waiting"],
  ["waiting", "60 s", tick(STUCK_MS), "help"],
  ["waiting", "a hello", heard(), "connected"],
  ["waiting", "an old hello", heard(false, GONE_MS), "waiting"],
  ["waiting", "a stream close", left, "waiting"],
  ["help", "a hello", heard(), "connected"],
  ["help", "Copy again", copied, "help"],
  ["connected", "a build", wrote, "building"],
  ["connected", "a frame load", frame("loaded"), "connected"],
  ["connected", "a stream close", left, "lost"],
  ["building", "a clean load", frame("loaded"), "made"],
  ["building", "an error", frame("error"), "building"],
  ["building", "a stream close", left, "lost"],
  ["made", "another build", wrote, "made"],
  ["made", "a stream close", left, "lost"],
  ["lost", "a hello", heard(), "connected"],
  ["lost", "Copy", copied, "lost"],
])("%s, then %s", (from, _, signal, to) => {
  expect(next(AT[from], signal).state).toBe(to);
});

test("a load after an error doesn't make the world; the next clean one does", () => {
  const broken = walk(heard(), wrote, frame("start"), frame("error"), frame("loaded"));
  expect(broken.state).toBe("building");
  expect(next(next(broken, frame("start")), frame("loaded")).state).toBe("made");
});

test("an agent that comes back returns you to where you were, even when its world loaded while it was gone", () => {
  expect(walk(heard(), wrote, left, heard()).state).toBe("building");
  expect(walk(heard(), wrote, left, frame("loaded"), heard()).state).toBe("made");
  expect(next(next(begin(true), left), heard()).state).toBe("made");
});

test("quiet is still here until GONE_MS; a held stream counts until its check-ins are long overdue; the pill follows", () => {
  const curl = walk(heard(false));
  const shows = (f: Flow) => [f.state, mcp(f)];
  expect(shows(curl)).toEqual(["connected", "on"]);
  expect(shows(next(curl, tick(ACTIVE_MS)))).toEqual(["connected", "quiet"]);
  expect(shows(next(curl, tick(GONE_MS)))).toEqual(["lost", "off"]);
  expect(shows(next(walk(heard()), tick(GONE_MS)))).toEqual(["connected", "on"]);
  expect(shows(next(walk(heard()), tick(STALE_MS)))).toEqual(["lost", "off"]);
});
