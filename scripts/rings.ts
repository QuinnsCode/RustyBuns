// Release rings (notes/RELEASE_RINGS.md, #4486): each ring is a `ring/<name>` commit status on the SHAs it tested
// and a ref `refs/ring/<name>` that moves forward to the newest green one. desktop-hourly.yml and daily-ring.yml call it.
//
//   bun run rings                                            one line per ring: its commit and age ("no ref" while it
//                                                            sits at its newest green, #4495), its last red, and the
//                                                            PRs waiting to climb into it, then how many open PRs are
//                                                            in each lane (#5429). Ester's card shows the same.
//   bun scripts/rings.ts gate <ring> <sha>                   prints run=true|false: false when <sha> already has a
//                                                            ring/<ring> status (main hasn't moved since the last run)
//   bun scripts/rings.ts status <ring> <sha> <state> <url>   writes the ring/<ring> status (success or failure) on <sha>;
//                                                            pending marks an express sweep in flight
//   bun scripts/rings.ts express <pr>                        prints sha=<squash commit> and run=true|false: true when
//                                                            the PR merged into main and the owner (the repo's owner)
//                                                            set its `express` label; express.yml runs on it (#4586)
//   bun scripts/rings.ts move <ring> <sha>                   points refs/ring/<ring> at <sha>; without the permission
//                                                            (MANUAL RUN #4495) it says so and exits 0
//   bun scripts/rings.ts range <ring> <sha>                  a markdown line: the commits since the last green, for
//                                                            the failure issue
//   bun scripts/rings.ts rollback <ring> <app> <target> [--from <sha>]
//                                                            downloads the saved build of the green before the ring's
//                                                            current one (or before --from) into apps/<app>/dist/ring-<sha7>/
//   bun scripts/rings.ts rollback <ring> <app> worker --name <worker> [--from <sha>] [--go]
//                                                            finds the Worker version a deploy tagged with that green
//                                                            commit and prints the `wrangler rollback`; --go runs it.
//                                                            Needs a Cloudflare sign-in (#4519)
//   bun scripts/rings.ts pick daily <sha>                    prints sha=<pick> and run=true|false: the newest commit at
//                                                            or under <sha> with 3 green hourlies in a row (its own and
//                                                            the next two), or a newer one when it and every commit
//                                                            above that are lane:fast PRs with 1 green in a row
//                                                            (scripts/lane.ts, #5429); run=false when none has soaked
//                                                            yet or the pick already has a ring/daily status
//   bun scripts/rings.ts previews <base> <sha>               prints previews=<json list>: the web apps phone smoke opens
//                                                            whose vite build changed between the two (every one when <base> is empty or
//                                                            packages/ or the lockfile moved)
//
// Saved builds (#4497): each desktop-hourly smoke row uploads the binary it built and ran as the Actions artifact
// ring-<sha>-<app>-<target>, kept 7 days (the daily soak and then some). Only a SHA whose ring status is green counts,
// so rolling back is a download, never a rebuild.
//
// Needs GH_TOKEN and GITHUB_REPOSITORY (owner/name), as in a workflow; rollback falls back to gh's own login and repo.
import { arr, bool, nul, num, obj, opt, str, type Of } from "../packages/util/src/guard.ts";
import { help } from "./help.ts";
import { appDir, appDirs, appOf } from "./app-dirs.ts";
import { WEB_APPS } from "./phone-smoke-lib.ts";

/** A commit on main, newest first, with its ring status (undefined when the ring never ran it). */
export type Tested = { sha: string; state?: string; fast?: boolean };

/** The rings, lowest first: each one climbs from the one below it (hourly from `main`). */
export const RINGS = ["hourly", "daily", "stable"] as const;

/** A commit on main, newest first: when it was committed and each ring's status on it, with when that was written. */
export type Commit = { sha: string; date: string; rings: Record<string, { state: string; at: string }> };

const green = (state?: string) => state === "SUCCESS" || state === "success";
const pending = (state?: string) => state === "PENDING" || state === "pending";
const red = (state?: string) => state === "FAILURE" || state === "failure" || state === "ERROR" || state === "error";

/** "40m", "5h", "3d": how long before `now` `iso` was. */
export function ago(iso: string, now: number): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  return m < 60 ? `${m}m` : m < 48 * 60 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
}

/**
 * One line per ring. Its commit is `refs/ring/<name>`, or the newest green while the ref can't move yet (MANUAL RUN
 * #4495). The PRs waiting are the squash commits the ring below has and this one doesn't (for hourly, all of main's).
 */
export function ringLines(commits: Commit[], refs: Record<string, string>, now: number): string[] {
  const width = Math.max(...RINGS.map((r) => r.length));
  let below: number | undefined = 0; // where the ring below sits in `commits`; main is the head
  // Only an express sweep writes pending (express.yml, #4586): the commit in flight and the ring it is in now.
  const express = commits.flatMap((c) => RINGS.filter((r) => pending(c.rings[r]?.state))
    .map((r) => `express ${c.sha.slice(0, 7)}  ${r} sweep running, started ${ago(c.rings[r]!.at, now)} ago`));
  return [...RINGS.map((ring) => {
    const name = ring.padEnd(width);
    const ref = refs[ring], greenAt = commits.findIndex((c) => green(c.rings[ring]?.state));
    const at = ref ? commits.findIndex((c) => c.sha === ref) : greenAt;
    const lastRed = commits.find((c) => red(c.rings[ring]?.state));
    const redText = lastRed ? `red ${ago(lastRed.rings[ring]!.at, now)} ago ${lastRed.sha.slice(0, 7)}` : "no red";
    const sha = ref ?? (at >= 0 ? commits[at]!.sha : undefined);
    const prev = below;
    below = at >= 0 ? at : undefined;
    if (!sha) return `${name}  not run yet${lastRed ? `, ${redText}` : ""}`;
    if (at < 0) return `${name}  ${sha.slice(0, 7)}  older than main's last ${commits.length}, ${redText}`;
    const waiting = prev === undefined ? "?" : String(Math.max(0, at - prev));
    return `${name}  ${sha.slice(0, 7)}  ${ago(commits[at]!.date, now).padStart(3)} old${ref ? "" : " (no ref)"}  ${redText}  ${waiting} waiting`;
  }), ...express];
}

/** A label being put on or taken off a PR, and by whom (the issue events API, cut to these three fields). */
export const LabelEvent = obj({ event: str(40), label: nul(str(100)), actor: nul(str(100)) });
export type LabelEvent = Of<typeof LabelEvent>;

/** Whether the PR's `express` label is the owner's: it is on now and the last time anyone put it on, it was `owner`.
 *  Anyone else's label is ignored, even after the owner's (a re-label by someone else takes it out of the lane). */
export function expressByOwner(events: LabelEvent[], labels: string[], owner: string): boolean {
  if (!labels.includes("express")) return false;
  const last = events.filter((e) => e.event === "labeled" && e.label === "express").at(-1);
  return !!last && last.actor?.toLowerCase() === owner.toLowerCase();
}

const Pr = obj({ merged: bool(), merge_commit_sha: nul(str(64)), base: obj({ ref: str(200) }), labels: arr(obj({ name: str(100) }), 100) });

/** The commits since the last green one, newest first, and that green SHA; `green` is undefined when none was in view. */
export function sinceLastGreen(history: Tested[]): { green?: string; shas: string[] } {
  const at = history.findIndex((c) => green(c.state));
  return at < 0 ? { shas: history.map((c) => c.sha) } : { green: history[at]!.sha, shas: history.slice(0, at).map((c) => c.sha) };
}

/** The saved build's artifact name for one app on one target at <sha>; desktop-hourly.yml writes the same. */
export const savedName = (sha: string, app: string, target: string) => `ring-${sha}-${app}-${target}`;

/**
 * Where a rollback can go, best first: the green SHAs older than `from` (the ring's current commit). Without `from`
 * (the ref hasn't moved yet, MANUAL RUN #4495) the newest green is taken as current.
 */
export function rollbackCandidates(history: Tested[], from?: string): string[] {
  const greens = history.filter((c) => green(c.state)).map((c) => c.sha);
  if (!from) return greens.slice(1);
  const at = history.findIndex((c) => c.sha === from);
  return at < 0 ? [] : history.slice(at + 1).filter((c) => greens.includes(c.sha)).map((c) => c.sha);
}

/** `wrangler versions list --json`: a Worker's recent deployable versions, oldest first. A deploy tags each with the
 * start of the clean commit it shipped (`versionProps` in packages/cli/src/gen/alchemy.ts, #4519). */
export const Versions = arr(obj({
  id: str(64, { re: /^[0-9a-f-]{36}$/ }),
  annotations: opt(obj({ "workers/tag": opt(str(100)) })),
}), 1000);
type Version = Of<typeof Versions>[number];

/** The Worker version to roll back to: the newest one tagged with the best candidate commit that has one. A tag under
 * 7 characters names no commit. */
export function versionFor(candidates: string[], versions: Version[]): { sha: string; id: string } | undefined {
  for (const sha of candidates) {
    const hit = versions.findLast((v) => {
      const tag = v.annotations?.["workers/tag"];
      return tag !== undefined && tag.length >= 7 && sha.startsWith(tag);
    });
    if (hit) return { sha, id: hit.id };
  }
  return undefined;
}

/** The markdown line for the failure issue. */
export function rangeLine(repo: string, history: Tested[]): string {
  const { green, shas } = sinceLastGreen(history);
  const head = shas[0] ?? history[0]?.sha ?? "";
  if (!green) return `No green ring run in the last ${history.length} commits; newest is ${head.slice(0, 7)}.`;
  if (!shas.length) return `${head.slice(0, 7)} was green last time.`;
  return `Since the last green (${green.slice(0, 7)}): ${shas.length} commit${shas.length === 1 ? "" : "s"}, `
    + `https://github.com/${repo}/compare/${green}...${head}`;
}

/** What each ring soaks on before it picks a commit: the ring under it and how many green runs in a row, for a standby
 *  PR (`runs`) and a lane:fast one (`fast`, #5429). */
export const SOAK: Record<string, { on: string; runs: number; fast: number }> = { daily: { on: "hourly", runs: 3, fast: 1 } };

/** The newest commit with `runs` green runs in a row: its own and the next newer tested ones. Untested commits are skipped
 *  (the hourly only runs when main moved, so a squash commit can share a run with the ones above it); a red or pending
 *  run breaks the streak. Undefined when nothing in view has soaked that long. */
export function soaked(history: Tested[], runs: number): string | undefined {
  let streak = 0;
  for (const c of history) {
    if (!c.state) continue;
    streak = /^success$/i.test(c.state) ? streak + 1 : 0;
    if (streak === runs) return c.sha;
  }
  return undefined;
}

/** The pick with lanes (#5429): the standby pick (`runs` green in a row), or a newer tested commit with `fast` green in a
 *  row when it and every commit between it and the standby pick are lane:fast. A picked commit carries every one under it,
 *  so one standby commit above the standby pick holds them all; a red run in between breaks the streak, and a fast PR
 *  under a red waits the normal soak like the rest ("drops into standby at that ring"). */
export function soakedLanes(history: Tested[], runs: number, fast: number): string | undefined {
  const standby = soaked(history, runs);
  const stop = standby ? history.findIndex((c) => c.sha === standby) : history.length;
  const streaks: number[] = [];
  let streak = 0;
  for (const c of history) {
    if (c.state) streak = /^success$/i.test(c.state) ? streak + 1 : 0;
    streaks.push(streak);
  }
  for (let i = 0; i < stop; i++) {
    const c = history[i]!;
    if (!c.state || streaks[i]! < fast) continue;
    if (history.slice(i, stop).every((x, j) => x.fast && streaks[i + j]! >= fast)) return c.sha;
  }
  return standby;
}

/** How many open PRs are in each lane: lane:fast, lane:standby, express (the owner's), and not scored yet. */
export function laneLine(open: { labels: string[] }[]): string {
  const n = (l: string) => open.filter((p) => p.labels.includes(l)).length;
  const unscored = open.filter((p) => !p.labels.some((l) => l === "lane:fast" || l === "lane:standby" || l === "express")).length;
  return `lanes   fast ${n("lane:fast")}  standby ${n("lane:standby")}  express ${n("express")}  unscored ${unscored}  (open PRs)`;
}

/** The apps to preview-build: the web apps phone smoke opens (`apps`) whose folder changed and whose `build` is a vite
 *  build. Every one of them when there is no base yet or shared code moved. */
export function previewApps(changed: string[] | "all", builds: Record<string, string>, apps: readonly string[] = WEB_APPS): string[] {
  const vite = apps.filter((a) => /\bvite build\b/.test(builds[a] ?? "")).sort();
  if (changed === "all" || changed.some((f) => f.startsWith("packages/") || f === "bun.lock" || f === "package.json")) return vite;
  const touched = new Set(changed.map(appOf).filter(Boolean));
  return vite.filter((a) => touched.has(a));
}

const Reply = obj({
  data: obj({
    repository: obj({
      object: nul(obj({
        history: opt(obj({
          pageInfo: obj({ hasNextPage: bool(), endCursor: nul(str(200)) }),
          nodes: arr(obj({
            oid: str(64),
            status: nul(obj({ contexts: arr(obj({ context: str(200), state: str(20) }), 200) })),
            associatedPullRequests: opt(obj({ nodes: arr(obj({ labels: obj({ nodes: arr(obj({ name: str(100) }), 30) }) }), 1) })),
          }), 100),
        })),
      })),
    }),
  }),
});

/** The last `n` commits on <sha>'s first-parent line, newest first, with their ring/<ring> state, 100 per GraphQL call. */
export async function history(repo: string, ring: string, sha: string, n = 100): Promise<Tested[]> {
  const [owner, name] = repo.split("/");
  const q = `query($o:String!,$n:String!,$s:GitObjectID!,$k:Int!,$c:String){repository(owner:$o,name:$n){object(oid:$s){... on Commit{history(first:$k,after:$c){pageInfo{hasNextPage endCursor} nodes{oid status{contexts{context state}} associatedPullRequests(first:1){nodes{labels(first:30){nodes{name}}}}}}}}}}`;
  const out: Tested[] = [];
  let cursor: string | null = null;
  while (out.length < n) {
    const k = Math.min(100, n - out.length);
    const after: string[] = cursor ? ["-f", `c=${cursor}`] : [];
    const text: string = await Bun.$`gh api graphql -f query=${q} -f o=${owner!} -f n=${name!} -f s=${sha} -F k=${k} ${after}`.quiet().text();
    const page = Reply(JSON.parse(text)).data.repository.object?.history;
    for (const c of page?.nodes ?? []) {
      const fast = c.associatedPullRequests?.nodes[0]?.labels.nodes.some((l) => l.name === "lane:fast") ?? false;
      out.push({ sha: c.oid, state: c.status?.contexts.find((x) => x.context === `ring/${ring}`)?.state, fast });
    }
    if (!page?.pageInfo.hasNextPage || !page.pageInfo.endCursor) break;
    cursor = page.pageInfo.endCursor;
  }
  return out;
}

const Board = obj({
  data: obj({
    repository: obj({
      object: nul(obj({
        history: opt(obj({
          nodes: arr(obj({
            oid: str(64),
            committedDate: str(40),
            status: nul(obj({ contexts: arr(obj({ context: str(200), state: str(20), createdAt: str(40) }), 200) })),
          }), 100),
        })),
      })),
      refs: opt(nul(obj({ nodes: arr(obj({ name: str(100), target: obj({ oid: str(64) }) }), 20) }))),
      pullRequests: opt(obj({ nodes: arr(obj({ labels: obj({ nodes: arr(obj({ name: str(100) }), 30) }) }), 100) })),
    }),
  }),
});

/** For `bun run rings`: main's last 100 commits, newest first, with every ring's status on them, and the ring refs, in one GraphQL call. */
async function board(repo: string): Promise<{ commits: Commit[]; refs: Record<string, string>; open: { labels: string[] }[] }> {
  const [owner, name] = repo.split("/");
  const q = `query($o:String!,$n:String!){repository(owner:$o,name:$n){object(expression:"main"){... on Commit{history(first:100){nodes{oid committedDate status{contexts{context state createdAt}}}}}} refs(refPrefix:"refs/ring/",first:20){nodes{name target{oid}}} pullRequests(states:OPEN,first:100,orderBy:{field:CREATED_AT,direction:DESC}){nodes{labels(first:30){nodes{name}}}}}}`;
  const reply = Board(JSON.parse(await Bun.$`gh api graphql -f query=${q} -f o=${owner!} -f n=${name!}`.quiet().text())).data.repository;
  return {
    commits: (reply.object?.history?.nodes ?? []).map((c) => ({
      sha: c.oid, date: c.committedDate,
      rings: Object.fromEntries((c.status?.contexts ?? []).filter((x) => x.context.startsWith("ring/")).map((x) => [x.context.slice(5), { state: x.state, at: x.createdAt }])),
    })),
    refs: Object.fromEntries((reply.refs?.nodes ?? []).map((r) => [r.name, r.target.oid])),
    open: (reply.pullRequests?.nodes ?? []).map((p) => ({ labels: p.labels.nodes.map((l) => l.name) })),
  };
}

const Artifacts = obj({
  artifacts: arr(obj({ name: str(300), expired: bool(), workflow_run: nul(obj({ id: num(1, Number.MAX_SAFE_INTEGER) })) }), 100),
});

/** The ring's ref, or undefined while it doesn't exist (the workflow can't write it until MANUAL RUN #4495). */
async function ringRef(repo: string, ring: string): Promise<string | undefined> {
  const r = await Bun.$`gh api repos/${repo}/git/ref/ring/${ring} -q .object.sha`.quiet().nothrow();
  const sha = r.stdout.toString().trim();
  return r.exitCode === 0 && /^[0-9a-f]{40}$/.test(sha) ? sha : undefined;
}

const SavingRun = obj({ event: str(60), path: str(300) });

/** Any run can upload an artifact under any name, a stranger's fork PR's among them: builds are saved only by these
 * workflows on these events (express.yml calls the hourly), and nothing else is downloaded and made executable. */
export const savesBuilds = (run: { event: string; path: string }) =>
  ["schedule", "push", "workflow_dispatch", "pull_request_target"].includes(run.event) && /^\.github\/workflows\/(desktop-hourly|express)\.yml(@|$)/.test(run.path);

/** The run that saved <name>, if it was saved and hasn't expired. */
async function savedRun(repo: string, name: string): Promise<number | undefined> {
  const out = await Bun.$`gh api ${`repos/${repo}/actions/artifacts?name=${name}&per_page=100`}`.quiet().text();
  for (const a of Artifacts(JSON.parse(out)).artifacts) {
    const id = a.name === name && !a.expired ? a.workflow_run?.id : undefined;
    if (id && savesBuilds(SavingRun(JSON.parse(await Bun.$`gh api repos/${repo}/actions/runs/${id}`.quiet().text())))) return id;
  }
  return undefined;
}

async function rollback(repo: string, ring: string, app: string, target: string, from?: string) {
  from ??= await ringRef(repo, ring);
  const head = (await Bun.$`gh api repos/${repo}/commits/main -q .sha`.quiet().text()).trim();
  const candidates = rollbackCandidates(await history(repo, ring, head), from);
  if (from && !candidates.length) console.error(`${from.slice(0, 7)} isn't in main's last 100 commits, or no green is older`);
  for (const sha of candidates) {
    const name = savedName(sha, app, target);
    const run = await savedRun(repo, name);
    if (!run) { console.error(`${sha.slice(0, 7)} was green but has no saved ${app} ${target} build (expired, or before #4497)`); continue; }
    const dir = `${appDir(app)}/dist/ring-${sha.slice(0, 7)}`;
    await Bun.$`gh run download ${run} -R ${repo} -n ${name} -D ${dir}`.quiet();
    // An artifact zip drops the executable bit.
    for (const file of new Bun.Glob("*").scanSync(dir)) await Bun.$`chmod +x ${`${dir}/${file}`}`.quiet();
    console.log(`${app} ${target} rolled back to ${sha.slice(0, 7)} (the green before ${from ? from.slice(0, 7) : "the newest"}): ${dir}`);
    return;
  }
  console.error(`no saved ${app} ${target} build to roll back to on ring/${ring}`);
  process.exit(1);
}

/** A Worker's rollback: Cloudflare keeps its recent versions, so it is `wrangler rollback <version>`, never a rebuild.
 * Needs a Cloudflare sign-in (the owner's machine). Prints the plan; `go` runs it. */
async function rollbackWorker(repo: string, ring: string, app: string, name: string, go: boolean, from?: string) {
  from ??= await ringRef(repo, ring);
  const head = (await Bun.$`gh api repos/${repo}/commits/main -q .sha`.quiet().text()).trim();
  const candidates = rollbackCandidates(await history(repo, ring, head), from);
  const cwd = appDir(app);
  const list = await Bun.$`bunx wrangler versions list --name ${name} --json`.cwd(cwd).quiet().nothrow();
  const text = list.stdout.toString();
  if (list.exitCode !== 0 || !text.includes("[")) {
    console.error(`wrangler versions list --name ${name} failed: signed in to Cloudflare, and is ${name} the Worker's name in the dashboard?\n${list.stderr.toString().trim()}`);
    process.exit(1);
  }
  const hit = versionFor(candidates, Versions(JSON.parse(text.slice(text.indexOf("[")))));
  if (!hit) {
    console.error(`none of ${name}'s recent versions is tagged with a green commit on ring/${ring} older than ${from ? from.slice(0, 7) : "the newest"}: only a deploy from a clean tree tags its version (#4519)`);
    process.exit(1);
  }
  const sha7 = hit.sha.slice(0, 7);
  const cmd = ["bunx", "wrangler", "rollback", hit.id, "--name", name, "--message", `ring/${ring} rollback to ${sha7}`, "--yes"];
  if (!go) {
    console.log(`${name} would roll back to version ${hit.id} (commit ${sha7}). Run again with --go, or: ${cmd.join(" ")}`);
    return;
  }
  await Bun.$`${cmd}`.cwd(cwd);
  console.log(`${name} rolled back to version ${hit.id} (commit ${sha7}, the green before ${from ? from.slice(0, 7) : "the newest"})`);
}

if (import.meta.main) {
  help(import.meta.path);
  if (!process.argv[2]) {
    const repo = process.env.GITHUB_REPOSITORY ?? (await Bun.$`gh repo view --json nameWithOwner -q .nameWithOwner`.quiet().text()).trim();
    const { commits: line, refs, open } = await board(repo);
    console.log([...ringLines(line, refs, Date.now()), laneLine(open)].join("\n"));
    process.exit(0);
  }
  if (process.argv[2] === "rollback") {
    const [ring = "", app = "", target = ""] = process.argv.slice(3);
    const at = process.argv.indexOf("--from");
    const from = at > 0 ? process.argv[at + 1] : undefined;
    const repo = process.env.GITHUB_REPOSITORY ?? (await Bun.$`gh repo view --json nameWithOwner -q .nameWithOwner`.quiet().text()).trim();
    if (!/^[a-z]+$/.test(ring) || !/^[\w-]+$/.test(app) || !/^[\w-]+$/.test(target) || (from !== undefined && !/^[0-9a-f]{40}$/.test(from))) {
      console.error("usage: bun scripts/rings.ts rollback <ring> <app> <target> [--from <40-char sha>]; --help");
      process.exit(2);
    }
    if (target === "worker") {
      const n = process.argv.indexOf("--name");
      const name = n > 0 ? process.argv[n + 1] ?? "" : "";
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(name)) {
        console.error("usage: bun scripts/rings.ts rollback <ring> <app> worker --name <the Worker's name in Cloudflare> [--from <sha>] [--go]");
        process.exit(2);
      }
      await rollbackWorker(repo, ring, app, name, process.argv.includes("--go"), from);
      process.exit(0);
    }
    await rollback(repo, ring, app, target, from);
    process.exit(0);
  }
  const [cmd, ring = "", sha = "", ...rest] = process.argv.slice(2);
  const repo = process.env.GITHUB_REPOSITORY ?? "";
  if (cmd === "express") {
    // express <pr>: the PR's squash commit, and whether the owner sent it down the express lane.
    if (!/^\d+$/.test(ring) || !/^[\w.-]+\/[\w.-]+$/.test(repo)) { console.error("usage: bun scripts/rings.ts express <pr> (with GITHUB_REPOSITORY set)"); process.exit(2); }
    const pr = Pr(JSON.parse(await Bun.$`gh api repos/${repo}/pulls/${ring}`.quiet().text()));
    const lines = (await Bun.$`gh api --paginate repos/${repo}/issues/${ring}/events --jq ${".[] | select(.event == \"labeled\" or .event == \"unlabeled\") | {event, label: .label.name, actor: .actor.login}"}`.quiet().text()).split("\n").filter(Boolean);
    const owner = repo.split("/")[0]!;
    const ok = pr.merged && pr.base.ref === "main" && !!pr.merge_commit_sha
      && expressByOwner(lines.map((l) => LabelEvent(JSON.parse(l))), pr.labels.map((l) => l.name), owner);
    console.log(`sha=${pr.merged ? pr.merge_commit_sha ?? "" : ""}`);
    console.log(`run=${ok}`);
    console.error(ok ? `#${ring} goes down the express lane: ${pr.merge_commit_sha!.slice(0, 7)}`
      : `#${ring} stays in the normal lane: ${!pr.merged ? "not merged" : pr.base.ref !== "main" ? `merged into ${pr.base.ref}` : `no express label from ${owner}`}`);
    process.exit(0);
  }
  if (cmd === "previews") {
    // previews <base> <sha>: base may be empty (no refs/ring/daily yet). Local git only, no GitHub calls.
    const isSha = (x: string) => /^[0-9a-f]{40}$/.test(x);
    if ((ring && !isSha(ring)) || !isSha(sha)) { console.error("usage: bun scripts/rings.ts previews <base sha or \"\"> <sha>"); process.exit(2); }
    const changed = ring ? (await Bun.$`git diff --name-only ${ring} ${sha}`.text()).split("\n").filter(Boolean) : "all" as const;
    const builds: Record<string, string> = {};
    for (const [id, at] of appDirs()) {
      const pkg: unknown = await Bun.file(`${at}/package.json`).json();
      const scripts = typeof pkg === "object" && pkg !== null && "scripts" in pkg ? pkg.scripts : undefined;
      const build = typeof scripts === "object" && scripts !== null && "build" in scripts ? scripts.build : undefined;
      if (typeof build === "string") builds[id] = build;
    }
    console.log(`previews=${JSON.stringify(previewApps(changed, builds))}`);
    process.exit(0);
  }
  if (!cmd || !/^[a-z]+$/.test(ring) || !/^[0-9a-f]{40}$/.test(sha) || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    console.error("usage: bun scripts/rings.ts gate|status|move|range|pick <ring> <40-char sha> [...] (with GITHUB_REPOSITORY set); --help");
    process.exit(2);
  }
  if (cmd === "gate") {
    const [head] = await history(repo, ring, sha, 1);
    console.log(`run=${!head?.state}`);
    if (head?.state) console.error(`${sha.slice(0, 7)} already has ring/${ring} ${head.state.toLowerCase()}: main hasn't moved, skipping`);
  } else if (cmd === "status") {
    const [state = "", url = ""] = rest;
    if (state !== "success" && state !== "failure" && state !== "pending") throw new Error("state is success, failure or pending");
    const description = state === "pending" ? `express: ${ring} sweep running` : `${ring} ring ${state === "success" ? "green" : "red"}`;
    await Bun.$`gh api repos/${repo}/statuses/${sha} -f state=${state} -f context=${`ring/${ring}`} -f target_url=${url} -f description=${description}`.quiet();
    console.log(`ring/${ring} ${state} on ${sha.slice(0, 7)}`);
  } else if (cmd === "move") {
    const ref = `ring/${ring}`;
    // Update it if it exists, create it if it doesn't. A ring only moves forward, so no force.
    let r = await Bun.$`gh api -X PATCH repos/${repo}/git/refs/${ref} -f sha=${sha} -F force=false`.quiet().nothrow();
    if (r.exitCode && /Reference does not exist|Not Found/.test(r.stdout.toString() + r.stderr.toString()))
      r = await Bun.$`gh api repos/${repo}/git/refs -f ref=${`refs/${ref}`} -f sha=${sha}`.quiet().nothrow();
    if (r.exitCode) {
      const why = (r.stdout.toString() + r.stderr.toString()).trim().split("\n").slice(-1)[0];
      console.log(`::warning::refs/${ref} not moved to ${sha.slice(0, 7)} (${why}). The workflow can't write refs yet: MANUAL RUN #4495.`);
    } else console.log(`refs/${ref} -> ${sha.slice(0, 7)}`);
  } else if (cmd === "pick") {
    const soak = SOAK[ring];
    if (!soak) throw new Error(`ring ${ring} doesn't pick: it has no soak (${Object.keys(SOAK).join(", ")} do)`);
    const soakHistory = await history(repo, soak.on, sha);
    const pick = soakedLanes(soakHistory, soak.runs, soak.fast);
    const fastPick = !!pick && pick !== soaked(soakHistory, soak.runs);
    const [done] = pick ? await history(repo, ring, pick, 1) : [];
    console.log(`sha=${pick ?? ""}`);
    console.log(`run=${!!pick && !done?.state}`);
    if (!pick) console.error(`no commit under ${sha.slice(0, 7)} has ${soak.runs} green ${soak.on} runs in a row yet`);
    else if (done?.state) console.error(`${pick.slice(0, 7)} already has ring/${ring} ${done.state.toLowerCase()}: nothing new has soaked`);
    else console.error(fastPick ? `picked ${pick.slice(0, 7)}: lane:fast, ${soak.fast} green ${soak.on} run${soak.fast === 1 ? "" : "s"} in a row` : `picked ${pick.slice(0, 7)}: ${soak.runs} green ${soak.on} runs in a row`);
  } else if (cmd === "range") {
    console.log(rangeLine(repo, await history(repo, ring, sha)));
  } else {
    console.error(`unknown command ${cmd}; --help`);
    process.exit(2);
  }
}
