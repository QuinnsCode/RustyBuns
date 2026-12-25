// #8441: what ends a queue worker's seat. Upstream's queue takes a desk back when a task waits and no desk is free: it
// sends home a worker of its own whose turn ended (`recycleDesk`), those with a PR first. A turn also ends when a worker
// waits on a background job or its checks, so on 2026-12-24 workers went home with work unpushed, no PR, or a job still
// running. Now the queue asks here first. The look reads git, so it can't happen inside the queue's own (synchronous)
// round: that round passes the worker by, and once the look finds nothing to keep it for, the queue goes round again.
// Built to server/rb-seat.js; scripts/seat.ts patches the office to call it.
import { arr, check, obj, str } from "@rustybuns/util/guard";
import { sayOnce } from "./conductor.ts";
import { logHome, type WorkState } from "./floorguard.ts";
import { parsePs, pidsOf, PS, SESSION_SHELL, type Proc } from "./reaper.ts";

interface Info { id: string; name: string; status: string; pr?: { number: number }; pastPrs?: number[]; prOpening?: unknown; repos?: { pr?: { number: number } }[] }
interface Task { prompt: string; pr?: { number: number } }
/** Its merged pull request's head (and, across repositories, each floor's): commits up to it are delivered. */
interface Landed { head?: string; heads?: Record<string, string> }
/** The office's worker manager, as far as a look needs it. */
interface Manager {
  workers: Map<string, { pty?: { pid?: number }; handle?: { __rbBg?: number } }>;
  inspectWorktree(id: string): Promise<WorkState | undefined>;
  holdsWork(id: string, head?: string, heads?: Record<string, string>): Promise<boolean>;
}

const Stop = obj({ background_tasks: arr(obj({ status: str(40) }), 1000) });

/** How many background tasks (commands, monitors, subagents) Claude Code's Stop hook says still run; 0 from a version that doesn't say. */
export const backgroundOf = (payload: unknown) => check(Stop, payload)?.background_tasks.filter((t) => t.status === "running").length ?? 0;

/** Whether a command shell of Claude Code's runs under `session`. Once the turn has ended, that is a background one. */
export function shellRunning(session: number | undefined, procs: Proc[]) {
  const mine = new Set(pidsOf(session, procs));
  return procs.some((p) => mine.has(p.pid) && SESSION_SHELL.test(p.args));
}

const PR = String.raw`(?:PRs?|pull requests?)\b`;
/** A PR someone names (#12), the PR agent, and one the task says not to open: none of them asks for a PR. */
const NOT_ASKED = new RegExp(String.raw`\b${PR}\s*(?:#\d+|agent|board)|\b(?:no|not|never|without|don['’]t|instead of)\b[^.,:;\n]{0,40}?\b${PR}`, "gi");
const ASKED = new RegExp(String.raw`\b(?:open|create|make|raise|submit|draft|file|one|a|an|your)\s+(?:[\w-]+\s+){0,3}?${PR}`, "i");

/** Whether a task's prompt asks for a pull request. */
export const asksForPr = (prompt: string) => ASKED.test(prompt.replace(NOT_ASKED, " "));

const prsOf = (w: Info, t: Task) => [w.pr?.number, t.pr?.number, ...(w.pastPrs ?? []), ...(w.repos ?? []).map((r) => r.pr?.number)].filter((n) => n !== undefined);

const ps = async () => parsePs(await new Response(Bun.spawn(PS, { stdout: "pipe", stderr: "ignore" }).stdout).text());

/** Why a worker whose turn ended keeps its seat, in a few words, or "" when nothing keeps it. */
export async function keeps(m: Manager, w: Info, t: Task, landed: Landed | undefined, describe: (s: WorkState) => string, procs: () => Promise<Proc[]> = ps): Promise<string> {
  const state = await m.inspectWorktree(w.id);
  let work = state ? describe(state) : "";
  // a squash merge leaves its commits on no remote branch, though they are delivered
  if (work && (landed?.head || landed?.heads) && !(await m.holdsWork(w.id, landed.head, landed.heads))) work = "";
  if (work) return `it has ${work}`;
  if (w.prOpening) return "it is opening a pull request";
  const seat = m.workers.get(w.id);
  if (seat?.handle?.__rbBg || (seat?.pty?.pid && shellRunning(seat.pty.pid, await procs()))) return "a background task of its is still running";
  if (!prsOf(w, t).length && asksForPr(t.prompt)) return "its task asked for a pull request and it has none yet";
  return "";
}

/** How long a look counts. The queue goes round every 10 s, so a worker that stays gets a new look each round. */
export const FRESH_MS = 5_000;

/** The queue's looks at its finished workers. `look` says why one stays ("" when it can go); `again` runs the queue's round. */
export class Seats {
  private readonly looks = new Map<string, { at?: number; why: string }>();
  private readonly said = new Set<string>();
  constructor(private readonly o: { look: (w: Info, t: Task) => Promise<string>; say: (line: string) => void; again: () => void; now?: () => number }) {}

  /** Whether the queue may take this worker's seat now. Without a fresh look it says no and starts one. */
  free(w: Info, t: Task): boolean {
    const now = this.o.now ?? Date.now;
    const was = this.looks.get(w.id);
    if (was && (was.at === undefined || now() - was.at < FRESH_MS)) return was.at !== undefined && !was.why;
    const look: { at?: number; why: string } = { why: "" };
    this.looks.set(w.id, look);
    // a look that failed can't say it is safe to go
    void Promise.resolve().then(() => this.o.look(w, t)).catch((e: unknown) => `the office could not check its work (${e instanceof Error ? e.message : String(e)})`).then((why) => {
      if (this.looks.get(w.id) !== look) return; // it started another turn meanwhile
      Object.assign(look, { at: now(), why });
      if (!why) this.o.again();
      else if (sayOnce(this.said, w.id, why)) this.o.say(`📋 ${w.name} keeps its desk: ${why}`);
    });
    return false;
  }

  /** Its status moved, or it left: what was seen no longer counts. */
  forget(id: string) { this.looks.delete(id); }
}

/** The floor's one line when the queue takes a desk: who, why, and what was kept. It goes in the send-home log too (#2201). */
export function wentHome(w: Info, t: Task, task: string, done: { note?: string; error?: string }) {
  const pr = prsOf(w, t)[0];
  const kept = done.error ?? done.note ?? "It had no worktree of its own";
  const line = `📋 ${w.name} went home: its turn on ${task} ended${pr ? ` with PR #${pr}` : ""} and the next task needed the desk. ${kept}`;
  logHome("the task queue", [w.name], undefined, "allowed", kept);
  return line;
}
