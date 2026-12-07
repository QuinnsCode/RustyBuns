// Ester's checks-done watch (#7264): agents spent 126 h in 30 days polling PR checks. Now a worker pushes, says so and
// ends its turn; when every check on its PR's head has finished, Ester tells it once: "green" or "red: <job> › <test>".
// One GraphQL query for all open PRs per pass, at most every 2 minutes, and only while a seated worker has a PR; a red
// PR's failed job logs are read once. Never twice for the same head commit. She never merges or reruns anything.
// AGENT_OFFICE_CHECKS_WATCH=off turns it off.
import { execFile } from "node:child_process";
import { arr, check, int, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { jobOf, outcomes } from "../../../scripts/pr.ts";
import { notYours } from "./not-yours.ts";
import { failedTests } from "./spread.ts";

export const EVERY_MS = 2 * 60_000;
/** A pass after a restart stays quiet about heads whose checks ended this long before the watch started. */
const STALE_MS = 10 * 60_000;

/** Runs a GraphQL query against the floor's repository (`$owner`, `$repo` filled in), answers the JSON text. */
export type Gql = (dir: string, query: string) => Promise<string>;
/** The failed steps' log of one Actions job, as `gh run view <run> --job <job> --log-failed` prints it. */
export type JobLog = (dir: string, run: string, job: string) => Promise<string>;

/** What a failed check came to: the check's name and the tests that failed in it. */
export interface Red { job: string; tests: string[] }
/**
 * The verdict on a red head (#7262, live/not-yours.ts): given its failures, a short word to add after them ("<test> is
 * not yours (red on #7250 too; #7300), don't rerun or fix it"), or nothing. The plain message goes out when it answers
 * nothing or throws.
 */
export type VerdictOf = (dir: string, pr: number, reds: Red[]) => Promise<string | undefined>;

export interface ChecksFloor {
  dir: string;
  workers?: {
    list(): { id: string; name: string; pr?: { number?: number } }[];
    prompt(id: string, text: string, by?: string): string | undefined;
  };
}

export const QUERY = `query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { pullRequests(states: OPEN, first: 100, orderBy: {field: UPDATED_AT, direction: DESC}) { nodes {
  number headRefOid commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) { nodes {
    __typename ... on CheckRun { name status conclusion detailsUrl completedAt } ... on StatusContext { context state createdAt } } } } } } } } } } }`;

const text = (max: number) => opt(str(max, { min: 0 }));
const Context = obj({ name: text(200), status: text(40), conclusion: text(40), detailsUrl: text(400), completedAt: text(40), context: text(200), state: text(40), createdAt: text(40) });
const Reply = obj({ data: obj({ repository: obj({ pullRequests: obj({ nodes: arr(obj({
  number: int(1, 1e9), headRefOid: str(64),
  commits: obj({ nodes: arr(obj({ commit: obj({ statusCheckRollup: opt(obj({ contexts: obj({ nodes: arr(Context, 100, { drop: true }) }) })) }) }), 1, { drop: true }) }),
}), 100, { drop: true }) }) }) }) });

/** One open PR as the watch reads it: its head and its checks in the shape `bun run pr` sorts. */
export interface Head { number: number; oid: string; checks: Of<typeof Context>[]; endedAt: number }

export function headsOf(json: string): Head[] {
  let v: unknown = null;
  try { v = JSON.parse(json); } catch {}
  return (check(Reply, v)?.data.repository.pullRequests.nodes ?? []).map((p) => {
    const checks = p.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? [];
    const endedAt = Math.max(0, ...checks.map((c) => Date.parse(c.completedAt ?? c.createdAt ?? "") || 0));
    return { number: p.number, oid: p.headRefOid, checks, endedAt };
  });
}

/** "green", "red: <job> › <test>", or null while a check is still going (or none is attached yet). */
export function verdictLine(reds: Red[] | null): string | null {
  if (!reds) return null;
  if (!reds.length) return "green";
  return `red: ${reds.slice(0, 3).map((r) => r.tests.length ? r.tests.slice(0, 3).map((t) => `${r.job} › ${t}`).join("; ") : r.job).join("; ")}${reds.length > 3 ? ` (+${reds.length - 3} more)` : ""}`;
}

export const tellLine = (pr: number, line: string, verdict?: string) =>
  `From Ester, not your person: #${pr} ${line}${verdict ? ` (${verdict})` : ""}. No need to poll; this is the one word on this head.`;

const ghGql: Gql = (dir, query) => new Promise((resolve, reject) =>
  execFile("gh", ["api", "graphql", "-F", "owner={owner}", "-F", "repo={repo}", "-f", `query=${query}`], { cwd: dir, timeout: 60_000, maxBuffer: 32 << 20 }, (err, out) => err ? reject(err) : resolve(out)));
const ghLog: JobLog = (dir, run, job) => new Promise((resolve) =>
  execFile("gh", ["run", "view", run, "--job", job, "--log-failed"], { cwd: dir, timeout: 60_000, maxBuffer: 32 << 20 }, (_err, out) => resolve(out ?? "")));

/** The watch: `pass` is one look over the floors, at most once per `everyMs`; whom it told is kept by PR and head. */
export function checksWatch(o: { gql?: Gql; log?: JobLog; verdict?: VerdictOf; now?: () => number; everyMs?: number } = {}) {
  const gql = o.gql ?? ghGql, log = o.log ?? ghLog, now = o.now ?? Date.now, everyMs = o.everyMs ?? EVERY_MS, born = now();
  const told = new Set<string>();
  let last = -Infinity, going: Promise<number> | undefined;

  const redsOf = async (dir: string, h: Head): Promise<Red[] | null> => {
    const outs = outcomes({ statusCheckRollup: h.checks });
    if (!outs.length || outs.some((x) => x.outcome === "pending")) return null;
    return Promise.all(outs.filter((x) => x.outcome === "fail").map(async (x) => {
      const ids = x.url ? jobOf(x.url) : null;
      const tests = ids ? failedTests(await log(dir, ids.run, ids.job).catch(() => "")).map((t) => t.name) : [];
      return { job: x.name, tests };
    }));
  };

  const once = async (floors: ChecksFloor[]): Promise<number> => {
    const seated = floors.flatMap((f) => (f.workers?.list() ?? []).filter((w) => w.pr?.number).map((w) => ({ f, w, pr: w.pr!.number! })));
    const floor = floors[0];
    if (!seated.length || !floor) return 0;
    last = now();
    let sent = 0;
    for (const h of headsOf(await gql(floor.dir, QUERY))) {
      const key = `${h.number}@${h.oid}`, mine = seated.filter((s) => s.pr === h.number);
      if (!mine.length || told.has(key)) continue;
      const reds = await redsOf(floor.dir, h), line = verdictLine(reds);
      if (!line) continue;
      told.add(key);
      if (h.endedAt && h.endedAt < born - STALE_MS) continue; // finished long before the office came up: they already know
      const verdict = reds?.length ? await o.verdict?.(floor.dir, h.number, reds).catch(() => undefined) : undefined;
      for (const s of mine) if (!s.f.workers!.prompt(s.w.id, tellLine(h.number, line, verdict), "Ester")) sent++;
    }
    return sent;
  };

  return {
    /** Messages sent by this look (0 when it was too soon after the last one, or a look was already going). */
    pass(floors: Iterable<ChecksFloor>): Promise<number> {
      if (going) return going;
      if (now() - last < everyMs) return Promise.resolve(0);
      return (going = once([...floors]).catch((e: Error) => { console.warn("[rb] checks watch:", e.message); return 0; }).finally(() => { going = undefined; }));
    },
  };
}

/** Every `everyMs`, the checks-done watch over the office's floors; the office starts it once. */
export function startChecksWatch(floors: () => Iterable<ChecksFloor>, everyMs = EVERY_MS) {
  const watch = checksWatch({ everyMs, verdict: notYours.verdict });
  const timer = setInterval(() => void watch.pass(floors()), everyMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
