// Ester's verdict on a red check (#7262), on its first failure: each failing test is "not yours" when the PR changed
// nothing the job tests (its app, a package the app imports, the lockfile: scripts/ci-reach.ts, the same rule as
// ci-report's "untouched"), or when the same test is red on the hourly run or another PR's run in the last 6 hours
// (the spread watch's window and logs); otherwise "yours". It goes into the checks-done message (live/checks-done.ts),
// which tells the worker once per head, and onto her card. She only reads: never merges, skips, quarantines or reruns.
import { execFile } from "node:child_process";
import { arr, check, obj, str } from "@rustybuns/util/guard";
import { appsUsing, touchedBy } from "../../../scripts/ci-reach.ts";
import type { Red, VerdictOf } from "./checks-done.ts";
import { spread, type Failure, type Gh, type spreadWatch } from "./spread.ts";

/** `gh pr view --json files`: GitHub's GraphQL hands over the first 100 files. No item is dropped: a lost file could
 * turn "yours" into "not yours". */
const Files = obj({ files: arr(obj({ path: str(1000) }), 100) });
const json = (s: string): unknown => { try { return JSON.parse(s); } catch { return null; } };

/** One failing test as Ester calls it. `also` is where else it is red ("#7250", "the hourly run"). */
export interface Call { pr: number; job: string; test: string; yours: boolean; untouched: boolean; also: string[]; issue?: number }

/** The calls for a red head, given the files its PR changed (undefined: unknown, so nothing is untouched), the window's
 * failed runs, and which apps import each package. A job with no test named in its log is called as the job. */
export function callsOf(pr: number, reds: Red[], files: string[] | undefined, recent: Failure[], using: Map<string, Set<string>>, root: string): Call[] {
  return reds.flatMap((r) => {
    const untouched = touchedBy(r.job, files, using, root) === false;
    return (r.tests.length ? r.tests : [r.job]).map((test) => {
      const also = [...new Set(recent.filter((f) => (f.hourly || (f.pr && f.pr !== pr)) && f.tests.some((t) => t.name === test))
        .sort((a, b) => Number(a.hourly) - Number(b.hourly) || (a.pr ?? 0) - (b.pr ?? 0)).map((f) => f.hourly ? "the hourly run" : `#${f.pr}`))];
      return { pr, job: r.job, test, untouched, also, yours: !untouched && !also.length };
    });
  });
}

const whyOf = (c: Call) => [c.also.length ? `red on ${c.also.join(", ")} too` : "", c.untouched ? `#${c.pr} changes nothing ${c.job} tests` : "", c.issue ? `#${c.issue}` : ""].filter(Boolean).join("; ");

/** The words after the plain message: "<test> is not yours (why), don't rerun or fix it", "yours" for the rest. */
export function verdictText(calls: Call[]): string | undefined {
  if (!calls.length) return undefined;
  const not = calls.filter((c) => !c.yours), mine = calls.filter((c) => c.yours);
  if (!not.length) return "yours: nothing else is red on it";
  const say = not.slice(0, 3).map((c) => `${c.test} is not yours (${whyOf(c)})`).join("; ") + (not.length > 3 ? ` (+${not.length - 3} more)` : "");
  return `${say}, don't rerun or fix ${not.length === 1 ? "it" : "them"}${mine.length ? `; ${mine.length === 1 ? "the other one is" : `the other ${mine.length} are`} yours` : ""}`;
}

/** One verdict as her card shows it. */
export const cardLine = (calls: Call[], repo: string) => {
  const not = calls.filter((c) => !c.yours);
  return `${repo} #${calls[0]!.pr} red: ${not.length ? `${not.length} of ${calls.length} not yours (${not.slice(0, 2).map((c) => c.test).join(", ")}${not.length > 2 ? ", ..." : ""})` : "yours"}`;
};

const gh: Gh = (dir, args) => new Promise((resolve, reject) =>
  execFile("gh", args, { cwd: dir, timeout: 60_000, maxBuffer: 32 << 20 }, (err, out) => err ? reject(err) : resolve(out)));

/** The verdict for the checks-done watch, and the lines it adds to Ester's card (the last 10). A gh reply in the wrong
 * shape gives no verdict, never a "not yours". */
export function notYoursWatch(o: { gh?: Gh; watch?: Pick<ReturnType<typeof spreadWatch>, "recent" | "issueFor"> } = {}) {
  const run = o.gh ?? gh, watch = o.watch ?? spread;
  let lines: string[] = [];
  const verdict: VerdictOf = async (dir, pr, reds, repo) => {
    const got = check(Files, json(await run(dir, ["pr", "view", String(pr), "--json", "files"])));
    if (!got) return undefined;
    // 100 files is GraphQL's cap: there may be more, so none is called untouched
    const files = got.files.length >= 100 ? undefined : got.files.map((f) => f.path);
    const calls = callsOf(pr, reds, files, await watch.recent(dir), appsUsing(dir), dir);
    for (const c of calls) if (!c.yours) c.issue = await watch.issueFor(dir, c.test).catch(() => undefined);
    if (calls.length) lines = [cardLine(calls, repo), ...lines.filter((l) => !l.startsWith(`${repo} #${pr} `))].slice(0, 10);
    return verdictText(calls);
  };
  return { verdict, lines: () => lines };
}

/** The office's one verdict, read by Ester's card (triage/server.ts) and used by the checks-done watch. */
export const notYours = notYoursWatch();
