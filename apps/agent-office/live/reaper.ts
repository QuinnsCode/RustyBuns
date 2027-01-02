// Processes that outlive their owners, ended (#4905). On 2026-11-16 the 16 GB office Mac froze with 23 of 24.5 GB of swap
// taken by leftovers: headless Chromes, dev servers whose worktree was deleted, and `claude` sessions of workers sent home.
//
//  1. `endWorker(dirs, session)`: sending a worker home ends every process whose working directory is inside one of its
//     worktrees (its claude, the dev servers and watchers it started; each repo's, for a worker across repositories), and
//     what its session's process group started (a worker with no worktree runs in the main checkout), TERM then KILL,
//     before the worktree goes. Never the office or its parents.
//  2. `reapOrphans`: every 5 minutes the office ends processes whose parent is pid 1 (nobody waits on them) and whose
//     working directory is in a worktree that is gone, or that no worker sits at, and stopped (state T) orphaned claude
//     sessions with their office-workers mcp and caffeinate children, which lsof gives no working directory (#5209).
//     Also (2026-11-23, when leftovers held the office to three workers): an orphan in a session's scratch folder of such
//     a worktree (`/tmp/claude-<uid>/<the worktree's path, - for /, .>/...`: a `python -m http.server` there ran 26 days),
//     and a Claude Code shell whose session is gone (`zsh -c source ~/.claude/shell-snapshots/...` under pid 1: a watch
//     loop polling `office-workers list` or `gh pr list` every 30 s for ten days after its session ended), wherever it sits.
//     And (#5658) an orphan in a seated worktree once it is a day old (`OLD_ORPHAN_S`): a dev server an earlier session
//     of a long-running worker left (it crashed, or the office was stopped with Ctrl-C) lives as long as that worker does,
//     while a demo server left up on purpose keeps its day.
//  3. `swapUsage`: the swap gauge. Over `SWAP_WARN` the office says so on the floor (`swapNote`), and hires go ahead:
//     macOS keeps swap allocated long after the pressure has passed, so a hold at 80% kept an office that ran eight
//     workers fine down to none (2026-12-01). The breaker (live/breaker.ts) still holds hires while the Mac is pegged.
//     `AGENT_OFFICE_SWAP_HOLD=<percent>` brings the old hold back (`swapHold`). The note names
//     naming what holds the memory (`heavy`: the top three by memory, a system one said plainly, as fseventsd at 27 GB
//     after a month up, cleared by a restart, or Docker's VM); mem_stats reports it with the reaper's count. When the
//     office's sandbox box is up it says `bun run office:box down` too: it runs with `--restart unless-stopped`, and a
//     test box from 10-28 kept coming back for weeks, holding Docker's VM at 8 GB (#5658).
//  4. `stuck`: a process of the office's (under it, or in one of its worktrees) that is stopped (ps state T) on two rounds
//     in a row gets SIGCONT. On 2026-11-18 about 90 sessions sat stopped for up to 6 days: the storage guard had paused
//     them with SIGSTOP, and a stopped process neither runs nor dies of the SIGHUP or SIGTERM sent when its worker
//     goes, while it keeps its memory in swap. `end` sends SIGCONT after SIGTERM for the same reason.
//  5. `runaways` (#6154): a seated worker's process tree (what runs in its worktree, and under that) holding
//     `RUNAWAY_COPIES` copies of one command line, or past `RUNAWAY_MB` of memory all told, loses the branch that holds
//     them: the topmost process under the worker's own session (its claude, never ended) that has the copies, or the
//     heaviest one. On 2026-11-25 a `pnpm add pnpm@11.3.0` loop in a cloned app reached 1,164 processes and 27 GB and
//     the office Mac went off (#5764). The floor and the worker are told what ended, and #6154 gets a comment.
//     The worker's own shells are kept too: a Claude Code command shell (`zsh -c source ~/.claude/shell-snapshots/...`)
//     or a login shell sees its command fail and goes on (#5764). The cap is far above a real build: measured on
//     2026-12-03, a Vite build peaked at 3 processes and a forced `bun install` at 1, with never two copies of one
//     command line; a test runner's worker pool is one copy per core (16 to 32). `AGENT_OFFICE_RUNAWAY=off` turns it off.
import { existsSync, readdirSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import path from "node:path";
import { NOT_RUN } from "../../../scripts/battery.ts";
import { NAME as BOX } from "../sandbox/box.ts";
import { every } from "./every.ts";
import { WORKTREES } from "./sweep.ts";

export interface Proc {
  pid: number; ppid: number; cwd: string; args: string; /** ps state: T is stopped. */ stat?: string;
  /** Its process group. */ pgid?: number; /** Seconds since it started. */ age?: number; /** Resident memory, KB. */ rss?: number;
}

/** ps's elapsed time, `[[dd-]hh:]mm:ss`, in seconds. */
export function parseEtime(t: string): number {
  const m = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(t.trim());
  return m ? Number(m[1] ?? 0) * 86_400 + Number(m[2] ?? 0) * 3600 + Number(m[3]) * 60 + Number(m[4]) : 0;
}

const run = (cmd: string[]) => {
  try { return Bun.spawnSync(cmd, { stdout: "pipe", stderr: "ignore" }).stdout.toString(); } catch { return ""; }
};

/** The ps command `parsePs` reads. */
export const PS = ["ps", "-A", "-o", "pid=,ppid=,pgid=,rss=,etime=,stat=,args="];

/** What `PS` prints, with each process's working directory from `cwds` ("" when it isn't there). */
export function parsePs(text: string, cwds = new Map<number, string>()): Proc[] {
  const out: Proc[] = [];
  for (const l of text.split("\n")) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s(.*)$/.exec(l);
    if (!m) continue;
    const pid = Number(m[1]);
    out.push({ pid, ppid: Number(m[2]), pgid: Number(m[3]), rss: Number(m[4]), age: parseEtime(m[5]!), stat: m[6]!, cwd: cwds.get(pid) ?? "", args: m[7]!.trim() });
  }
  return out;
}

/** Every process we can see, with its parent and working directory (lsof on a Mac, /proc on Linux). A deleted cwd keeps its old path. */
export function processes(): Proc[] {
  const cwds = new Map<number, string>();
  if (process.platform === "linux") {
    for (const d of readdirSync("/proc").filter((n) => /^\d+$/.test(n)))
      try { cwds.set(Number(d), readlinkSync(`/proc/${d}/cwd`).replace(/ \(deleted\)$/, "")); } catch {}
  } else {
    let pid = 0;
    for (const l of run(["lsof", "-d", "cwd", "-n", "-P", "-Fpn"]).split("\n")) {
      if (l[0] === "p") pid = Number(l.slice(1));
      else if (l[0] === "n" && pid) cwds.set(pid, l.slice(1));
    }
  }
  return parsePs(run(PS), cwds);
}

/** `dir` and its resolved path (/tmp is /private/tmp on a Mac), so a cwd matches whichever one the kernel reports. */
function spellings(dir: string): string[] {
  const out = new Set([path.resolve(dir)]);
  try { out.add(realpathSync(dir)); } catch {}
  return [...out];
}

const inside = (cwd: string, dirs: string[]) => !!cwd && dirs.some((d) => cwd === d || cwd.startsWith(d + path.sep));

/** This process and each of its parents: never ended, even when the office itself was started in the worktree. */
function ours(procs: Proc[], self = process.pid): Set<number> {
  const parent = new Map(procs.map((p) => [p.pid, p.ppid]));
  const keep = new Set<number>();
  for (let p: number | undefined = self; p && !keep.has(p); p = parent.get(p)) keep.add(p);
  return keep;
}

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** TERM each pid (then CONT, so a stopped one gets it), KILL whichever still run after `graceMs`. Resolves with how many were signalled. */
export async function end(pids: number[], graceMs = 2000): Promise<number> {
  const sent = pids.filter((p) => {
    try { process.kill(p, "SIGTERM"); } catch { return false; }
    // an orphan can be gone, and reaped by init, before this reaches it: it was still signalled (#6589)
    try { process.kill(p, "SIGCONT"); } catch {}
    return true;
  });
  const t0 = Date.now();
  while (sent.some(alive) && Date.now() - t0 < graceMs) await Bun.sleep(100);
  for (const p of sent.filter(alive)) try { process.kill(p, "SIGKILL"); } catch {}
  return sent.length;
}

/** The pids whose working directory is inside `dir`, less the office and its parents. */
export function pidsIn(dir: string, procs = processes(), self = process.pid): number[] {
  if (!dir) return [];
  const dirs = spellings(dir), keep = ours(procs, self);
  return procs.filter((p) => !keep.has(p.pid) && inside(p.cwd, dirs)).map((p) => p.pid);
}

// #5657: the office exited 300 ms after a shutdown, even part way through a send-home, and the folder it was deleting
// stayed half there. Each send-home is held here, and the office waits for them (up to `HOME_WAIT_MS`) before it exits.
const goingHome = new Set<Promise<unknown>>();

/** Holds a send-home until it settles, so `homeSettled` can wait for it. Returns `p`. */
export function trackHome<T>(p: Promise<T>): Promise<T> {
  goingHome.add(p);
  void p.then(() => goingHome.delete(p), () => goingHome.delete(p));
  return p;
}

/** As long as a `git worktree remove` may take (scripts/checkout.ts). */
export const HOME_WAIT_MS = 5 * 60_000;
/** When a flat battery closes the office (live/charge.ts): this Mac has used 1% a minute, so the folder is left as it is. */
export const FLAT_HOME_WAIT_MS = 30_000;
export const homeWait = (code = process.exitCode) => (code === NOT_RUN ? FLAT_HOME_WAIT_MS : HOME_WAIT_MS);

/** Waits for every send-home under way, up to `capMs`, saying first how many (`say`). Resolves with that count. */
export async function homeSettled(capMs = homeWait(), say?: (n: number) => void): Promise<number> {
  const n = goingHome.size;
  if (!n) return 0;
  say?.(n);
  await Promise.race([Promise.allSettled(goingHome), Bun.sleep(capMs)]);
  return n;
}

/**
 * What a worker's session started: the processes in `session`'s process group (a pty's child leads its own) and under
 * it, less the office and its parents, and never the office's own group. For a worker with no worktree, whose
 * processes run in the main checkout where a worktree can't tell them from anyone else's (#5658).
 */
export function pidsOf(session: number | undefined, procs = processes(), self = process.pid): number[] {
  if (!session || session <= 1) return [];
  const keep = ours(procs, self);
  if (procs.find((p) => p.pid === self)?.pgid === session) return [];
  const kids = new Map<number, number[]>();
  for (const p of procs) kids.set(p.ppid, [...(kids.get(p.ppid) ?? []), p.pid]);
  const out = new Set(procs.filter((p) => p.pgid === session || p.pid === session).map((p) => p.pid));
  for (const todo = [...out]; todo.length;) for (const k of kids.get(todo.pop()!) ?? []) if (!out.has(k)) { out.add(k); todo.push(k); }
  return [...out].filter((p) => !keep.has(p));
}

/**
 * Send-home's hook: end everything in each of a worker's worktrees (its floor's and, across repositories, every
 * repo's) and what its session started. Never throws; resolves with the count.
 */
export async function endWorker(dirs: string[], session?: number): Promise<number> {
  try {
    const procs = processes();
    return await end([...new Set([...dirs.flatMap((d) => pidsIn(d, procs)), ...pidsOf(session, procs)])]);
  } catch { return 0; }
}

/** Everything running in one folder (a half-deleted worktree the sweep removes). Never throws; resolves with the count. */
export const endIn = (dir: string) => endWorker([dir]);

/** A worker session and what it starts: a stopped one whose office is gone waits for a SIGCONT nobody will send. */
const SESSION = /(^|[\s/])(claude|caffeinate)(\s|$)|office-workers\.js mcp/;
/** A shell of the worker's own: a Claude Code command shell, or a login or interactive one. */
const OWN_SHELL = /^\/bin\/(zsh|bash|sh) -c source \S*\/\.claude\/shell-snapshots\/|^-(\S*\/)?(zsh|bash|sh|fish)$|^(\S*\/)?(zsh|bash|sh|fish) -[il]+$/;

/** Stopped claude sessions whose parent is pid 1, and the stopped claude, mcp and caffeinate processes under them. */
export function stoppedLeftovers(procs: Proc[], self = process.pid): Proc[] {
  const keep = ours(procs, self);
  const out = new Set(procs.filter((p) => p.ppid === 1 && !!p.stat?.startsWith("T") && SESSION.test(p.args) && !keep.has(p.pid)));
  for (let grew = true; grew;) {
    grew = false;
    const pids = new Set([...out].map((p) => p.pid));
    for (const p of procs) if (!out.has(p) && pids.has(p.ppid) && !!p.stat?.startsWith("T") && SESSION.test(p.args) && !keep.has(p.pid)) { out.add(p); grew = true; }
  }
  return [...out];
}

/** A Claude Code session's scratch folder is under `claude-<uid>/<key>`, the key its project's path with every other character as -. */
const SCRATCH = /\/claude-\d+\/([^/]+)(\/|$)/;
const keyOf = (dir: string) => dir.replace(/[^A-Za-z0-9]/g, "-");
/** A shell Claude Code runs a command or a monitor in: under pid 1, its session is gone. */
export const SESSION_SHELL = /^\/bin\/(zsh|bash|sh) -c source \S*\/\.claude\/shell-snapshots\//;

/** Claude Code shells whose session is gone (parent pid 1), and what still runs under them. */
export function leftShells(procs: Proc[], self = process.pid): Proc[] {
  const keep = ours(procs, self);
  const out = new Set(procs.filter((p) => p.ppid === 1 && SESSION_SHELL.test(p.args) && !keep.has(p.pid)));
  for (let grew = true; grew;) {
    grew = false;
    const pids = new Set([...out].map((p) => p.pid));
    for (const p of procs) if (!out.has(p) && pids.has(p.ppid) && !keep.has(p.pid)) { out.add(p); grew = true; }
  }
  return [...out];
}

export interface ReapFloor {
  dir: string;
  workers?: {
    list(): { id?: string; name?: string; worktree?: { path?: string } }[];
    prompt?(id: string, text: string, by?: string): string | undefined;
  };
}

/** An orphan in a seated worktree older than this (a day) is an earlier session's leftover, not a demo left up for today. */
export const OLD_ORPHAN_S = 86_400;

/**
 * The orphans to end: parent pid 1, working directory in one of `floors`' worktrees that is gone or no worker sits at,
 * or that a worker sits at when the orphan is over `OLD_ORPHAN_S` old. A floor that can't list its workers only loses
 * orphans of worktrees that are gone, and old ones.
 */
export function orphans(floors: Iterable<ReapFloor>, procs = processes(), self = process.pid): Proc[] {
  const keep = ours(procs, self);
  const lone = procs.filter((p) => p.ppid === 1 && !keep.has(p.pid) && p.cwd);
  const out: Proc[] = [];
  for (const f of floors) {
    const seated = f.workers ? new Set(f.workers.list().flatMap((w) => (w.worktree?.path ? [path.basename(w.worktree.path)] : []))) : undefined;
    for (const root of spellings(path.join(f.dir, WORKTREES))) {
      const key = keyOf(root) + "-";
      for (const p of lone) {
        // in the worktree, or in a session's scratch folder of it
        const scratch = SCRATCH.exec(p.cwd)?.[1];
        const name = p.cwd.startsWith(root + path.sep) ? p.cwd.slice(root.length + 1).split(path.sep)[0]! : scratch?.startsWith(key) ? scratch.slice(key.length) : null;
        if (!name) continue;
        const gone = !existsSync(path.join(root, name));
        if ((gone || (seated && !seated.has(name)) || (p.age ?? 0) > OLD_ORPHAN_S) && !out.includes(p)) out.push(p);
      }
    }
  }
  return out;
}

/** The office's own processes (under it, or in one of `floors`' worktrees), less the office and its parents. */
function office(floors: Iterable<ReapFloor>, procs: Proc[], self: number): Proc[] {
  const keep = ours(procs, self);
  const kids = new Map<number, number[]>();
  for (const p of procs) kids.set(p.ppid, [...(kids.get(p.ppid) ?? []), p.pid]);
  const under = new Set<number>();
  for (const todo = [self]; todo.length;) for (const k of kids.get(todo.pop()!) ?? []) if (!under.has(k)) { under.add(k); todo.push(k); }
  const roots = [...floors].flatMap((f) => spellings(path.join(f.dir, WORKTREES)));
  return procs.filter((p) => !keep.has(p.pid) && (under.has(p.pid) || roots.some((r) => p.cwd.startsWith(r + path.sep))));
}

/**
 * The office's processes stopped now and on the round before (`seen`, which it updates): the ones to SIGCONT. One round
 * alone is not enough, so a process a person paused with ctrl-Z a moment ago, or caught mid-signal, is left alone.
 */
export function stuck(floors: Iterable<ReapFloor>, seen: Set<number>, procs = processes(), self = process.pid): Proc[] {
  const now = office(floors, procs, self).filter((p) => p.stat?.startsWith("T"));
  const out = now.filter((p) => seen.has(p.pid));
  seen.clear();
  for (const p of now) if (!out.includes(p)) seen.add(p.pid);
  return out;
}

/** Copies of one command line in a worker's tree that make it a runaway: 100, or AGENT_OFFICE_RUNAWAY_COPIES. */
export const RUNAWAY_COPIES = 100;
/** Memory a worker's tree may hold, all told: 8 GB, or AGENT_OFFICE_RUNAWAY_MB. */
export const RUNAWAY_MB = 8192;
const limit = (name: string, def: number) => { const v = Number(process.env[name]); return v > 0 ? v : def; };
/** The runaway rule, on unless AGENT_OFFICE_RUNAWAY is off, 0, false or no. */
const runawayOn = () => !/^(off|0|false|no)$/i.test(process.env.AGENT_OFFICE_RUNAWAY ?? "");

export interface Runaway { worker: string; id?: string; why: string; procs: Proc[] }

/**
 * Each seated worker whose tree (what runs in its worktree, and under that) holds `copies` copies of one command line
 * or more than `capMb` in all, with the processes to end: every branch holding the copies, or else the heaviest
 * branch. A branch is a process whose parent is the worker's session (claude, caffeinate, the office mcp), one of its
 * own shells, or outside the tree, with everything under it. The session, its shells, the office and its parents are
 * never in one. Nothing with AGENT_OFFICE_RUNAWAY=off.
 */
export function runaways(floors: Iterable<ReapFloor>, procs = processes(), self = process.pid,
  copies = limit("AGENT_OFFICE_RUNAWAY_COPIES", RUNAWAY_COPIES), capMb = limit("AGENT_OFFICE_RUNAWAY_MB", RUNAWAY_MB)): Runaway[] {
  const keep = ours(procs, self);
  const byPid = new Map(procs.map((p) => [p.pid, p]));
  const kids = new Map<number, Proc[]>();
  for (const p of procs) kids.set(p.ppid, [...(kids.get(p.ppid) ?? []), p]);
  // a forked subshell keeps its shell's command line: only the topmost copy is the worker's own, so a fork loop in one still counts
  const kept = (p: Proc) => SESSION.test(p.args) || (OWN_SHELL.test(p.args) && byPid.get(p.ppid)?.args !== p.args);
  const out: Runaway[] = [];
  if (!runawayOn()) return out;
  for (const f of floors) for (const w of f.workers?.list() ?? []) {
    if (!w.worktree?.path) continue;
    const dirs = spellings(path.resolve(f.dir, w.worktree.path));
    const tree = new Set(procs.filter((p) => !keep.has(p.pid) && inside(p.cwd, dirs)));
    for (const todo = [...tree]; todo.length;) for (const k of kids.get(todo.pop()!.pid) ?? []) if (!tree.has(k) && !keep.has(k.pid)) { tree.add(k); todo.push(k); }
    const top = (p: Proc) => { let t = p; for (let up = byPid.get(t.ppid); up && tree.has(up) && !kept(up); up = byPid.get(t.ppid)) t = up; return t; };
    const branches = new Map<Proc, Proc[]>();
    for (const p of tree) if (!kept(p)) { const t = top(p); branches.set(t, [...(branches.get(t) ?? []), p]); }
    const count = new Map<string, number>();
    for (const ps of branches.values()) for (const p of ps) count.set(p.args, (count.get(p.args) ?? 0) + 1);
    const [cmd, n] = [...count].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
    const worker = w.name ?? path.basename(w.worktree.path);
    const kb = (ps: Iterable<Proc>) => [...ps].reduce((s, p) => s + (p.rss ?? 0), 0);
    if (n >= copies) {
      const hit = [...branches.values()].filter((ps) => ps.some((p) => p.args === cmd)).flat();
      out.push({ worker, id: w.id, why: `${n} copies of \`${cmd.slice(0, 80)}\``, procs: hit });
      continue;
    }
    // the session's own memory is left out: ending something else would not bring it down
    const total = kb([...branches.values()].flat()) / 1024;
    if (total <= capMb) continue;
    const [root, heaviest] = [...branches].sort((a, b) => kb(b[1]) - kb(a[1]))[0] ?? [];
    if (root && heaviest) out.push({ worker, id: w.id, why: `${(total / 1024).toFixed(1)} GB in all, over ${(capMb / 1024).toFixed(1)} GB; the heaviest, \`${root.args.slice(0, 80)}\`, held ${(kb(heaviest) / 1024 ** 2).toFixed(1)} GB`, procs: heaviest });
  }
  return out;
}

export interface Swap { usedMb: number; totalMb: number; pct: number }

/** `sysctl vm.swapusage` on a Mac ("total = 24576.00M  used = 23200.00M  free = ..."), /proc/meminfo on Linux; null with no swap. */
export function parseSwap(text: string): Swap | null {
  const mac = /total = ([\d.]+)M\s+used = ([\d.]+)M/.exec(text);
  const lin = /SwapTotal:\s+(\d+) kB[\s\S]*SwapFree:\s+(\d+) kB/.exec(text);
  const [totalMb, usedMb] = mac ? [Number(mac[1]), Number(mac[2])] : lin ? [Number(lin[1]) / 1024, (Number(lin[1]) - Number(lin[2])) / 1024] : [0, 0];
  return totalMb > 0 ? { usedMb: Math.round(usedMb), totalMb: Math.round(totalMb), pct: Math.round((usedMb / totalMb) * 100) } : null;
}

export function swapUsage(): Swap | null {
  if (process.platform === "linux") try { return parseSwap(readFileSync("/proc/meminfo", "utf8")); } catch { return null; }
  return parseSwap(run(["sysctl", "-n", "vm.swapusage"]));
}

/** Swap above this share is said on the floor once: 80%. */
export const SWAP_WARN = 80;
/** Swap above AGENT_OFFICE_SWAP_HOLD (a percentage) holds new hires; unset or off, nothing is held. */
const holdAt = () => Number(process.env.AGENT_OFFICE_SWAP_HOLD) || Infinity;

/** What a system process is, said plainly, and what clears it. */
const PLAIN: [RegExp, string][] = [
  [/^fseventsd$/, "fseventsd (macOS's file watcher: a restart clears it)"],
  [/^com\.apple\.Virtua/, "Docker's VM (quit Docker Desktop)"],
  [/^com\.docker/, "Docker (quit Docker Desktop)"],
];
/** `top -l 1 -o mem -stats command,mem` on a Mac: the biggest `n` as "name size", a system one in plain words. */
export function parseHeavy(text: string, n = 3): string[] {
  const rows = text.split("\n").map((l) => /^(.+?)\s+(\d+(?:\.\d+)?[KMG])\+?-?\s*$/.exec(l.trim())).filter((m): m is RegExpExecArray => !!m && m[1] !== "COMMAND");
  return rows.slice(0, n).map((m) => `${PLAIN.find(([re]) => re.test(m[1]!))?.[1] ?? m[1]!.trim()} ${m[2]}`);
}
export function heavy(): string[] {
  if (process.platform !== "darwin") return [];
  return parseHeavy(run(["top", "-l", "1", "-o", "mem", "-stats", "command,mem", "-n", "3"]));
}

/** Whether the office's sandbox box is running (`docker ps`; false with no Docker, or one that doesn't answer in 5 s). */
export function boxUp(): boolean {
  if (!Bun.which("docker")) return false;
  try {
    const r = Bun.spawnSync(["docker", "ps", "-q", "--filter", `name=^${BOX}$`], { stdout: "pipe", stderr: "ignore", timeout: 5000 });
    return r.exitCode === 0 && r.stdout.toString().trim() !== "";
  } catch { return false; }
}

/**
 * Why a hire waits, or undefined when it can go ahead. `big`: what holds the memory, and `box`: whether the sandbox
 * box is up (the reaper's last reading).
 */
export function swapHold(swap = swapUsage(), big = stats.heavy, box = stats.box): string | undefined {
  const at = holdAt();
  if (!swap || swap.pct <= at) return undefined;
  return `Swap is at ${swap.pct}% (${(swap.usedMb / 1024).toFixed(1)} of ${(swap.totalMb / 1024).toFixed(1)} GB): no new hires until it is under ${at}%.${why(big, box)} Send someone home or stop what they left running (#4905)`;
}

/** The floor note once swap passes SWAP_WARN, or undefined under it. Hires still go ahead. */
export function swapNote(swap = swapUsage(), big = stats.heavy, box = stats.box): string | undefined {
  if (!swap || swap.pct <= SWAP_WARN) return undefined;
  return `Swap is at ${swap.pct}% (${(swap.usedMb / 1024).toFixed(1)} of ${(swap.totalMb / 1024).toFixed(1)} GB). Hires still go ahead.${why(big, box)}`;
}

function why(big: string[], box: boolean): string {
  const boxLine = box ? " The office's sandbox box is up, and it comes back after a restart: `bun run office:box down` stops it." : "";
  return `${big.length ? ` Most of it: ${big.join(", ")}.` : ""}${boxLine}`;
}

export interface ReaperStats { reaped: number; lastReaped: string[]; woken: number; swap: Swap | null; hold: number | null; at: number; heavy: string[]; box: boolean; /** The last runaways ended (#6154), newest first. */ runaways: string[] }

const stats: ReaperStats = { reaped: 0, lastReaped: [], woken: 0, swap: null, hold: null, at: 0, heavy: [], box: false, runaways: [] };
const stopped = new Set<number>();

/** What the reaper has done since the office started, for /__rb/mem. */
export const reaperStats = (): ReaperStats => ({ ...stats, hold: Number.isFinite(holdAt()) ? holdAt() : null, lastReaped: [...stats.lastReaped], heavy: [...stats.heavy], runaways: [...stats.runaways] });

/** Ends each runaway (`runaways`), says it on the floor and tells its worker, whose card shows it. Resolves with how many processes ended. */
async function endRunaways(floors: ReapFloor[], procs: Proc[], toast: (message: string) => void): Promise<number> {
  let total = 0;
  for (const r of runaways(floors, procs)) {
    const n = await end(r.procs.map((p) => p.pid));
    if (!n) continue;
    total += n;
    const line = `${r.worker}: ${r.why}; ended ${n} process${n === 1 ? "" : "es"}`;
    stats.runaways = [`${new Date().toISOString().slice(0, 16)} ${line}`, ...stats.runaways].slice(0, 5);
    toast(`Runaway in ${line} (#6154)`);
    if (r.id) for (const f of floors) f.workers?.prompt?.(r.id, `The office ended ${n} of your processes: ${r.why} (#6154). Find out why it looped or grew before you run it again, and add a comment on #6154 naming the command (no secrets or paths from your home).`, "Office");
  }
  return total;
}

/** One round: wake what stays stopped, end the orphans, read the swap, and say on the floor once when swap crosses SWAP_WARN. */
export async function reapOnce(floors: () => Iterable<ReapFloor>, toast: (message: string) => void, read: { procs: () => Proc[]; swap: () => Swap | null; heavy?: () => string[]; box?: () => boolean } = { procs: processes, swap: swapUsage, heavy, box: boxUp }) {
  const woke = stuck(floors(), stopped, read.procs()).filter((p) => { try { process.kill(p.pid, "SIGCONT"); return true; } catch { return false; } });
  stats.woken += woke.length;
  if (woke.length) toast(`Woke ${woke.length} stopped process${woke.length === 1 ? "" : "es"} of the office (state T since the last round): ${woke.slice(0, 3).map((p) => p.args.slice(0, 40)).join("; ")}`);
  const procs = read.procs();
  const found = [...new Set([...orphans(floors(), procs), ...stoppedLeftovers(procs), ...leftShells(procs)])];
  const n = await end(found.map((p) => p.pid));
  stats.reaped += n;
  if (n) {
    stats.lastReaped = found.slice(0, 10).map((p) => `${p.pid} ${p.args.slice(0, 80)} (in ${p.cwd})`);
    toast(`Ended ${n} leftover process${n === 1 ? "" : "es"}: shells and stopped sessions whose session is gone, servers of worktrees nobody sits at, or a day-old one an earlier session left (#4905, #5209, #5658)`);
  }
  const ran = await endRunaways([...floors()], read.procs(), toast);
  stats.reaped += ran;
  const was = stats.swap?.pct ?? 0;
  stats.swap = read.swap();
  stats.at = Date.now();
  const over = !!stats.swap && stats.swap.pct > Math.min(SWAP_WARN, holdAt());
  stats.heavy = over ? (read.heavy?.() ?? []) : [];
  stats.box = over && !!read.box?.();
  const say = swapHold(stats.swap) ?? swapNote(stats.swap);
  if (say && was <= Math.min(SWAP_WARN, holdAt())) toast(say);
  return n + ran;
}

/** Every `everyMs` (5 minutes, beside the mem samples), a reaper round. The office starts it once. */
export function startReaper(floors: () => Iterable<ReapFloor>, toast: (message: string) => void, everyMs = 300_000) {
  return every(everyMs, () => reapOnce(floors, toast), { name: "reaper", first: 0 });
}
