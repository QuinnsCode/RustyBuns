// The office's three helpers (Dexter, who trims tokens, is ester/dexter.ts), called on from the page (ester/index.ts). Both are apps/codesplitter/scripts/mervin-board.ts:
// Mervin lists the open PRs and how they merge (no flags), Ester is its `--check`, which builds the merged tree in a
// sandbox and, when it goes red, sorts each failing test by who owns it (scripts/ester.ts). Testing is the bottleneck she
// takes, merging the one he takes, and her `Ester says hold` list is what he is handed. This runs them in the floor's
// repo, one run each at a time, and keeps the tail of what they printed. Pure over `spawn`, so it is tested without installing.
import { existsSync } from "node:fs";
import path from "node:path";
import type { EsterPhase, EsterState } from "./state.ts";

export type { EsterPhase, EsterState };
export const BOARD = "apps/codesplitter/scripts/mervin-board.ts";
const KEEP = 200;

/** Runs `cmd` in `cwd`, calls `onLine` for each line it prints (stdout and stderr), answers its exit code. */
export type Spawn = (cmd: string[], cwd: string, onLine: (line: string) => void) => Promise<number>;

export const bunSpawn: Spawn = async (cmd, cwd, onLine) => {
  const proc = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  const pump = async (stream: ReadableStream<Uint8Array>) => {
    let rest = "";
    const decoder = new TextDecoder(), reader = stream.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      const parts = (rest + decoder.decode(r.value, { stream: true })).split("\n");
      rest = parts.pop()!;
      parts.forEach(onLine);
    }
    if (rest) onLine(rest);
  };
  await Promise.all([pump(proc.stdout), pump(proc.stderr)]);
  return proc.exited;
};

/** The PRs in her `Ester says hold: #12, #34` line. */
export const holdFrom = (lines: string[]) =>
  (lines.findLast((l) => l.startsWith("Ester says hold:")) ?? "").match(/#(\d+)/g)?.map((n) => Number(n.slice(1))) ?? [];

/** What each helper runs: a script under the floor's repo, from `cwd`, with `args`. */
export const DEXTER = "apps/agent-office/ester/dexter.ts";
export const HELPERS = {
  ester: { script: BOARD, cwd: "apps/codesplitter", args: ["--check"] },
  mervin: { script: BOARD, cwd: "apps/codesplitter", args: [] as string[] },
  dexter: { script: DEXTER, cwd: ".", args: [] as string[] },
} as const;
export type Helper = keyof typeof HELPERS;
export const isHelper = (n: string): n is Helper => Object.hasOwn(HELPERS, n);

/** The repo root for `script`: the first floor dir, or a parent of one (a floor may sit in apps/agent-office), that holds it. */
export function repoWith(script: string, dirs: Iterable<string>): string | null {
  for (const d of dirs)
    for (let dir = path.resolve(d); ; dir = path.dirname(dir)) {
      if (existsSync(path.join(dir, script))) return dir;
      if (dir === path.dirname(dir)) break;
    }
  return null;
}

/** One helper: `start` begins a run in a floor's repo unless one is going, `state` is how it stands. */
export function createHelper(h: { script: string; cwd: string; args: readonly string[] }, spawn: Spawn = bunSpawn, bun = "bun") {
  let s: EsterState = { phase: "idle", lines: [], hold: [] };
  return {
    state: (): EsterState => ({ ...s, lines: [...s.lines], hold: [...s.hold] }),
    /** Starts the run in `repo` (with `args` in place of the helper's own). It goes on after this answers; null when it
     * did start. `done` hears how it ended. */
    start(repo: string, args: readonly string[] = h.args, done?: (s: EsterState) => void): { status: number; error: string } | null {
      if (s.phase === "running") return { status: 409, error: "Already on it" };
      if (!existsSync(path.join(repo, h.script))) return { status: 404, error: `This helper works from ${h.script}, and ${repo} doesn't have it` };
      s = { phase: "running", lines: [], hold: [], startedAt: Date.now() };
      const mine = s;
      const push = (line: string) => {
        mine.lines.push(line);
        if (mine.lines.length > KEEP) mine.lines.shift();
      };
      const run = () => spawn([bun, path.join(repo, h.script), ...args], path.join(repo, h.cwd), push);
      const install = () => spawn([bun, "install"], repo, push);
      // a fresh checkout has no node_modules, and a stale one lacks packages added since: install first, or once on "Cannot find module"
      (existsSync(path.join(repo, "node_modules"))
        ? run().then((code) => (code !== 0 && mine.lines.some((l) => l.includes("Cannot find module")) ? install().then((i) => (i === 0 ? run() : 2)) : code))
        : install().then((code) => (code === 0 ? run() : 2))
      ).then(
        (code) => Object.assign(mine, { phase: code === 0 ? "green" : code === 1 ? "red" : "error", hold: holdFrom(mine.lines), endedAt: Date.now() }, code > 1 ? { error: `stopped with exit ${code}` } : {}),
        (err: Error) => Object.assign(mine, { phase: "error", endedAt: Date.now(), error: err.message }),
      ).then(() => done?.(mine));
      return null;
    },
  };
}

/** The release rings' script (#4490): one line per ring, which Ester's card shows. */
export const RINGS = "scripts/rings.ts";

/**
 * The rings' lines for Ester's card: `bun scripts/rings.ts` in the floor's repo, at most once every `everyMs` however
 * many pages ask. Answers the last good run's lines at once (none until one ends, or when no floor has the script).
 */
export function ringsOf(spawn: Spawn = bunSpawn, bun = "bun", everyMs = 5 * 60_000) {
  let lines: string[] = [], at = -Infinity, going = false;
  return (repo: string | null): string[] => {
    if (repo && !going && Date.now() - at >= everyMs) {
      going = true;
      at = Date.now();
      const out: string[] = [];
      spawn([bun, path.join(repo, RINGS)], repo, (l) => out.push(l))
        .then((code) => { if (code === 0) lines = out; }, () => {})
        .finally(() => { going = false; });
    }
    return lines;
  };
}

/** steer's script (#6201): `--advise <task>` prints its call on a task in one line. */
export const STEER = "scripts/steer.ts";

/**
 * steer's call on the newest hire's task, for Ester's card (#7054): `bun scripts/steer.ts --advise <task>` in the floor's
 * repo once per new task, its line kept. Advice only: nothing waits on it, and a failed run just leaves no line.
 */
export function steerOf(spawn: Spawn = bunSpawn, bun = "bun") {
  let task: string | undefined, line: string | null = null;
  return (repo: string | null, t: string | null): string | null => {
    if (!repo || !t) return null;
    if (t !== task) {
      task = t;
      line = null;
      const out: string[] = [];
      spawn([bun, path.join(repo, STEER), "--advise", t.slice(0, 20_000)], repo, (l) => out.push(l))
        .then((code) => { if (code === 0 && task === t) line = out.find((l) => l.startsWith("steer")) ?? null; }, () => {});
    }
    return line;
  };
}

/** The helpers of an office. */
export const createHelpers = (spawn?: Spawn) => ({ ester: createHelper(HELPERS.ester, spawn), mervin: createHelper(HELPERS.mervin, spawn), dexter: createHelper(HELPERS.dexter, spawn) });
