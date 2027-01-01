// A pull request's checks in one call: `bun run pr <n>` waits until every check has finished (polling here, not in
// the agent's turns), then prints one line per outcome and, for a failed check, the tail of its failed step's log,
// already stripped of timestamps and noise. One call in place of the `gh pr checks` / `sleep 30` / `gh run view
// --log-failed | grep` loop (2,285 such calls in 14 days of sessions, Dexter counted).
//
//   bun run pr 3155              wait (up to 20 min), then the summary
//   bun run pr 3155 --no-wait    the summary now
//   bun run pr 3155 --minutes 5  wait at most 5 min
//   bun run pr 3155 3160 3171    one line each, now: merge state, checks, red ones by name (no number: every open PR)
//   bun run pr office/me         by branch; while GitHub is down, a codeSplitter branch (below)
//
// It also spots the GitHub miss from AGENTS.md (#2828): a head pushed minutes ago with no typecheck or apps run
// attached, which an empty commit won't fix and a rebase + force-with-lease does. A run that is only queued (no runner
// free yet) isn't in the PR's checks either, so before calling it a miss it asks Actions for runs on the head SHA (#4240).
// When main's own head has gone minutes with no typecheck run too, Actions is starting nothing repo-wide (#6651): a
// rebase won't help either, so it says to wait and tell the owner (a support ticket is theirs) instead.
// And a stuck check (#5391): its run finished minutes ago but the check still says running, so the PR can't merge until
// a new head starts a fresh run (`gh pr update-branch <n> --rebase`).
// A head that is the after workflow's merge of main (scripts/after.ts, committed as `rustybuns-after`) gets no run at
// all while after.yml pushes with its own token (#5733): it says so and that any push of your own starts CI.
// A lane of a split app that stopped because a sibling failed first (#5920) reads as failed on GitHub, which can't cancel
// one job of a run. It is told by its `stopped` annotation (scripts/ci-test-count.ts) and only counted, in one line.
// A red `apps` run on a worker's PR (office/<name>) costs that worker trust on the builder's dial (#5605, `learn` in ci-tier.ts).
// GitHub's REST budget is 5000 calls an hour for every agent at once (#6999). A wait looks every 20 s at first, then less
// often (gapAfter), and asks Actions for the head's runs (REST) at most every STUCK_AFTER seconds once CI has attached.
// When the budget is spent it says "rate limited until HH:MM UTC" once, waits for the reset if that's inside the wait,
// and otherwise exits 75 (try again later), never a GitHub miss read from an empty answer.
// When gh never reaches GitHub (no network, a timeout; not a "no" GitHub gave) it says so in one line, with what to use
// meanwhile, and exits 75 too (#7067). Given a branch (`bun run pr office/me`) and CODESPLITTER_REPO=owner/name (where
// and as whom: site() in packages/util/src/codesplitter-site.ts), it reads that codeSplitter branch instead: GET
// …/branches/:b, …/branches/:b/hooks (an ask hook waiting for a person) and …/checks?ref=, its first line saying it
// read codeSplitter, not GitHub. A PR number has nothing to look up there, so that still exits 75.
import { classify, learn } from "./ci-tier.ts";
import { hhmm, limitedUntil, rateLimited, unreachable } from "../packages/util/src/github-rate.ts";
import { arr, bool, check, num, obj, oneOf, opt, str, type Of } from "../packages/util/src/guard.ts";
import { BranchHooks, BranchRow, Checks } from "../packages/util/src/codesplitter.ts";
import { desk, type Desk } from "../packages/util/src/codesplitter-site.ts";

const text = (max: number) => opt(str(max, { min: 0 }));
const row = {
  number: num(1, 1e9), title: str(400, { min: 0 }), url: str(400), state: oneOf(["OPEN", "CLOSED", "MERGED"]), isDraft: bool(false), mergeable: str(40, { min: 0, dflt: "" }), mergeStateStatus: str(40, { min: 0, dflt: "" }),
  baseRefName: str(200), headRefName: str(200), headRefOid: str(64),
  statusCheckRollup: arr(obj({ name: text(200), status: text(40), conclusion: text(40), detailsUrl: text(400), workflowName: text(200), startedAt: text(40), completedAt: text(40), context: text(200), state: text(40) }), 500, { drop: true }),
};
/** A PR on the board of many: FIELDS without `commits`, which GitHub won't list for a hundred PRs at once. */
export const Row = obj(row);
export type Row = Of<typeof Row>;
export const ROW_FIELDS = "number,title,url,state,isDraft,mergeable,mergeStateStatus,baseRefName,headRefName,headRefOid,statusCheckRollup";
/** `gh pr view --json` with FIELDS. A StatusContext (a non-Actions check) has `context` and `state` where a CheckRun has `name`, `status` and `conclusion`; `gh` leaves the others as "" or null. */
export const Pr = obj({
  ...row,
  commits: arr(obj({ committedDate: str(40), authors: opt(arr(obj({ name: text(200) }), 20, { drop: true })) }), 500, { drop: true }),
});
export type Pr = Of<typeof Pr>;
export const FIELDS = `${ROW_FIELDS},commits`;

export interface Outcome { name: string; outcome: "pass" | "fail" | "skip" | "pending" | "other"; seconds?: number; url?: string }

/** One check as `outcomes` reads it: a rollup entry from `gh pr view` or from GraphQL (live/checks-done.ts). */
export interface Check { name?: string; status?: string; conclusion?: string; detailsUrl?: string; context?: string; state?: string; startedAt?: string; completedAt?: string }

/** Each check as pass / fail / skip / pending, in rollup order. */
export function outcomes(pr: { statusCheckRollup: readonly Check[] }): Outcome[] {
  return pr.statusCheckRollup.map((c) => {
    const name = c.name ?? c.context ?? "?", url = c.detailsUrl;
    const verdict = (c.conclusion ?? c.state ?? "").toUpperCase();
    const done = c.status ? c.status === "COMPLETED" : verdict !== "PENDING" && verdict !== "EXPECTED";
    const seconds = c.startedAt && c.completedAt ? Math.max(0, Math.round((Date.parse(c.completedAt) - Date.parse(c.startedAt)) / 1000)) : undefined;
    const outcome: Outcome["outcome"] = !done ? "pending" : verdict === "SUCCESS" ? "pass" : verdict === "SKIPPED" || verdict === "NEUTRAL" ? "skip" : verdict === "FAILURE" || verdict === "TIMED_OUT" || verdict === "ERROR" || verdict === "CANCELLED" || verdict === "ACTION_REQUIRED" || verdict === "STARTUP_FAILURE" ? "fail" : "other";
    return { name, outcome, seconds, url };
  });
}

/** `gh run list --commit <sha> --json` with RUN_FIELDS: the head's workflow runs, queued ones included. */
export const Runs = arr(obj({ databaseId: opt(num(0, 1e15)), workflowName: str(200, { min: 0, dflt: "" }), status: str(40, { min: 0, dflt: "" }), conclusion: text(40), updatedAt: text(40) }), 200, { drop: true });
export type Runs = Of<typeof Runs>;
export const RUN_FIELDS = "databaseId,workflowName,status,conclusion,updatedAt";
const CI = /^(typecheck|apps)$/;

/** Where the head's typecheck and apps runs stand on Actions: none at all, waiting for a runner, running, or done. */
export function headRuns(runs: Runs): "none" | "queued" | "running" | "done" {
  const ci = runs.filter((r) => CI.test(r.workflowName));
  if (!ci.length) return "none";
  if (ci.some((r) => r.status === "in_progress")) return "running";
  return ci.some((r) => r.status !== "completed") ? "queued" : "done";
}

/** A run can finish a few seconds before its last job's check does; past this many seconds the check is stuck. */
export const STUCK_AFTER = 120;
/** Checks that still say running though their Actions run completed STUCK_AFTER seconds ago (#5391): GitHub lost the job's end, and only a new head clears it. */
export function stuck(pr: Pr, now = Date.now(), runs: Runs = []): Outcome[] {
  const done = new Set(runs.filter((r) => r.status === "completed" && r.databaseId && r.updatedAt && (now - Date.parse(r.updatedAt)) / 1000 > STUCK_AFTER).map((r) => String(r.databaseId)));
  return pr.state === "OPEN" ? outcomes(pr).filter((o) => o.outcome === "pending" && o.url && done.has(jobOf(o.url)?.run ?? "")) : [];
}

/** True once no check is still running. An open PR with no checks at all is not settled: they may not be attached yet. A run still queued or running on Actions keeps it unsettled. */
export const settled = (pr: Pr, now = Date.now(), runs: Runs = []) => {
  if (pr.state !== "OPEN") return true;
  const stage = headRuns(runs);
  if (stage === "queued" || stage === "running") return false;
  const jammed = new Set(stuck(pr, now, runs).map((o) => o.url));
  return (pr.statusCheckRollup.length > 0 && outcomes(pr).every((o) => o.outcome !== "pending" || jammed.has(o.url))) || missedRun(pr, now, runs);
};

/** How long ago the head commit was made, in seconds. */
const headAge = (pr: Pr, now: number) => { const t = pr.commits.at(-1)?.committedDate; return t ? (now - Date.parse(t)) / 1000 : 0; };
/** No typecheck or apps check in the PR's rollup. */
const unattached = (pr: Pr) => noCi(pr.statusCheckRollup);
/** The GitHub miss (#2828): the head is minutes old, neither the typecheck nor the apps workflow attached a check, and Actions has no run of either on the head SHA (a queued one is a wait, not a miss). */
export const MISS_AFTER = 120;
export const missedRun = (pr: Pr, now = Date.now(), runs: Runs = [], after = MISS_AFTER) =>
  pr.state === "OPEN" && headAge(pr, now) > after && unattached(pr) && headRuns(runs) === "none";
/** How long a head may go with no typecheck or apps check before Mervin's board marks it and tells its worker (#5838). */
export const STALL_AFTER = 600;
/** The board's plain-words line for a head with no checks: no rollup check names CI and no run on it, past STALL_AFTER; null otherwise. */
export const stallOf = (pr: Pr, now = Date.now(), runs: Runs = []) => !missedRun(pr, now, runs, STALL_AFTER) ? null
  : botHead(pr) ? "after-bot push, no checks will come: push one commit" : "GitHub miss (#2828): rebase onto origin/main and push --force-with-lease";
/** No typecheck or apps check in a rollup of named checks (the board's `gh pr list` rows). */
export const noCi = (rollup: { name?: string; workflowName?: string }[]) => !rollup.some((c) => CI.test(c.workflowName ?? "") || CI.test(c.name ?? ""));
/** The after workflow's git name (after.yml): its merge-main pushes start no checks while it pushes with the workflow's own token (#5733). */
export const AFTER_BOT = "rustybuns-after";
/** The head commit is the after workflow's merge of main. */
export const botHead = (pr: Pr) => (pr.commits.at(-1)?.authors ?? []).some((a) => a.name === AFTER_BOT);
/** main's newest commit, for telling one branch's miss from Actions starting nothing at all (#6651). */
export const MainHead = obj({ sha: str(64), date: str(40) });
export type MainHead = Of<typeof MainHead>;
/** Actions is starting no runs repo-wide (#6651): main's head landed over MISS_AFTER seconds ago and has no typecheck run (typecheck runs on every push to main). */
export const repoDown = (main: MainHead | undefined, runs: Runs, now = Date.now()) =>
  !!main && (now - Date.parse(main.date)) / 1000 > MISS_AFTER && headRuns(runs) === "none";
/** What to do about a head with no run: the after bot's push needs one push of your own; GitHub's own miss needs a new merge-base, unless Actions is down for the whole repo. */
const missFix = (pr: Pr, down = false) => down
  ? "Actions is starting no runs anywhere: main's head has none either, so GitHub is holding the account (#6649, #6651). A rebase won't help: run checks with `bun run builder all`, tell the owner, and push a new head once runs come back."
  : botHead(pr)
  ? `the head is the after workflow's merge of main (${AFTER_BOT}), and GitHub starts no checks for a push made with a workflow's own token (#5733). Push one commit of your own on top: git fetch origin && git checkout -B ${pr.headRefName} origin/${pr.headRefName} && git commit --allow-empty -m "Start CI" && git push origin ${pr.headRefName}`
  : "a GitHub miss (#2828). Rebase onto origin/main and git push --force-with-lease; an empty commit won't help.";
/** Whether to ask Actions for the head's runs: the rollup has no typecheck or apps check yet, or a check still runs (it may be stuck). */
export const needRuns = (pr: Pr) => pr.state === "OPEN" && (unattached(pr) || outcomes(pr).some((o) => o.outcome === "pending"));

/** The wait before look `i` (from 0): 20 s, then a quarter longer each time, at most a minute (#6999). */
export const gapAfter = (i: number) => Math.min(60_000, Math.round(20_000 * 1.25 ** i));

/** Whether this look asks Actions for the runs again: always while no CI check is attached, else once STUCK_AFTER has passed. */
export const runsDue = (pr: Pr, lastAt: number | undefined, now = Date.now()) =>
  needRuns(pr) && (unattached(pr) || lastAt === undefined || now - lastAt >= STUCK_AFTER * 1000);

const dur = (s?: number) => (s === undefined ? "" : s >= 60 ? ` ${Math.floor(s / 60)}m${s % 60}s` : ` ${s}s`);

/** `gh api .../check-runs/<job>/annotations`. */
export const Annotations = arr(obj({ title: text(200) }), 100, { drop: true });
export type Annotations = Of<typeof Annotations>;

/** The URLs of the failed lanes ("test fm-daw 1/6") that only stopped because another lane failed first. A lane whose
 * annotations can't be read stays a failure. */
export async function stoppedLanes(pr: Pr, annotationsOf: (job: string) => Promise<Annotations>): Promise<Set<string>> {
  const lanes = outcomes(pr).filter((o) => o.outcome === "fail" && /^test .+ \d+\/\d+$/.test(o.name));
  const hits = await Promise.all(lanes.map(async (o) => {
    const job = o.url && jobOf(o.url)?.job;
    return job && (await annotationsOf(job)).some((a) => a.title === "stopped") ? [o.url!] : [];
  }));
  return new Set(hits.flat());
}

/** The summary: a header line, then one line per outcome kind (pass, skip, pending, fail) with the checks on it. */
export function summarize(pr: Pr, now = Date.now(), runs: Runs = [], stopped: Set<string> = new Set(), down = false): string[] {
  const merge = pr.state === "OPEN" ? ` ${pr.mergeStateStatus.toLowerCase()}${pr.isDraft ? " draft" : ""}` : "";
  const out = [`#${pr.number} ${pr.state}${merge} ${pr.baseRefName} <- ${pr.headRefName} ${pr.headRefOid.slice(0, 7)}  ${pr.title}`];
  const os = outcomes(pr), byKind = (k: Outcome["outcome"]) => os.filter((o) => o.outcome === k);
  const queued = unattached(pr) ? runs.filter((r) => CI.test(r.workflowName) && r.status !== "completed") : [];
  if (queued.length) out.push(`  queued  ${queued.map((r) => r.workflowName).join(" | ")}  waiting for a runner, not a miss: don't push`);
  else if (!os.length && pr.mergeStateStatus === "DIRTY") out.push("  no runs: it conflicts with main, and GitHub runs no checks until it merges cleanly. Rebase onto origin/main (only your own commits) and git push --force-with-lease.");
  else if (!os.length) out.push(missedRun(pr, now, runs) ? `  no typecheck or apps run attached ${Math.round(headAge(pr, now) / 60)} min after the push: ${missFix(pr, down)}` : "  no checks yet");
  const jammed = stuck(pr, now, runs), jammedUrls = new Set(jammed.map((o) => o.url));
  for (const [kind, label] of [["pass", "pass"], ["skip", "skip"], ["other", "other"], ["pending", "running"]] as const) {
    const xs = byKind(kind).filter((o) => kind !== "pending" || !jammedUrls.has(o.url));
    if (xs.length) out.push(`  ${label.padEnd(7)} ${xs.map((o) => o.name + (kind === "pass" ? dur(o.seconds) : "")).join(" | ")}`);
  }
  if (jammed.length) out.push(`  STUCK   ${jammed.map((o) => o.name).join(" | ")}  its run finished but the check still says running, so the PR can't merge (#5391). A new head clears it: gh pr update-branch ${pr.number} --rebase`);
  const halted = byKind("fail").filter((o) => stopped.has(o.url ?? ""));
  if (halted.length) out.push(`  stopped ${halted.length} lane${halted.length > 1 ? "s" : ""}, not failures: another lane of the app failed first`);
  for (const o of byKind("fail").filter((o) => !stopped.has(o.url ?? ""))) out.push(`  FAIL    ${o.name}${dur(o.seconds)}  ${o.url ?? ""}`.trimEnd());
  if (os.length && missedRun(pr, now, runs)) out.push(`  no typecheck or apps run attached: ${missFix(pr, down)}`);
  return out;
}

/** A codeSplitter branch's hooks and checks as outcomes (#7067): each run, each hook (`hook <at> (<mode>)`), and the required checks put off while GitHub is down as skips. */
export function deskOutcomes(hooks: BranchHooks, checks: Checks): Outcome[] {
  const run = (s: string): Outcome["outcome"] => s === "passed" ? "pass" : s === "failed" || s === "cancelled" ? "fail" : s === "queued" || s === "running" ? "pending" : "other";
  const say = (s: string): Outcome["outcome"] => s === "yay" ? "pass" : s === "nay" ? "fail" : "pending";
  return [
    ...checks.runs.map((r) => ({ name: r.name, outcome: run(r.status), seconds: r.started_at && r.finished_at ? Math.round((r.finished_at - r.started_at) / 1000) : undefined, url: r.url })),
    ...(checks.gate?.deferred ?? []).map((name) => ({ name: `${name} (GitHub's, put off)`, outcome: "skip" as const })),
    ...hooks.hooks.map((h) => ({ name: `hook ${h.at} (${h.mode})${h.say === "waiting" ? " waiting for a person" : ""}`, outcome: say(h.say) })),
  ];
}

/** `bun run pr <branch>`'s lines from codeSplitter, the first saying it read codeSplitter, not GitHub. */
export function deskSummary(repo: string, row: BranchRow, hooks: BranchHooks, checks: Checks): string[] {
  const os = deskOutcomes(hooks, checks), of = (k: Outcome["outcome"]) => os.filter((o) => o.outcome === k);
  const out = [`Read codeSplitter (${repo}), not GitHub: GitHub did not answer.`, `${row.name} (${row.status}${row.by ? `, by ${row.by}` : ""})${checks.sha ? ` at ${checks.sha.slice(0, 9)}` : ""}`];
  if (!os.length) out.push("  no checks or hooks yet");
  for (const [kind, label] of [["pass", "pass"], ["skip", "skip"], ["other", "other"], ["pending", "running"]] as const)
    if (of(kind).length) out.push(`  ${label.padEnd(7)} ${of(kind).map((o) => o.name + (kind === "pass" ? dur(o.seconds) : "")).join(" | ")}`);
  for (const o of of("fail")) out.push(`  FAIL    ${o.name}${dur(o.seconds)}  ${o.url ?? ""}`.trimEnd());
  if (checks.stale) out.push("  stale: the branch changed since these runs, so every required check waits again");
  if (checks.gate) out.push(checks.gate.ok ? "  gate    a merge may go" : `  gate    a merge waits${checks.gate.waiting.length ? ` on ${checks.gate.waiting.join(", ")}` : ""}${checks.gate.failed.length ? `, failed ${checks.gate.failed.join(", ")}` : ""}`);
  return out;
}

/** The run and job ids in an Actions details URL. */
export const jobOf = (url: string) => { const m = /\/actions\/runs\/(\d+)\/job\/(\d+)/.exec(url); return m ? { run: m[1]!, job: m[2]! } : null; };

/** The last `keep` lines of a `gh run view --log-failed` log worth reading: the job/step/timestamp prefix, colour codes, group markers and blank lines gone. */
export function trimLog(log: string, keep = 40): string[] {
  const lines = log.split("\n")
    .map((l) => l.replace(/^[^\t]*\t[^\t]*\t/, "").replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z ?/, "").replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").trimEnd())
    .filter((l) => l && !/^##\[(group|endgroup|debug)\]/.test(l) && !/^Post job cleanup\.?$|^Cleaning up orphan processes$/.test(l));
  const tail = lines.slice(-keep);
  return lines.length > keep ? [`… ${lines.length - keep} earlier lines`, ...tail] : tail;
}

/** A worker's red GitHub `apps` run, for the trust dial: who (office/<name>), its Actions run and when it ended. Not a worker's branch, or no red apps job (a cancelled one is a newer push, not a red): nothing. */
export function appsRed(pr: Pr): { who: string; run: string; at: number } | undefined {
  const who = /^office\/(.+)$/.exec(pr.headRefName)?.[1];
  if (!who) return undefined;
  const all = outcomes(pr);
  const i = all.findIndex((o, j) => o.outcome === "fail" && pr.statusCheckRollup[j]?.workflowName === "apps" && pr.statusCheckRollup[j]?.conclusion !== "CANCELLED");
  const run = i >= 0 && all[i]!.url ? jobOf(all[i]!.url!)?.run : undefined;
  if (!run) return undefined;
  const end = Date.parse(pr.statusCheckRollup[i]!.completedAt ?? "");
  return { who, run, at: Number.isFinite(end) ? end : Date.now() };
}

/** One PR on one line of the board: number, head, where the merge stands, its checks (red ones by name), branch and title. */
export function rowLine(pr: Row): string {
  const os = outcomes(pr), of = (k: Outcome["outcome"]) => os.filter((o) => o.outcome === k);
  const red = of("fail"), running = of("pending").length;
  const checks = red.length ? `RED ${red.slice(0, 3).map((o) => o.name).join(", ")}${red.length > 3 ? ` +${red.length - 3}` : ""}${running ? `, ${running} running` : ""}`
    : running ? `${running} of ${os.length} running` : noCi(pr.statusCheckRollup) ? "no checks" : "green";
  const where = pr.state !== "OPEN" ? pr.state.toLowerCase() : [pr.isDraft && "draft", pr.mergeable === "CONFLICTING" ? "conflicts" : pr.mergeable === "UNKNOWN" ? "merge not known yet" : pr.mergeStateStatus.toLowerCase()].filter(Boolean).join(" ");
  return `#${pr.number} ${pr.headRefOid.slice(0, 9)} ${where} | ${checks} | ${pr.headRefName} | ${pr.title}`;
}

const sh = async (...cmd: string[]) => { const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe", timeout: 120_000 }); const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]); const code = await p.exited; return { code, out, err, timedOut: p.signalCode !== null }; };
/** GitHub's rate limit turned a call away: a wait, not an empty answer. */
export class Limited extends Error {}
/** gh never reached GitHub: no answer at all, not a "no". */
export class Unreachable extends Error {}
/** `gh <args>`; a rate-limit refusal throws Limited, and no answer (or a timeout) Unreachable, instead of reading as "nothing there". */
const gh = async (...args: string[]) => {
  const r = await sh("gh", ...args);
  if (r.code && rateLimited(r.err)) throw new Limited(r.err.trim());
  if (r.code !== 0 && (r.timedOut || unreachable(r.err))) throw new Unreachable(r.err.trim());
  return r;
};

/** The head SHA's workflow runs on Actions (empty when gh can't say). */
export async function runsOn(sha: string): Promise<Runs> {
  const r = await gh("run", "list", "--commit", sha, "--json", RUN_FIELDS, "-L", "50");
  if (r.code) return [];
  try { return check(Runs, JSON.parse(r.out)) ?? []; } catch { return []; }
}

/** main's head SHA and committer date (undefined when gh can't say). */
export async function mainHead(): Promise<MainHead | undefined> {
  const r = await gh("api", "repos/{owner}/{repo}/commits/main", "--jq", "{sha: .sha, date: .commit.committer.date}");
  if (r.code) return undefined;
  try { return check(MainHead, JSON.parse(r.out)) ?? undefined; } catch { return undefined; }
}

/** Whether Actions is down repo-wide, asked only once this PR's head looks like a miss (two gh calls). */
async function downNow(pr: Pr, runs: Runs): Promise<boolean> {
  if (!missedRun(pr, Date.now(), runs) || botHead(pr)) return false;
  const main = await mainHead();
  return !!main && repoDown(main, await runsOn(main.sha));
}

/** A codeSplitter branch's row, hooks and checks: GET …/branches/:b, …/branches/:b/hooks and …/checks?ref=. */
export async function deskRead(cs: Desk, branch: string) {
  const b = encodeURIComponent(branch);
  const [row, hooks, checks] = await Promise.all([cs.read(`/branches/${b}`, BranchRow), cs.read(`/branches/${b}/hooks`, BranchHooks), cs.read(`/checks?ref=${b}`, Checks)]);
  return { row, hooks, checks };
}

export async function view(n: number | string): Promise<Pr> {
  const r = await gh("pr", "view", String(n), "--json", FIELDS);
  if (r.code) throw new Error(r.err.trim() || `gh pr view ${n} failed`);
  const pr = check(Pr, JSON.parse(r.out));
  if (!pr) throw new Error(`gh pr view ${n}: unexpected shape`);
  return pr;
}

const LIST_MAX = 100;
/** The board's lines: the PRs asked for, in that order, or every open one. A number gh can't read says so on its own line. */
async function board(ns: number[]): Promise<string[]> {
  if (ns.length) return Promise.all(ns.map(async (n) => {
    const r = await gh("pr", "view", String(n), "--json", ROW_FIELDS);
    const pr = r.code ? null : check(Row, JSON.parse(r.out));
    return pr ? rowLine(pr) : `#${n} can't be read: ${r.err.trim() || "unexpected shape"}`;
  }));
  const r = await gh("pr", "list", "--state", "open", "--limit", String(LIST_MAX), "--json", ROW_FIELDS);
  const prs = r.code ? null : check(arr(Row, LIST_MAX), JSON.parse(r.out));
  if (!prs) throw new Error(r.err.trim() || "gh pr list: unexpected shape");
  return [...prs.map(rowLine), prs.length === LIST_MAX ? `the newest ${LIST_MAX}; older ones aren't listed` : `${prs.length} open`];
}

/** A job's annotations (empty when gh can't say). */
async function annotationsOf(job: string): Promise<Annotations> {
  const r = await gh("api", `repos/{owner}/{repo}/check-runs/${job}/annotations`);
  if (r.code) return [];
  try { return check(Annotations, JSON.parse(r.out)) ?? []; } catch { return []; }
}

/** The failed step's log tail for one failed check (empty when the check isn't an Actions job). */
export async function failedLog(url: string | undefined, keep = 40): Promise<string[]> {
  const ids = url && jobOf(url);
  if (!ids) return [];
  const r = await gh("run", "view", ids.run, "--job", ids.job, "--log-failed");
  return trimLog(r.out || r.err, keep);
}

if (import.meta.main) {
  const args = process.argv.slice(2), mi = args.indexOf("--minutes"), rest = args.filter((a, i) => !a.startsWith("--") && (mi < 0 || i !== mi + 1));
  if (args.includes("--help") || args.includes("-h")) {
    console.log(`bun run pr <number | branch> [--no-wait] [--minutes <m>]: a PR's checks in one call (it waits up to 20 min unless --no-wait).
bun run pr <n> <n> ...: one line each, now, no waiting. bun run pr: every open PR, one line each.

In Agent Office, after you push: run \`bun run pr <n> --no-wait\` once to see the checks start, then end your turn.
Don't loop on it: Ester tells you once when every check has finished, "green" or "red: <job> › <test>" (apps/agent-office/live/checks-done.ts).
Wait without --no-wait only outside the office, where nobody will tell you.`);
    process.exit(0);
  }
  const branch = rest.find((a) => !/^\d+$/.test(a)), n: number | string = Number(rest.find((a) => /^\d+$/.test(a))) || branch || 0;
  const many = rest.map((a) => Number(a.replace(/^#/, "")));
  if (!rest.length || (rest.length > 1 && many.every((m) => Number.isInteger(m) && m > 0))) {
    try { console.log((await board(many)).join("\n")); process.exit(0); } catch (e) {
      console.error(e instanceof Limited ? "GitHub's rate limit is spent, try again later" : e instanceof Unreachable ? "GitHub did not answer, try again later" : e instanceof Error ? e.message : String(e));
      process.exit(e instanceof Limited || e instanceof Unreachable ? 75 : 2);
    }
  }
  if (!n) { console.error("usage: bun run pr [<number | branch> | <n> <n> ...] [--no-wait] [--minutes <m>]"); process.exit(2); }
  const wait = !args.includes("--no-wait"), minutes = Number(args[mi + 1]) || 20, until = Date.now() + minutes * 60_000;
  const label = typeof n === "number" ? `#${n}` : n;
  /** GitHub didn't answer: a branch's state from the CODESPLITTER_REPO repo, waiting while its checks run; exits 1 on a red one. */
  const fromDesk = async (cs: Desk, b: string): Promise<never> => {
    let got = await deskRead(cs, b);
    const running = () => deskOutcomes(got.hooks, got.checks).some((o) => o.outcome === "pending" && !o.name.startsWith("hook "));
    for (let i = 0; wait && running() && Date.now() < until; i++) { await Bun.sleep(gapAfter(i)); got = await deskRead(cs, b); }
    console.log(deskSummary(cs.repo, got.row, got.hooks, got.checks).join("\n"));
    if (wait && running()) console.log(`  still running after ${minutes} min`);
    process.exit(deskOutcomes(got.hooks, got.checks).some((o) => o.outcome === "fail") ? 1 : 0);
  };
  let told = false;
  /** Runs `f`; while GitHub's budget is spent, says so once and waits for the reset, or exits 75 when that is past the wait. */
  const unlimited = async <T>(f: () => Promise<T>): Promise<T> => {
    for (;;) {
      try { return await f(); } catch (e) {
        if (e instanceof Unreachable) {
          const cs = desk();
          if (cs && branch) await fromDesk(cs, branch).catch((d: Error) => { console.log(`GitHub did not answer, and ${d.message}.`); process.exit(75); });
          console.log(`GitHub did not answer, so ${label}'s checks can't be read now. Meanwhile run your test files on Bob (bun run builder run apps/<app> bun test test/<file>), and try again later.${cs ? ` codeSplitter has no PR numbers: bun run pr <branch> reads that branch on ${cs.repo}.` : ""}`);
          process.exit(75);
        }
        if (!(e instanceof Limited)) throw e;
        const at = await limitedUntil(async (a) => (await sh("gh", ...a)).out);
        if (!told) console.log(`rate limited until ${hhmm(at)}`);
        told = true;
        if (!wait || at > until) process.exit(75);
        await Bun.sleep(at - Date.now());
      }
    }
  };
  let pr = await unlimited(() => view(n)).catch((e: Error) => { console.error(e.message); process.exit(2); });
  let runs: Runs = [], runsAt: number | undefined;
  const look = async () => {
    if (!needRuns(pr)) return [];
    if (!runsDue(pr, runsAt)) return runs;
    const r = await runsOn(pr.headRefOid);
    runsAt = Date.now();
    return r;
  };
  runs = await unlimited(look);
  for (let i = 0; wait && !settled(pr, Date.now(), runs) && Date.now() < until; i++) {
    await Bun.sleep(gapAfter(i));
    pr = await unlimited(() => view(n));
    runs = await unlimited(look);
  }
  const stopped = await unlimited(() => stoppedLanes(pr, annotationsOf));
  console.log(summarize(pr, Date.now(), runs, stopped, await unlimited(() => downNow(pr, runs))).join("\n"));
  // GitHub hasn't started the checks: the test swarm (apps/test-swarm) can run them on our own Macs instead.
  if (pr.state === "OPEN" && unattached(pr) && process.env.SWARM_URL) console.log("  GitHub is slow: `bun run builder queue` from the PR's branch sends its suites to the test swarm");
  for (const o of outcomes(pr).filter((o) => o.outcome === "fail" && !stopped.has(o.url ?? ""))) { const log = await unlimited(() => failedLog(o.url)); if (log.length) console.log(`--- ${o.name}\n${log.join("\n")}`); }
  const red = appsRed(pr);
  if (red) {
    const diff = await sh("gh", "pr", "diff", String(n), "--name-only");
    const tier = classify(diff.code ? [] : diff.out.split("\n").filter(Boolean));
    if (!diff.code && (await learn({ ...red, tier, passed: false }).catch(() => false))) console.log(`  trust dial: ${red.who}'s next tier ${tier} builder run is the whole suite (red apps run ${red.run})`);
  }
  if (wait && !settled(pr, Date.now(), runs)) console.log(`  still running after ${minutes} min`);
  process.exit(outcomes(pr).some((o) => o.outcome === "fail") || stuck(pr, Date.now(), runs).length ? 1 : 0);
}
