// The flake check-in (#7261): every 3 days, compare CI friction to the baseline in #7261 and post it there as a comment.
// Reads `bun scripts/ci-report.ts --days N --json`, `bun scripts/turn-times.ts N --json` (this Mac's transcripts) and
// the test files in this checkout, and gives each number per day beside the baseline's, with an arrow for which way
// it went. Nothing is posted unless --post, and --post skips a run less than 3 days after the last check-in comment.
//
//   bun scripts/flake-checkin.ts              the comment on stdout, last 3 days
//   bun scripts/flake-checkin.ts --days 7     a longer window
//   bun scripts/flake-checkin.ts --post       post it on #7261 when the last check-in is 3+ days old (--force: anyway)
//   bun scripts/flake-checkin.ts --install    a launchd job at 11:23 daily that runs --post from its own checkout on
//                                             origin/main (~/.rustybuns/flake-checkin); --uninstall takes it off
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { arr, check, num, obj, rec, str } from "../packages/util/src/guard.ts";
import { Summary } from "./ci-report.ts";
import { BROWSER, LIMITS, SLEEP, TEST_FILE } from "./flake-lint.ts";
import { day } from "../apps/agent-office/ester/ledger.ts";
import { help } from "./help.ts";
import { catchUp, install, jobCheckout, uninstall } from "./launchd.ts";

export const ISSUE = 7261;
export const MARK = "<!-- flake-checkin -->";
const LABEL = "com.rustybuns.flake-checkin";
const dir = path.join(homedir(), ".rustybuns", "flake-checkin");
const repo = path.resolve(import.meta.dir, "..");

/** What a check-in measures. Rates are per day; the two tree counts are totals. */
export type Numbers = {
  failed: number; untouched: number; reruns: number; rerunMin: number; blockers: number; fmDaw: number;
  waitMin: number; workMin: number; pollH: number; pollCalls: number; builderH: number; sleeps: number; browserLimits: number;
};

/** #7261's baseline: CI 2026-11-21 to 12-05 (14 days), transcripts 30 days, per day; the tree counts on 12-05. */
export const BASELINE: Numbers = {
  failed: 606 / 14, untouched: 96 / 14, reruns: 295 / 14, rerunMin: 854 / 14, blockers: 17 / 14, fmDaw: 253 / 14,
  waitMin: 105_800 / 14, workMin: 73_500 / 14, pollH: 126 / 30, pollCalls: 5215 / 30, builderH: 128 / 30, sleeps: 193, browserLimits: 115,
};

const ROWS: { key: keyof Numbers; label: string; total?: true }[] = [
  { key: "failed", label: "Failed CI jobs (stopped lanes left out)" },
  { key: "untouched", label: "...on PRs that didn't touch the suite" },
  { key: "reruns", label: "Rerun attempts (jobs)" },
  { key: "rerunMin", label: "Rerun job-min" },
  { key: "blockers", label: "One test red on 3+ PRs on one day" },
  { key: "fmDaw", label: "fm-daw failed jobs" },
  { key: "waitMin", label: "Job-min waiting for a runner" },
  { key: "workMin", label: "Job-min working" },
  { key: "pollH", label: "Opus hours polling PR checks" },
  { key: "pollCalls", label: "Opus PR-check polling calls" },
  { key: "builderH", label: "Opus hours on builder waits" },
  { key: "sleeps", label: "Test files with plain sleeps", total: true },
  { key: "browserLimits", label: "Browser test files with their own time limit", total: true },
];

const fmt = (x: number) => (x >= 100 ? Math.round(x).toLocaleString("en-US") : x.toFixed(1));

/** Which way a number went against the baseline: within 10% is flat. Lower is better, except working minutes, which only
 *  say how busy CI was. */
export function arrow(now: number, base: number, key: keyof Numbers): string {
  if (!base || Math.abs(now - base) / base < 0.1) return "flat";
  const change = `${now > base ? "+" : "−"}${Math.round((100 * Math.abs(now - base)) / base)}%`;
  return key === "workMin" ? change : `${now < base ? "better" : "worse"} ${change}`;
}

/** The comment: a table of now beside the baseline, per day, and how it was made. */
export function comment(n: Numbers, days: number, today: string): string {
  const lines = [
    MARK, `## Check-in ${today}: last ${days} days`, "",
    "| Metric | now | baseline | |", "|---|---:|---:|---|",
    ...ROWS.map(({ key, label, total }) => `| ${label}${total ? "" : " / day"} | ${fmt(n[key])} | ${fmt(BASELINE[key])} | ${arrow(n[key], BASELINE[key], key)} |`),
    "", `Made by \`bun scripts/flake-checkin.ts --days ${days}\` (ci-report.ts --json, turn-times.ts --json, the test files on main).`,
  ];
  return lines.join("\n");
}

const ToolRow = obj({ kind: str(200), calls: num(0, 1e9), hours: num(0, 1e9) });
const Turns = obj({ tools: rec(arr(ToolRow, 500)) });

/** Opus hours and calls polling PR checks, and hours on the builder, per day, from turn-times' --json. */
export function opusWaits(report: unknown, days: number): Pick<Numbers, "pollH" | "pollCalls" | "builderH"> {
  const t = check(Turns, report);
  const rows = Object.entries(t?.tools ?? {}).filter(([m]) => m.startsWith("opus")).flatMap(([, rs]) => rs);
  const of = (kind: string) => rows.filter((r) => r.kind === kind);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  return {
    pollH: sum(of("bash: PR checks wait").map((r) => r.hours)) / days,
    pollCalls: sum(of("bash: PR checks wait").map((r) => r.calls)) / days,
    builderH: sum(of("bash: builder (Bob)").map((r) => r.hours)) / days,
  };
}

/** Test files with a plain sleep, and browser test files that set their own time limit. */
export function treeCounts(files: { path: string; text: string }[]): Pick<Numbers, "sleeps" | "browserLimits"> {
  const tests = files.filter((f) => TEST_FILE.test(f.path));
  const has = (f: { text: string }, res: RegExp[]) => f.text.split("\n").some((l) => res.some((re) => re.test(l)));
  return {
    sleeps: tests.filter((f) => has(f, SLEEP)).length,
    browserLimits: tests.filter((f) => BROWSER.test(f.text) && has(f, LIMITS)).length,
  };
}

/** When the last check-in comment went up, or 0. */
const Comments = obj({ comments: arr(obj({ body: str(200_000, { min: 0 }), createdAt: str(40) }), 10_000) });
export function lastCheckin(reply: unknown): number {
  const c = check(Comments, reply);
  return Math.max(0, ...(c?.comments ?? []).filter((x) => x.body.includes(MARK)).map((x) => Date.parse(x.createdAt) || 0));
}

const run = (cmd: string[]) => {
  const r = Bun.spawnSync(cmd, { cwd: repo, stdout: "pipe", stderr: "inherit" });
  if (r.exitCode !== 0) throw new Error(`${cmd.join(" ")} exited ${r.exitCode}`);
  return r.stdout.toString();
};

async function measure(days: number): Promise<Numbers> {
  const ci = check(Summary, JSON.parse(run([process.execPath, "scripts/ci-report.ts", "--days", String(days), "--json"]).trim().split("\n").at(-1) ?? "null"));
  if (!ci) throw new Error("ci-report.ts --json gave no summary");
  const per = (x: number) => x / days;
  const files = run(["git", "ls-files"]).split("\n").filter((p) => TEST_FILE.test(p)).map((p) => ({ path: p, text: readFileSync(path.join(repo, p), "utf8") }));
  return {
    failed: per(ci.failed), untouched: per(ci.untouched), reruns: per(ci.reruns), rerunMin: per(ci.rerunMin), blockers: per(ci.blockers),
    fmDaw: per(ci.fmDaw), waitMin: per(ci.waitMin), workMin: per(ci.workMin),
    ...opusWaits(JSON.parse(run([process.execPath, "scripts/turn-times.ts", String(days), "--json"])), days),
    ...treeCounts(files),
  };
}

if (import.meta.main) {
  help(import.meta.path);
  const args = process.argv.slice(2);
  if (args.includes("--install")) {
    const from = jobCheckout(repo, path.join(dir, "rustybuns"));
    const job = { label: LABEL, script: path.join(from, "scripts", "flake-checkin.ts"), args: ["--post"], cwd: from, log: path.join(dir, "flake-checkin.log"), when: [{ Hour: 11, Minute: 23 }] };
    console.log(install(job) ? `installed: ${LABEL} runs daily at 11:23 from ${from} and posts on #${ISSUE} every 3 days, log ${job.log}` : "launchctl bootstrap failed");
    process.exit();
  }
  if (args.includes("--uninstall")) { uninstall(LABEL); console.log("uninstalled"); process.exit(); }
  const days = Number(args[args.indexOf("--days") + 1]) || 3, post = args.includes("--post");
  if (post && !args.includes("--force")) {
    const last = lastCheckin(JSON.parse(run(["gh", "issue", "view", String(ISSUE), "--json", "comments"])));
    // A little under 3 days, so a daily run at the same hour isn't pushed to day 4 by a slow one.
    if (Date.now() - last < 3 * 86_400_000 - 2 * 3_600_000) { console.log(`last check-in ${new Date(last).toISOString()}: not due`); process.exit(); }
  }
  // The job's checkout stays where it was installed; catch it up so the tree counts read main.
  if (post && !process.env.FLAKE_CHECKIN_CAUGHT_UP && catchUp(repo) === "moved") {
    const again = Bun.spawnSync([process.execPath, import.meta.path, ...args], { cwd: repo, stdio: ["inherit", "inherit", "inherit"], env: { ...process.env, FLAKE_CHECKIN_CAUGHT_UP: "1" } });
    process.exit(again.exitCode ?? 1);
  }
  const body = comment(await measure(days), days, day(Date.now()));
  if (!post) { console.log(body); process.exit(); }
  const r = Bun.spawnSync(["gh", "issue", "comment", String(ISSUE), "--body-file", "-"], { cwd: repo, stdin: new TextEncoder().encode(body), stdout: "inherit", stderr: "inherit" });
  process.exit(r.exitCode ?? 1);
}
