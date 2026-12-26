// #8441: the queue took the desk of any worker of its own whose turn had ended, with work unpushed, no PR or a job still
// running. The patched queue of the pinned release, over real worktrees: who stays, who goes, and what the floor hears.
import { $ } from "bun";
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { asksForPr, backgroundOf, shellRunning } from "../live/seat.ts";
import type { Proc } from "../live/reaper.ts";
import { seatClaude, seatFloor, seatQueue } from "../scripts/seat.ts";
import { beforePinned, pinnedTest, unpackPinned } from "./pinned.ts";

// the first run downloads the pinned release into .cache, as rustybunsify.ts does
setDefaultTimeout(30_000);

interface Tree { path: string; branch: string; base: string }
interface Trees { inspect(wt: Tree, landed?: string): Promise<{ dirty: number; unpushed: number }>; create(slug: string): Tree | string }
interface Queue { add(prompt: string, by: string): string | undefined; tasks: object[]; shutdown(): void; onWorker(w: object): void }
let TaskQueue: new (dir: string, workers: object, worktree: boolean, events: object) => Queue;
let Worktrees: new (dir: string) => Trees;
let claude: { hook: { handle(h: object, event: string, payload: unknown): boolean } };
const temps: string[] = [];
const temp = () => { const d = mkdtempSync(path.join(tmpdir(), "seat-")); temps.push(d); return d; };
const box = process.env.OFFICE_BOX_DIR;
beforePinned(async () => {
  process.env.OFFICE_BOX_DIR = temp(); // the send-home log
  const srv = path.join(await unpackPinned(), "dist/server/server");
  writeFileSync(path.join(srv, "rb-seat.js"), `export * from ${JSON.stringify(path.join(import.meta.dir, "../live/seat.ts"))};\n`);
  for (const [rel, change] of [["queue.js", seatQueue], ["floor.js", seatFloor], ["providers/claude.js", seatClaude]] as const)
    writeFileSync(path.join(srv, rel), change(readFileSync(path.join(srv, rel), "utf8")));
  ({ TaskQueue } = await import(path.join(srv, "queue.js")));
  ({ Worktrees } = await import(path.join(srv, "worktrees.js")));
  ({ claude } = await import(path.join(srv, "providers/claude.js")));
});
const queues: Queue[] = [];
afterAll(() => {
  if (box === undefined) delete process.env.OFFICE_BOX_DIR; else process.env.OFFICE_BOX_DIR = box;
  for (const q of queues) q.shutdown();
  for (const d of temps) rmSync(d, { recursive: true, force: true });
});

const until = async (what: () => unknown) => { for (let i = 0; i < 500 && !what(); i++) await Bun.sleep(10); }; // sleep: polls the queue's state every 10 ms and gives up after 5 s

interface Case { prompt?: string; pr?: number; bg?: number; landed?: boolean; change?: (dir: string) => Promise<unknown> }
/** Gizmo at the only desk, its turn on a queued task just ended with everything pushed (then `change`), and a task waiting. */
async function floor(o: Case = {}) {
  const top = temp(), dir = path.join(top, "repo"), origin = path.join(top, "origin.git");
  await $`git init -q --bare ${origin} && git init -q -b main ${dir}`.quiet();
  await $`git config user.email t@t && git config user.name t && git config commit.gpgsign false && git config core.hooksPath /dev/null && git remote add origin ${origin} && git commit -q --allow-empty -m start && git push -q origin main`.cwd(dir).quiet();
  const trees = new Worktrees(dir);
  const worktree = trees.create("gizmo-7cda");
  if (typeof worktree === "string") throw new Error(worktree);
  const cwd = path.join(dir, worktree.path);
  await $`git commit -q --allow-empty -m work && git push -q origin HEAD`.cwd(cwd).quiet();
  await o.change?.(cwd);
  const info = { id: "w1", name: "Gizmo", kind: "agent", deskId: "d1", status: "done", viewers: [], worktree, ...(o.pr === undefined ? {} : { pr: { number: o.pr } }) };
  const seated = new Map([["w1", { info, handle: { __rbBg: o.bg ?? 0 } }]]);
  const killed: string[] = [], toasts: string[] = [], hired: string[] = [];
  const head = o.landed ? (await $`git rev-parse HEAD`.cwd(cwd).text()).trim() : undefined;
  const workers = {
    workers: seated, defaultProvider: "claude", list: () => [...seated.values()].map((w) => w.info), deskOccupied: () => true,
    inspectWorktree: () => trees.inspect(worktree),
    holdsWork: async (_id: string, landed?: string) => { const s = await trees.inspect(worktree, landed); return s.dirty + s.unpushed > 0; },
    kill: async (id: string) => { killed.push(id); seated.delete(id); return { note: `Deleted Gizmo's worktree and branch ${worktree.branch}` }; },
    spawn: (_desk: string, _by: string, prompt: string) => { hired.push(prompt); return { id: "w2", name: "Nova", status: "working" }; },
  };
  const queue = new TaskQueue(temp(), workers, true, {
    update: () => {}, toast: (m: string) => toasts.push(m), refreshGitHub: () => {}, hiringPaused: () => undefined, emptied: () => {}, claimIssue: async () => undefined,
    landed: () => (head ? { head } : undefined),
  });
  queues.push(queue);
  queue.tasks.push({ id: "t1", title: "the Blood game", prompt: o.prompt ?? "Build it. One PR against main.", status: "done", outcome: "done", workerId: "w1", workerName: "Gizmo", addedBy: "Ryan", addedAt: 1, finishedAt: 2 });
  queue.add("the next task", "Ryan");
  await until(() => killed.length || toasts.some((t) => t.includes("keeps its desk")));
  return { queue, info, cwd, killed, toasts, hired };
}

const stays: [string, Case, string][] = [
  ["uncommitted changes", { pr: 5, change: (d) => Bun.write(path.join(d, "fix.ts"), "1") }, "it has 1 uncommitted change"],
  ["a commit not on GitHub", { pr: 5, change: (d) => $`git commit -q --allow-empty -m more`.cwd(d).quiet() }, "it has 1 unpushed commit"],
  ["a background task running", { pr: 5, bg: 1 }, "a background task of its is still running"],
  ["no PR for a task that asked for one", {}, "its task asked for a pull request and it has none yet"],
];
for (const [what, o, why] of stays) pinnedTest(`the queue leaves a worker seated: ${what}`, async () => {
  const f = await floor(o);
  expect(f.killed).toEqual([]);
  expect(f.hired).toEqual([]);
  expect(f.toasts).toContain(`📋 Gizmo keeps its desk: ${why}`);
});

pinnedTest("a worker with its PR open, all pushed and nothing running gives its desk to the next task, and the floor hears who, why and what was kept", async () => {
  const f = await floor({ pr: 5 });
  await until(() => f.toasts.some((t) => t.includes("went home")));
  expect(f.killed).toEqual(["w1"]);
  expect(f.hired[0]).toStartWith("the next task");
  expect(f.toasts).toContain("📋 Gizmo went home: its turn on “the Blood game” ended with PR #5 and the next task needed the desk. Deleted Gizmo's worktree and branch office/gizmo-7cda");
});

pinnedTest("a worker whose task wanted no PR, or whose squash-merged branch is gone, isn't kept", async () => {
  expect((await floor({ prompt: "Read the notes and say which are stale. No PR." })).killed).toEqual(["w1"]);
  const merged = { pr: 5, landed: true, change: (d: string) => $`git push -q origin --delete office/gizmo-7cda`.cwd(d).quiet() };
  expect((await floor(merged)).killed).toEqual(["w1"]);
});

pinnedTest("a kept worker goes on a later round, once its work is pushed", async () => {
  const f = await floor({ pr: 5, change: (d) => $`git commit -q --allow-empty -m more`.cwd(d).quiet() });
  expect(f.killed).toEqual([]);
  await $`git push -q origin HEAD`.cwd(f.cwd).quiet();
  f.queue.onWorker({ ...f.info, status: "working" }); // it took another turn
  f.queue.onWorker(f.info);
  await until(() => f.killed.length);
  expect(f.killed).toEqual(["w1"]);
});

pinnedTest("Claude's Stop hook leaves its count of running background tasks where the queue looks", () => {
  const h = { info: { sessionId: "s", status: "working" }, tracker: {}, scheduleScan() {}, persist() {}, setStatus() {}, __rbBg: -1 };
  claude.hook.handle(h, "Stop", { background_tasks: [{ id: "b1", type: "shell", status: "running" }, { id: "b2", type: "shell", status: "completed" }] });
  expect(h.__rbBg).toBe(1);
  claude.hook.handle(h, "Stop", { background_tasks: [] });
  expect(h.__rbBg).toBe(0);
});

test("a payload with no list, or the wrong shape, counts no background tasks", () => {
  for (const bad of [undefined, null, {}, { background_tasks: "two" }, { background_tasks: [{ status: 1 }] }]) expect(backgroundOf(bad)).toBe(0);
});

test("a command shell under the worker's own session is a background task; its MCP server, or another worker's shell, isn't", () => {
  const sh = "/bin/zsh -c source /Users/x/.claude/shell-snapshots/snapshot-zsh-a.sh && eval 'bun bench.ts'";
  const p = (pid: number, ppid: number, args: string): Proc => ({ pid, ppid, pgid: pid, cwd: "", args });
  const procs = [p(99910, 1, "claude"), p(99911, 99910, "node office-workers.js mcp"), p(99920, 1, "claude"), p(99921, 99920, sh)];
  expect(shellRunning(99910, procs)).toBe(false);
  expect(shellRunning(99920, procs)).toBe(true);
});

test("which prompts ask for a pull request", () => {
  for (const yes of ["Fix it. One PR against main.", "verify it, then open a pull request that closes #12", "Open the PR as a draft with your first push", "fix the cause in one small PR from main", "Don't wait: open a PR"])
    expect([yes, asksForPr(yes)]).toEqual([yes, true]);
  for (const no of ["PR #12 (branch x) is red. Push the fix to it. Don't merge it; the PR agent does.", "Answer the question. Don't open a PR.", "Review pull request #9 and comment", "Say which notes are stale"])
    expect([no, asksForPr(no)]).toEqual([no, false]);
});
