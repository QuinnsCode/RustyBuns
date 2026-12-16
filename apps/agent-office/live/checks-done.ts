// Ester's checks watch (#7264, the invariant of #7937): for every open PR, the office keeps one state per head commit
// and says what it comes to, so a red PR never sits unnoticed and a green one never sits unmerged. Nothing here waits on
// an agent reading a rule: it is all this code, run on every pass.
//
//   red        a check failed (and the rest finished, or typecheck/apps itself failed): its owners and the PR agent hear
//              "#N red: <job> › <test>"; an office PR nobody sits on gets a fixer on the task queue.
//   green      typecheck and apps passed, nothing failed: owners hear "green"; the PR agent hears "#N green, merge"
//              unless it is a draft or its title starts with a hold. The office never merges.
//   no-checks  3 minutes after the push, typecheck or apps never started (a bot's push, a run waiting on approval):
//              owners and the PR agent hear it, with the fix, `bun run kick N`.
//   stuck      red 15 minutes with no new head: an alarm on the board, a toast on the floor, a word to the PR agent.
//   the watch  no pass for 5 minutes, or GitHub's answer failed: an alarm too. Silence never looks like "all fine".
//
// Owners are found from the desks, never from branch names: a seated worker whose worktree has the PR's head branch
// checked out (`git worktree list`), or whose PR the office links to it. A head is said once to each seat (by id and
// hire time); a prompt that didn't reach the terminal is tried again on the next pass. A new head drops the old one's
// unsaid words and starts its own clocks. A restart rebuilds everything from GitHub and says what stands once more.
// Passes come from GitHub's webhook relayed to POST /__rb/checks/nudge (at once) and from a poll every minute (the
// backstop); whichever sees a result first says it. She never merges, reruns or skips anything.
// AGENT_OFFICE_CHECKS_WATCH=off turns it off.
import { execFile } from "node:child_process";
import path from "node:path";
import { arr, bool, check, int, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { jobOf, outcomes, type Outcome } from "../../../scripts/pr.ts";
import { notYours } from "./not-yours.ts";
import { failedTests } from "./spread.ts";

export const EVERY_MS = 60_000;
/** The deadlines: no checks after a push, red with no new head, a watch that stopped looking. */
export const NO_CHECKS_MS = 3 * 60_000, STUCK_MS = 15 * 60_000, SILENT_MS = 5 * 60_000;
/** An empty failed-job log is read again for this long before the red goes out naming only the job. */
const LOG_WAIT_MS = 60_000;
/** Events closer together than this wait for one look (none is dropped: the look after it sees what they said). */
const NUDGE_MS = 5_000;
export const REQUIRED = ["typecheck", "apps"] as const;
export const BY = "Ester";

/** Runs a GraphQL query against the floor's repository (`$owner`, `$repo` filled in), answers the JSON text. */
export type Gql = (dir: string, query: string) => Promise<string>;
/** The failed steps' log of one Actions job, as `gh run view <run> --job <job> --log-failed` prints it. */
export type JobLog = (dir: string, run: string, job: string) => Promise<string>;
/** Each worktree of the floor's repository and the branch checked out in it. */
export type Worktrees = (dir: string) => Promise<{ path: string; branch: string }[]>;

/** What a failed check came to: the check's name and the tests that failed in it. */
export interface Red { job: string; tests: string[] }
/**
 * The verdict on a red head (#7262, live/not-yours.ts): given its failures, a short word to add after them ("<test> is
 * not yours (red on #7250 too; #7300), don't rerun or fix it"), or nothing. The plain message goes out when it answers
 * nothing or throws.
 */
export type VerdictOf = (dir: string, pr: number, reds: Red[]) => Promise<string | undefined>;

/** A desk as the office lists it (upstream's worker info). */
export interface Seat { id: string; name: string; board?: string; hiredAt?: string; pr?: { number?: number }; worktree?: { path?: string; branch?: string } }

export interface ChecksFloor {
  dir: string;
  workers?: { list(): Seat[]; prompt(id: string, text: string, by?: string): string | undefined };
  queue?: { state(): { tasks: { title?: string; status: string }[] }; add(prompt: string, by: string, title?: string): string | undefined };
}

export const QUERY = `query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { pullRequests(states: OPEN, first: 100, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes {
  number headRefOid headRefName isCrossRepository isDraft title commits(last: 1) { nodes { commit { committedDate statusCheckRollup { contexts(first: 100) { nodes {
    __typename ... on CheckRun { name status conclusion detailsUrl completedAt checkSuite { workflowRun { workflow { name } } } } ... on StatusContext { context state createdAt } } } } } } } } } } }`;

const text = (max: number) => opt(str(max, { min: 0 }));
const Context = obj({ name: text(200), status: text(40), conclusion: text(40), detailsUrl: text(400), completedAt: text(40), context: text(200), state: text(40), createdAt: text(40),
  checkSuite: opt(obj({ workflowRun: opt(obj({ workflow: obj({ name: text(200) }) })) })) });
const Reply = obj({ data: obj({ repository: obj({ pullRequests: obj({ nodes: arr(obj({
  number: int(1, 1e9), headRefOid: str(64), headRefName: str(300, { min: 0, dflt: "" }), isCrossRepository: bool(true), isDraft: bool(false), title: str(400, { min: 0, dflt: "" }),
  commits: obj({ nodes: arr(obj({ commit: obj({ committedDate: text(40), statusCheckRollup: opt(obj({ contexts: obj({ nodes: arr(Context, 100, { drop: true }) }) })) }) }), 1, { drop: true }) }),
}), 100, { drop: true }) }) }) }) });

/** One open PR as the watch reads it: its head, branch, and checks in the shape `bun run pr` sorts. */
export interface Head { number: number; oid: string; branch: string; draft: boolean; title: string; pushedAt: number; checks: Of<typeof Context>[] }

/**
 * The open PRs' heads, or null when GitHub's answer isn't the shape asked for (an alarm, never "no PRs"). A fork's PR
 * (or one GitHub didn't say isn't) is left out: its branch name and its CI log are a stranger's, so it must never count
 * as an office PR, get a fixer that checks it out, or reach the PR agent as "green, merge" (round 23b).
 */
export function headsOf(json: string): Head[] | null {
  let v: unknown = null;
  try { v = JSON.parse(json); } catch {}
  const got = check(Reply, v);
  if (!got) return null;
  return got.data.repository.pullRequests.nodes.filter((p) => !p.isCrossRepository).map((p) => {
    const c = p.commits.nodes[0]?.commit;
    return { number: p.number, oid: p.headRefOid, branch: p.headRefName, draft: p.isDraft, title: p.title, pushedAt: Date.parse(c?.committedDate ?? "") || 0, checks: c?.statusCheckRollup?.contexts.nodes ?? [] };
  });
}

/** A title that starts with a hold: the PR agent isn't told to merge it. */
export const HOLD = /^\W*(hold|don'?t merge|do not merge|wip|draft)\b/i;

export type Phase = "pending" | "red" | "green" | "no-checks";
export interface Judged { phase: Phase; failed: Outcome[]; missing: string[]; redAt: number }

/** Where a head stands at `now`, given when its clock started (`since`: the push, or the watch's start if later). */
export function judge(h: Head, now: number, since: number): Judged {
  const outs = outcomes({ statusCheckRollup: h.checks });
  const failed = outs.filter((x) => x.outcome === "fail" && !/ACTION_REQUIRED/i.test(conclusionOf(h, x.name)));
  const pending = outs.some((x) => x.outcome === "pending");
  const ran = (wf: string) => h.checks.some((c) => (c.checkSuite?.workflowRun?.workflow.name ?? c.name) === wf && !/ACTION_REQUIRED/i.test(c.conclusion ?? ""));
  const missing = REQUIRED.filter((wf) => !ran(wf));
  const outOf = (n: string) => outs.find((x) => x.name === n)?.outcome;
  const redAt = Math.max(0, ...h.checks.filter((c) => /FAILURE|TIMED_OUT|ERROR|CANCELLED|STARTUP_FAILURE/i.test(c.conclusion ?? c.state ?? "")).map((c) => Date.parse(c.completedAt ?? c.createdAt ?? "") || 0));
  if (failed.length && (!pending || REQUIRED.some((n) => outOf(n) === "fail"))) return { phase: "red", failed, missing, redAt };
  if (!pending && REQUIRED.every((n) => outOf(n) === "pass")) return { phase: "green", failed, missing, redAt };
  // a summary job (apps) shows up only at the end of its run: missing is "never started" once the clock ran out and
  // nothing of that workflow is going, or everything else has finished
  if (missing.length && now - since >= NO_CHECKS_MS && (!pending || missing.length === REQUIRED.length)) return { phase: "no-checks", failed, missing, redAt };
  return { phase: "pending", failed, missing, redAt };
}
const conclusionOf = (h: Head, name: string) => h.checks.find((c) => (c.name ?? c.context) === name)?.conclusion ?? "";

/** "green", "red: <job> › <test>", or null while a check is still going (or none is attached yet). */
export function verdictLine(reds: Red[] | null): string | null {
  if (!reds) return null;
  if (!reds.length) return "green";
  return `red: ${reds.slice(0, 3).map((r) => r.tests.length ? r.tests.slice(0, 3).map((t) => `${r.job} › ${t}`).join("; ") : r.job).join("; ")}${reds.length > 3 ? ` (+${reds.length - 3} more)` : ""}`;
}

export const tellLine = (pr: number, line: string, verdict?: string) =>
  `From Ester, not your person: #${pr} ${line}${verdict ? ` (${verdict})` : ""}. No need to poll; this is the one word on this head.`;

/** What the fixer the office queues for a red office PR nobody sits on is told. */
export const fixerPrompt = (h: Head, line: string) => `PR #${h.number} (branch ${h.branch}) is ${line}, and no worker sits on it.
Read AGENTS.md. Then \`gh pr checkout ${h.number}\` in your worktree, find the failing test (\`bun run pr ${h.number}\`), fix the cause, commit and push to that branch with --force-with-lease only if you rebased.
End your turn after the push: the office tells you "green" or "red" when the checks finish. Don't merge it; the PR agent does.`;

/** An alarm on the board: `key` is stable while it lasts. */
export interface Alarm { key: string; pr?: number; text: string; since: number }

const ghGql: Gql = (dir, query) => new Promise((resolve, reject) =>
  execFile("gh", ["api", "graphql", "-F", "owner={owner}", "-F", "repo={repo}", "-f", `query=${query}`], { cwd: dir, timeout: 60_000, maxBuffer: 32 << 20 }, (err, out) => err ? reject(err) : resolve(out)));
const ghLog: JobLog = (dir, run, job) => new Promise((resolve) =>
  execFile("gh", ["run", "view", run, "--job", job, "--log-failed"], { cwd: dir, timeout: 60_000, maxBuffer: 32 << 20 }, (_err, out) => resolve(out ?? "")));
const gitWorktrees: Worktrees = (dir) => new Promise((resolve) =>
  execFile("git", ["worktree", "list", "--porcelain"], { cwd: dir, timeout: 15_000, maxBuffer: 8 << 20 }, (err, out) => resolve(err ? [] : worktreesOf(out))));

/** `git worktree list --porcelain`: each worktree's path and the branch checked out there (detached ones left out). */
export function worktreesOf(porcelain: string): { path: string; branch: string }[] {
  return porcelain.split(/\n\n+/).flatMap((b) => {
    const p = b.match(/^worktree (.+)$/m)?.[1], br = b.match(/^branch refs\/heads\/(.+)$/m)?.[1];
    return p && br ? [{ path: p, branch: br }] : [];
  });
}

const isPrAgent = (s: Seat) => s.board === "PR agent" || s.name === "PR agent";
const seatKey = (s: Seat) => `${s.id}:${s.hiredAt ?? ""}`;

interface Track { oid: string; since: number; logFirstEmptyAt?: number; reds?: Red[]; verdict?: string; verdictAsked?: boolean }

/** The watch: `pass` is one look over the floors; `nudge` is an event's look (at once, coalesced). */
export function checksWatch(o: { gql?: Gql; log?: JobLog; verdict?: VerdictOf; worktrees?: Worktrees; now?: () => number; everyMs?: number; nudgeMs?: number; toast?: (floor: ChecksFloor, text: string) => void } = {}) {
  const gql = o.gql ?? ghGql, log = o.log ?? ghLog, trees = o.worktrees ?? gitWorktrees, now = o.now ?? Date.now, everyMs = o.everyMs ?? EVERY_MS, nudgeMs = o.nudgeMs ?? NUDGE_MS;
  const born = now();
  const tracks = new Map<number, Track>();
  const said = new Set<string>(); // `${seat}|${pr}@${oid}|${kind}`: words that reached a terminal
  const fixers = new Set<string>(); // `${pr}@${oid}`: a fixer was queued for this head
  const officeBranches = new Set<string>(); // branches a seated worker was seen on: their PR is the office's
  const logs = new Map<string, string>(); // a finished job's log, once it had something in it
  const toasted = new Set<string>();
  const stuck = new Map<number, Alarm>();
  let lastPass = born, lastError = "", last = -Infinity, going: Promise<number> | undefined, goingSince = 0, again = false;
  const listeners = new Set<(e: { at: number; alarms: Alarm[]; sent: number }) => void>();

  const alarms = (): Alarm[] => {
    const t = now(), out: Alarm[] = [...stuck.values()];
    if (lastError) out.unshift({ key: "watch-error", text: `The checks watch couldn't read GitHub: ${lastError}`, since: lastPass });
    if (t - lastPass >= SILENT_MS) out.unshift({ key: "watch-silent", text: `The checks watch hasn't looked at GitHub for ${Math.round((t - lastPass) / 60_000)} minutes`, since: lastPass });
    return out;
  };

  const redsOf = async (dir: string, failed: Outcome[]): Promise<{ reds: Red[]; empty: boolean }> => {
    let empty = false;
    // the apps summary job names no test, and only repeats the jobs under it: left out when one of them failed
    const jobs = (failed.some((x) => x.name !== "apps") ? failed.filter((x) => x.name !== "apps") : failed).slice(0, 4);
    const reds = await Promise.all(jobs.map(async (x) => {
      const ids = x.url ? jobOf(x.url) : null;
      if (!ids) return { job: x.name, tests: [] };
      const key = `${ids.run}/${ids.job}`;
      let body = logs.get(key);
      if (body === undefined) {
        body = await log(dir, ids.run, ids.job).catch(() => "");
        if (body.trim()) logs.set(key, body);
        else if (x.name !== "apps") empty = true;
      }
      return { job: x.name, tests: failedTests(body).map((t) => t.name) };
    }));
    if (logs.size > 500) for (const k of [...logs.keys()].slice(0, logs.size - 500)) logs.delete(k);
    return { reds: [...reds.filter((r) => r.tests.length), ...reds.filter((r) => !r.tests.length)], empty };
  };

  const once = async (floors: ChecksFloor[]): Promise<number> => {
    const floor = floors[0];
    if (!floor) return 0;
    const t = now();
    let heads: Head[] | null;
    try {
      heads = headsOf(await gql(floor.dir, QUERY));
      if (!heads) throw new Error("GitHub's answer wasn't the shape asked for");
    } catch (e) {
      lastError = (e as Error).message.split("\n")[0]!.slice(0, 200);
      for (const f of floors) if (!toasted.has(`err:${lastError}`)) o.toast?.(f, alarms()[0]!.text);
      toasted.add(`err:${lastError}`);
      throw e;
    }
    lastPass = t; lastError = ""; last = t;
    for (const k of toasted) if (k.startsWith("err:")) toasted.delete(k);

    // who sits where: every floor's desks, the branch each one's worktree has checked out
    const desks = (await Promise.all(floors.map(async (f) => {
      const wt = await trees(f.dir).catch(() => []);
      const branchAt = new Map(wt.map((w) => [path.resolve(w.path), w.branch]));
      return (f.workers?.list() ?? []).map((s) => ({ f, s, branch: (s.worktree?.path && branchAt.get(path.resolve(f.dir, s.worktree.path))) || s.worktree?.branch || "" }));
    }))).flat();
    const prAgents = desks.filter((d) => isPrAgent(d.s));
    let sent = 0;

    const tell = (d: (typeof desks)[number], h: Head, kind: string, words: string) => {
      const k = `${seatKey(d.s)}|${h.number}@${h.oid}|${kind}`;
      if (said.has(k) || !d.f.workers) return;
      // undefined: it reached the terminal; an error leaves it unsaid, for the next pass
      if (!d.f.workers.prompt(d.s.id, words, BY)) { said.add(k); sent++; }
    };

    const open = new Set<number>();
    for (const h of heads) {
      open.add(h.number);
      let tr = tracks.get(h.number);
      if (!tr || tr.oid !== h.oid) {
        // a new head: the old one's unsaid words and its clocks go
        if (tr) {
          for (const k of [...said]) if (k.includes(`|${h.number}@${tr.oid}|`)) said.delete(k);
          fixers.delete(`${h.number}@${tr.oid}`);
          stuck.delete(h.number);
        }
        tr = { oid: h.oid, since: Math.max(h.pushedAt, born) };
        tracks.set(h.number, tr);
      }
      const owners = desks.filter((d) => !isPrAgent(d.s) && ((d.branch && d.branch === h.branch) || d.s.pr?.number === h.number));
      if (owners.length && h.branch) officeBranches.add(h.branch);
      const office = officeBranches.has(h.branch) || h.branch.startsWith("office/");
      const j = judge(h, t, tr.since);
      const who = owners.length ? owners.map((d) => d.s.name).join(", ") : office ? "no worker seated" : "not an office PR";

      if (j.phase === "red") {
        if (!tr.reds) {
          const { reds, empty } = await redsOf(floor.dir, j.failed);
          // a job's log can come back empty just after it finished: read it again for a minute, then name the job alone
          if (empty) tr.logFirstEmptyAt ??= t;
          if (empty && t - tr.logFirstEmptyAt! < LOG_WAIT_MS) continue;
          tr.reds = reds;
        }
        if (!tr.verdictAsked) { tr.verdictAsked = true; tr.verdict = await o.verdict?.(floor.dir, h.number, tr.reds).catch(() => undefined); }
        const line = verdictLine(tr.reds)!;
        for (const d of owners) tell(d, h, "red", tellLine(h.number, line, tr.verdict));
        let fixer = "";
        if (!owners.length && office && !fixers.has(`${h.number}@${h.oid}`)) {
          const q = floor.queue, title = `Fix red PR #${h.number}`;
          const has = q?.state().tasks.some((x) => x.title === title && x.status !== "done");
          const err = has ? undefined : q?.add(fixerPrompt(h, line), BY, title) ?? "no task queue";
          if (!err) {
            fixers.add(`${h.number}@${h.oid}`);
            fixer = has ? "; a fixer is already queued" : "; the office queued a fixer";
            for (const d of prAgents) tell(d, h, "fixer", `From Ester, not your person: #${h.number} is ${line} and no worker sits on it: the office queued a fixer (task "${title}").`);
          }
          else console.warn(`[rb] checks watch: #${h.number}: ${err}`);
        } else if (fixers.has(`${h.number}@${h.oid}`)) fixer = "; the office queued a fixer";
        for (const d of prAgents) tell(d, h, "red", `From Ester, not your person: #${h.number} ${line} (${who}${fixer}).`);
        const redFor = t - (j.redAt || tr.since);
        if (redFor >= STUCK_MS && !stuck.has(h.number)) {
          const a: Alarm = { key: `stuck:${h.number}@${h.oid}`, pr: h.number, text: `#${h.number} has been red ${Math.round(redFor / 60_000)} minutes with no new push (${who})`, since: j.redAt || tr.since };
          stuck.set(h.number, a);
          for (const f of floors) o.toast?.(f, a.text);
          for (const d of prAgents) tell(d, h, "stuck", `From Ester, not your person: ${a.text}. It's on the board as an alarm.`);
        }
      } else {
        stuck.delete(h.number);
        if (j.phase === "green") {
          for (const d of owners) tell(d, h, "green", tellLine(h.number, "green"));
          if (!h.draft && !HOLD.test(h.title)) for (const d of prAgents) tell(d, h, "green", `From Ester, not your person: #${h.number} green, merge (${who}). The office doesn't merge it.`);
        } else if (j.phase === "no-checks") {
          const what = `#${h.number}: no ${j.missing.join(" or ")} run on ${h.oid.slice(0, 7)} ${Math.round((t - tr.since) / 60_000)} minutes after the push (a bot's push, or a run waiting on approval). Fix: \`bun run kick ${h.number}\``;
          for (const d of [...owners, ...prAgents]) tell(d, h, "no-checks", `From Ester, not your person: ${what}.`);
        }
      }
    }
    // closed or merged PRs: their state goes
    for (const n of [...tracks.keys()]) if (!open.has(n)) { const oid = tracks.get(n)!.oid; tracks.delete(n); stuck.delete(n); for (const k of [...said]) if (k.includes(`|${n}@${oid}|`)) said.delete(k); }
    return sent;
  };

  const run = (floors: ChecksFloor[]): Promise<number> => {
    goingSince = now();
    going = once(floors).catch((e: Error) => { console.warn("[rb] checks watch:", e.message); return 0; })
      .then((sent) => { const e = { at: now(), alarms: alarms(), sent }; for (const l of listeners) l(e); return sent; })
      .finally(() => { going = undefined; });
    return going;
  };

  return {
    /** Messages sent by this look (0 when it was too soon after the last one, or a look was already going). */
    pass(floors: Iterable<ChecksFloor>): Promise<number> {
      // a look stuck longer than a pass interval is let go, so one hung call can't stop the watch
      if (going && now() - goingSince < Math.max(everyMs, 120_000)) return going;
      if (now() - last < everyMs) return Promise.resolve(0);
      return run([...floors]);
    },
    /** An event said a run finished: look now, or right after the look that is going. */
    async nudge(floors: () => Iterable<ChecksFloor>): Promise<number> {
      // one waiting look at most: every nudge behind it is answered by that look
      if (again) return 0;
      again = true;
      try {
        if (going) await going.catch(() => 0);
        const wait = last + nudgeMs - now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (going) await going.catch(() => 0);
      } finally { again = false; }
      return run([...floors()]);
    },
    /** The board's alarms now: stuck reds, and the watch itself gone quiet or failing. */
    alarms,
    /** Whenever a look ends: what the board shows. */
    on(l: (e: { at: number; alarms: Alarm[]; sent: number }) => void) { listeners.add(l); return () => listeners.delete(l); },
    /** For Ester's card and the board: when the last good look was, and the last error. */
    health: () => ({ lastPass, lastError, born }),
    /** The board's watchdog: a toast when the watch went quiet. */
    watchdog(floors: Iterable<ChecksFloor>) {
      const a = alarms().find((x) => x.key === "watch-silent");
      if (!a) { toasted.delete("silent"); return; }
      if (toasted.has("silent")) return;
      toasted.add("silent");
      for (const f of floors) o.toast?.(f, a.text);
    },
  };
}

export type ChecksWatch = ReturnType<typeof checksWatch>;

/** The office's one watch, made by startChecksWatch; the routes (triage/server.ts) read it. */
export let office: ChecksWatch | undefined;

/** Every `everyMs`, the backstop look over the office's floors, and a watchdog every minute; the office starts it once. */
export function startChecksWatch(floors: () => Iterable<ChecksFloor>, toast?: (floor: ChecksFloor, text: string) => void, everyMs = EVERY_MS) {
  const watch = office = checksWatch({ everyMs, verdict: notYours.verdict, toast });
  const timer = setInterval(() => void watch.pass(floors()), everyMs);
  const dog = setInterval(() => watch.watchdog(floors()), 60_000);
  timer.unref?.(); dog.unref?.();
  void watch.pass(floors());
  return () => { clearInterval(timer); clearInterval(dog); };
}
