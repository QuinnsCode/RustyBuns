import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { BOARD, DEXTER, STEER, createHelpers, holdFrom, repoWith, ringsOf, type Spawn } from "../ester/run.ts";
import { HelpersReply } from "../ester/state.ts";
import { check } from "@rustybuns/util/guard";
import { officeTriage } from "../triage/server.ts";

const repo = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "rb-ester-"));
  mkdirSync(path.dirname(path.join(dir, BOARD)), { recursive: true });
  writeFileSync(path.join(dir, BOARD), "");
  mkdirSync(path.join(dir, "apps/agent-office/ester"), { recursive: true });
  writeFileSync(path.join(dir, DEXTER), "");
  mkdirSync(path.join(dir, "node_modules"));
  return dir;
};
const settle = () => new Promise((r) => setTimeout(r, 5));

test("her hold line names the PRs, the last one wins", () => {
  expect(holdFrom(["x", "Ester says hold: #12, #345"])).toEqual([12, 345]);
  expect(holdFrom(["Ester says hold: #1", "Ester says hold: #2"])).toEqual([2]);
  expect(holdFrom(["all green"])).toEqual([]);
});

test("a run goes one at a time, keeps what it printed, and says hold when the board is red", async () => {
  let finish!: (code: number) => void;
  const seen: string[][] = [];
  const spawn: Spawn = (cmd, _cwd, onLine) => {
    seen.push(cmd.slice(1));
    onLine("the board breaks:");
    onLine("Ester says hold: #7");
    return new Promise((r) => (finish = r));
  };
  const { ester, mervin } = createHelpers(spawn);
  const dir = repo();
  expect(ester.start(dir)).toBeNull();
  expect(ester.start(dir)).toEqual({ status: 409, error: "Already on it" });
  expect(ester.state().phase).toBe("running");
  finish(1);
  await settle();
  expect(ester.state()).toMatchObject({ phase: "red", hold: [7], lines: ["the board breaks:", "Ester says hold: #7"] });
  expect(mervin.state().phase).toBe("idle");
  mervin.start(dir);
  finish(0);
  await settle();
  expect(mervin.state().phase).toBe("green");
  expect(seen).toEqual([[expect.stringMatching(/mervin-board\.ts$/), "--check"], [expect.stringMatching(/mervin-board\.ts$/)]]);
});

test("PR by PR is Ester's --check-stages, and whoever started a run hears how it ended", async () => {
  const seen: string[][] = [], ended: string[] = [];
  const { ester } = createHelpers(async (cmd, _cwd, onLine) => (seen.push(cmd.slice(2)), onLine("stage 1 #3: ok"), 0));
  ester.start(repo(), ["--check-stages"], (s) => ended.push(`${s.phase} ${s.lines.join()}`));
  await settle();
  expect(seen).toEqual([["--check-stages"]]);
  expect(ended).toEqual(["green stage 1 #3: ok"]);
});

test("a crash or a repo without the board script is an error, not a hang", async () => {
  const { ester } = createHelpers(async () => 2);
  expect(ester.start(mkdtempSync(path.join(tmpdir(), "rb-ester-")))!.status).toBe(404);
  ester.start(repo());
  await settle();
  expect(ester.state()).toMatchObject({ phase: "error", error: "stopped with exit 2" });
});

test("the routes: a POST from the page needs the header, and only Ester and Mervin answer", async () => {
  const dir = repo();
  const routes = officeTriage(mkdtempSync(path.join(tmpdir(), "rb-ester-data-")), () => [{ id: "f1", dir }]);
  const to = (m: string, p: string, trusted = true) => routes(m, new URL(p, "http://o"), trusted);
  expect((await to("GET", "/__rb/helpers"))!.body).toMatchObject({ ester: { phase: "idle" }, mervin: { phase: "idle" }, dexter: { phase: "idle" } });
  expect((await to("POST", "/__rb/helpers/ester", false))!.status).toBe(403);
  expect((await to("POST", "/__rb/helpers/clippy"))!.status).toBe(404);
  expect((await to("GET", "/__rb/helpers/ester"))!.status).toBe(405);
});

test("the routes run a helper in the floor whose repo has the script, found from a subfolder", async () => {
  const other = mkdtempSync(path.join(tmpdir(), "rb-ester-other-")), root = repo();
  const sub = path.join(root, "apps/agent-office");
  expect(repoWith(BOARD, [other, sub])).toBe(root);
  expect(repoWith(BOARD, [other])).toBeNull();
  const routes = officeTriage(mkdtempSync(path.join(tmpdir(), "rb-ester-data-")), () => [{ id: "a", dir: other }, { id: "b", dir: sub }]);
  expect((await routes("POST", new URL("/__rb/helpers/dexter", "http://o"), true))!.status).toBe(202);
  const none = await officeTriage(mkdtempSync(path.join(tmpdir(), "rb-ester-data-")), () => [{ id: "a", dir: other }])("POST", new URL("/__rb/helpers/mervin", "http://o"), true);
  expect(none!.status).toBe(404);
  expect(JSON.stringify(none!.body)).toContain(other);
});

test("a checkout with no node_modules is installed before the helper runs", async () => {
  const seen: string[][] = [];
  const { mervin } = createHelpers(async (cmd) => (seen.push(cmd.slice(1)), 0));
  const dir = repo();
  rmSync(path.join(dir, "node_modules"), { recursive: true });
  mervin.start(dir);
  await settle();
  expect(seen).toEqual([["install"], [expect.stringMatching(/mervin-board\.ts$/)]]);
  expect(mervin.state().phase).toBe("green");
});

test("a stale node_modules that lacks a package is installed once and the helper retried", async () => {
  const seen: string[][] = [];
  const { mervin } = createHelpers(async (cmd, _cwd, push) => {
    seen.push(cmd.slice(1));
    if (cmd[1] !== "install" && seen.filter((s) => s[0] !== "install").length === 1) return push("error: Cannot find module '@babel/parser'"), 1;
    return 0;
  });
  mervin.start(repo());
  await settle();
  expect(seen.map((s) => s[0]!.replace(/.*\//, ""))).toEqual(["mervin-board.ts", "install", "mervin-board.ts"]);
  expect(mervin.state().phase).toBe("green");
});

test("the rings' lines: one run however many pages ask, the last good run's lines kept, none without the script", async () => {
  let finish!: (code: number) => void, runs = 0;
  const say: string[] = ["hourly  4c1e9a0  1h old  no red  2 waiting"];
  const rings = ringsOf((_cmd, _cwd, onLine) => (runs++, say.forEach(onLine), new Promise((r) => (finish = r))), "bun", 0);
  expect(rings(null)).toEqual([]);
  expect(rings("/r")).toEqual([]);
  expect(rings("/r")).toEqual([]); // still going: no second run
  finish(0);
  await settle();
  expect(rings("/r")).toEqual(say);
  say[0] = "gh: not logged in";
  finish(1);
  await settle();
  expect(rings("/r")).toEqual(["hourly  4c1e9a0  1h old  no red  2 waiting"]);
  expect(runs).toBe(3);
});

test("Ester's card carries steer's call on the newest hire's task, its worker first (#7054)", async () => {
  const dir = repo();
  mkdirSync(path.join(dir, "scripts"));
  // a stand-in steer: echoes the task it was asked about, as advise() would call it
  writeFileSync(path.join(dir, STEER), `console.log("steer (advice only, the hire goes ahead): " + process.argv[process.argv.indexOf("--advise") + 1]);\n`);
  const workers = [{ id: "1", name: "ada", prompt: "Old task" }, { id: "2", name: "bolt", prompt: "Do #7054" }, { id: "3", name: "idle" }];
  const routes = officeTriage(mkdtempSync(path.join(tmpdir(), "rb-ester-data-")), () => [{ id: "f1", dir, workers: { list: () => workers } }]);
  const reply = async () => check(HelpersReply, (await routes("GET", new URL("/__rb/helpers", "http://o"), false))!.body);
  for (let i = 0; i < 100 && !(await reply())?.steer; i++) await new Promise((r) => setTimeout(r, 50));
  expect((await reply())?.steer).toBe("bolt: steer (advice only, the hire goes ahead): Do #7054");
});
