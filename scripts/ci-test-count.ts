// Runs a test command as-is and reports how many single tests passed, failed and were skipped, so the
// Agent Office PR board's health bar can count tests, not just CI checks (apps/agent-office/checks/).
//
//   bun scripts/ci-test-count.ts [--budget <minutes>] "bun test test"
//
// It reads bun test's closing summary (" 12 pass", " 1 fail", " 2 skip", summed if the command runs bun test more
// than once), prints it as a `::notice title=tests::12 pass, 1 fail, 2 skip` annotation on the job's check run
// (the office reads those back with `gh api .../check-runs/<id>/annotations`), adds a line to the job summary,
// and exits with the command's own code. A `bun test` that exits 0 without its closing "Ran N tests" line was cut
// short, and fails (#5949). `bun run builder` holds its runs to the same check (`cutShort`, #6591).
//
// A run that outlives its budget (10 minutes unless --budget says otherwise) hung: bun's per-test timeout misses a
// deadlock in shared setup or an event loop that never drains. Then it kills the whole process tree, names the
// files in a `::error title=hung::` annotation, and exits 124, well before the job's own timeout. The suspects
// come from bun's file headers ("test/foo.test.ts:"): one file at a time, the last header is the hung file;
// with --parallel, it's the last file to report plus the test files that never reported at all.
//
// A command that has exited is finished, whatever it left running. `bun test --bail` skips afterAll, so a dev server
// or `wrangler dev` it started lives on holding the output pipe, and the step used to wait out its whole budget on a
// run that went red in its first minute. Now the pipes get 5 s to close, then the leftovers are killed, a
// `::warning title=left running::` says so, and the command's own exit code stands.
//
// A test that passes near its time limit times out on the next slower runner (room-setup.test.ts merged at 239 s of
// 240 and then timed out on every fm-daw PR, #5893). So each test's time ("(pass) a > b [1205.70ms]") is held up to
// its limit, read from its file: a timeout argument on the test, else the file's setDefaultTimeout, else that of a
// kit it imports (`kitLimit`), else the command's --timeout, else bun's 5 s. Over half the limit is a `::warning title=slow test::`. Over 80% in a test
// file the PR adds or changes (CHANGED_TESTS, repo-relative and space-separated, from ci-apps.ts's plan) is a
// `::error` that fails the step: make the test faster or split it, since a higher timeout only moves the cliff.
// A file the PR didn't touch only warns, so one slow test on main can't block every unrelated PR.
// A limit that is there but can't be read (an imported const) is a `::warning title=limit not read::`, never a guess (#8340).
//
// Fail fast (#5920): a red run names its first failing file in a `::error title=first failure::` annotation. With LANE
// set (a split app's job name, "test fm-daw 2/6") and a GH_TOKEN that can read the run's jobs, it checks every 15 s
// whether another lane of the same app failed, and if so kills its tests and exits 1 with `::notice title=stopped::`.
// A lane killed for time is not counted (#7037): its hung error names the lane and its planned minutes (LANE_MINUTES).
// A notice, not an error: the lane is no failure of its own, and only the real one should show red text. GitHub has no way
// to cancel one job of a run, so its check still reads failed; it must not pass, or "re-run failed jobs" would skip it.
// A lane that had printed a "(fail)" of its own before the stop is a real failure and says so as usual.
// apps.yml's `apps` job reads both titles back to say which lane and file went red first, `bun run pr` leaves stopped
// lanes off its FAIL lines, and scripts/ci-report.ts leaves them out of its failure counts.
import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { MARK } from "./ci-group.ts";
import { arr, check, obj, opt, or, str, type Of } from "../packages/util/src/guard.ts";
import { failing, held, heldLine, openBlockers, unbailed } from "./quarantine.ts";

export type TestCount = { pass: number; fail: number; skip: number };

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

/** bun test's summary lines, ANSI colours and all; undefined when there are none. */
export function countOf(out: string): TestCount | undefined {
  const t: TestCount = { pass: 0, fail: 0, skip: 0 };
  let seen = false;
  for (const m of strip(out).matchAll(/^\s*(\d+) (pass|fail|skip|todo)\s*$/gm)) {
    t[m[2] === "todo" ? "skip" : (m[2] as keyof TestCount)] += Number(m[1]);
    seen = true;
  }
  return seen ? t : undefined;
}

/** What of a `bun test` run never reached its closing "Ran N tests across M files." line: a test, or a handler a test
 * file's import left behind, can `process.exit(0)` mid-run, and the files after it never run (#5949). A group job
 * (ci-group.ts) is held to one line per app. */
export function unfinished(out: string): string[] {
  const parts = strip(out).split(MARK);
  const runs = parts.length > 1 ? parts.slice(1).map((p) => ({ name: p.split("\n")[0]!.trim(), text: p })) : [{ name: "bun test", text: parts[0]! }];
  return runs.filter((r) => !/^Ran \d+ tests? across \d+ files?\./m.test(r.text)).map((r) => r.name);
}

/** Whether a command runs `bun test`, quoted words and all ("'bun' 'test'", as `builder run` sends one). */
export const runsBunTest = (cmd: string) => /\bbun test\b/.test(cmd.replace(/["']/g, ""));

/** Why a command that exited 0 is no pass: it ran `bun test` and bun never got to the end. */
export function cutShort(cmd: string, out: string): string | undefined {
  const cut = runsBunTest(cmd) ? unfinished(out) : [];
  if (!cut.length) return;
  const last = reported(out).last;
  return `${cut.join(", ")} exited 0 without bun test's closing line, so tests never ran${last ? `. Last file started: ${last}` : ""}`;
}

/** A child's stream, written on to ours as it comes and handed to `add` as text. */
export async function pump(from: ReadableStream<Uint8Array>, to: NodeJS.WriteStream, add: (text: string) => void) {
  const dec = new TextDecoder();
  const reader = from.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) { add(dec.decode(r.value, { stream: true })); to.write(r.value); }
}

export const notice = (t: TestCount) => `::notice title=tests::${t.pass} pass, ${t.fail} fail, ${t.skip} skip`;

const TEST_FILE = /[._](test|spec)\.[cm]?[jt]sx?$/;

/** The test file a line of bun's output starts: "test/a.test.ts:", or on GitHub Actions "::group::test/a.test.ts:". */
function header(line: string): string | undefined {
  const m = line.match(/^(?:::group::)?(\S.*):\s*$/);
  return m && TEST_FILE.test(m[1]!) ? normalize(m[1]!) : undefined;
}

/** The test files bun printed a header for, in order, and the last one. */
export function reported(out: string): { seen: Set<string>; last?: string } {
  const seen = new Set<string>();
  let last: string | undefined;
  for (const line of strip(out).split("\n")) {
    const h = header(line);
    if (h) seen.add(last = h);
  }
  return { seen, last };
}

/** The test files a `bun test ...` command would run, relative to `cwd`: under each path it names, or matching
 * each filter that isn't a path, or everything under `cwd`. Skips node_modules and dot directories, like bun. */
export function testFiles(cmd: string, cwd = process.cwd()): string[] {
  const words = cmd.split(/\s+/);
  const at = words.indexOf("test");
  const args = at < 0 ? [] : words.slice(at + 1).flatMap((w) => (w && !w.startsWith("-") ? [w.replace(/^["']|["']$/g, "")] : []));
  const under = (dir: string) => [...new Bun.Glob("**/*").scanSync({ cwd: `${cwd}/${dir}` })]
    .flatMap((f) => (TEST_FILE.test(f) && !/(^|\/)(node_modules|\.[^/]*)\//.test(f) ? [normalize(relative(cwd, `${cwd}/${dir}/${f}`))] : []));
  const isPath = (a: string) => { try { return !!statSync(`${cwd}/${a}`); } catch { return false; } };
  const roots = args.filter(isPath), filters = args.filter((a) => !isPath(a));
  const files = new Set(roots.flatMap((r) => statSync(`${cwd}/${r}`).isDirectory() ? under(r) : [normalize(r)]));
  if (filters.length || !roots.length) for (const f of under(".")) if (!filters.length || filters.some((x) => f.includes(x))) files.add(f);
  return [...files].sort();
}

/** The `::error title=hung::` line for a run that ran out of budget. bun prints a file's header as it starts it,
 * one file at a time, so without --parallel the last header is the hung file and the silent ones never started.
 * A split app's lane names itself and the minutes ci-apps.ts planned for it (#7037), so a lane planned too long shows.
 * With --parallel a file prints once it's done, so the last to report had finished: the hung one is among those
 * that never reported, and only they are named (#7145: naming the last one sent the hunt to the wrong file). */
export function hung(out: string, files: string[], minutes: number, parallel: boolean, lane = "", planned = ""): string {
  const { seen, last } = reported(out);
  const silent = parallel || !last ? files.filter((f) => !seen.has(f)) : [];
  const list = (fs: string[]) => fs.slice(0, 8).join(", ") + (fs.length > 8 ? ` (+${fs.length - 8} more)` : "");
  const parts = [!parallel && last && `last to report: ${last}`, silent.length && `never reported: ${list(silent)}`].filter(Boolean);
  const which = lane ? `${lane} (planned ${planned || "?"} min) ` : "";
  return `::error title=hung::${which}Still running after ${minutes} min, killed. ${parts.join("; ") || "no test file reported"}`;
}

export type Timing = { file: string; test: string; ms: number };

/** Each test bun timed, under the file header it printed: "(pass) grp > name [1205.70ms]". A `ci-group: <dir>` line
 * starts another app, whose headers are relative to that dir. A file ends at `::endgroup::` and at bun's closing
 * "1 tests failed:" list, which repeats the failures with no header. `onFile` hears each header, timed tests or not. */
export function timings(out: string, onFile = (_file: string, _dir: string) => {}): Timing[] {
  const got: Timing[] = [];
  let dir = "", file = "";
  for (const line of strip(out).split("\n")) {
    const at = line.indexOf(MARK);
    if (at >= 0) { dir = line.slice(at + MARK.length).trim(); file = ""; continue; }
    const h = header(line);
    if (h) { onFile(file = normalize(join(dir, h)), dir); continue; }
    if (/^::endgroup::|^\d+ tests? (failed|skipped|todo):?\s*$/.test(line)) { file = ""; continue; }
    const t = line.match(/^\((?:pass|fail)\) (.+) \[([\d.]+)ms\]\s*$/);
    if (t && file) got.push({ file, test: t[1]!, ms: Number(t[2]) });
  }
  return got;
}

const num = (s: string) => Number(s.replace(/_/g, ""));

/** The index just past the string, template, comment or regex that starts at `i`, or `i` when none does. */
function pastLiteral(src: string, i: number): number {
  const c = src[i]!;
  const to = (end: string) => { const at = src.indexOf(end, i + 2); return at < 0 ? src.length : at + end.length; };
  if (c === "/" && src[i + 1] === "/") return to("\n");
  if (c === "/" && src[i + 1] === "*") return to("*/");
  if (c === "/") {
    if (!/(^|[(,=:[!&|?{};+]|=>|\breturn)\s*$/.test(src.slice(Math.max(0, i - 40), i))) return i; // a division, or JSX's </p>
    return i + (src.slice(i).match(/^\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\//)?.[0].length ?? 0);
  }
  if (c !== '"' && c !== "'" && c !== "`") return i;
  for (i++; i < src.length && src[i] !== c; i++) {
    if (src[i] === "\\") i++;
    else if (c === "`" && src.startsWith("${", i)) i = argsOf(src, i + 1).end - 1;
    else if (c !== "`" && src[i] === "\n") break; // an apostrophe in JSX text
  }
  return i + 1;
}

/** The arguments of the call whose bracket opens at `open`, and the index just past the bracket that closes it. */
function argsOf(src: string, open: number): { args: string[]; end: number } {
  const args: string[] = [];
  let depth = 0, from = open + 1, i = open;
  const push = () => { const a = src.slice(from, i).trim(); if (a) args.push(a); from = i + 1; };
  while (i < src.length) {
    const past = pastLiteral(src, i);
    if (past > i) { i = past; continue; }
    const c = src[i]!;
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c) && --depth === 0) { push(); return { args, end: i + 1 }; }
    else if (c === "," && depth === 1) push();
    i++;
  }
  return { args, end: src.length };
}

/** A limit's value: numbers and this file's own consts, added and multiplied. Anything else (an import, a call) is
 * undefined: not known, and never guessed at. */
function valueOf(src: string, expr: string, deep = 0): number | undefined {
  const all = (parts: string[], f: (p: string) => number | undefined, join: (a: number, b: number) => number) =>
    parts.map(f).reduce((a, b) => (a === undefined || b === undefined ? undefined : join(a, b)));
  const one = (word: string) => {
    if (/^\d[\d_]*$/.test(word)) return num(word);
    if (!/^[A-Za-z_]\w*$/.test(word) || deep > 5) return;
    const set = [...src.matchAll(new RegExp(`\\bconst\\b[^;\\n]*?\\b${word}\\s*=(?!=)([^,;\\n]+)`, "g"))];
    return set.length === 1 ? valueOf(src, set[0]![1]!, deep + 1) : undefined;
  };
  return all(expr.replace(/\/\/.*$/gm, "").split("+"), (sum) => all(sum.split("*"), (w) => one(w.trim()), (a, b) => a * b), (a, b) => a + b);
}

/** `undefined`: the file names a limit there that can't be read. `fixed` is how many letters of the name are written out. */
export type Limits = { file: number | undefined; tests: { name: RegExp; fixed: number; ms: number | undefined }[] };

/** A test file's time limits: its setDefaultTimeout (else `fallback`), and each test that names its own, as
 * `test("name", fn, 30_000)` or `test("name", { timeout: 30_000 }, fn)`. What gets filled in matches anything: a
 * template name's `${...}`, and in a `test.each` name `%s` and its kind, `$key` and `$#`. */
export function limits(src: string, fallback: number | undefined): Limits {
  const d = src.match(/\bsetDefaultTimeout\(/);
  const file = d ? valueOf(src, argsOf(src, d.index! + d[0].length - 1).args[0] ?? "") : fallback;
  const tests: Limits["tests"] = [];
  for (const m of src.matchAll(/(?<![\w.$])(?:test|it)(?=[.(])/g)) {
    // Past each modifier and its brackets, .skipIf(!chromePath()), to the call that has the name.
    let open = m.index + m[0].length, each = false;
    for (let mod; (mod = src.slice(open, open + 40).match(/^\s*\.\w+/)); ) {
      open += mod[0].length;
      each ||= mod[0].endsWith(".each");
      open += src.slice(open).match(/^<[^]*?>(?=\()/)?.[0].length ?? 0; // test.each<[string, number]>(
      if (src[open] === "(" && !/^\(\s*["'`]/.test(src.slice(open, open + 200))) open = argsOf(src, open).end;
    }
    if (src[open] !== "(") continue;
    const { args } = argsOf(src, open);
    const title = args[0]?.match(/^(["'`])([^]*)\1$/);
    if (!title) continue;
    const options = args.slice(1).find((a) => a.startsWith("{"));
    const timeout = options && argsOf(options, 0).args.find((a) => /^timeout\b/.test(a));
    const own = options ? timeout?.replace(/^timeout\s*:\s*/, "") : args[2];
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const filled = [title[1] === "`" && /\$\{[^}]*\}/, each && /%[a-zA-Z#%]|\$(?:#|[A-Za-z_][\w.]*)/].flatMap((r) => (r ? [r.source] : []));
    const parts = filled.length ? title[2]!.split(new RegExp(filled.join("|"))) : [title[2]!];
    // A test with no limit of its own is listed too, so another's "%s" can't lend it one.
    tests.push({ name: new RegExp(`(^| > )${parts.map(esc).join(".*")}$`), fixed: parts.join("").length, ms: own === undefined ? file : valueOf(src, own) });
  }
  return { file, tests };
}

const sources = new Map<string, { src: string; imports: string[] }>();
/** A file's text, and the files it imports by a relative path. */
function source(path: string) {
  let got = sources.get(path);
  if (!got) {
    const src = readFileSync(path, "utf8");
    const imports = [...src.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[\w*{}\s,$]+\bfrom\s+)?["'](\.[^"']+)["']/gm)].flatMap((m) => {
      try { return [Bun.resolveSync(m[1]!, dirname(path))].filter((f) => /\.[cm]?[jt]sx?$/.test(f)); } catch { return []; }
    });
    sources.set(path, got = { src, imports });
  }
  return got;
}

/** The file-wide limit a test file gets from what it imports: a kit's top-level setDefaultTimeout, the last to run, else
 * `fallback`. `undefined` when it can't be read, or is set inside a function the test file may or may not call.
 * A module runs once per process, so in a plain `bun test` a kit sets the limit of the first file that imports it and no
 * other (tried on bun 1.4.3, #8346): `loaded` holds what earlier files ran, and this adds to it. */
export function kitLimit(path: string, fallback: number, loaded = new Set<string>()): number | undefined {
  const order = new Set<string>(), seen = new Set([path]);
  const visit = (p: string) => { for (const f of source(p).imports) if (!seen.has(f)) { seen.add(f); visit(f); order.add(f); } };
  visit(path);
  let limit: number | undefined = fallback, hidden = false;
  for (const f of order) {
    const { src } = source(f);
    if (!/\bimport\s*\{[^}]*\bsetDefaultTimeout\b[^}]*\}\s*from\s*["']bun:test["']/.test(src)) continue;
    const top = src.match(/^setDefaultTimeout\(/m);
    if (!top) hidden ||= /\bsetDefaultTimeout\(/.test(src);
    else if (!loaded.has(f)) limit = valueOf(src, argsOf(src, top.index! + top[0].length - 1).args[0] ?? "");
  }
  for (const f of order) loaded.add(f);
  return hidden ? undefined : limit;
}

/** The test file of the first `(fail)` line, as a path under `cwd` (a group's `ci-group: <dir>` line counts), else the
 * last file bun started: a file that throws before its first test has no `(fail)` line, and with --bail nothing runs after it. */
export function firstFailure(out: string): string | undefined {
  let dir = "", file = "", last: string | undefined;
  for (const line of strip(out).split("\n")) {
    const at = line.indexOf(MARK);
    if (at >= 0) { dir = line.slice(at + MARK.length).trim(); file = ""; continue; }
    const h = header(line);
    if (h) { last = file = normalize(join(dir, h)); continue; }
    if (/^\d+ tests? (failed|skipped|todo):?\s*$/.test(line)) file = "";
    if (file && line.startsWith("(fail) ")) return file;
  }
  return last;
}

// A lane of a split app ("test fm-daw 2/6") stops once another lane of that app has failed (#5920): the check is red
// already, and the runner is freed. GitHub can't cancel one job of a matrix, so each lane asks the run's jobs list.
// A lane this script killed for time is no reason to stop the others (#7037): their tests are as good as ever, and
// stopping them turned one slow runner into a whole red app. Its test step (named for this script) failed after the budget.
const Step = obj({ name: opt(str(500)), conclusion: opt(str(40)), started_at: opt(str(60)), completed_at: opt(str(60)) });
const Jobs = obj({ jobs: arr(obj({ name: str(300), conclusion: opt(str(40)), completed_at: opt(str(60)), steps: or(arr(Step, 200), []) }), 100) });
export type Jobs = Of<typeof Jobs>["jobs"];
type Step = Jobs[number]["steps"][number];
const outOfTime = (s: Step, budgetMs: number) => !!s.name?.includes("ci-test-count.ts") && !!s.started_at && !!s.completed_at
  && Date.parse(s.completed_at) - Date.parse(s.started_at) >= budgetMs;

/** When a job went red: its first failed step's end, else the job's own end; never, if it hasn't, or if all it failed
 *  is its tests running out of `budgetMs` (#7037). */
const redAt = (j: Jobs[number], budgetMs: number) => {
  const failed = j.steps.filter((s) => s.conclusion === "failure");
  const real = failed.filter((s) => !outOfTime(s, budgetMs));
  const at = [...real, ...(j.conclusion === "failure" && !failed.length ? [j] : [])].map((s) => Date.parse(s.completed_at ?? ""));
  return at.length ? Math.min(...at.map((t) => (Number.isFinite(t) ? t : Infinity))) : undefined;
};

/** The other lane of `lane`'s app ("test fm-daw 2/6" -> "test fm-daw k/6") that went red first. Stopped lanes fail too,
 * after the one that tripped them, so the earliest failure is the real one and every stopped lane names it (#7327). */
export function failedSibling(jobs: Jobs, lane: string, budgetMs = 10 * 60_000): string | undefined {
  const app = lane.match(/^(.*) \d+\/(\d+)$/);
  if (!app) return;
  const sibling = new RegExp(`^${app[1]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\d+/${app[2]}$`);
  let first: { name: string; at: number } | undefined;
  for (const j of jobs) {
    const at = j.name !== lane && sibling.test(j.name) ? redAt(j, budgetMs) : undefined;
    if (at !== undefined && (!first || at < first.at)) first = { name: j.name, at };
  }
  return first?.name;
}

/** What a stopped lane says, and how to know one by its job log, where the annotation's title is gone. */
export const stoppedSaid = (sibling: string, lane: string) => `stopped, not failed: ${sibling} failed first, so ${lane} stopped`;
export const stoppedLog = (log: string) => /##\[(?:notice|error)\].*\bfailed first, so .+ stopped/.test(log);

/** Polls the run's jobs every `everyMs` until `onFailed` gets a failed sibling of `lane`. Quiet and gone on any error,
 * or when the token's API allowance runs low: a lane never fails for want of the watch. Returns the stop function. */
function watchSiblings(lane: string, budgetMs: number, onFailed: (sibling: string) => void, everyMs = Number(process.env.LANE_POLL_MS) || 15_000): () => void {
  const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt = "1", GH_TOKEN: token } = process.env;
  if (!repo || !run || !token || !/ \d+\/\d+$/.test(lane)) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = async () => {
    try {
      const r = await fetch(`${process.env.GITHUB_API_URL ?? "https://api.github.com"}/repos/${repo}/actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`,
        { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" } });
      const jobs = r.ok ? check(Jobs, await r.json()) : null;
      if (!jobs) return console.log(`lane watch off: jobs list answered ${r.status}`);
      const hit = failedSibling(jobs.jobs, lane, budgetMs);
      if (hit) return onFailed(hit);
      if (Number(r.headers.get("x-ratelimit-remaining") ?? 1000) < 200) return console.log("lane watch off: API allowance low");
    } catch (e) { return console.log(`lane watch off: ${e instanceof Error ? e.message : e}`); }
    timer = setTimeout(tick, everyMs);
  };
  timer = setTimeout(tick, everyMs);
  return () => clearTimeout(timer);
}

/** A test's limit: its own, else its file's; undefined when that one can't be read. Of the names that match, the one with
 * the most written out is the test's: "%s" matches them all. */
export const limitOf = (l: Limits, test: string) =>
  l.tests.filter((t) => t.name.test(test)).reduce((a, b) => (b.fixed > a.fixed ? b : a), { fixed: -1, ms: l.file }).ms;

/** The command's own --timeout, else bun's default. */
export const cliTimeout = (cmd: string) => num(cmd.match(/--timeout[= ]([\d_]+)/)?.[1] ?? "5000");

/** A test's time against its limit: over 80% in a file the PR changed fails, over 50% warns, else nothing. */
export function judge(t: Timing, limit: number, changed: boolean): { fail: boolean; line: string } | undefined {
  const share = t.ms / limit;
  if (share <= 0.5) return;
  const fail = changed && share > 0.8;
  const s = (ms: number) => `${ms >= 10_000 ? Math.round(ms / 1000) : (ms / 1000).toFixed(1)} s`;
  const said = `${t.test} took ${s(t.ms)} of its ${s(limit)} limit (${Math.round(share * 100)}%).`;
  const then = fail ? " Make it faster or split it: raising the timeout isn't a fix, the next slower runner times it out."
    : share > 0.8 ? " A PR that changes this file fails on it." : " Over 80% fails a PR that changes this file.";
  return { fail, line: `::${fail ? "error" : "warning"} file=${t.file},title=slow test::${said}${then}` };
}

/** Every test over half its limit, and once per file a warning when a limit in it can't be read (those tests aren't
 * judged). Paths are made repo-relative (`cwd` is where the command ran). */
export function slow(out: string, cmd: string, changed: Set<string>, cwd = process.cwd(), root = join(import.meta.dir, "..")) {
  const byFile = new Map<string, Limits>();
  const unread = new Set<string>();
  const fallback = cliTimeout(cmd);
  const loaded = new Map<string, Set<string>>(); // per app of a group job: each is a process of its own
  const read = (named: string, dir: string) => {
    const path = join(cwd, named), file = relative(root, path);
    if (byFile.has(file)) return;
    // --parallel and --isolate give each file fresh modules. A group job quotes each app's command after its folder.
    const own = (dir && cmd.split(`${dir} `)[1]?.match(/^(["'])(.*?)\1/)?.[2]) || cmd;
    if (!loaded.has(dir)) loaded.set(dir, new Set());
    byFile.set(file, existsSync(path) ? limits(readFileSync(path, "utf8"), kitLimit(path, fallback, /\s--(parallel|isolate)\b/.test(own) ? undefined : loaded.get(dir))) : { file: fallback, tests: [] });
  };
  return timings(out, read).flatMap((t) => {
    const file = relative(root, join(cwd, t.file));
    const limit = limitOf(byFile.get(file)!, t.test);
    if (limit === undefined) {
      if (unread.has(file)) return [];
      unread.add(file);
      return [{ fail: false, line: `::warning file=${file},title=limit not read::${file}: the time limit of "${t.test}" could not be read, so it and any other test under a limit like it are not judged. Write the limit as a number, or a sum of numbers and this file's own consts, in this file.` }];
    }
    const v = judge({ ...t, file }, limit, changed.has(file));
    return v ? [v] : [];
  });
}

if (import.meta.main) {
  let argv = process.argv.slice(2), minutes = 10;
  if (argv[0] === "--budget") { minutes = Number(argv[1]); argv = argv.slice(2); }
  const cmd = argv.join(" ");
  if (!cmd || !(minutes > 0)) throw new Error("usage: bun scripts/ci-test-count.ts [--budget <minutes>] <test command>");
  // Its own process group, so a hang kills bun's workers too, not just the shell.
  const child = Bun.spawn(["sh", "-c", cmd], { stdin: "inherit", stdout: "pipe", stderr: "pipe", detached: true });
  let out = "", timedOut = false, stoppedBy = "";
  const kill = () => { try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); } };
  // LANE is the job's name, set by apps.yml on a split app's lanes, and LANE_MINUTES the time ci-apps.ts planned for it.
  const lane = process.env.LANE ?? "";
  const budget = setTimeout(() => {
    timedOut = true;
    console.log(hung(out, testFiles(cmd), minutes, /\s--parallel\b/.test(cmd), lane, process.env.LANE_MINUTES ?? ""));
    kill();
  }, minutes * 60_000);
  const unwatch = watchSiblings(lane, minutes * 60_000, (sibling) => { stoppedBy = sibling; kill(); });
  const add = (text: string) => { out += text; };
  const pumped = Promise.all([pump(child.stdout, process.stdout, add), pump(child.stderr, process.stderr, add)]);
  let code = await child.exited;
  const closed = (ms: number) => Promise.race([pumped.then(() => true), Bun.sleep(ms).then(() => false)]);
  if (!(await closed(5000))) {
    console.log(`::warning title=left running::The command exited ${code}, but something it started still held its output after 5 s. Killed it.`);
    kill();
    // A child in a group of its own outlives that kill: stop listening, and the runner ends it with the job.
    await closed(1000);
  }
  clearTimeout(budget);
  unwatch();
  // Its own test had already failed when the stop landed: that is a real failure, not a stopped lane.
  if (/^\(fail\) /m.test(strip(out))) stoppedBy = "";
  const say = (line: string) => process.env.GITHUB_STEP_SUMMARY && appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
  // Quarantine (#7388, scripts/quarantine.ts): a red lane whose every failure has an open ci-blocker issue, in test files
  // the PR didn't edit, runs once more without --bail (the first run stopped at that failure), and passes only when the
  // full run is quarantined-only too. QUARANTINE=true only on apps.yml's PR test jobs, never on main's hourly.
  if (code && !timedOut && !stoppedBy && process.env.QUARANTINE === "true") {
    const root = join(import.meta.dir, ".."), changed = new Set((process.env.CHANGED_TESTS ?? "").split(/\s+/).filter(Boolean));
    const fails = failing(out, process.cwd(), root);
    const blockers = fails.length ? await openBlockers() : [];
    const first = held(fails, blockers, changed, lane);
    if (first) {
      const again = unbailed(cmd);
      console.log(`::notice title=quarantine::only quarantined tests failed; running the lane once more without --bail to check the rest: ${again}`);
      const re = Bun.spawn(["sh", "-c", again], { stdin: "inherit", stdout: "pipe", stderr: "pipe", detached: true });
      let out2 = "", late = false;
      const stop = setTimeout(() => { late = true; try { process.kill(-re.pid, "SIGKILL"); } catch { re.kill("SIGKILL"); } }, minutes * 60_000);
      const add2 = (text: string) => { out2 += text; };
      const pumped2 = Promise.all([pump(re.stdout, process.stdout, add2), pump(re.stderr, process.stderr, add2)]);
      const code2 = await re.exited;
      await Promise.race([pumped2, Bun.sleep(5000)]);
      clearTimeout(stop);
      const second = late ? null : code2 ? held(failing(out2, process.cwd(), root), blockers, changed, lane) : [];
      if (second) {
        const seen = new Set<string>();
        for (const h of [...first, ...second]) if (!seen.has(h.f.key)) { seen.add(h.f.key); console.log(heldLine(h)); say(`Quarantined: ${h.f.key} (#${h.issue})`); }
        out = out2;
        code = 0;
      } else if (!late) {
        // The full run found a failure that isn't quarantined: that one is the lane's answer.
        out = out2;
        code = code2 || 1;
      }
    }
  }
  if (stoppedBy) {
    // apps.yml's `apps` job reads these two titles back off each failed lane to name the first failure.
    console.log(`::notice title=stopped::${stoppedSaid(stoppedBy, lane)}`);
    say(`Stopped, not failed: ${stoppedBy} failed first`);
  } else if (code && !timedOut) {
    const f = firstFailure(out), file = f && relative(join(import.meta.dir, ".."), join(process.cwd(), f));
    if (file) { console.log(`::error file=${file},title=first failure::${file}`); say(`First failure: ${file}`); }
  }
  // Exit 0 is only a pass when bun got to the end.
  const cut = !code && !timedOut && !stoppedBy ? cutShort(cmd, out) : undefined;
  if (cut) {
    console.log(`::error title=cut short::${cut}`);
    say(`Cut short: ${cut}`);
  }
  const t = countOf(out);
  if (t) {
    console.log(notice(t));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Tests: ${t.pass} passed, ${t.fail} failed, ${t.skip} skipped\n`);
  }
  if (timedOut && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Tests hung: killed after ${minutes} min\n`);
  const verdicts = slow(out, cmd, new Set((process.env.CHANGED_TESTS ?? "").split(/\s+/).filter(Boolean)));
  for (const v of verdicts) console.log(v.line);
  const tooSlow = verdicts.filter((v) => v.fail).length;
  if (tooSlow && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Too slow: ${tooSlow} changed test(s) over 80% of their time limit\n`);
  process.exit(timedOut ? 124 : stoppedBy ? 1 : code || (tooSlow || cut ? 1 : 0));
}
