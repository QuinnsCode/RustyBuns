// Layout: mirrors: keeping a desktop repo in step with its upstream, through outages, with either side leading
// Mirrors: Git going when git stops going. On the desktop, a repo can be a
// mirror of the real one it was cloned from (GitHub, GitLab, any git remote
// this machine can reach). Its local git keeps working whatever upstream does,
// and the two keep each other up to date:
//
//   1. Fetch upstream's branch into refs/upstream/<branch> of the local bare repo.
//   2. If upstream has commits we don't, take them: a fast-forward, or a merge
//      commit (git merge-tree, nothing checked out). Files open here as Durable
//      Objects get upstream's changes as line edits by "upstream", merged line by
//      line into any live edits (sync.ts merge3).
//   3. If we have commits upstream doesn't, push them to its branch. Never forced.
//
// If upstream rewrote its history (a force-push), the last commit both sides
// agreed on isn't in it any more, so there's nothing to merge with: it stops at
// "rewritten" until the owner picks: re-base this copy's own commits on top of
// upstream's, or take upstream's and drop them.
//
// When upstream doesn't answer, the repo is "down" since then and everything
// else carries on: edits, commits, branches, agents. The cron tries again,
// backing off to every 15 minutes, and once upstream answers it catches up by
// itself. When both sides changed the same lines it stops at a "clash" and
// changes nothing until the owner picks a side for those files: theirs or ours.
//
// Where git truth lives (users.git_truth, PUT /api/me {git_truth}) settles those
// stops without asking: "github" takes upstream's side of a clash or a rewrite;
// "codesplitter" keeps the side here, edits and all, and re-bases this copy's
// commits on a rewritten upstream; "artifact" does the same for commits but still
// stops for edits that aren't committed yet. "ask", the default, always stops. A
// pick sent with the sync beats it. Nobody's commits are lost either way: what one
// side drops stays in its own git (this copy's, under refs/kept/<branch>/<ms>)
// and, here, every line keeps its history.
//
// Which side leads is per mirror (#464, repos.mirror_primary, POST .../mirror
// {primary}). "upstream", the default, is GitHub-first: hear from it, then push.
// "here" makes this machine's bare repo the source of truth and upstream its
// backup: a sync with commits waiting pushes them first, and only fetches and
// merges when upstream moved too (the push is turned away). A clash then still
// stops, with Keep mine as the pick the Upstream panel offers first.
//
// Commits that go upstream carry this machine's git identity (user.name and
// user.email), with a Co-authored-by trailer when a handle like agent-claude made
// them (archive.ts). A repo with private lines is "held": its git has them blank,
// so it pulls but never pushes. Unless the owner says to push the crew's copy
// (real text): then that's the git kept in step with upstream, and the repo's
// own git follows it file by file, its private-lined files left as they are, so
// none of upstream's objects (which hold the real text by then) land in it.
// Held back again after that, the crew's copy stays the one that pulls; it just
// isn't pushed.
//
// A pull-only mirror (#1009, repos.mirror_pull_only, POST .../mirror {pullOnly})
// is one-way: syncs hear from upstream and merge, but never push (a copy ahead
// of upstream settles as "held"), merged branches' upstream branches are left be,
// and the branch and tag push routes answer 409. For a mirror kept for local CI.
//
//   POST /api/mirrors {url, name?, visibility?, pullOnly?, path?, branch?}  clone any git remote as a mirror you own (desktop
//        only); with a path (or a GitHub .../tree/<branch>/<path> URL), one folder of it, as a repo of its own (folder-mirror.ts)
//   GET  /api/repos/:o/:r/mirror                 where it stands with upstream
//   POST /api/repos/:o/:r/mirror {resolve?, pushCrew?}
//        (owner) sync now; settle a clash with "mine" or "upstream", rewritten history with
//        "rebase" or "upstream"; pushCrew true sends the crew's copy upstream, false holds it;
//        primary "here" or "upstream" says which side leads; pullOnly true never pushes
//   GET|POST /api/repos/:o/:r/mirror/branches[/:b/pull|push]  branches both ways (see "Branches" below)
//   GET|POST /api/repos/:o/:r/mirror/turn       a dug fork, turned into a mirror (see the end)

import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { asGit, endsOf, fileDoc, fileIds, handleFor, MAX_BYTES, MAX_LINES, materialize, toFile } from "./archive.ts";
import { handleRead, type GitRead } from "./git-read.ts";
import { fromDisk } from "./agent-run.ts";
import { GIT_BOT, GIT_EMAIL_DOMAIN, NOTES_REF } from "./git.ts";
import { branchAndPath, githubToken, parseFolder, parseRepo } from "./github.ts";
import { branchEdited, checkSettings, DONE, postOrder, refChecks, startChecks, upstreamMoved, upstreamTaken } from "./checks.ts";
import { backupsOf, backupSoon, runBackups } from "./backups.ts";
import { carries, diffToOps, merge3 } from "./sync.ts";
import { branchNameError, fail, json, NAME, need, type Env, readBody } from "./env.ts";
import type { ErrorTag } from "./openapi.ts";
import { readJson } from "@rustybuns/util/http";
import { arr, bool, check, obj, oneOf, opt, raw, str, type Of } from "@rustybuns/util/guard";
import { repoRow } from "./repos.ts";
import { FileTexts, MAX_TEXT, type Doc } from "./lines.ts";
import { depsRef, depsSubject, depsTree, folderPath, graft, sendBranch, sourceRef, split, splitFromRef, workspaceDeps } from "./folder-mirror.ts";
import { indexFile, unindexFile } from "./search.ts";
import { byVersion, tagNameError } from "./tags.ts";

/** How often a mirror that's in step looks again, and the longest a failing one waits. */
export const EVERY = 5 * 60_000, MAX_WAIT = 15 * 60_000;

/** One ref a push to the desktop's git asks to move (shell-bun's RefUpdate): all zeros for a ref made or deleted. */
type RefUpdate = { ref: string; old: string; new: string };
/** The desktop's Artifacts: bare repos on this machine (shell-bun's LocalArtifacts). */
interface LocalGit { path(name: string): string; remote(name: string): string; stamp(p: string, o: { description?: string; source?: string }): void; onPush?: (name: string) => unknown; beforePush?: (name: string, updates: RefUpdate[]) => Promise<{ ref: string; why: string }[]>; beforeFetch?: (name: string) => unknown; importing?: Promise<unknown> }
const isLocalGit = (a: unknown): a is LocalGit =>
  typeof a === "object" && a !== null && "path" in a && typeof a.path === "function" && "stamp" in a && typeof a.stamp === "function";
export const localGit = (env: Env): LocalGit | null => {
  const a: unknown = env.ARTIFACTS;
  return isLocalGit(a) && typeof Bun !== "undefined" ? a : null;
};
/** Mirrors need git on this machine to fetch and push: the desktop, not Cloudflare. */
export const mirrorsOn = (env: Env) => !!localGit(env);

export type Run = { code: number; out: string; err: string };
export async function git(args: string[], cwd?: string, env: Record<string, string> = {}, timeout = 120_000): Promise<Run> {
  // A repo whose clone hasn't landed (or failed) is a failed run, not a throw: Bun
  // reports a missing cwd as ENOENT spawning git, which reads as git missing (#887).
  if (cwd && !existsSync(cwd)) return { code: 128, out: "", err: `no git at ${cwd}` };
  const p = Bun.spawn(["git", ...args], {
    cwd, stdout: "pipe", stderr: "pipe", timeout,
    // Never wait on a prompt: a remote that wants a password it doesn't have is a failed try.
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? "ssh -o BatchMode=yes -o ConnectTimeout=15", ...env },
  });
  const s = await settle(p);
  // Named by its command, never its whole argv: a mirror's URL can carry a password.
  const cmd = args.find((a, i) => !a.startsWith("-") && !["-c", "-C"].includes(args[i - 1] ?? "")) ?? "";
  const lost = s.code === null ? `git ${cmd} finished, but its exit was never heard` : !s.out || !s.err ? `git ${cmd} exited ${s.code}, but its output never closed` : null;
  if (lost) { console.warn(`${lost}: taken as a failed run (#7155)`); return { code: s.code || 1, out: "", err: lost }; }
  // Decoded as Response.text() did: a leading BOM is dropped (git-ends.test.ts pushes a file that starts with one).
  const text = (b: Buffer | null) => (b ? new TextDecoder().decode(b) : "");
  return { code: s.code ?? 1, out: text(s.out), err: text(s.err).trim() };
}

/** How long a process's exit, or the end of its output, may lag the other. */
const LAG = 2_000;
/**
 * A spawned process's exit code and output. Now and then Bun never hears one of the two (#7155: on CI a git exited
 * 0 with its pipes never closing, and another stayed a zombie with its pipes closed, and a push's landing, with
 * every branch read queued behind it, waited for good). So whichever comes first, the other gets LAG: then it's
 * null, the pipes close and the process is killed. shell-bun's gitHttp keeps a copy (this file is in the Worker
 * bundle, which can't import that package).
 */
async function settle(p: { pid: number; exited: Promise<number>; stdout: ReadableStream<Uint8Array>; stderr: ReadableStream<Uint8Array>; kill(): void }) {
  const out = drain(p.stdout), err = drain(p.stderr), output = Promise.all([out.bytes, err.bytes]);
  // Bun can miss both for a child that has finished (it stays a zombie): neither heard, the system is asked now and then.
  let poll: ReturnType<typeof setInterval> | undefined;
  const gone = new Promise<void>((ok) => { poll = setInterval(() => { if (!stillRuns(p.pid)) ok(); }, LAG); });
  await Promise.race([p.exited, output, gone]);
  clearInterval(poll);
  let late: ReturnType<typeof setTimeout> | undefined;
  const missed = new Promise<null>((ok) => { late = setTimeout(() => { out.stop(); err.stop(); ok(null); }, LAG); });
  const [code, [o, e]] = await Promise.all([Promise.race([p.exited, missed]), output]);
  clearTimeout(late);
  if (code === null) p.kill();
  return { code, out: o, err: e };
}
/** Whether process `pid` still runs: asked of ps, which spawnSync waits on itself, so its answer can't be missed. A zombie has finished; with no ps to ask (Windows), it runs. */
function stillRuns(pid: number) {
  try {
    const r = Bun.spawnSync(["ps", "-o", "stat=", "-p", String(pid)], { stdout: "pipe", stderr: "ignore" });
    return r.exitCode === 0 && !r.stdout.toString().trim().startsWith("Z");
  } catch { return true; }
}
/** A pipe's bytes, or null once stop() gives up on it. */
function drain(s: ReadableStream<Uint8Array>) {
  const reader = s.getReader(), parts: Uint8Array[] = [];
  let stopped = false;
  const bytes = (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (stopped) return null;
      if (done || !value) return Buffer.concat(parts);
      parts.push(value);
    }
  })();
  return { bytes, stop() { stopped = true; reader.cancel().catch(() => {}); } };
}
async function must(args: string[], cwd?: string, env?: Record<string, string>) {
  const r = await git(args, cwd, env);
  if (r.code) throw new Error(r.err || `git ${args[0]} exited ${r.code}`);
  return r.out.trim();
}
export const isAncestor = async (dir: string, a: string, b: string) => (await git(["merge-base", "--is-ancestor", a, b], dir)).code === 0;
/** A file's text at a commit, or null when it isn't there. */
const show = async (dir: string, rev: string, path: string) => { const r = await git(["cat-file", "blob", `${rev}:${path}`], dir); return r.code ? null : r.out; };
/** The desktop's bare repo as a GitRead (git-read.ts). */
const dirRead = (dir: string): GitRead => ({
  tip: async (branch) => { const t = await git(["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], dir); return t.code ? null : t.out.trim() || null; },
  descends: (from, tip) => isAncestor(dir, from, tip),
  changed: async (from, to) => (await must(["diff", "--name-only", "-z", "--no-renames", from ?? EMPTY_TREE, to], dir)).split("\0").filter(Boolean),
  show: async (commit, path) => commit ? show(dir, commit, path) : null,
  subject: (commit) => must(["log", "-1", "--format=%s", commit], dir),
});
/** A repo's own git, to land pushes from: the desktop's bare repo, else (Cloudflare) its Artifacts handle (#5699). */
async function gitRead(env: Env, owner: string, repo: string, artifact: string): Promise<GitRead | null> {
  const lg = localGit(env);
  if (lg) return dirRead(lg.path(artifact));
  const h = await handleFor(env, owner, repo).catch(() => null);
  return h ? handleRead(h.handle) : null;
}

/** A remote as it's shown: any user:password in it left out. */
export const shownUrl = (url: string) => url.replace(/^([a-z+]+:\/\/)[^@/]+@/i, "$1");

/**
 * What git needs to talk to `url`: give up on a stalled transfer instead of
 * hanging, and for GitHub the token this host has (the one digs use), passed
 * through the environment so it's never in argv or the repo's config. Other
 * remotes use this machine's own credential helper or ssh keys.
 */
async function remoteEnv(env: Env, owner: string, url: string) {
  const conf: [string, string][] = [["http.lowSpeedLimit", "1000"], ["http.lowSpeedTime", "20"]];
  if (/^https:\/\/github\.com\//i.test(url)) {
    const t = await githubToken(env, owner).catch(() => null);
    if (t) conf.push(["http.https://github.com/.extraHeader", `Authorization: Basic ${btoa(`x-access-token:${t.token}`)}`]);
  }
  return Object.fromEntries([["GIT_CONFIG_COUNT", String(conf.length)], ...conf.flatMap(([k, v], i) => [[`GIT_CONFIG_KEY_${i}`, k], [`GIT_CONFIG_VALUE_${i}`, v]])]);
}

let identity: { name: string; email: string } | null | undefined;
/** This machine's git identity (user.name and user.email), or null when it has none. */
export function gitIdentity() {
  if (identity === undefined) {
    const get = (k: string) => { try { return Bun.spawnSync(["git", "config", "--get", k], { stderr: "ignore", env: process.env }).stdout.toString().trim(); } catch { return ""; } };
    const name = get("user.name"), email = get("user.email");
    identity = name && email ? { name, email } : null;
  }
  return identity;
}
export const authorEnv = (): Record<string, string> => {
  const id = gitIdentity() ?? { name: "codesplitter", email: `${GIT_BOT}@${GIT_EMAIL_DOMAIN}` };
  return { GIT_AUTHOR_NAME: id.name, GIT_AUTHOR_EMAIL: id.email, GIT_COMMITTER_NAME: id.name, GIT_COMMITTER_EMAIL: id.email };
};

/** Who a mirror's commits are by, as git and upstream see them: this machine's git identity. Null for any other repo. */
export async function mirrorIdentity(env: Env, owner: string, repo: string) {
  if (!mirrorsOn(env)) return null;
  const r = await repoRow(env, owner, repo, "mirror_url");
  return r?.mirror_url ? gitIdentity() : null;
}

interface Row { owner: string; name: string; artifact: string; branch: string | null; crew_artifact: string | null; mirror_push_crew: number | null; mirror_primary: string | null; mirror_pull_only: number | null; mirror_push_out: number | null; mirror_path: string | null; mirror_url: string; mirror_fails: number | null; mirror_down_since: number | null; upstream_commit: string | null }
const row = (env: Env, owner: string, repo: string) =>
  repoRow<Row>(env, owner, repo, "owner, name, artifact, branch, crew_artifact, mirror_push_crew, mirror_primary, mirror_pull_only, mirror_push_out, mirror_path, mirror_url, mirror_fails, mirror_down_since, upstream_commit", { mirrored: true });

type State = "ok" | "down" | "refused" | "clash" | "held" | "rewritten";
export type Resolve = "mine" | "upstream" | "rebase";
export const PRIMARIES = ["upstream", "here"] as const;
export type Primary = typeof PRIMARIES[number];
const primaryOf = (v: unknown): Primary => v === "here" ? "here" : "upstream";
/** How a mirror moves commits: "out" pushes and never pulls (push-out), "both" is two-way, "pull" pulls and never pushes. */
export const MODES = ["out", "both", "pull"] as const;
export type Mode = typeof MODES[number];
export const TRUTHS = ["ask", "codesplitter", "artifact", "github"] as const;
export type Truth = typeof TRUTHS[number];

/** Where `owner` says git truth lives (users.git_truth): whose side a sync takes when nobody picked. */
async function truthOf(env: Env, owner: string): Promise<Truth> {
  const u = await env.DB.prepare("SELECT git_truth FROM users WHERE name = ?").bind(owner).first<{ git_truth: string | null }>();
  const t = u?.git_truth;
  return TRUTHS.includes(t as Truth) ? t as Truth : "ask";
}

/**
 * Whether the crew's copy is the git kept in step with upstream: when the owner
 * pushes it, and once it has gone up, while it's held back again too. Upstream
 * has private lines' real text by then (the last commit both sides agreed on
 * isn't in the repo's own git), so the repo's own git keeps following the crew's
 * copy file by file rather than merging upstream's commits, and nothing's pushed.
 */
async function crewSynced(lg: LocalGit, r: { artifact: string; crew_artifact: string | null; mirror_push_crew: number | null; upstream_commit: string | null }) {
  if (!r.crew_artifact) return false;
  if (r.mirror_push_crew) return true;
  return !!r.upstream_commit && (await git(["cat-file", "-e", `${r.upstream_commit}^{commit}`], lg.path(r.artifact))).code !== 0;
}
/** The git that's kept in step with upstream: the crew's copy (see crewSynced), else the repo's own. */
const syncedDir = async (lg: LocalGit, r: Parameters<typeof crewSynced>[1]) => lg.path(await crewSynced(lg, r) ? r.crew_artifact! : r.artifact);

/** What a push upstream turned away says to the person, in plain words. */
const PUSH_SAYS = {
  refused: "upstream turned the push away: the sign-in this mirror uses may not write to that branch",
  down: "upstream didn't take the push, so it tries again shortly",
} as const;
/** Git's words for a push turned away because of who we are (no rights, a protected branch): refused, not down. */
const REFUSED = /\b40[13]\b|denied|permission|not allowed|protected branch|authentication|forbidden/i;
/** A push that failed: refused or down, with git's own words along for the log only. */
const turnedAway = (said: string) => ({ state: REFUSED.test(said) ? "refused" as const : "down" as const, git: said });

/** A push-out mirror's push turned away because upstream has commits this copy doesn't: it never pulls them by itself. */
const PUSH_OUT_MOVED = (who: string) =>
  `${who} has commits this copy doesn't, so it didn't take the push. Push-out never pulls: switch to two-way for one sync to take them, then back`;

/**
 * Why main's `tip` can't go out yet, or null when it can (push-out mirrors): with checks running on this
 * machine, every one of ours on that commit has to have passed. None yet? They're started, and it waits.
 * Checks not run here: nothing to wait for (the Upstream panel says it goes out untested).
 */
async function checksGate(env: Env, owner: string, repo: string, tip: string): Promise<string | null> {
  const s = await checkSettings(env, owner, repo);
  if (!s.here) return null;
  const c = await refChecks(env, owner, repo, "main"), short = tip.slice(0, 7);
  const ours = c.sha === tip ? c.runs.filter((x) => x.runner !== "github") : [];
  if (!ours.length) {
    await startChecks(env, owner, repo, "main", tip, owner);
    return `waiting for this machine's checks on ${short} before it goes out`;
  }
  const red = ours.filter((x) => DONE.has(x.status) && x.status !== "passed").map((x) => x.name);
  if (red.length) return `${red.join(", ")} failed here on ${short}, so it doesn't go out: the next commit that passes does`;
  if (ours.some((x) => !DONE.has(x.status))) return `waiting for this machine's checks on ${short} before it goes out`;
  return null;
}

/**
 * A try that didn't work: say why, and back off (1, 2, 4… minutes, up to MAX_WAIT). `error` is what the person reads, a plain
 * sentence; `gitSaid` is git's own words, which only the log keeps (the hide-git mission).
 */
async function failed(env: Env, r: Row, state: Exclude<State, "ok">, error: string, clash: string[] = [], gitSaid = "") {
  if (gitSaid) console.warn(`mirror ${r.owner}/${r.name} ${state}: ${gitSaid.slice(0, 2000)}`);
  const fails = (r.mirror_fails ?? 0) + 1, now = Date.now();
  const downSince = state === "down" ? r.mirror_down_since ?? now : null;
  await env.DB.prepare("UPDATE repos SET mirror_state = ?, mirror_error = ?, mirror_clash = ?, mirror_down_since = ?, mirror_fails = ?, mirror_next_at = ? WHERE owner = ? AND name = ?")
    .bind(state, error.slice(0, 2000), clash.length ? JSON.stringify(clash) : null, downSince, fails, now + Math.min(MAX_WAIT, 60_000 * 2 ** (fails - 1)), r.owner, r.name).run();
  return state;
}

/** In step: upstream is at `tip`, and so are we (or we're ahead and it's held). `took`: main here took upstream's commits on the way. */
async function settled(env: Env, r: Row, tip: string, state: "ok" | "held" = "ok", error: string | null = null, took = false) {
  const now = Date.now();
  await env.DB.prepare("UPDATE repos SET mirror_state = ?, mirror_error = ?, mirror_clash = NULL, mirror_down_since = NULL, mirror_fails = 0, mirror_synced_at = ?, mirror_next_at = ?, upstream_commit = ? WHERE owner = ? AND name = ?")
    .bind(state, error, now, now + EVERY, tip, r.owner, r.name).run();
  // GitHub runs its Actions on upstream's new tip: watch for the results (checks.ts).
  if (tip !== r.upstream_commit) await upstreamMoved(env, r.owner, r.name, "main", tip);
  // Upstream's code is on main here now, untested here: our own checks run on main as the repo's own git has it.
  if (took) {
    const lg = localGit(env), main = lg && await git(["rev-parse", `refs/heads/${r.branch ?? "main"}`], lg.path(r.artifact));
    if (main && !main.code) await upstreamTaken(env, r.owner, r.name, "main", main.out.trim());
  }
  return state;
}

/** Something moved under this try (a commit here, a push upstream): go again on the next tick, as things stand. */
async function again(env: Env, r: Row) {
  await env.DB.prepare("UPDATE repos SET mirror_next_at = ? WHERE owner = ? AND name = ?").bind(Date.now(), r.owner, r.name).run();
  const s = await repoRow(env, r.owner, r.name, "mirror_state");
  return (s?.mirror_state ?? "ok") as State;
}

/** Each repo syncs (or moves a branch) one try at a time; a second ask waits for the first. */
const running = new Map<string, Promise<unknown>>();
function serial<T>(owner: string, repo: string, run: () => Promise<T>): Promise<T> {
  const key = `${owner}/${repo}`;
  const next = (running.get(key) ?? Promise.resolve()).catch(() => {}).then(run);
  running.set(key, next);
  next.finally(() => { if (running.get(key) === next) running.delete(key); }).catch(() => {});
  return next;
}
/** One sync: the default branch (step), then the branches that follow upstream ones. */
export function syncMirror(env: Env, owner: string, repo: string, o: { resolve?: Resolve; ask?: boolean } = {}): Promise<State | null> {
  return serial(owner, repo, async () => {
    const state = await step(env, owner, repo, o);
    // Push-out never hears from upstream, its branches included.
    const out = !!(await row(env, owner, repo))?.mirror_push_out;
    if ((state === "ok" || state === "held") && !out) {
      await openPullBranches(env, owner, repo).catch(() => {});
      await followBranches(env, owner, repo).catch(() => {});
    }
    const { pruneWorktrees } = await import("./worktrees.ts");
    await pruneWorktrees(env, owner, repo).catch(() => {});
    // What the sync took in, the backups get too.
    await runBackups(env, owner, repo).catch(() => {});
    return state;
  });
}

/** After a commit: copy it to the backups and try to hand it upstream now, without making the caller wait. */
export async function kickMirror(env: Env, owner: string, repo: string) {
  if (!mirrorsOn(env)) return;
  if (await row(env, owner, repo)) syncMirror(env, owner, repo).catch(() => {});
  else backupSoon(env, owner, repo);
}

/** The cron: every mirror whose turn has come, one after another. */
export async function syncDue(env: Env, now = Date.now()) {
  if (!mirrorsOn(env)) return;
  const { results } = await env.DB.prepare("SELECT owner, name FROM repos WHERE mirror_url IS NOT NULL AND (mirror_next_at IS NULL OR mirror_next_at <= ?)").bind(now).all<{ owner: string; name: string }>();
  for (const { owner, name } of results) await syncMirror(env, owner, name).catch(() => null);
}

async function step(env: Env, owner: string, repo: string, o: { resolve?: Resolve; ask?: boolean }): Promise<State | null> {
  const r = await row(env, owner, repo), lg = localGit(env);
  if (!r || !lg) return null;
  const crew = await crewSynced(lg, r), held = !!r.crew_artifact && !r.mirror_push_crew;
  const dir = lg.path(crew ? r.crew_artifact! : r.artifact), branch = r.branch ?? "main", heads = `refs/heads/${branch}`, up = `refs/upstream/${branch}`;
  const net = await remoteEnv(env, owner, r.mirror_url);
  /** Push our branch upstream, never forced: null when it went, "moved" when upstream has commits we don't, else why not. */
  const push = async (from = heads) => {
    const p = await git(["push", "--porcelain", r.mirror_url, `${from}:${heads}`], dir, net);
    if (!p.code) return null;
    const said = [p.err, p.out].filter(Boolean).join("\n");
    if (/\[rejected\]|non-fast-forward|fetch first/.test(said)) return "moved" as const;
    return turnedAway(said);
  };
  /**
   * A fork turned into a mirror goes up as every mirror commit does (#4771): before its first push, its own
   * commits (all but upstream's `theirs`) are made again as this machine's git identity's. `sent` is the tip
   * to push; `pushed` is for once upstream took it: only then does the branch here move onto the new commits,
   * so a push that's turned away leaves this copy as it was.
   */
  const stamp = async (tip: string, theirs: string) => {
    const from = (await git(["rev-parse", "--verify", "--quiet", turnedRef(branch)], dir)).out.trim(), id = gitIdentity();
    const s = from && id ? await restamp(dir, tip, [from, theirs], owner, id) : { tip, map: new Map<string, string>() };
    const pushed = async () => {
      await must(["update-ref", up, s.tip], dir);
      if (s.tip === tip) return void await git(["update-ref", "-d", turnedRef(branch)], dir);
      // A commit landed on the old tip meanwhile: the marker stays, and the next round makes the same new commits again.
      if ((await git(["update-ref", heads, s.tip, tip], dir)).code) return;
      await git(["update-ref", `refs/kept/${branch}/${Date.now()}`, tip], dir);
      await carryNotes(dir, s.map);
      // The app's baseline for pushes from outside (landPushes) is the same commit, made again.
      if (!crew) await env.DB.prepare("UPDATE repos SET git_seen = ? WHERE owner = ? AND name = ? AND git_seen = ?").bind(s.tip, owner, repo, tip).run();
      await git(["update-ref", "-d", turnedRef(branch)], dir);
    };
    return { sent: s.tip, pushed };
  };
  try {
    // Commits pushed to this git from outside reach the files open here first (#773).
    if (!crew) await landPushes(env, owner, repo);
    // Push-out: this machine leads and upstream only receives. Nothing is fetched or merged, ever.
    if (r.mirror_push_out && !held && !crew && !r.mirror_path) {
      const tip = await must(["rev-parse", heads], dir), last = (await git(["rev-parse", "--verify", "--quiet", up], dir)).out.trim();
      const known = last || r.upstream_commit || tip;
      if (last === tip) return settled(env, r, tip);
      const wait = await checksGate(env, owner, repo, tip);
      if (wait) return settled(env, r, known, "held", wait);
      const { sent, pushed } = await stamp(tip, last);
      const p = await push(sent);
      if (!p) { await pushed(); return settled(env, r, sent); }
      if (p === "moved") return settled(env, r, known, "held", PUSH_OUT_MOVED(hostName(r.mirror_url)));
      return failed(env, r, p.state, PUSH_SAYS[p.state], [], p.git);
    }
    // This copy leads: commits waiting on top of what upstream last had go up before anything's fetched.
    // Upstream moved meanwhile? The push is turned away, and the usual fetch, merge and push follow.
    if (primaryOf(r.mirror_primary) === "here" && !held && !crew && !r.mirror_pull_only && !r.mirror_path) {
      const known = await git(["rev-parse", "--verify", "--quiet", up], dir), tip = await must(["rev-parse", heads], dir), last = known.out.trim();
      if (!known.code && last !== tip && await isAncestor(dir, last, tip)) {
        const { sent, pushed } = await stamp(tip, last);
        const p = await push(sent);
        if (!p) { await pushed(); return settled(env, r, sent); }
        if (p !== "moved") return failed(env, r, p.state, PUSH_SAYS[p.state], [], p.git);
      }
    }
    // The crew's copy was forked from the repo's own git, which may have synced upstream since: fetch that agreed commit from it.
    const has = async (c: string) => (await git(["cat-file", "-e", `${c}^{commit}`], dir)).code === 0;
    if (crew && r.upstream_commit && !(await has(r.upstream_commit))) await git(["fetch", "--quiet", "--no-tags", lg.path(r.artifact), r.upstream_commit], dir);
    const agreed = r.upstream_commit && await has(r.upstream_commit) ? r.upstream_commit : null;

    // 1. Hear from upstream. Only what's newer than the last commit both sides agreed on (a week's
    // slack, for clocks): a force-pushed history shares nothing with this copy, and fetched in full
    // it's all of upstream's past, when re-basing needs only its new tip. A fast-forward stops at
    // the agreed commit all the same. Upstream wound back past that is fetched the plain way.
    const since = agreed && Number(await must(["log", "-1", "--format=%ct", agreed], dir)) - 7 * 86_400;
    // A folder mirror fetches upstream's whole branch beside it, and splits the folder's commits out of it (folder-mirror.ts).
    const into = r.mirror_path ? sourceRef(branch) : up;
    const fetch = (limit: string[]) => git(["fetch", "--quiet", "--no-tags", ...limit, r.mirror_url, `+${heads}:${into}`], dir, net);
    let f = await fetch(since ? [`--shallow-since=${since}`] : []);
    if (since && f.code && /shallow|bad object/i.test(f.err)) f = await fetch([]);   // a shallow upstream lacks what --shallow-since asks for
    if (f.code) return failed(env, r, "down", "upstream didn't answer, so it tries again shortly", [], f.err);
    if (r.mirror_path) {
      const source = await must(["rev-parse", into], dir), last = (await git(["rev-parse", "--verify", "--quiet", splitFromRef(branch)], dir)).out.trim();
      if (last !== source) {
        // Upstream rewrote its history past the last commit split: start the folder's over, and the sync sees it as rewritten.
        const from = last && await isAncestor(dir, last, source) ? last : null;
        const tip = await split(git, dir, r.mirror_path, from, source, from ? await must(["rev-parse", up], dir) : null);
        if (!tip) return failed(env, r, "clash", `upstream's ${branch} has no ${r.mirror_path} any more`);
        await must(["update-ref", up, tip], dir);
        await must(["update-ref", splitFromRef(branch), source], dir);
        await keepDeps(dir, r.mirror_path, branch, source);
      }
    }
    let theirs = await must(["rev-parse", up], dir), ours = await must(["rev-parse", heads], dir);
    const before = ours;

    // Upstream rewrote its history when the last commit both sides agreed on isn't in it any more.
    const rewritten = !!agreed && agreed !== theirs && !(await isAncestor(dir, agreed, theirs));
    const whose = "upstream's history was rewritten (a force-push), so there's nothing to merge with";

    // 2. Take what upstream has that we don't.
    if (rewritten || (ours !== theirs && !(await isAncestor(dir, theirs, ours)))) {
      // Nobody picked a side for this sync: the owner's standing one, where they said git truth lives.
      // Unless it's asked to ask (a fork's first sync as a mirror): then a clash or a rewrite stops.
      const truth = o.resolve || o.ask ? "ask" : await truthOf(env, owner);
      const resolve: Resolve | undefined = o.resolve ?? (truth === "github" ? "upstream" : truth === "ask" ? undefined : rewritten ? "rebase" : "mine");
      let tip = theirs, clash: string[] = [], live: "mine" | "upstream" | undefined = resolve === "rebase" ? undefined : resolve;
      if (rewritten) {
        // Re-base: this copy's own commits, replayed on upstream's. Or take upstream's and let them go.
        if (resolve !== "rebase" && resolve !== "upstream") return failed(env, r, "rewritten", whose);
        if (resolve === "rebase") {
          const re = await replay(dir, ours, [agreed, theirs], theirs);
          if ("clash" in re) return failed(env, r, "rewritten", `${whose}, and replaying this copy's commits on it clashed`, re.clash);
          [tip, live] = [re.tip, "mine"];
        }
      } else if (!(await isAncestor(dir, ours, theirs))) {
        const m = await git(["merge-tree", "--write-tree", "--name-only", "--no-messages", ours, theirs], dir);
        if (m.code > 1) {
          // No common history to merge on, and no agreed commit to tell which commits are ours: all that's left is upstream's.
          if (resolve !== "upstream") return failed(env, r, "rewritten", whose, [], m.err);
        } else {
          const [tree, ...files] = m.out.trim().split("\n");
          let merged = tree!;
          if (m.code === 1) {
            clash = [...new Set(files.filter(Boolean))];
            if (live !== "mine" && live !== "upstream") return failed(env, r, "clash", "upstream and this copy changed the same lines", clash);
            merged = await pick(dir, merged, clash, live === "mine" ? ours : theirs);
          }
          tip = await must(["commit-tree", merged, "-p", ours, "-p", theirs, "-m", `Merge ${shownUrl(r.mirror_url)} ${branch}`], dir, authorEnv());
        }
      }
      // Files open here get upstream's changes as line edits, before git moves, so a catalogue never undoes them.
      // Git truth in the artifact speaks for commits only: edits not committed yet still ask.
      const changes = await liveChanges(env, owner, repo, dirRead(dir), ours, tip, truth === "artifact" && !rewritten ? undefined : live);
      if (changes.clash.length) return failed(env, r, "clash", "edits here that aren't committed yet touch the same lines upstream changed", changes.clash);
      for (const p of changes.plans) await land(env, owner, repo, p, tip);
      // Taking upstream's history drops this copy's commits from the branch, not from git: a ref keeps them.
      const dropped = !(await isAncestor(dir, ours, tip));
      // A catalogue that landed meanwhile moved the branch: take it from the top next round.
      if ((await git(["update-ref", heads, tip, ours], dir)).code) return again(env, r);
      if (!crew) await env.DB.prepare("UPDATE repos SET git_seen = ? WHERE owner = ? AND name = ? AND git_seen = ?").bind(tip, owner, repo, ours).run();
      if (dropped) await git(["update-ref", `refs/kept/${branch}/${Date.now()}`, ours], dir);
      ours = tip;
    }
    // The crew's copy moved: the repo's own git takes the same files, all but the private-lined ones.
    if (crew && ours !== before) await follow(env, r, lg, dir, before, ours);

    // 3. Hand upstream what we have that it doesn't.
    if (ours !== theirs && !(await isAncestor(dir, ours, theirs))) {
      if (held) return settled(env, r, theirs, "held", "this repo has private lines, and its git holds them blank, so nothing goes upstream", ours !== before);
      if (r.mirror_pull_only) return settled(env, r, theirs, "held", "this mirror is pull-only, so nothing goes upstream", ours !== before);
      if (r.mirror_path) return send(env, r, dir, net, theirs, ours, ours !== before);
      const { sent, pushed } = await stamp(ours, theirs);
      const p = await push(sent);
      // Upstream moved since the fetch: the next round merges it in, then pushes.
      if (p === "moved") return again(env, r);
      if (p) return failed(env, r, p.state, PUSH_SAYS[p.state], [], p.git);
      await pushed();
      theirs = ours = sent;
    }
    return settled(env, r, theirs, "ok", null, ours !== before);
  } catch (e) {
    return failed(env, r, "clash", "the sync stopped partway, so it tries again shortly", [], String((e as Error).message ?? e));
  }
}

/**
 * A folder mirror's work, sent up (folder-mirror.ts): this copy's tree under the folder's path on upstream's tip, as one
 * commit on its own branch for a pull request. Upstream's main never takes it from here. Held until upstream merges it;
 * when upstream's folder already reads as this copy's, there's nothing to send and it's in step. A send replaces only
 * the commit this copy sent last (refs/folder-sent/<name>, a lease): the same tree again isn't pushed, and a commit
 * someone else added to that branch upstream stays, with this copy's newer work waiting until it's merged or gone.
 */
async function send(env: Env, r: Row, dir: string, net: Record<string, string>, theirs: string, ours: string, took: boolean) {
  const branch = r.branch ?? "main", source = await must(["rev-parse", sourceRef(branch)], dir);
  const tree = await graft(git, dir, r.mirror_path!, source, ours);
  if (!tree) return settled(env, r, theirs, "ok", null, took);
  const to = sendBranch(r.name), sent = `refs/folder-sent/${r.name}`;
  const gh = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(r.mirror_url)?.[1];
  const held = `sent up as branch ${to}${gh ? `: open a pull request at https://github.com/${gh}/compare/${branch}...${to}` : ", for a pull request"}`;
  const ls = await git(["ls-remote", "--heads", r.mirror_url, `refs/heads/${to}`], dir, net);
  if (ls.code) { const t = turnedAway(ls.err); return failed(env, r, t.state, PUSH_SAYS[t.state], [], t.git); }
  const there = ls.out.trim().split(/\s/)[0] || "", last = (await git(["rev-parse", "--verify", "--quiet", sent], dir)).out.trim();
  if (there && there === last && tree === await must(["rev-parse", `${last}^{tree}`], dir)) return settled(env, r, theirs, "held", held, took);
  if (there && there !== last) return settled(env, r, theirs, "held", `someone else added to upstream's branch ${to}, so this copy's newer work waits rather than replace it: merge or delete that branch upstream`, took);
  const subjects = (await must(["log", "--format=- %s", `${theirs}..${ours}`, "--no-merges"], dir)).split("\n").filter(Boolean).slice(0, 50);
  const c = await must(["commit-tree", tree, "-p", source, "-m", `${r.name}: ${r.mirror_path} from codeSplitter\n\n${subjects.join("\n")}`], dir, authorEnv());
  // The branch is this copy's own proposal: a new send replaces the last one, and only that. Upstream's main is never pushed.
  const p = await git(["push", "--porcelain", `--force-with-lease=refs/heads/${to}:${there}`, r.mirror_url, `+${c}:refs/heads/${to}`], dir, net);
  if (p.code) {
    const said = [p.err, p.out].filter(Boolean).join("\n");
    if (/\[rejected\]|stale info/.test(said)) return again(env, r);
    const t = turnedAway(said);
    return failed(env, r, t.state, PUSH_SAYS[t.state], [], t.git);
  }
  await must(["update-ref", sent, c], dir);
  return settled(env, r, theirs, "held", held, took);
}

/**
 * Replay the commits in `ours` that aren't in any of `not`, oldest first, on
 * top of `onto`: each one's diff applied three ways in a throwaway index, kept
 * with its author and message. Merges are skipped (what they brought in is
 * upstream's), and so is a commit upstream already has. A diff that won't apply
 * is a clash, in that commit's files.
 */
async function replay(dir: string, ours: string, not: (string | null)[], onto: string): Promise<{ tip: string } | { clash: string[] }> {
  const commits = (await must(["rev-list", "--reverse", "--no-merges", ours, ...not.flatMap((c) => (c ? [`^${c}`] : []))], dir)).split("\n").filter(Boolean);
  const tmp = join(tmpdir(), `codesplitter-replay-${crypto.randomUUID()}`), e = { GIT_INDEX_FILE: `${tmp}.index` };
  let tip = onto;
  try {
    for (const c of commits) {
      await Bun.write(`${tmp}.patch`, (await git(["diff-tree", "-p", "--binary", "--full-index", "--root", c], dir)).out.replace(/^[0-9a-f]{40}\n/, ""));
      await must(["read-tree", tip], dir, e);
      if ((await git(["apply", "--cached", "--3way", `${tmp}.patch`], dir, e)).code) return { clash: (await must(["diff-tree", "--no-commit-id", "--name-only", "-r", "--root", c], dir)).split("\n").filter(Boolean) };
      const tree = await must(["write-tree"], dir, e);
      if (tree === await must(["rev-parse", `${tip}^{tree}`], dir)) continue;
      const [name, email, date, message] = (await must(["log", "-1", "--format=%an%x00%ae%x00%aI%x00%B", c], dir)).split("\0");
      const by = { ...authorEnv(), GIT_AUTHOR_NAME: name!, GIT_AUTHOR_EMAIL: email!, GIT_AUTHOR_DATE: date! };
      tip = await must(["commit-tree", tree, "-p", tip, "-m", message!.trim() || "(no message)"], dir, by);
    }
    return { tip };
  } finally { rmSync(`${tmp}.index`, { force: true }); rmSync(`${tmp}.patch`, { force: true }); }
}

/** The open files with private lines: their text in the repo's own git is blank where the crew's has it. */
async function privatePaths(env: Env, owner: string, repo: string) {
  const { results } = await env.DB.prepare("SELECT path FROM files WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ path: string }>();
  const out = new Set<string>();
  for (const { path } of results) {
    if ((await fileIds(env, owner, repo, path, "upstream", "private"))?.length) out.add(path);
  }
  return out;
}

/**
 * The crew's copy went from `from` to `to`: give the repo's own git the same
 * files as one commit of its own, blob by blob, so none of upstream's history
 * (which holds private lines' real text, now the crew's copy goes up) lands
 * in it. Files with private lines stay as its git has them, blank lines and all,
 * until they're next committed here. A catalogue that lands meanwhile: build on it.
 */
async function follow(env: Env, r: Row, lg: LocalGit, crewDir: string, from: string, to: string) {
  const pub = lg.path(r.artifact), heads = `refs/heads/${r.branch ?? "main"}`, secret = await privatePaths(env, r.owner, r.name);
  const paths = (await must(["diff", "--name-only", "-z", "--no-renames", from, to], crewDir)).split("\0").filter((p) => p && !secret.has(p));
  if (!paths.length) return;
  const files: { path: string; mode: string; hash: string }[] = [], gone: string[] = [];
  for (const path of paths) {
    const ls = await must(["ls-tree", to, "--", path], crewDir);
    if (!ls) { gone.push(path); continue; }
    const [mode, type, hash] = ls.split("\t")[0]!.split(" ");
    if (type !== "blob") continue;
    // The blob, copied across as bytes.
    const cat = Bun.spawn(["git", "cat-file", "blob", hash!], { cwd: crewDir, stdout: "pipe", stderr: "ignore" });
    const put = Bun.spawn(["git", "hash-object", "-w", "--stdin"], { cwd: pub, stdin: cat.stdout, stdout: "pipe", stderr: "pipe" });
    const [, made] = await Promise.all([put.exited, new Response(put.stdout).text()]);
    if (made.trim() !== hash) throw new Error(`couldn't copy ${path} into the repo's own git`);
    files.push({ path, mode: mode!, hash: hash! });
  }
  const idx = join(tmpdir(), `codesplitter-follow-${crypto.randomUUID()}.index`), e = { GIT_INDEX_FILE: idx };
  try {
    for (let tries = 0; tries < 3; tries++) {
      const base = await must(["rev-parse", heads], pub);
      await must(["read-tree", base], pub, e);
      for (const f of files) await must(["update-index", "--add", "--cacheinfo", `${f.mode},${f.hash},${f.path}`], pub, e);
      for (const path of gone) await must(["update-index", "--force-remove", "--", path], pub, e);
      const tree = await must(["write-tree"], pub, e);
      if (tree === await must(["rev-parse", `${base}^{tree}`], pub)) return;
      const c = await must(["commit-tree", tree, "-p", base, "-m", `upstream ${to.slice(0, 7)}, from ${shownUrl(r.mirror_url)}`], pub, authorEnv());
      if ((await git(["update-ref", heads, c, base], pub)).code === 0) return;
    }
  } finally { rmSync(idx, { force: true }); }
}

/** `tree` with each of `paths` as `side` has it (gone if it isn't there), through a throwaway index. */
async function pick(dir: string, tree: string, paths: string[], side: string) {
  const idx = join(tmpdir(), `codesplitter-mirror-${crypto.randomUUID()}.index`), e = { GIT_INDEX_FILE: idx };
  try {
    await must(["read-tree", tree], dir, e);
    for (const path of paths) {
      const ls = await must(["ls-tree", side, "--", path], dir);
      if (ls) {
        const [mode, , hash] = ls.split("\t")[0]!.split(" ");
        await must(["update-index", "--add", "--cacheinfo", `${mode},${hash},${path}`], dir, e);
      } else await must(["update-index", "--force-remove", "--", path], dir, e);
    }
    return await must(["write-tree"], dir, e);
  } finally { rmSync(idx, { force: true }); }
}

interface Plan { path: string; doc: Doc; next: string[] | null; clean: boolean }

/**
 * For each file open here that git changes going from `ours` to `tip`: the
 * lines it should have. One with no edits since its last commit just takes
 * upstream's; one with live edits gets upstream's changes merged into them,
 * unless they touch the same lines, which is a clash (or `resolve` says whose
 * wins). `next` null means upstream deleted it. Plans are for the files that
 * don't clash: a sync lands none of them while any do.
 */
async function liveChanges(env: Env, owner: string, repo: string, g: GitRead, ours: string | null, tip: string, resolve?: "mine" | "upstream"): Promise<{ plans: Plan[]; clash: string[] }> {
  const paths = await g.changed(ours, tip);
  if (!paths.length) return { plans: [], clash: [] };
  const { results } = await env.DB.prepare("SELECT path FROM files WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ path: string }>();
  const open = new Set(results.map((f) => f.path));
  const plans: Plan[] = [], clash: string[] = [];
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((l, i) => l === b[i]);
  for (const path of paths.filter((p) => open.has(p))) {
    const doc = await fileDoc(env, owner, repo, path, "upstream");
    const lines = doc.lines.map((l) => l.text), was = fromDisk((await g.show(ours, path)) ?? "");
    const after = await g.show(tip, path), now = after === null ? null : fromDisk(after);
    if (now && same(lines, now)) continue;
    const clean = same(lines, was);
    if (clean || resolve === "upstream") { plans.push({ path, doc, next: now, clean }); continue; }
    const merged = now && merge3(was, lines, now);
    if (merged) plans.push({ path, doc, next: merged, clean: false });
    else if (resolve !== "mine") clash.push(path);
  }
  return { plans, clash };
}

/** Put a plan into the file's Durable Object as `by`'s edits (upstream's); a file that was clean is committed there too. */
async function land(env: Env, owner: string, repo: string, p: Plan, tip: string, by = "upstream", message = `upstream ${tip.slice(0, 7)}`) {
  if (p.next === null) {
    // Upstream deleted it: the file goes here too.
    await toFile(env, owner, repo, p.path, by, "wipe", { method: "POST" });
    await env.DB.batch(["files", "git_pending"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE owner = ? AND repo = ? AND path = ?`).bind(owner, repo, p.path)));
    await unindexFile(env, owner, repo, p.path);
    return;
  }
  const ops = diffToOps(p.doc.lines, p.next);
  if (ops.length) {
    const res = await toFile(env, owner, repo, p.path, by, "ops", { method: "POST", body: JSON.stringify({ ops, ifRev: p.doc.rev }) });
    if (!res.ok) throw new Error(`${p.path} was edited while syncing; trying again`);
  }
  if (!p.clean) return;
  const c = await toFile(env, owner, repo, p.path, by, "commit", { method: "POST", body: JSON.stringify({ message }) });
  const published = (await readJson(c, FileTexts))?.published;
  if (published !== undefined) await indexFile(env, owner, repo, p.path, published);
}

/**
 * Pushes to a desktop repo's own git (#773). Its bare repo is a remote for the
 * owner's tools (Push back), and a push there moves main without the files open
 * here hearing of it, so their next commit here would write their old lines
 * back over it. repos.git_seen is main's tip as the app last knew it (set when
 * the repo's made, see seeGit; its own commits move it, see archive.ts, and so
 * do syncs and this): the commits since came in from outside, and land in open
 * files as line edits by `by`: the pusher the ssh door's notice names (#7096), else the one its pre-receive
 * refusals let in with that tip (notePusher, #7321), else the owner,
 * merged into any live edits. Where those touch the same lines (or lines right
 * beside them) it's a clash (#788): the edits here stay as they are, the file
 * goes in repos.git_clash with the pushed commit, and its commit here waits for
 * the owner to pick a side (settlePush). A git that started over (a fresh start)
 * shares nothing with what was seen: the tip becomes the new baseline. "" is an
 * empty git's baseline. Not for a repo with private lines: no push back is offered there.
 * Its other branches open codeSplitter branches (landBranches, #7068).
 */
export function landPushes(env: Env, owner: string, repo: string, by?: string): Promise<void> {
  return inTurn(owner, repo, () => landNow(env, owner, repo, by).finally(() => landBranches(env, owner, repo)));
}
/**
 * landPushes for a read that only wants to be up to date, not to write (the branch list, #7145): it waits up to
 * `ms` for this repo's landings, then answers with what's here. A landing stuck on something that never answers
 * then holds up only the writes that need it, never every branch read after it. The landing carries on.
 */
export function seePushes(env: Env, owner: string, repo: string, ms = SEE_WAIT): Promise<void> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((ok) => { t = setTimeout(ok, ms); });
  return Promise.race([landPushes(env, owner, repo).catch(() => {}), late]).finally(() => clearTimeout(t));
}
/** How long a read waits on a landing before answering without it. */
const SEE_WAIT = 5_000;
const landing = new Map<string, Promise<void>>();
/** One at a time per repo: a push heard as it arrives, a commit here and edits written back to git all look. */
function inTurn(owner: string, repo: string, run: () => Promise<void>): Promise<void> {
  const key = `${owner}/${repo}`, next = (landing.get(key) ?? Promise.resolve()).catch(() => {}).then(run);
  landing.set(key, next);
  next.finally(() => { if (landing.get(key) === next) landing.delete(key); }).catch(() => {});
  return next;
}
async function landNow(env: Env, owner: string, repo: string, named: string | undefined) {
  const r = await repoRow<{ artifact: string | null; branch: string | null; crew_artifact: string | null; git_seen: string | null; git_clash: string | null; git_pusher: string | null }>(env, owner, repo, "artifact, branch, crew_artifact, git_seen, git_clash, git_pusher");
  if (!r?.artifact || r.crew_artifact) return;
  const g = await gitRead(env, owner, repo, r.artifact), tip = g && await g.tip(r.branch ?? "main");
  if (!g || !tip || tip === r.git_seen) return;
  // null: from an empty git; undefined: nothing seen to build on, so the tip is the new baseline.
  const seen = r.git_seen === "" ? null : r.git_seen && await g.descends(r.git_seen, tip) ? r.git_seen : undefined;
  const clashes = clashesOf(r.git_clash);
  const [pushedTip, pusher] = (r.git_pusher ?? "").split(" ");
  const by = named ?? (pushedTip === tip && pusher ? pusher : owner);
  if (seen !== undefined) {
    const changes = await liveChanges(env, owner, repo, g, seen, tip);
    const message = (await g.subject(tip)) || `pushed ${tip.slice(0, 7)}`;
    for (const p of changes.plans) {
      await land(env, owner, repo, p, tip, by, message);
      // A file that clashed before takes this push's lines when that side is picked.
      if (clashes[p.path]) clashes[p.path] = tip;
    }
    for (const path of changes.clash) clashes[path] = tip;
  }
  // Someone else landed it, or the app committed, meanwhile: theirs stands.
  const set = await env.DB.prepare("UPDATE repos SET git_seen = ?, git_clash = ? WHERE owner = ? AND name = ? AND git_seen IS ?")
    .bind(tip, Object.keys(clashes).length ? JSON.stringify(clashes) : null, owner, repo, r.git_seen).run();
  // Pages open on a newly clashed file show it now, not on their next load.
  const was = clashesOf(r.git_clash);
  if (set.meta?.changes) for (const path of Object.keys(clashes)) if (!was[path]) await pingClash(env, owner, repo, path);
}

/**
 * Who pushed `tip` to main over ssh, as the gate's pre-receive refusals let it in (#7321): a push whose notice
 * goes missing lands later (landNow) as theirs, not the owner's. Only the latest is kept: the next push's write
 * lookup lands this one first.
 */
export async function notePusher(env: Env, owner: string, repo: string, tip: string, user: string) {
  await env.DB.prepare("UPDATE repos SET git_pusher = ? WHERE owner = ? AND name = ?").bind(`${tip} ${user}`, owner, repo).run();
}

const pingClash = (env: Env, owner: string, repo: string, path: string) =>
  toFile(env, owner, repo, path, owner, "pushclash", { method: "POST" }).catch(() => null);

/**
 * On the desktop, a push lands in the files open here as it arrives (#788), so
 * a page left open sees the pushed lines live (the file's socket hears the edits)
 * and a clash shows at once. Wired on the first request, once.
 */
export function hearPushes(env: Env) {
  const lg = localGit(env);
  if (!lg || lg.onPush) return;
  lg.onPush = async (name) => {
    const r = await env.DB.prepare("SELECT owner, name FROM repos WHERE artifact = ?").bind(name).first<{ owner: string; name: string }>();
    if (r) await landPushes(env, r.owner, r.name);
  };
  lg.beforePush = async (name, updates) => {
    const r = await env.DB.prepare("SELECT owner, name FROM repos WHERE artifact = ?").bind(name).first<{ owner: string; name: string }>();
    return r ? branchPushRefusals(env, r.owner, r.name, updates) : [];
  };
  lg.beforeFetch = async (name) => {
    const r = await env.DB.prepare("SELECT owner, name FROM repos WHERE artifact = ?").bind(name).first<{ owner: string; name: string }>();
    if (r) await writePushedBranches(env, r.owner, r.name);
  };
}

/**
 * A push of a git branch other than main to a desktop repo's git (#7068): it's how a worker in a worktree hands
 * off. Each lands as a codeSplitter branch of the same name, the owner's (only the owner gets a remote that
 * writes), with the commits' changes as its edits since where it left main, checks started like any branch's.
 * A later push to it lands what changed since the last one, which changes the branch's hash, so its hooks ask
 * again. refs/pushed-branches/<name> is the commit codeSplitter last landed; a branch without one was made in
 * the app (a mirror's pushes write its git branch too) and is never landed over. A git branch with nothing of
 * its own (main has all of it, like a fresh worktree's) waits for a commit. Once the branch merges, its git
 * branch goes (forgetPushedBranch). What isn't taken in is refused at the door (branchPushRefusals), so a push
 * is never dropped without a word. Edits made here on it go to its git branch before a fetch lists it
 * (writePushedBranches, #7082), so the worker pulls them and pushes on top.
 */
async function landBranches(env: Env, owner: string, repo: string) {
  const lg = localGit(env);
  const r = lg && await repoRow<{ artifact: string | null; branch: string | null; crew_artifact: string | null }>(env, owner, repo, "artifact, branch, crew_artifact");
  if (!lg || !r?.artifact || r.crew_artifact || !existsSync(lg.path(r.artifact))) return;
  const s: Git = { dir: lg.path(r.artifact), main: r.branch ?? "main" };
  const heads = await git(["for-each-ref", "--format=%(refname:lstrip=2) %(objectname)", "refs/heads/"], s.dir);
  if (heads.code) return;
  for (const line of heads.out.split("\n").filter(Boolean)) {
    const [name = "", tip = ""] = line.split(" ");
    if (name === s.main) continue;
    try { await landBranch(env, owner, repo, s, name, tip); }
    catch (e) { console.warn(`pushed branch ${name}: ${(e as Error)?.message ?? e}`); }
  }
}
const pushedRef = (name: string) => `refs/pushed-branches/${name}`;
const refAt = async (dir: string, ref: string) => { const t = await git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], dir); return t.code ? null : t.out.trim(); };

async function landBranch(env: Env, owner: string, repo: string, s: Git, name: string, tip: string) {
  const had = await refAt(s.dir, pushedRef(name));
  if (had === tip) return;
  const br = await branchRow(env, owner, repo, name);
  if (!br) {
    if (branchNameError(name) || await isAncestor(s.dir, tip, `refs/heads/${s.main}`)) return;
    const base = await forkPoint(s, tip);
    const claim = await env.DB.prepare("INSERT OR IGNORE INTO branches (owner, repo, name, by, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").bind(owner, repo, name, owner, Date.now()).run();
    if (!claim.meta?.changes) return;
    await take(env, owner, repo, s, name, base, tip, false, owner);
    await must(["update-ref", pushedRef(name), tip], s.dir);
    const { emit } = await import("./hooks.ts");
    await emit(env, owner, repo, "branch.opened", owner, { ref: name, ref_type: "branch", master_branch: s.main });
    await startChecks(env, owner, repo, name, tip, owner);
    return;
  }
  if (!had) return;
  if (br.status !== "open") return forgetPushedBranch(env, owner, repo, name);
  // The door refused anything that doesn't build on what was landed; this only meets a git rewritten by hand.
  if (!await isAncestor(s.dir, had, tip)) return;
  const got = await take(env, owner, repo, s, name, had, tip, true, owner);
  // Edited here as it came in: both sides' lines stay, and the next push is asked to start from them.
  if (got.clash.length) return;
  await must(["update-ref", pushedRef(name), tip], s.dir);
  if (got.files.length || got.deleted.length) await startChecks(env, owner, repo, name, tip, owner);
}

/** A pushed branch merged or closed: its git branch goes too, if it's still where codeSplitter last landed it. */
export async function forgetPushedBranch(env: Env, owner: string, repo: string, name: string) {
  const lg = localGit(env), r = lg && await repoRow<{ artifact: string | null }>(env, owner, repo, "artifact");
  if (!lg || !r?.artifact || !existsSync(lg.path(r.artifact))) return;
  const dir = lg.path(r.artifact), had = await refAt(dir, pushedRef(name));
  if (!had) return;
  await git(["update-ref", "-d", `refs/heads/${name}`, had], dir);
  await git(["update-ref", "-d", pushedRef(name)], dir);
}

/**
 * Edits made here on the branches workers pushed go to their git branches, one commit each on top of what was
 * last landed (#7082), so `git pull` brings them. Only a git branch still where codeSplitter last landed it: a push
 * not landed yet (or one that clashed as it came in) is left to landBranch and the door. Main is never written.
 */
export function writePushedBranches(env: Env, owner: string, repo: string): Promise<void> {
  return inTurn(owner, repo, async () => {
    const lg = localGit(env), r = lg && await repoRow<{ artifact: string | null; branch: string | null; crew_artifact: string | null }>(env, owner, repo, "artifact, branch, crew_artifact");
    if (!lg || !r?.artifact || r.crew_artifact || !existsSync(lg.path(r.artifact))) return;
    const dir = lg.path(r.artifact), main = r.branch ?? "main";
    const pushed = await git(["for-each-ref", "--format=%(refname:lstrip=2)", "refs/pushed-branches/"], dir);
    for (const name of pushed.out.split("\n").filter((n) => n && n !== main)) {
      try { await writePushedBranch(env, owner, repo, dir, name); }
      catch (e) { console.warn(`pushed branch ${name}: ${(e as Error)?.message ?? e}`); }
    }
  });
}
async function writePushedBranch(env: Env, owner: string, repo: string, dir: string, name: string) {
  const had = await refAt(dir, pushedRef(name)), br = await branchRow(env, owner, repo, name);
  if (!had || br?.status !== "open" || await refAt(dir, `refs/heads/${name}`) !== had) return;
  const c = await commitBranch(env, owner, repo, br, dir, `${had}^{tree}`, [had], had);
  if (!c) return;
  // Leased on `had`: a push that got in meanwhile keeps its place, and this waits for the next fetch.
  if ((await git(["update-ref", `refs/heads/${name}`, c, had], dir)).code) return;
  await must(["update-ref", pushedRef(name), c, had], dir);
}

/** The paths branch `name` has changed here since codeSplitter landed `had`: edits that push never carried. */
async function editedHere(env: Env, owner: string, repo: string, dir: string, name: string, had: string) {
  const { results } = await env.DB.prepare("SELECT path, deleted, blob FROM branch_files WHERE owner = ? AND repo = ? AND branch = ? AND merged = 0").bind(owner, repo, name).all<{ path: string; deleted: number; blob: string | null }>();
  const changed: string[] = [];
  for (const f of results) {
    if (f.deleted) { if ((await git(["cat-file", "-e", `${had}:${f.path}`], dir)).code === 0) changed.push(f.path); continue; }
    if (f.blob) { if (f.blob !== await blobAt(dir, had, f.path)) changed.push(f.path); continue; }
    const doc = await fileDoc(env, owner, repo, f.path, owner, "file", name);
    if (doc.lines.map((l) => l.text).join("\n") !== fromDisk((await show(dir, had, f.path)) ?? "").join("\n")) changed.push(f.path);
  }
  return changed;
}

/**
 * What a push to a desktop repo's git may not do to codeSplitter's branches, each with why in a sentence git
 * prints (shell-bun's beforePush over http, the ssh gate's pre-receive hook through POST /api/ssh/refusals), so
 * nothing of the push goes in. Main's moves are landPushes', but deleting it is refused at either door, on the
 * desktop and on Cloudflare alike: the files here track it, and a crew member could otherwise wipe main for every
 * clone (round 23e). Deleting another git branch leaves its codeSplitter branch be. A push that isn't a
 * fast-forward of the git branch is git's own to refuse (refuseForcedPushes).
 */
export async function branchPushRefusals(env: Env, owner: string, repo: string, updates: RefUpdate[]) {
  const lg = localGit(env);
  const r = await repoRow<{ artifact: string | null; branch: string | null; crew_artifact: string | null }>(env, owner, repo, "artifact, branch, crew_artifact");
  const gone = updates.filter((u) => u.ref === `refs/heads/${r?.branch ?? "main"}` && /^0+$/.test(u.new));
  if (gone.length) return gone.map((u) => ({ ref: u.ref, why: MAIN_STAYS }));
  if (!lg || !r?.artifact || r.crew_artifact) return [];
  // A push landing now is asked about once it has.
  await landing.get(`${owner}/${repo}`)?.catch(() => {});
  const dir = lg.path(r.artifact), main = r.branch ?? "main", no: { ref: string; why: string }[] = [];
  for (const u of updates) {
    const name = u.ref.replace(/^refs\/heads\//, "");
    if (name === u.ref || name === main || /^0+$/.test(u.new)) continue;
    const br = await branchRow(env, owner, repo, name), had = await refAt(dir, pushedRef(name));
    const why = !br ? (branchNameError(name) ? `codeSplitter can't open a branch named ${name}: ${branchNameError(name)}` : null)
      : br.status !== "open" ? `${name} is ${br.status} in codeSplitter already: push your next change as a new branch`
      : !had ? `${name} is a codeSplitter branch made in the app, not by a push: push yours as a new branch`
      : await pushedWhy(env, owner, repo, dir, name, had, u.old);
    if (why) no.push({ ref: u.ref, why });
  }
  return no;
}

const MAIN_STAYS = "main can't be deleted: codeSplitter's files track it";

/** Why a push to a branch a worker pushed before can't go in, if it can't: edits here it lacks go to git first, and it's told to pull. */
async function pushedWhy(env: Env, owner: string, repo: string, dir: string, name: string, had: string, old: string) {
  const edited = await editedHere(env, owner, repo, dir, name, had);
  if (edited.length) {
    await writePushedBranches(env, owner, repo);
    return `${name} was changed in codeSplitter since your last push (${edited.join(", ")}): git pull, then push again`;
  }
  if (/^0+$/.test(old)) return `${name} here doesn't build on what codeSplitter holds: push it as a new branch`;
  if (old === had || await isAncestor(dir, had, old)) return null;
  if (await isAncestor(dir, old, had)) return `${name} has edits from codeSplitter your git doesn't have yet: git pull, then push again`;
  return `${name} here doesn't build on what codeSplitter holds: push it as a new branch`;
}

/** git's empty tree: what an empty repo's git had, to diff its first push against. */
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const clashesOf = (v: unknown): Record<string, string> => { try { return v ? JSON.parse(v as string) : {}; } catch { return {}; } };

/**
 * A repo's baseline for landPushes: main's tip as it is when the repo's made or dug up ("" for an empty git),
 * or, on Cloudflare, when its first push over ssh is let in (ssh-remote.ts). Kept when it's already set.
 */
export async function seeGit(env: Env, owner: string, repo: string) {
  const lg = localGit(env);
  const r = await repoRow<{ artifact: string | null; branch: string | null; git_seen: string | null }>(env, owner, repo, "artifact, branch, git_seen");
  if (!r?.artifact || r.git_seen !== null) return;
  if (lg) {
    // A dig answers while its clone is still running in the background: look once it lands.
    // No git there means the clone failed, and Bun would throw spawning in a missing cwd.
    await lg.importing?.catch(() => {});
    if (!existsSync(lg.path(r.artifact))) return;
  }
  // A log that fails to read sets nothing: "" would read every file as new on the next landing.
  const tip = await (await gitRead(env, owner, repo, r.artifact))?.tip(r.branch ?? "main").catch(() => undefined);
  if (tip === undefined) return;
  await env.DB.prepare("UPDATE repos SET git_seen = ? WHERE owner = ? AND name = ? AND git_seen IS NULL").bind(tip ?? "", owner, repo).run();
}

/**
 * The desktop's git, once it's a remote the owner can push back to (#464), takes only pushes that build on
 * what it has (#4774): a forced one would rewrite main under lines the app still holds. Set once, in that
 * repo's own config; the app's own pushes always build on the tip, and a fresh start's new git is a new repo.
 */
export async function refuseForcedPushes(env: Env, owner: string, repo: string) {
  const lg = localGit(env), r = lg && await repoRow<{ artifact: string | null }>(env, owner, repo, "artifact");
  if (!lg || !r?.artifact) return;
  const dir = lg.path(r.artifact);
  if ((await git(["config", "--get", "receive.denyNonFastForwards"], dir)).out.trim() !== "true") await must(["config", "receive.denyNonFastForwards", "true"], dir);
}

/** The files a push clashed with (#788), each with its pushed commit. */
export async function pushClashes(env: Env, owner: string, repo: string) {
  const r = await repoRow(env, owner, repo, "artifact, git_clash");
  return { artifact: r?.artifact as string | undefined, clashes: clashesOf(r?.git_clash) };
}

/** The pushed lines a clash is with, or null if the push deleted the file. */
async function pushedLines(env: Env, owner: string, repo: string, path: string) {
  const { artifact, clashes } = await pushClashes(env, owner, repo), commit = clashes[path];
  const g = commit && artifact ? await gitRead(env, owner, repo, artifact) : null;
  if (!commit || !g) return undefined;
  const text = await g.show(commit, path);
  return { commit, lines: text === null ? null : fromDisk(text) };
}

async function unclash(env: Env, owner: string, repo: string, path: string) {
  // Read and written in one statement, so a push landing meanwhile keeps its own.
  await env.DB.prepare("UPDATE repos SET git_clash = NULLIF(json_remove(git_clash, '$.' || json_quote(?)), '{}') WHERE owner = ? AND name = ? AND git_clash IS NOT NULL").bind(path, owner, repo).run();
  await pingClash(env, owner, repo, path);
}

/**
 * Is `path`'s commit here held by a push it clashed with (#788)? Not once its
 * lines are the pushed ones (somebody settled it by hand): that clears it.
 */
export async function pushHolds(env: Env, owner: string, repo: string, path: string) {
  const pushed = await pushedLines(env, owner, repo, path);
  if (!pushed) return false;
  const doc = await fileDoc(env, owner, repo, path, owner);
  if (pushed.lines && doc.lines.length === pushed.lines.length && doc.lines.every((l, i) => l.text === pushed.lines![i])) {
    await unclash(env, owner, repo, path);
    return false;
  }
  return true;
}

/**
 * Settle a push's clash with a file (#788): "mine" keeps the edits here (its
 * next commit writes them over what was pushed), "pushed" puts the pushed lines
 * in their place as the owner's edits (a push that deleted the file deletes it here).
 */
export async function settlePush(env: Env, owner: string, repo: string, path: string, take: "mine" | "pushed") {
  const pushed = await pushedLines(env, owner, repo, path);
  if (!pushed) return false;
  if (take === "pushed") {
    const doc = await fileDoc(env, owner, repo, path, owner);
    await land(env, owner, repo, { path, doc, next: pushed.lines, clean: false }, pushed.commit, owner);
  }
  await unclash(env, owner, repo, path);
  return true;
}

/** The workspace packages a folder mirror's folder depends on stay upstream's: kept as a read-only tree at depsRef, not in the folder's history. */
async function keepDeps(dir: string, path: string, branch: string, source: string) {
  const tree = await depsTree(git, dir, source, await workspaceDeps(git, dir, path, source));
  if (!tree) { await git(["update-ref", "-d", depsRef(branch)], dir); return; }
  const msg = `${depsSubject(path, source)}\n\nUpstream-commit: ${source}`;
  await must(["update-ref", depsRef(branch), await must(["commit-tree", tree, "-m", msg], dir, authorEnv())], dir);
}

/** The folders (outside a folder mirror's own) its dependency tree holds, from the tree itself. */
async function depsList(lg: LocalGit, r: Parameters<typeof crewSynced>[1], branch: string) {
  const dir = await syncedDir(lg, r), pkgs: string[] = [];
  const files = await git(["ls-tree", "-r", "--name-only", depsRef(branch)], dir);
  for (const f of files.out.split("\n")) if (f.endsWith("/package.json")) pkgs.push(f.slice(0, -"/package.json".length));
  return pkgs.sort();
}

/** What upstream is called on the page: its host when it's one people know by name, else "Upstream". */
const hostName = (url: string) => /(^|[@/.])github\.com[:/]/.test(url) ? "GitHub" : /(^|[@/.])gitlab\.com[:/]/.test(url) ? "GitLab" : "Upstream";

/**
 * Upstream's side of it, for a copy that leads (#2954): `behind` is how many commits here it hasn't had yet,
 * `ahead` how many it got (a push there) that this copy hasn't pulled. `line` is the short form the page's pill shows and `says` adds why it waits; never a git error: "GitHub is behind by 3", "GitHub is ahead by 1", "GitHub is in step", or why it's waiting.
 * Counts are as of the last fetch (`syncedAt`).
 */
export function upstreamLag(m: { url: string; state: string; ahead: number; behind: number; pullOnly: boolean }) {
  const who = hostName(m.url), behind = m.pullOnly ? 0 : m.ahead, ahead = m.behind;
  const commits = (k: number) => `${k} commit${k === 1 ? "" : "s"}`;
  const parts = [behind ? `behind by ${commits(behind)}` : "", ahead ? `ahead by ${commits(ahead)}` : ""].filter(Boolean);
  const why = m.state === "down" ? `${who} isn't answering` : m.state === "refused" ? `${who} turned the push away`
    : m.state === "clash" ? "both sides changed the same lines" : m.state === "rewritten" ? `${who}'s history was rewritten` : "";
  // Down isn't in step, even with nothing waiting (the counts are the last fetch's), and it tries again by itself.
  const down = m.state === "down";
  const line = down && !parts.length ? `${who} isn't answering` : `${who} is ${parts.length ? parts.join(" and ") : "in step"}`;
  const says = down ? (parts.length ? `${line}: ${why}, so it tries again by itself` : `${line}: nothing is waiting to move, and it tries again by itself`)
    : why ? `${line}: ${why}, so it waits for you` : line;
  return { who, behind, ahead, line, says };
}

/** The columns mirrorStatus reads. */
type StatusRow = Parameters<typeof crewSynced>[1] & Pick<Row, "mirror_primary" | "mirror_pull_only" | "mirror_push_out" | "mirror_path" | "branch" | "mirror_url" | "mirror_down_since"> & {
  mirror_state: string | null; mirror_error: string | null; mirror_clash: string | null; mirror_synced_at: number | null; mirror_next_at: number | null;
};

/** Where a mirror stands: its state, and how far ahead and behind it was at the last fetch. */
export async function mirrorStatus(env: Env, owner: string, repo: string) {
  const r = await repoRow<StatusRow>(env, owner, repo, "artifact, crew_artifact, mirror_push_crew, mirror_primary, mirror_pull_only, mirror_push_out, mirror_path, branch, mirror_url, mirror_state, mirror_error, mirror_clash, mirror_down_since, mirror_synced_at, mirror_next_at, upstream_commit", { mirrored: true });
  const lg = localGit(env);
  if (!r || !lg) return null;
  const branch = (r.branch ?? "main") as string;
  const counts = await git(["rev-list", "--left-right", "--count", `refs/heads/${branch}...refs/upstream/${branch}`], await syncedDir(lg, r));
  // A repo sent out that hasn't gone up yet (#6993) has no refs/upstream: all of main is still to go.
  const all = counts.code ? await git(["rev-list", "--count", `refs/heads/${branch}`], await syncedDir(lg, r)) : null;
  const [ahead, behind] = all ? [all.code ? 0 : Number(all.out.trim()), 0] : counts.out.trim().split(/\s+/).map(Number);
  const state = (r.mirror_state ?? "ok") as State, pullOnly = !!r.mirror_pull_only, url = String(r.mirror_url);
  const pushOut = !!r.mirror_push_out, mode: Mode = pushOut ? "out" : pullOnly ? "pull" : "both";
  return {
    // Upstream's side, said plainly (#2954): how far behind and ahead of this copy GitHub is.
    upstream: upstreamLag({ url, state, ahead: ahead ?? 0, behind: behind ?? 0, pullOnly }),
    url: shownUrl(url), branch, state, error: r.mirror_error ?? null,
    clash: check(arr(str(4096), 10_000), r.mirror_clash ? JSON.parse(String(r.mirror_clash)) : []) ?? [], downSince: r.mirror_down_since ?? null,
    syncedAt: r.mirror_synced_at ?? null, nextAt: r.mirror_next_at ?? null, upstreamCommit: r.upstream_commit ?? null,
    ahead: ahead ?? 0, behind: behind ?? 0, identity: gitIdentity(), truth: await truthOf(env, owner),
    // Private lines: whether it has any, and whether the crew's copy (real text) is the one that goes upstream.
    private: !!r.crew_artifact, pushCrew: !!r.mirror_push_crew,
    // Which side leads (#464). With "here", ahead is how far behind upstream (the backup) is, as of syncedAt.
    primary: primaryOf(r.mirror_primary),
    // One-way (#1009): it pulls, and nothing it does pushes.
    pullOnly,
    // Push-out: this copy leads and upstream only receives, once checks here pass. `mode` says which of the three it is.
    pushOut, mode, gated: pushOut && (await checkSettings(env, owner, repo)).here,
    // Backup copies of its git, beside the mirror (backups.ts).
    backups: await backupsOf(env, owner, repo),
    // A folder mirror (folder-mirror.ts): the folder of upstream it mirrors, and the branch its work goes up as.
    path: (r.mirror_path ?? null) as string | null, sends: r.mirror_path ? sendBranch(repo) : null,
    // The workspace packages outside the folder it depends on, read-only at refs/folder-deps/<branch>.
    deps: r.mirror_path ? await depsList(lg, r, branch) : [],
  };
}

/** GET|POST /api/repos/:o/:r/mirror, for someone who can read the repo. */
export async function mirrorRepoRoute(req: Request, env: Env, owner: string, repo: string, user: string | null) {
  if (req.method === "POST") {
    if (user !== owner) return fail("OwnerOnly", "owner only");
    const b = need(await readBody(req), obj({ resolve: opt(oneOf(["mine", "upstream", "rebase"])), pushCrew: opt(bool()), pullOnly: opt(bool()), primary: opt(oneOf(PRIMARIES)), mode: opt(oneOf(MODES)) }));
    if (b instanceof Response) return b;
    if (b.primary === "here" && await folderOf(env, owner, repo)) return fail("FolderMirror", "a folder mirror can't lead: upstream's main takes its work through a pull request");
    if (b.primary !== undefined) await env.DB.prepare("UPDATE repos SET mirror_primary = ? WHERE owner = ? AND name = ? AND mirror_url IS NOT NULL").bind(b.primary === "here" ? "here" : null, owner, repo).run();
    if (b.pullOnly !== undefined) await env.DB.prepare("UPDATE repos SET mirror_pull_only = ? WHERE owner = ? AND name = ? AND mirror_url IS NOT NULL").bind(b.pullOnly ? 1 : null, owner, repo).run();
    // One of three, said at once: push-out leads here and never pulls; two-way and pull-only turn push-out off.
    if (b.mode === "out" && await folderOf(env, owner, repo)) return fail("FolderMirror", "a folder mirror can't lead: upstream's main takes its work through a pull request");
    if (b.mode !== undefined) await env.DB.prepare("UPDATE repos SET mirror_push_out = ?, mirror_pull_only = ?, mirror_primary = CASE WHEN ? THEN 'here' ELSE mirror_primary END WHERE owner = ? AND name = ? AND mirror_url IS NOT NULL")
      .bind(b.mode === "out" ? 1 : null, b.mode === "pull" ? 1 : null, b.mode === "out" ? 1 : 0, owner, repo).run();
    if (b.pullOnly) await env.DB.prepare("UPDATE repos SET mirror_push_out = NULL WHERE owner = ? AND name = ? AND mirror_url IS NOT NULL").bind(owner, repo).run();
    if (b.pushCrew !== undefined) await env.DB.prepare("UPDATE repos SET mirror_push_crew = ? WHERE owner = ? AND name = ? AND mirror_url IS NOT NULL").bind(b.pushCrew ? 1 : null, owner, repo).run();
    await syncMirror(env, owner, repo, { resolve: b.resolve });
  }
  const s = await mirrorStatus(env, owner, repo);
  return s ? json(s) : fail("NotAMirror", "not a mirror");
}

// Branches. The sync above keeps the default branch in step; codeSplitter
// branches (agents', cuts, deps-*) aren't git branches but Durable Object copies
// of the files they touch (branches.ts), so they go both ways:
//
//   GET  /api/repos/:o/:r/mirror/branches            upstream's other branches, and which are open here
//   POST /api/repos/:o/:r/mirror/branches {ref, name?}
//        (owner) open upstream's branch `ref` here: a branch whose files are what `ref` changed
//   POST /api/repos/:o/:r/mirror/branches/:b/pull
//        (owner) branch :b takes what its upstream branch got since it last did
//   POST /api/repos/:o/:r/mirror/branches/:b/push
//        (owner) push branch :b upstream as a real git branch: one commit on main's tip with its
//        files as they are now, on top of what went up last time. Never forced.
//
// Pushing is on asking. Every sync of the mirror (the cron's too) follows the
// branches that came from or went to upstream: an open one takes its upstream
// branch's new commits, and a merged one's upstream branch is deleted once
// upstream's main holds all of it and nobody added to it since.
//
// refs/upstream-branches/<ref> is the commit of upstream's branch that the
// branch here has taken in (or pushed): where the next pull diffs from. It's
// out of the default branch's way (refs/upstream/main and refs/upstream/main/x can't both be).

const tracking = (ref: string) => `refs/upstream-branches/${ref}`;
/** A ref that keeps a branch's binary file (a blob) from a gc while the branch is open (#446). */
const pinned = (blob: string) => `refs/branch-blobs/${blob}`;
/** The blob at `rev:path`, or null. */
const blobAt = async (dir: string, rev: string, path: string) => { const r = await git(["rev-parse", "--verify", "--quiet", `${rev}:${path}`], dir); return r.code ? null : r.out.trim(); };

/** A branch's binary file's bytes, from the mirror's git (#446): null if it isn't a mirror or git lost it. */
export async function blobBytes(env: Env, owner: string, repo: string, blob: string): Promise<Uint8Array | null> {
  const r = await row(env, owner, repo), lg = localGit(env);
  if (!r || !lg || !/^[0-9a-f]{40,64}$/.test(blob)) return null;
  const p = Bun.spawn(["git", "cat-file", "blob", blob], { cwd: await syncedDir(lg, r), stdout: "pipe", stderr: "ignore" });
  const [code, bytes] = await Promise.all([p.exited, new Response(p.stdout).arrayBuffer()]);
  return code ? null : new Uint8Array(bytes);
}
const isText = (s: string) => !s.includes("\0");
/** Whether a text file fits as lines (archive.ts readText's limits). */
const fitsLines = (s: string) => {
  const lines = s.split("\n");
  return new TextEncoder().encode(s).length <= MAX_BYTES && lines.length <= MAX_LINES && lines.every((l) => l.length <= MAX_TEXT);
};
type Setup = { r: Row; dir: string; main: string; net: Record<string, string> };
/** What reading a repo's git needs: where it is and its main branch (a mirror's Setup, or a desktop repo's own git). */
type Git = Pick<Setup, "dir" | "main">;
type BranchRow = { name: string; by: string; status: string; upstream_ref: string | null };
/** A failure, named: it goes back with its tag's status (openapi.ts ERRORS). */
const refused = (tag: ErrorTag, error: string) => Object.assign(new Error(error), { tag });
/** Upstream didn't answer or take it: a person reads `error`, and git's own words (`said`) go to the log only. A 502, untagged: a client retries it. */
const unanswered = (error: string, said: string) => { if (said) console.warn(`mirror: ${error}: ${said}`); return Object.assign(new Error(error), { status: 502 }); };
/** A route's reply for what a mirror step threw: its tag, its 502, or (git stopped partway) a sentence with no git in it. */
const caught = (e: Error & { tag?: ErrorTag; status?: number }) => {
  if (e.tag) return fail(e.tag, e.message);
  if (e.status) return json({ error: e.message }, e.status);
  console.warn(`mirror: ${e.message}`);
  return json({ error: "the mirror's git stopped partway: try again" }, 500);
};
/** `unanswered` as a reply. */
const down = (error: string, said: string) => caught(unanswered(error, said));

/** The repo, its synced git and how to reach upstream, or an error to send back. */
async function branchSetup(env: Env, owner: string, repo: string) {
  const r = await row(env, owner, repo), lg = localGit(env);
  if (!r || !lg) return { error: fail("NotAMirror", "not a mirror") } as const;
  return { r, dir: await syncedDir(lg, r), main: r.branch ?? "main", net: await remoteEnv(env, owner, r.mirror_url) } as const;
}
const branchRow = (env: Env, owner: string, repo: string, name: string) =>
  env.DB.prepare("SELECT name, by, status, upstream_ref FROM branches WHERE owner = ? AND repo = ? AND name = ?").bind(owner, repo, name).first<BranchRow>();

/** Upstream's branch `ref`, fetched: its tip, or null when upstream has no branch of that name. */
async function fetchBranch(s: Setup, ref: string) {
  const f = await git(["fetch", "--quiet", "--no-tags", s.r.mirror_url, `refs/heads/${ref}`], s.dir, s.net);
  if (f.code) {
    if (/couldn't find remote ref/i.test(f.err)) return null;
    throw unanswered("upstream didn't answer", f.err);
  }
  return must(["rev-parse", "FETCH_HEAD"], s.dir);
}
/** The commit of upstream's `ref` the branch here last took in or pushed, if this git has it. */
async function taken(s: Setup, ref: string) {
  const t = await git(["rev-parse", "--verify", "--quiet", `${tracking(ref)}^{commit}`], s.dir);
  return t.code ? null : t.out.trim();
}
/**
 * Where upstream's commit `c` left main; a shallow clone may not reach that far, and then it's main as it is.
 * One stacked on a branch main has since taken in as a squash left it at that branch's last head (#1200).
 */
async function forkPoint(s: Git, c: string) {
  const ours = await must(["rev-parse", `refs/heads/${s.main}`], s.dir), mb = await mergeBase(s, c);
  return mb === ours ? ours : await squashedUnder(s.dir, mb, ours, c) ?? mb;
}
/** Git's own merge base of main and `c`, or main as it is when the clone doesn't reach that far. */
async function mergeBase(s: Git, c: string) {
  const ours = `refs/heads/${s.main}`, mb = await git(["merge-base", ours, c], s.dir);
  return mb.code ? await must(["rev-parse", ours], s.dir) : mb.out.trim();
}

/** How many commits squashedUnder looks through on each side, newest first. */
const SQUASH_LOOK = 50;
/**
 * The newest commit on `c`'s side of `base` whose changes main held at one of its commits since, or null (#1200):
 * the head of a parent branch that was squash-merged onto main, so git's merge base would replay its commits as
 * `c`'s own. Main's commit holds a file's changes when it has the same text, or its other changes since `base`,
 * laid on the commit's copy, give its text (sync.ts merge3). Main may change the file again after the squash.
 */
async function squashedUnder(dir: string, base: string, main: string, c: string) {
  if (base === main || base === c) return null;
  const changed = async (to: string) => (await must(["diff", "--name-only", "--no-renames", base, to], dir)).split("\n").filter(Boolean);
  const list = async (...args: string[]) => (await must(["rev-list", `--max-count=${SQUASH_LOOK}`, ...args, `^${base}`], dir)).split("\n").filter(Boolean);
  const mains = await Promise.all((await list("--first-parent", main)).map(async (m) => ({ m, files: new Set(await changed(m)) })));
  const texts = new Map<string, Promise<string | null>>();
  const at = (rev: string, path: string) => texts.get(`${rev}:${path}`) ?? texts.set(`${rev}:${path}`, show(dir, rev, path)).get(`${rev}:${path}`)!;
  const holds = async (rev: string, m: string, path: string) => {
    const [was, now, mine] = await Promise.all([at(base, path), at(m, path), at(rev, path)]);
    if (mine === now) return true;
    if (was === null || now === null || mine === null) return false;
    // Main's changes past this commit's, laid on base, then this commit's on top: main's text only if it held them.
    const others = merge3(fromDisk(mine), fromDisk(was), fromDisk(now));
    const both = others && merge3(fromDisk(was), others, fromDisk(mine));
    return !!both && both.join("\n") === fromDisk(now).join("\n");
  };
  for (const rev of await list("--topo-order", c)) {
    const files = await changed(rev);
    if (!files.length) continue;
    for (const { m, files: on } of mains) {
      if (files.every((f) => on.has(f)) && (await Promise.all(files.map((f) => holds(rev, m, f)))).every(Boolean)) return rev;
    }
  }
  return null;
}

/** Upstream's branches other than the default, newest commit first, each with its tip and the branch here that follows it, if any. */
export async function upstreamBranches(env: Env, owner: string, repo: string) {
  const s = await branchSetup(env, owner, repo);
  if ("error" in s) return s.error;
  const ls = await git(["ls-remote", "--heads", s.r.mirror_url], s.dir, s.net);
  if (ls.code) return down("upstream didn't answer", ls.err);
  const { results } = await env.DB.prepare("SELECT name, upstream_ref, status FROM branches WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ name: string; upstream_ref: string | null; status: string }>();
  const here = new Map(results.filter((b) => b.upstream_ref).map((b) => [b.upstream_ref!, b]));
  const list = heads(ls.out).filter(([ref]) => ref !== s.main);
  const at = await tipDates(s, list);
  return json(list.map(([ref, commit]) => {
    const b = here.get(ref);
    return { ref, commit, at: at.get(commit) ?? null, branch: b?.name ?? null, status: b?.status ?? null };
  }).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)));
}
/**
 * When each tip was committed, in ms. Tips this git doesn't have yet are fetched
 * (only their commits past what it has); no ref keeps them, so a gc may take them
 * back and the next list fetches them again. A tip that won't come is left undated.
 */
async function tipDates(s: Setup, tips: (readonly [string, string])[]) {
  const dated = async () => new Map((await git(["log", "--no-walk", "--ignore-missing", "--format=%H %ct", ...tips.map(([, c]) => c)], s.dir)).out
    .split("\n").filter(Boolean).map((l) => { const [c, t] = l.split(" "); return [c!, Number(t) * 1000] as const; }));
  if (!tips.length) return new Map<string, number>();
  const at = await dated();
  const missing = tips.filter(([, c]) => !at.has(c));
  if (!missing.length) return at;
  for (let i = 0; i < missing.length; i += 50) {
    const r = await git(["fetch", "--quiet", "--no-tags", s.r.mirror_url, ...missing.slice(i, i + 50).map(([ref]) => `refs/heads/${ref}`)], s.dir, s.net);
    if (r.code) break;
  }
  return dated();
}
const heads = (lsRemote: string) => lsRemote.trim().split("\n").filter(Boolean).map((l) => {
  const [commit, full] = l.split("\t") as [string, string];
  return [full.replace(/^refs\/heads\//, ""), commit] as const;
});

/**
 * Bring upstream's changes `from`..`to` into branch `b` here: each file they
 * changed gets a copy on the branch with its text, merged into the copy's live
 * lines (main's, for a file the branch hadn't touched) where those moved on too
 * (sync.ts merge3). Where they touch the same lines, upstream wins when the
 * branch is new (`stop` false); on a branch that has edits of its own the file is
 * left as it is and named in `clash`, so nothing written here is lost. New files
 * are new on the branch. A file the branch hasn't touched that's already as
 * main has it stays main's. A file upstream deleted is deleted on the branch
 * (one only the branch had just goes). A binary one, or one too big to dig, comes over as its git blob
 * (#446), pinned so a gc keeps it until the branch merges or goes up.
 */
async function take(env: Env, owner: string, repo: string, s: Git, b: string, from: string, to: string, stop = false, by = "upstream") {
  const { materializeOn, createOn, deleteOn } = await import("./branches.ts");
  const { results } = await env.DB.prepare("SELECT path, deleted, blob FROM branch_files WHERE owner = ? AND repo = ? AND branch = ?").bind(owner, repo, b).all<{ path: string; deleted: number; blob: string | null }>();
  const rows = new Map(results.map((f) => [f.path, f]));
  const onBranch = new Map([...rows].map(([p, f]) => [p, !!f.deleted]));
  const files: string[] = [], deleted: string[] = [], skipped: string[] = [], clash: string[] = [];
  const changed = (await must(["diff", "--name-status", "-z", "--no-renames", from, to], s.dir)).split("\0").filter(Boolean);
  const onMain = (path: string) => git(["cat-file", "-e", `refs/heads/${s.main}:${path}`], s.dir).then((r) => !r.code);
  for (let i = 0; i < changed.length; i += 2) {
    const [kind, path] = [changed[i]!, changed[i + 1]!];
    if (kind === "D") {
      // Gone upstream: gone here too, unless it's gone already (from the branch, or main).
      if (onBranch.get(path) || (!onBranch.has(path) && !await onMain(path))) continue;
      ((await deleteOn(env, owner, repo, b, path)).ok ? deleted : skipped).push(path);
      continue;
    }
    const text = await show(s.dir, to, path);
    if (text === null) { skipped.push(path); continue; }
    // Too big to dig (a lockfile, say) is carried as its blob too, not skipped: a skip dropped it from the merge.
    if (!isText(text) || !fitsLines(text)) {
      const [mode, , blob] = (await must(["ls-tree", to, "--", path], s.dir)).split(/\s+/) as [string, string, string];
      if (!onBranch.has(path) && blob === await blobAt(s.dir, `refs/heads/${s.main}`, path)) continue;
      await must(["update-ref", pinned(blob), blob], s.dir);
      const was = rows.get(path);
      if (was && !was.deleted && !was.blob) await toFile(env, owner, repo, path, by, "wipe", { method: "POST" }, "", b);
      await env.DB.prepare(`INSERT INTO branch_files (owner, repo, branch, path, blob, mode) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (owner, repo, branch, path) DO UPDATE SET blob = excluded.blob, mode = excluded.mode, deleted = 0, merged = 0`).bind(owner, repo, b, path, blob, mode).run();
      // A blob row is a change too: the branch's runs from before it are stale.
      await branchEdited(env, owner, repo, b, Date.now(), by);
      files.push(path);
      continue;
    }
    if (!onBranch.has(path) && text === await show(s.dir, `refs/heads/${s.main}`, path)) continue;
    if (rows.get(path)?.blob) {
      // Binary on the branch, text now: its copy starts over as lines.
      ((await createOn(env, owner, repo, b, path, text.replace(/\n$/, ""), by)).ok ? files : skipped).push(path);
      continue;
    }
    const next = fromDisk(text);
    const m = await materializeOn(env, owner, repo, b, path);
    if ("error" in m) {
      if (m.status !== 404) { skipped.push(path); continue; }
      const made = await createOn(env, owner, repo, b, path, text.replace(/\n$/, ""), by);
      (made.ok ? files : skipped).push(path);
      continue;
    }
    const doc = await fileDoc(env, owner, repo, path, by, "file", b);
    const was = fromDisk((await show(s.dir, from, path)) ?? ""), lines = doc.lines.map((l) => l.text);
    // Already as upstream has it (taken in by an earlier try that stopped on another file's clash).
    if (lines.join("\n") === next.join("\n")) continue;
    const merged = merge3(was, lines, next);
    if (!merged && stop) { if (!carries(was, lines, next)) clash.push(path); continue; }
    const ops = diffToOps(doc.lines, merged ?? next);
    if (ops.length) await toFile(env, owner, repo, path, by, "ops", { method: "POST", body: JSON.stringify({ ops, ifRev: doc.rev }) }, "", b);
    files.push(path);
  }
  return { files, deleted, skipped, clash };
}

/**
 * Whether main's git changed `path` since branch `name`'s upstream branch left it, to something
 * other than the branch's `blob`: merging the blob in whole would drop main's change.
 */
export async function blobMovedOnMain(env: Env, owner: string, repo: string, name: string, path: string, blob: string) {
  const s = await branchSetup(env, owner, repo), br = await branchRow(env, owner, repo, name);
  if ("error" in s || !br?.upstream_ref) return false;
  const tip = await taken(s, br.upstream_ref);
  if (!tip) return false;
  const main = await blobAt(s.dir, `refs/heads/${s.main}`, path);
  return main !== blob && main !== await blobAt(s.dir, await forkPoint(s, tip), path);
}

/**
 * A text file too big to dig that the branch and main both changed (#1773): the branch's blob merged with main's
 * by lines against where the branch left it (sync.ts merge3), as git would. Null where it's binary or the changes touch the same lines.
 */
export async function mergeBlobWithMain(env: Env, owner: string, repo: string, name: string, path: string, blob: string) {
  const s = await branchSetup(env, owner, repo), br = await branchRow(env, owner, repo, name);
  if ("error" in s || !br?.upstream_ref) return null;
  const tip = await taken(s, br.upstream_ref);
  if (!tip) return null;
  const read = await git(["cat-file", "blob", blob], s.dir);
  const [theirs, ours, was] = [read.code ? null : read.out, await show(s.dir, `refs/heads/${s.main}`, path), await show(s.dir, await forkPoint(s, tip), path)];
  if (theirs === null || ours === null || was === null || !isText(theirs) || !isText(ours)) return null;
  const merged = merge3(fromDisk(was), fromDisk(ours), fromDisk(theirs));
  return merged && new TextEncoder().encode(merged.join("\n") + "\n");
}

/**
 * Branch `name` takes upstream's `ref` up to `theirs`: what it got since the branch here last took it in or pushed.
 * A file whose edits here and upstream's touch the same lines is a `clash`: it keeps the edits here, and the branch
 * isn't marked as having taken `theirs`, so the next try (a pull, a push, a sync) meets it again.
 */
async function catchUp(env: Env, owner: string, repo: string, s: Setup, name: string, ref: string, theirs: string) {
  const had = await taken(s, ref);
  if (had) await ontoSquash(env, owner, repo, s, name, ref, had);
  const from = had ?? await forkPoint(s, theirs);
  const got = from === theirs ? { files: [], deleted: [], skipped: [], clash: [] } : await take(env, owner, repo, s, name, from, theirs, true);
  if (!got.clash.length) await must(["update-ref", tracking(ref), theirs], s.dir);
  return got;
}

/** The head of the squash-merged branch a branch's copies were last re-based on (ontoSquash). */
const squashRef = (ref: string) => `refs/upstream-squashed/${ref}`;
/**
 * Branch `name`, at upstream's `had`, was stacked on a branch main has since taken in as a squash (#1200):
 * its copies move onto main's files, so it merges only what's its own. A file only the parent changed goes
 * back to main's; one it changed too starts again from main's copy with its own changes on top (sync.ts merge3).
 * A copy edited here since it came from upstream is left as it is. Once per squash.
 */
async function ontoSquash(env: Env, owner: string, repo: string, s: Setup, name: string, ref: string, had: string) {
  const under = await forkPoint(s, had);
  if (under === await mergeBase(s, had)) return;
  const done = await git(["rev-parse", "--verify", "--quiet", squashRef(ref)], s.dir);
  if (!done.code && done.out.trim() === under) return;
  const mine = new Set((await must(["diff", "--name-only", "--no-renames", under, had], s.dir)).split("\n").filter(Boolean));
  const { results } = await env.DB.prepare("SELECT path, deleted, blob FROM branch_files WHERE owner = ? AND repo = ? AND branch = ? AND merged = 0 AND source IS NULL").bind(owner, repo, name).all<{ path: string; deleted: number; blob: string | null }>();
  const drop = (path: string) => env.DB.prepare("DELETE FROM branch_files WHERE owner = ? AND repo = ? AND branch = ? AND path = ?").bind(owner, repo, name, path).run();
  for (const f of results) {
    if (f.deleted || f.blob) { if (!mine.has(f.path)) await drop(f.path); continue; }
    const read = async (op: string, on?: string) => fileDoc(env, owner, repo, f.path, "upstream", op, on);
    const [base, copy] = await Promise.all([read("base", name), read("file", name)]);
    // Lines written here, not taken in from upstream: somebody's edit, which a re-base would lose.
    const was = new Map(base.lines.map((l) => [l.id, l.rev]));
    if (copy.lines.some((l) => was.get(l.id) !== l.rev && l.by !== "upstream")) continue;
    // Main has no copy to start from: the branch's stays.
    const next = await show(s.dir, had, f.path);
    if ("error" in await materialize(env, owner, repo, f.path) || (mine.has(f.path) && next === null)) continue;
    await toFile(env, owner, repo, f.path, "upstream", "wipe", { method: "POST" }, "", name);
    if (!mine.has(f.path)) { await drop(f.path); continue; }
    const doc = await read("file");
    await toFile(env, owner, repo, f.path, "upstream", "fork", { method: "POST", body: JSON.stringify({ doc }) }, "", name);
    const lines = doc.lines.map((l) => l.text), theirs = fromDisk(next!);
    const ops = diffToOps(doc.lines, merge3(fromDisk((await show(s.dir, under, f.path)) ?? ""), lines, theirs) ?? theirs);
    if (ops.length) await toFile(env, owner, repo, f.path, "upstream", "ops", { method: "POST", body: JSON.stringify({ ops }) }, "", name);
  }
  await must(["update-ref", squashRef(ref), under], s.dir);
}

/**
 * Why upstream's branch `ref` changed `path`: its commit messages since it left main, newest first,
 * up to the commit the branch here last took in or pushed. Read from this git, no fetch; the
 * commits this copy pushed up ("…, from codeSplitter") and merges are left out (#990).
 */
export async function upstreamMessages(env: Env, owner: string, repo: string, ref: string, path: string, n = 10) {
  const s = await branchSetup(env, owner, repo);
  if ("error" in s) return [];
  const tip = await taken(s, ref);
  if (!tip) return [];
  const log = await git(["log", "--no-merges", "--format=%s", `${await forkPoint(s, tip)}..${tip}`, "--", path], s.dir);
  return log.code ? [] : log.out.split("\n").filter((m) => m && !m.endsWith(", from codeSplitter")).slice(0, n);
}

/** Open upstream's branch `ref` here as a codeSplitter branch of what it changed since it left main (see take). */
export async function openUpstreamBranch(env: Env, owner: string, repo: string, ref: string, user: string, name?: string) {
  const s = await branchSetup(env, owner, repo);
  if ("error" in s) return s.error;
  if (!ref || ref === s.main || (await git(["check-ref-format", "--branch", ref])).code) return fail("BadBranchName", "bad upstream branch");
  // It keeps upstream's name: git took it, so we do too.
  const b = name ?? ref, bad = branchNameError(b);
  if (bad) return fail("BadBranchName", `bad branch name: ${bad}${name ? "" : "; give one with name"}`);
  const theirs = await fetchBranch(s, ref);
  if (!theirs) return fail("NoUpstreamBranch", `upstream has no branch ${ref}`);
  const base = await forkPoint(s, theirs);

  const claim = await env.DB.prepare("INSERT OR IGNORE INTO branches (owner, repo, name, by, status, created_at, upstream_ref) VALUES (?, ?, ?, ?, 'open', ?, ?)").bind(owner, repo, b, user, Date.now(), ref).run();
  if (!claim.meta?.changes) return fail("BranchExists", "branch exists");
  const got = await take(env, owner, repo, s, b, base, theirs);
  await must(["update-ref", tracking(ref), theirs], s.dir);
  // Taken in from a squashed parent's head already: nothing to re-base.
  if (base !== await mergeBase(s, theirs)) await must(["update-ref", squashRef(ref), base], s.dir);
  const { emit } = await import("./hooks.ts");
  await emit(env, owner, repo, "branch.opened", user, { ref: b, ref_type: "branch", master_branch: "main" });
  await startChecks(env, owner, repo, b, theirs, user);
  return json({ name: b, ref, commit: theirs, ...got }, 201);
}

/** Branch `name` takes what its upstream branch got since it last did. */
export async function pullBranch(env: Env, owner: string, repo: string, name: string) {
  const s = await branchSetup(env, owner, repo);
  if ("error" in s) return s.error;
  const br = await branchRow(env, owner, repo, name);
  if (!br) return fail("NoSuchBranch", "no such branch");
  if (br.status !== "open") return fail("BranchClosed", `branch is ${br.status}`);
  if (!br.upstream_ref) return fail("NotUpstream", "it hasn't been upstream: push it first");
  const theirs = await fetchBranch(s, br.upstream_ref);
  if (!theirs) return fail("NoUpstreamBranch", `upstream has no branch ${br.upstream_ref} any more`);
  const got = await catchUp(env, owner, repo, s, name, br.upstream_ref, theirs);
  // What it took is upstream's commit, which GitHub may be checking already.
  if (got.files.length) await startChecks(env, owner, repo, name, theirs, br.by);
  return json({ ref: br.upstream_ref, commit: theirs, ...got });
}

/**
 * Branch `name`'s files, as they are now, laid over `baseTree` in the git at `dir`: the
 * tree a push upstream commits, and a beam of a codeSplitter branch (beam.ts) starts from.
 */
export async function branchTree(env: Env, owner: string, repo: string, name: string, dir: string, baseTree: string) {
  const { results } = await env.DB.prepare("SELECT path, deleted, blob, mode FROM branch_files WHERE owner = ? AND repo = ? AND branch = ? AND merged = 0 ORDER BY path").bind(owner, repo, name).all<{ path: string; deleted: number; blob: string | null; mode: string | null }>();
  const idx = join(tmpdir(), `codesplitter-branch-${crypto.randomUUID()}.index`), e = { GIT_INDEX_FILE: idx };
  try {
    await must(["read-tree", baseTree], dir, e);
    const gone: string[] = [];
    for (const { path, deleted, blob, mode: binMode } of results) {
      if (deleted) { gone.push(path); continue; }
      // A binary file is a blob this git has already.
      if (blob) { await must(["update-index", "--add", "--cacheinfo", `${binMode ?? "100644"},${blob},${path}`], dir, e); continue; }
      const doc = await fileDoc(env, owner, repo, path, "upstream", "file", name);
      // As main's commits write it (archive.ts asGit): the lines, ending in one newline (#1041) unless the base's copy had none, with its BOM if it had one.
      const [m, , was] = (await must(["ls-tree", baseTree, "--", path], dir)).split(/\s+/), mode = m || "100644";
      const base = was ? Bun.spawnSync(["git", "cat-file", "blob", was], { cwd: dir, stdout: "pipe", stderr: "ignore" }).stdout : null;
      const text = asGit(doc.lines.map((l) => l.text).join("\n"), endsOf(base && new Uint8Array(base)));
      const put = Bun.spawn(["git", "hash-object", "-w", "--stdin"], { cwd: dir, stdin: new TextEncoder().encode(text), stdout: "pipe", stderr: "pipe" });
      const [, hash] = await Promise.all([put.exited, new Response(put.stdout).text()]);
      await must(["update-index", "--add", "--cacheinfo", `${mode},${hash.trim()},${path}`], dir, e);
    }
    // The ones it deleted: a zero entry takes each out (a bare repo has no work tree for --force-remove).
    if (gone.length) {
      const rm = Bun.spawn(["git", "update-index", "-z", "--index-info"], { cwd: dir, env: { ...process.env, ...e }, stdin: new TextEncoder().encode(gone.map((p) => `0 ${"0".repeat(40)}\t${p}\0`).join("")), stdout: "ignore", stderr: "pipe" });
      if (await rm.exited) throw new Error(await new Response(rm.stderr).text() || "git update-index exited");
    }
    return await must(["write-tree"], dir, e);
  } finally { rmSync(idx, { force: true }); }
}

/**
 * Push branch `name` upstream, to the git branch it came from (or one of its
 * own name): main's tip with the branch's files as they are now, as one commit.
 * Upstream's branch moved since? The branch takes that in first, so nothing up
 * there is written over. After the first push it builds on what's up there,
 * merging main in when main moved, so upstream only ever fast-forwards. A repo
 * whose git holds private lines blank (held) doesn't push branches either: their
 * copies have the real text.
 */
export async function pushBranch(env: Env, owner: string, repo: string, name: string, o: { tookMain?: boolean } = {}) {
  const s = await branchSetup(env, owner, repo);
  if ("error" in s) return s.error;
  const { r, dir, main, net } = s;
  if (r.mirror_pull_only) return fail("PullOnly", "this mirror is pull-only, so nothing goes upstream");
  if (r.crew_artifact && !r.mirror_push_crew) return fail("PrivateLines", "this repo has private lines, and nothing goes upstream until you push the crew's copy");
  const br = await branchRow(env, owner, repo, name);
  if (!br) return fail("NoSuchBranch", "no such branch");
  if (br.status !== "open") return fail("BranchClosed", `branch is ${br.status}`);
  const ref = br.upstream_ref ?? br.name, track = tracking(ref), heads = `refs/heads/${ref}`;
  if (ref === main) return fail("MirrorMain", "that's the branch the mirror keeps in step");

  // What's up there now, if anything, taken in first.
  const prev = await fetchBranch(s, ref);
  const caught = prev ? await catchUp(env, owner, repo, s, name, ref, prev) : null, took = caught?.files ?? [];
  // Upstream's branch changed lines beside or under edits here: neither side's is dropped, a person settles it.
  if (caught?.clash.length) return fail("UpstreamClash", `upstream's ${ref} changed the same lines as this branch: settle it upstream or here, then push again`, { clash: caught.clash, took });
  if (!prev) await git(["update-ref", "-d", track], dir);
  const tip = await must(["rev-parse", `refs/heads/${main}`], dir);
  let parents = [tip], baseTree = `${tip}^{tree}`;
  if (prev && await isAncestor(dir, tip, prev)) [parents, baseTree] = [[prev], `${prev}^{tree}`];
  else if (prev) {
    const m = await git(["merge-tree", "--write-tree", "--name-only", "--no-messages", prev, tip], dir);
    const clash = m.code === 1 ? m.out.trim().split("\n").slice(1).filter(Boolean) : [];
    // Git clashes, but the branch just took main in by line id (branches.ts takeMain, #1162): its copies of
    // those files are the settled ones, so the merge commit is main's tree with them on top.
    if (clash.length && o.tookMain && await allText(env, owner, repo, name, clash)) [parents, baseTree] = [[prev, tip], `${tip}^{tree}`];
    // Git replays a squash-merged parent's commits as clashes (#1200): the files only the parent changed are
    // main's, and the branch's own are its copies, already re-based on main's (ontoSquash).
    else if (clash.length && await onSquash(env, owner, repo, s, name, prev, clash)) [parents, baseTree] = [[prev, tip], `${tip}^{tree}`];
    else if (m.code) return fail("UpstreamClash", `upstream's ${ref} and main ${m.code === 1 ? "changed the same lines" : "share no history"}: settle it upstream, then push again`, { clash });
    else [parents, baseTree] = [[prev, tip], m.out.trim().split("\n")[0]!];
  }

  const c = await commitBranch(env, owner, repo, br, dir, baseTree, parents, prev);
  if (!c) return json({ ref, commit: prev, pushed: false, took });
  const p = await git(["push", "--porcelain", r.mirror_url, `${c}:${heads}`], dir, net);
  if (p.code) {
    const said = [p.err, p.out].filter(Boolean).join("\n");
    if (/\[rejected\]|non-fast-forward|fetch first/.test(said)) return fail("UpstreamMoved", `upstream's ${ref} moved while pushing: push again`);
    if (REFUSED.test(said)) { console.warn(`mirror: push refused: ${said}`); return fail("UpstreamRefused", `upstream turned ${ref} away: the token can't write there, or upstream protects that branch`); }
    return down("upstream didn't take the push", said);
  }
  await must(["update-ref", track, c], dir);
  if (!br.upstream_ref) await env.DB.prepare("UPDATE branches SET upstream_ref = ? WHERE owner = ? AND repo = ? AND name = ?").bind(ref, owner, repo, name).run();
  // A branch pushed upstream gets checked, here and on GitHub, as that commit.
  await startChecks(env, owner, repo, name, c, br.by);
  return json({ ref, commit: c, pushed: true, took });
}

/**
 * One commit of branch `br`'s files as they are now over `baseTree` (branchTree), on `parents`: what a mirror
 * pushes upstream, and what a pushed branch's git takes of the edits made here (writePushedBranch). null when
 * it changes nothing of `same`, its only parent.
 */
async function commitBranch(env: Env, owner: string, repo: string, br: BranchRow, dir: string, baseTree: string, parents: string[], same?: string | null) {
  const tree = await branchTree(env, owner, repo, br.name, dir, baseTree);
  if (same && parents.length === 1 && parents[0] === same && tree === await must(["rev-parse", `${same}^{tree}`], dir)) return null;
  const message = `${br.name}, from codeSplitter${br.by === owner ? "" : `\n\nCo-authored-by: ${br.by} <${br.by}@${GIT_EMAIL_DOMAIN}>`}`;
  return must(["commit-tree", tree, ...parents.flatMap((p) => ["-p", p]), "-m", message], dir, authorEnv());
}

/** Whether upstream's `prev` is stacked on a squash-merged parent, and `name` has a copy of each file it changed past it (one with lines where git clashes). */
async function onSquash(env: Env, owner: string, repo: string, s: Setup, name: string, prev: string, clash: string[]) {
  const under = await forkPoint(s, prev);
  if (under === await mergeBase(s, prev)) return false;
  const mine = new Set((await must(["diff", "--name-only", "--no-renames", under, prev], s.dir)).split("\n").filter(Boolean));
  const own = clash.filter((p) => mine.has(p));
  if (own.length && !await allText(env, owner, repo, name, own)) return false;
  // The tree starts from main's, so every file the branch changed must be one of its copies.
  const { results } = await env.DB.prepare("SELECT path FROM branch_files WHERE owner = ? AND repo = ? AND branch = ? AND merged = 0").bind(owner, repo, name).all<{ path: string }>();
  const kept = new Set(results.map((r) => r.path));
  return [...mine].every((p) => kept.has(p));
}

/** Whether `name` has a copy of its own, with lines, of each of `paths`. */
async function allText(env: Env, owner: string, repo: string, name: string, paths: string[]) {
  const { results } = await env.DB.prepare(`SELECT path FROM branch_files WHERE owner = ? AND repo = ? AND branch = ? AND merged = 0 AND deleted = 0 AND blob IS NULL AND path IN (${paths.map(() => "?").join(", ")})`).bind(owner, repo, name, ...paths).all();
  return results.length === new Set(paths).size;
}

/**
 * After a sync, the branches that follow upstream ones. An open one takes what
 * its upstream branch got since. A merged one's upstream branch is deleted once
 * upstream's main holds all of it (the merge here was committed and went up)
 * and nobody added to it since we last saw it; one somebody did add to is left be.
 */
async function followBranches(env: Env, owner: string, repo: string) {
  const { results } = await env.DB.prepare("SELECT name, by, status, upstream_ref FROM branches WHERE owner = ? AND repo = ? AND upstream_ref IS NOT NULL AND status IN ('open', 'merged')").bind(owner, repo).all<BranchRow & { upstream_ref: string }>();
  if (!results.length) return;
  const s = await branchSetup(env, owner, repo);
  if ("error" in s) return;
  const ls = await git(["ls-remote", "--heads", s.r.mirror_url], s.dir, s.net);
  if (ls.code) return;
  const tips = new Map(heads(ls.out)), up = `refs/upstream/${s.main}`;
  const forget = (name: string) => env.DB.prepare("UPDATE branches SET upstream_ref = NULL WHERE owner = ? AND repo = ? AND name = ?").bind(owner, repo, name).run();
  for (const br of results) {
    try {
      const ref = br.upstream_ref, tip = tips.get(ref), had = await taken(s, ref);
      if (!tip) { if (br.status === "merged") await forget(br.name); continue; }
      if (br.status === "open") {
        // Main may have taken in a branch this one's stacked on (ontoSquash), even when this one didn't move.
        const theirs = tip === had ? tip : await fetchBranch(s, ref);
        if (theirs) {
          await catchUp(env, owner, repo, s, br.name, ref, theirs);
          await clashOnlyInGit(env, owner, repo, s, br.name, theirs);
          // Its place in the merge plan, as a status GitHub's merge-when-ready can wait on (#1219).
          await postOrder(env, owner, repo, br.name, theirs).catch(() => null);
        }
        continue;
      }
      // Deleting a merged branch upstream is a push too: a pull-only mirror leaves it be.
      if (tip !== had || s.r.mirror_pull_only) continue;
      const m = await git(["merge-tree", "--write-tree", up, tip], s.dir);
      if (m.code || m.out.trim().split("\n")[0] !== await must(["rev-parse", `${up}^{tree}`], s.dir)) continue;
      const d = await git(["push", "--porcelain", `--force-with-lease=refs/heads/${ref}:${tip}`, s.r.mirror_url, `:refs/heads/${ref}`], s.dir, s.net);
      if (d.code) continue;
      await git(["update-ref", "-d", tracking(ref)], s.dir);
      await git(["update-ref", "-d", squashRef(ref)], s.dir);
      await forget(br.name);
    } catch { /* that branch tries again next sync */ }
  }
}

/**
 * Upstream's pull requests come over on their own (#1773): each branch whose tip a `refs/pull/N/head` points at,
 * not in main yet and never opened here (merged, archived or open), is opened like the ⤓ button does.
 * A few per sync, so a repo with a long PR list fills in over several. Hosts with no pull refs have none to open.
 */
const PULLS_PER_SYNC = 5;
async function openPullBranches(env: Env, owner: string, repo: string) {
  const s = await branchSetup(env, owner, repo);
  if ("error" in s) return;
  const ls = await git(["ls-remote", s.r.mirror_url, "refs/heads/*", "refs/pull/*/head"], s.dir, s.net);
  if (ls.code) return;
  const pulled = new Set(ls.out.split("\n").filter((l) => /\trefs\/pull\/\d+\/head$/.test(l)).map((l) => l.split("\t")[0]));
  if (!pulled.size) return;
  const { results } = await env.DB.prepare("SELECT name, upstream_ref FROM branches WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ name: string; upstream_ref: string | null }>();
  const known = new Set(results.flatMap((b) => [b.name, b.upstream_ref ?? ""]));
  let opened = 0;
  for (const [ref, commit] of heads(ls.out.split("\n").filter((l) => l.includes("\trefs/heads/")).join("\n"))) {
    if (opened >= PULLS_PER_SYNC) break;
    if (ref === s.main || known.has(ref) || !pulled.has(commit)) continue;
    const tip = await fetchBranch(s, ref).catch(() => null);
    if (!tip || await isAncestor(s.dir, tip, `refs/heads/${s.main}`)) continue;
    if ((await openUpstreamBranch(env, owner, repo, ref, owner))?.status === 201) opened++;
  }
}

/** Each open branch's upstream tip and main's, as clashOnlyInGit last looked at them: it looks at each pair once. */
const lookedAt = new Map<string, string>();

/**
 * Upstream's tip `theirs` of open branch `name`, and main's tip, clash in git (#1190): GitHub's pull request
 * shows a conflict until main comes in. When the line-id merge settles it, the branch takes main in and
 * pushes that (branches.ts takeMainUpstream). Main's git holds a merge from its next commit, which a sync
 * follows, so this runs here and not in the merge. A mirror that pushes no branches leaves it be.
 */
async function clashOnlyInGit(env: Env, owner: string, repo: string, s: Setup, name: string, theirs: string) {
  if (s.r.mirror_pull_only || (s.r.crew_artifact && !s.r.mirror_push_crew)) return;
  const tip = await must(["rev-parse", `refs/heads/${s.main}`], s.dir), key = `${s.dir}\n${name}`, pair = `${theirs} ${tip}`;
  if (lookedAt.get(key) === pair) return;
  lookedAt.set(key, pair);
  if ((await git(["merge-tree", "--write-tree", "--name-only", "--no-messages", theirs, tip], s.dir)).code !== 1) return;
  const { takeMainUpstream } = await import("./branches.ts");
  await takeMainUpstream(env, owner, repo, name);
}

/** /api/repos/:o/:r/mirror/branches[/:b/pull|push]: reading is for anyone who can read the repo, the rest for its owner. */
/** A folder mirror's folder, or null for a whole-repo mirror or any other repo. */
const folderOf = async (env: Env, owner: string, repo: string) =>
  (await repoRow<{ mirror_path: string | null }>(env, owner, repo, "mirror_path", { mirrored: true }))?.mirror_path ?? null;
const FOLDER_ONLY = "a folder mirror sends its work up as one branch of its own, so upstream's branches and tags stay upstream";

export async function mirrorBranchRoute(req: Request, env: Env, p: string[], owner: string, repo: string, user: string | null) {
  if (p[5] !== "branches") return null;
  if (await folderOf(env, owner, repo)) return fail("FolderMirror", FOLDER_ONLY);
  if (!p[6] && req.method === "GET") return upstreamBranches(env, owner, repo);
  if (req.method !== "POST") return null;
  if (user !== owner) return fail("OwnerOnly", "owner only");
  let run: () => Promise<Response | undefined>;
  if (!p[6]) {
    const b = need(await readBody(req), obj({ ref: str(255), name: opt(str(255)) }), "give the upstream branch as ref");
    if (b instanceof Response) return b;
    run = () => openUpstreamBranch(env, owner, repo, b.ref, user, b.name);
  } else if (p[7] === "push" && !p[8]) run = () => pushBranch(env, owner, repo, p[6]!);
  else if (p[7] === "pull" && !p[8]) run = () => pullBranch(env, owner, repo, p[6]!);
  else return null;
  // One at a time with the repo's syncs, which follow these branches too.
  return serial(owner, repo, run).catch(caught);
}

// Tags (#879). Syncs fetch with --no-tags; a mirror's tags come and go on asking:
//
//   GET  /api/repos/:o/:r/mirror/tags                upstream's tags, each here (same commit), differs, or not here
//   POST /api/repos/:o/:r/mirror/tags {names?}        (owner) fetch upstream's tags that aren't here (all, or these)
//   POST /api/repos/:o/:r/mirror/tags/:name/push      (owner) push the tag here upstream, never forced
//
// They're the repo's own git's tags (tags.ts makes and lists them), so a repo
// with private lines, whose own git isn't upstream's history, has none to trade.

type UpTag = { name: string; commit: string; here: "same" | "differs" | null };
/** Tags from `git ls-remote` or `for-each-ref` lines (a hash, then a ref), peeled to the commit. */
const tagsOf = (out: string) => {
  const m = new Map<string, string>();
  for (const l of out.split("\n")) {
    const [hash, ref] = l.trim().split(/\s+/);
    if (!hash || !ref?.startsWith("refs/tags/")) continue;
    if (ref.endsWith("^{}")) m.set(ref.slice(10, -3), hash);
    else if (!m.has(ref.slice(10))) m.set(ref.slice(10), hash);
  }
  return m;
};
/** The repo's own git and how to reach upstream, or why its tags can't go between them. */
async function tagSetup(env: Env, owner: string, repo: string) {
  const r = await row(env, owner, repo), lg = localGit(env);
  if (!r || !lg) throw refused("NotAMirror", "not a mirror");
  if (r.crew_artifact) throw refused("PrivateLines", "this repo has private lines, so its git isn't upstream's history: its tags stay here");
  return { r, dir: lg.path(r.artifact), net: await remoteEnv(env, owner, r.mirror_url) };
}
const hereTags = async (dir: string) => tagsOf(await must(["for-each-ref", "--format=%(objectname) %(refname)%0a%(*objectname) %(refname)^{}", "refs/tags"], dir));

/** Upstream's tags, highest version first, each with whether this repo has it. */
export async function upstreamTags(env: Env, owner: string, repo: string, s?: Awaited<ReturnType<typeof tagSetup>>): Promise<UpTag[]> {
  s ??= await tagSetup(env, owner, repo);
  const ls = await git(["ls-remote", "--tags", s.r.mirror_url], s.dir, s.net);
  if (ls.code) throw unanswered("upstream didn't answer", ls.err);
  const ours = await hereTags(s.dir);
  return [...tagsOf(ls.out)].map(([name, commit]) => ({ name, commit, here: ours.has(name) ? ours.get(name) === commit ? "same" as const : "differs" as const : null })).sort(byVersion);
}

/**
 * Fetch upstream's tags that this repo doesn't have (all, or those in `names`),
 * with the commits they name. A tag here already is left as it is, even where
 * upstream's names another commit. A mirror is a shallow clone, so the commits
 * come shallow too, not all the history behind them.
 */
export async function fetchTags(env: Env, owner: string, repo: string, names?: string[]) {
  const s = await tagSetup(env, owner, repo), up = await upstreamTags(env, owner, repo, s);
  const want = up.filter((t) => !t.here && (!names || names.includes(t.name)));
  const missing = names?.filter((n) => !up.some((t) => t.name === n)) ?? [];
  if (want.length) {
    const shallow = (await must(["rev-parse", "--is-shallow-repository"], s.dir)) === "true";
    for (let i = 0; i < want.length; i += 50) {
      const f = await git(["fetch", "--quiet", "--no-tags", ...(shallow ? ["--depth=1"] : []), s.r.mirror_url, ...want.slice(i, i + 50).map((t) => `refs/tags/${t.name}:refs/tags/${t.name}`)], s.dir, s.net, 10 * 60_000);
      if (f.code) throw unanswered("upstream didn't send them", f.err);
    }
  }
  return { fetched: want.map((t) => t.name), kept: up.filter((t) => t.here === "differs" && (!names || names.includes(t.name))).map((t) => t.name), missing };
}

/** Push this repo's tag `name` upstream. Never forced: upstream's own tag of that name stays. */
export async function pushTag(env: Env, owner: string, repo: string, name: string) {
  const s = await tagSetup(env, owner, repo), ours = (await hereTags(s.dir)).get(name);
  if (s.r.mirror_pull_only) throw refused("PullOnly", "this mirror is pull-only, so nothing goes upstream");
  if (!ours) throw refused("NoSuchTag", `no tag ${name} here`);
  const p = await git(["push", "--porcelain", s.r.mirror_url, `refs/tags/${name}:refs/tags/${name}`], s.dir, s.net);
  const said = [p.err, p.out].filter(Boolean).join("\n");
  if (/\[up to date\]/.test(said)) return { pushed: false, name, commit: ours };
  if (p.code) throw /\[rejected\]|already exists/.test(said) ? refused("TagExists", `upstream already has a tag ${name} on another commit`) : unanswered("upstream didn't take the tag", said);
  return { pushed: true, name, commit: ours };
}

/** /api/repos/:o/:r/mirror/tags[/:name/push]: reading is for anyone who can read the repo, the rest for its owner. */
export async function mirrorTagRoute(req: Request, env: Env, p: string[], owner: string, repo: string, user: string | null) {
  if (p[5] !== "tags") return null;
  if (await folderOf(env, owner, repo)) return fail("FolderMirror", FOLDER_ONLY);
  let run: () => Promise<unknown>;
  if (!p[6] && req.method === "GET") run = () => upstreamTags(env, owner, repo);
  else if (req.method !== "POST") return null;
  else if (user !== owner) return fail("OwnerOnly", "owner only");
  else if (!p[6]) {
    const b = need(await readBody(req), obj({ names: opt(arr(str(255), Infinity)) }), "names: a list of tag names");
    if (b instanceof Response) return b;
    if (b.names?.some(tagNameError)) return fail("BadInput", "names: a list of tag names");
    run = () => fetchTags(env, owner, repo, b.names);
  } else if (p.at(-1) === "push" && p.length > 7) {
    const name = p.slice(6, -1).join("/"), bad = tagNameError(name);
    if (bad) return fail("BadInput", bad);
    run = () => pushTag(env, owner, repo, name);
  }
  else return null;
  // One at a time with the repo's syncs.
  return serial(owner, repo, run).then((v) => json(v), caught);
}

/** A remote someone pasted:a GitHub repo in any of its forms, or any git URL. */
function remoteOf(s: string): { url: string; upstream: string; name: string } | null {
  const v = s.trim().replace(/^git\s+clone\s+/, "").split(/\s+/).find((w) => !w.startsWith("-")) ?? "";
  const anyGit = /^(?:https?|ssh|git|file):\/\//i.test(v) || /^[^\s@/]+@[^\s:/]+:/.test(v) || v.startsWith("/");
  const gh = !anyGit || /github\.com[:/]/i.test(v) ? parseRepo(s) : null;
  if (gh) return { url: `https://github.com/${gh}.git`, upstream: `github:${gh}`, name: gh.split("/")[1]! };
  if (!anyGit) return null;
  const last = v.replace(/\/+$/, "").split(/[/:]/).pop()!.replace(/\.git$/, "");
  return { url: v, upstream: shownUrl(v), name: last };
}

/** POST /api/mirrors's body: `url` is checked as a remote after, so a bad one gets the long message. */
const MIRROR_BODY = obj({ url: str(4096, { min: 0, dflt: "" }), name: opt(str(100)), visibility: opt(oneOf(["public", "private"])), pullOnly: opt(bool()), path: opt(str(1000)), branch: opt(str(255)) });

/** POST /api/mirrors {url, name?, visibility?}: clone any git remote into a repo you own that keeps in step with it. */
export async function mirrorRoutes(req: Request, env: Env, p: string[], user: string | null): Promise<Response | null> {
  if (p[1] !== "mirrors" || p[2] || req.method !== "POST") return null;
  if (!user) return fail("SignInFirst", "sign in first");
  const lg = localGit(env);
  if (!lg) return fail("GitUnavailable", "mirrors need git on your machine: dig it up in the desktop app");
  const b = need(await readBody(req), MIRROR_BODY);
  if (b instanceof Response) return b;
  const src = remoteOf(b.url);
  if (!src) return fail("BadInput", "give a git remote: a GitHub owner/name, an https or ssh URL, or git@host:path");
  // One folder of it (folder-mirror.ts): {path}, or a GitHub folder URL (.../tree/<branch>/<path>).
  let path: string | null = null, want: string | null = null;
  const folder = parseFolder(b.url);
  if (folder) ({ branch: want, path } = await branchAndPath(src.upstream.replace(/^github:/, ""), folder));
  if (b.path !== undefined) path = b.path;
  if (b.branch !== undefined) want = branchNameError(b.branch) ? "" : b.branch;
  if (want === "") return fail("BadBranchName", "bad branch name");
  if (path !== null && !(path = folderPath(path))) return fail("BadInput", "path: a folder of the repo, like apps/web");
  if (path) return folderMirror(env, lg, user, src, path, want, b);
  const name = b.name || src.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!NAME.test(name)) return fail("BadInput", "bad repo name");
  const visibility = b.visibility ?? "public";
  if (await repoRow(env, user, name, "1")) return fail("RepoExists", "you already have a repo with that name");

  // Shallow, like a dig: upstream's history stays upstream, and our commits build on its tip.
  const art = `${user}--${name}`, dir = lg.path(art);
  rmSync(dir, { recursive: true, force: true });   // no row owns this name, so anything here is an orphan
  const c = await git(["clone", "--bare", "--quiet", "--single-branch", "--depth", "1", src.url, dir], undefined, await remoteEnv(env, user, src.url), 30 * 60_000);
  if (c.code) {
    rmSync(dir, { recursive: true, force: true });
    return down(`couldn't clone ${shownUrl(src.url)}: it didn't answer, or it isn't there for this machine to read`, c.err);
  }
  lg.stamp(dir, { description: `${user}'s mirror of ${src.upstream}`, source: src.upstream });
  const branch = await must(["symbolic-ref", "--short", "HEAD"], dir), sha = await must(["rev-parse", "HEAD"], dir);
  await must(["update-ref", `refs/upstream/${branch}`, sha], dir);
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO repos (owner, name, visibility, created_at, artifact, artifact_remote, branch, upstream, upstream_commit, mirror_url, mirror_pull_only, mirror_state, mirror_synced_at, mirror_next_at, mirror_fails, git_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ok', ?, ?, 0, ?)`).bind(user, name, visibility, now, art, lg.remote(art), branch, src.upstream, sha, src.url, b.pullOnly ? 1 : null, now, now + EVERY, sha).run();
  return json({ owner: user, name, upstream: src.upstream, commit: sha, mirror: true, pullOnly: !!b.pullOnly }, 201);
}

/** POST /api/mirrors with a folder: a repo of upstream's folder alone, its history split out from here on. */
async function folderMirror(env: Env, lg: LocalGit, user: string, src: { url: string; upstream: string; name: string }, path: string, want: string | null, b: Of<typeof MIRROR_BODY>) {
  const name = b.name || path.split("/").pop()!.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!NAME.test(name)) return fail("BadInput", "bad repo name");
  const visibility = b.visibility ?? "public";
  if (await repoRow(env, user, name, "1")) return fail("RepoExists", "you already have a repo with that name");
  const art = `${user}--${name}`, dir = lg.path(art), net = await remoteEnv(env, user, src.url);
  rmSync(dir, { recursive: true, force: true });   // no row owns this name, so anything here is an orphan
  const drop = (res: Response) => { rmSync(dir, { recursive: true, force: true }); return res; };
  // Upstream's default branch, unless one was named: what its HEAD points at.
  let branch = want;
  if (!branch) {
    const ls = await git(["ls-remote", "--symref", src.url, "HEAD"], undefined, net, 60_000);
    branch = /^ref: refs\/heads\/(\S+)\s+HEAD/m.exec(ls.out)?.[1] ?? null;
    if (!branch) return drop(down(`couldn't reach ${shownUrl(src.url)}, or it has no default branch`, ls.err));
  }
  if ((await git(["init", "--quiet", "--bare", dir])).code) return drop(json({ error: "couldn't make its git" }, 500));
  const f = await git(["fetch", "--quiet", "--no-tags", "--depth", "1", src.url, `+refs/heads/${branch}:${sourceRef(branch)}`], dir, net, 30 * 60_000);
  if (f.code) return drop(down(`couldn't fetch ${branch} from ${shownUrl(src.url)}`, f.err));
  const source = await must(["rev-parse", sourceRef(branch)], dir);
  const tip = await split(git, dir, path, null, source, null);
  if (!tip) return drop(fail("NoSuchFolder", `${branch} has no folder ${path}`));
  await keepDeps(dir, path, branch, source);
  for (const [ref, sha] of [[`refs/heads/${branch}`, tip], [`refs/upstream/${branch}`, tip], [splitFromRef(branch), source]]) await must(["update-ref", ref!, sha!], dir);
  await must(["symbolic-ref", "HEAD", `refs/heads/${branch}`], dir);
  const upstream = `${src.upstream}/tree/${branch}/${path}`;
  lg.stamp(dir, { description: `${user}'s mirror of ${upstream}`, source: upstream });
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO repos (owner, name, visibility, created_at, artifact, artifact_remote, branch, upstream, upstream_commit, mirror_url, mirror_pull_only, mirror_path, mirror_state, mirror_synced_at, mirror_next_at, mirror_fails, git_seen)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ok', ?, ?, 0, ?)`).bind(user, name, visibility, now, art, lg.remote(art), branch, upstream, tip, src.url, b.pullOnly ? 1 : null, path, now, now + EVERY, tip).run();
  return json({ owner: user, name, upstream, commit: tip, mirror: true, pullOnly: !!b.pullOnly, path, sends: sendBranch(name) }, 201);
}

// A dug fork, turned into a mirror (#875). A dig on the desktop is a shallow clone of upstream, so its git
// already holds the commit it was dug at (upstream_commit): that's the commit both sides agree on, and from
// there the usual sync takes over. Its own commits since the dig are ahead of upstream, so the first sync
// pushes them; the page says so, and asks first. Two sides that never synced shouldn't lose a line on it:
//
//   - the POST names how many commits it means to send up ({ahead}, as GET said), so nothing blind
//     (an agent, a stale page) pushes more than the owner saw, and
//   - the first sync asks whatever git_truth says: a clash or a rewritten upstream stops there, with
//     both sides as they were, for the owner to settle in the Upstream panel.
//
//   GET  /api/repos/:o/:r/mirror/turn  (owner) whether it can be turned, and what the first sync would send up
//   POST /api/repos/:o/:r/mirror/turn  (owner) turn it: a mirror from now on, synced at once
//
// A repo of your own (made here, from the starter, any repo that isn't a mirror) is sent out later the same way,
// to an outside address (#6993): GET ?url=… and POST {url, ahead}. Nothing upstream is agreed on, so it's always
// push-out: this copy is the truth, main goes up only, never forced, nothing is fetched, and an outside that has
// commits this copy doesn't makes it hold and say so (step's push-out). The card's mode switch can change it after.

/** Where a fork's `upstream` can be fetched from and pushed to: a whole GitHub repo, or a git URL. Not a folder of one. */
export function upstreamRemote(upstream: string | null | undefined) {
  if (!upstream) return null;
  const gh = /^github:([\w.-]+\/[\w.-]+)$/.exec(upstream);
  if (gh) return `https://github.com/${gh[1]}.git`;
  return /^(?:https?|ssh|git|file):\/\//i.test(upstream) ? upstream : null;
}

type Turn = { artifact: string; url: string; branch: string; commit: string; ahead: number; out?: true };
/** What turning `owner/repo` into a mirror would do, or why it can't be. With `to`, an outside address: sent out there (#6993). */
async function turnable(env: Env, owner: string, repo: string, to?: string): Promise<Turn | { error: string; tag: ErrorTag }> {
  const lg = localGit(env);
  if (!lg) return { error: "mirrors need git on your machine: turn it into one in the desktop app", tag: "GitUnavailable" };
  const r = await repoRow<{ artifact: string; branch: string | null; upstream: string | null; upstream_commit: string | null; mirror_url: string | null; crew_artifact: string | null }>(env, owner, repo, "artifact, branch, upstream, upstream_commit, mirror_url, crew_artifact");
  if (!r) return { error: "not found", tag: "NoSuchRepo" };
  if (r.mirror_url) return { error: "it's a mirror already", tag: "AlreadyMirror" };
  if (to !== undefined) {
    const src = remoteOf(to);
    if (!src) return { error: "give a git remote: a GitHub owner/name, an https or ssh URL, git@host:path, or a folder", tag: "BadInput" };
    // Push-out sends the repo's own git; a crew's copy with private lines in it would sync the other way (step).
    if (r.crew_artifact) return { error: "it keeps private lines in a crew's copy, and push-out sends only the repo's own git: make a new repo of it to send out", tag: "CrewCopy" };
    const dir = lg.path(r.artifact), branch = r.branch ?? "main";
    const tip = await git(["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], dir);
    if (tip.code) return { error: `${branch} has no commits yet: commit something first, then send it out`, tag: "NothingCommitted" };
    const n = await git(["rev-list", "--count", `refs/heads/${branch}`], dir);
    return { artifact: r.artifact, url: src.url, branch, commit: tip.out.trim(), ahead: n.code ? 0 : Number(n.out.trim()), out: true };
  }
  const url = upstreamRemote(r.upstream);
  if (!url) return { error: r.upstream ? "only a whole repo can be a mirror, not one folder of it" : "it isn't a fork of anything", tag: "NotAFork" };
  const dir = lg.path(r.artifact), branch = r.branch ?? "main";
  // A dig too big to clone came from a tarball, as one commit of its own: nothing upstream would know.
  if (!r.upstream_commit || (await git(["cat-file", "-e", `${r.upstream_commit}^{commit}`], dir)).code)
    return { error: "its git doesn't have the commit it was dug at, so there's nothing to sync from: make a new mirror of upstream instead", tag: "NoSyncBase" };
  // Its git started over since (a fresh start pushed to it): none of its commits build on upstream's.
  if (!(await isAncestor(dir, r.upstream_commit, `refs/heads/${branch}`)))
    return { error: "its history doesn't build on the commit it was dug at any more, so there's nothing to sync from: make a new mirror of upstream instead", tag: "NoSyncBase" };
  const n = await git(["rev-list", "--count", `${r.upstream_commit}..refs/heads/${branch}`], dir);
  return { artifact: r.artifact, url, branch, commit: r.upstream_commit, ahead: n.code ? 0 : Number(n.out.trim()) };
}

/** Where a fork turned into a mirror keeps the commit it was dug at, until its first push upstream has gone (#4771). */
const turnedRef = (branch: string) => `refs/turned/${branch}`;

/**
 * A fork's commits from before it was a mirror (`top`'s, less those in any of `not`, in the git at `dir`),
 * made again as a mirror's are (archive.ts byline): by this machine's git identity, with a `Co-authored-by`
 * for a handle other than the owner. Trees, parents, dates and messages stay, so the same commits come out
 * each time; one already by this identity, on parents that didn't change, stays as it is. No ref moves:
 * the new tip, and each old commit's new one.
 */
async function restamp(dir: string, top: string, not: string[], owner: string, id: { name: string; email: string }) {
  const commits = (await must(["rev-list", "--reverse", "--topo-order", top, ...not.map((c) => `^${c}`)], dir)).split("\n").filter(Boolean);
  const map = new Map<string, string>();
  for (const c of commits) {
    const [an, ae, ad, cd, parents, body] = (await must(["log", "-1", "--format=%an%x00%ae%x00%aI%x00%cI%x00%P%x00%B", c], dir)).split("\0");
    const message = body!.replace(/\n+$/, "");
    const mine = an === id.name && ae === id.email, owners = an === owner || an === GIT_BOT || ae === `${owner}@${GIT_EMAIL_DOMAIN}`;
    const credit = `Co-authored-by: ${an} <${ae}>`;
    const text = mine || owners || message.includes(credit) ? message : `${message}\n\n${credit}`;
    const by = { GIT_AUTHOR_NAME: id.name, GIT_AUTHOR_EMAIL: id.email, GIT_AUTHOR_DATE: ad!, GIT_COMMITTER_NAME: id.name, GIT_COMMITTER_EMAIL: id.email, GIT_COMMITTER_DATE: cd! };
    const was = parents!.split(" ").filter(Boolean), now = was.map((p) => map.get(p) ?? p);
    const same = mine && now.every((p, i) => p === was[i]);
    map.set(c, same ? c : await must(["commit-tree", `${c}^{tree}`, ...now.flatMap((p) => ["-p", p]), "-m", text], dir, by));
  }
  return { tip: map.get(top) ?? top, map };
}

/** Each commit's codeSplitter note, onto the commit made again from it (the old ones stay under refs/kept). */
async function carryNotes(dir: string, map: Map<string, string>) {
  const noted = new Set((await git(["notes", `--ref=${NOTES_REF}`, "list"], dir)).out.split("\n").map((l) => l.split(" ")[1]).filter(Boolean));
  for (const [old, now] of map) if (old !== now && noted.has(old)) await git(["notes", `--ref=${NOTES_REF}`, "copy", "-f", old, now], dir);
}

/** POST /api/repos/:o/:r/mirror/turn's body: the count the owner was shown, and for a repo of your own, where it goes. */
// ahead and pullOnly are checked after turnable, as before: a wrong ahead is CommitsAhead with the real count, a repo
// that is a mirror already says so whatever pullOnly is.
const TURN_BODY = obj({ ahead: opt(raw), pullOnly: opt(raw), url: opt(str(4096)) });

/** GET|POST /api/repos/:o/:r/mirror/turn, for the owner. */
export async function turnRoute(req: Request, env: Env, owner: string, repo: string, user: string | null) {
  if (user !== owner) return fail("OwnerOnly", "owner only");
  if (req.method !== "GET" && req.method !== "POST") return fail("WrongMethod", "GET or POST");
  // An empty ?url= is no address: it asks about a fork, as leaving it off does.
  const b = req.method === "POST" ? need(await readBody(req), TURN_BODY) : { url: new URL(req.url).searchParams.get("url") || undefined };
  if (b instanceof Response) return b;
  const pullOnly = "pullOnly" in b && b.pullOnly === true, ahead = "ahead" in b ? b.ahead : undefined;
  const turned = await serial(owner, repo, async () => {
    const t = await turnable(env, owner, repo, b.url);
    if ("error" in t) return fail(t.tag, t.error);
    if ("pullOnly" in b && b.pullOnly !== undefined && typeof b.pullOnly !== "boolean") return fail("BadInput", "pullOnly: true or false");
    if (t.out && pullOnly) return fail("BadInput", "sending it out pushes: pull only needs a fork to pull from");
    if (req.method === "GET") return json({ url: shownUrl(t.url), branch: t.branch, commit: t.commit, ahead: t.ahead, ...(t.out && { mode: "out" }) });
    // What goes up is what the owner was shown: a commit made since (or a POST that never looked) asks again.
    if (!pullOnly && ahead !== t.ahead) return fail("CommitsAhead", `${t.ahead} commit${t.ahead === 1 ? "" : "s"} made here would go up: say {ahead: ${t.ahead}} to send ${t.ahead === 1 ? "it" : "them"}`, { ahead: t.ahead });
    // The agreed commit is upstream's tip as far as this copy knows; a mirror stays, with no dig's time limit.
    const lg = localGit(env)!, dir = lg.path(t.artifact);
    if (t.out) {
      // Nothing agreed on: no refs/upstream, so the first push sends all of main, and only a fast-forward is taken.
      // `upstream` (where it came from) stays, for the About panel.
      await env.DB.prepare("UPDATE repos SET mirror_url = ?, mirror_push_out = 1, mirror_pull_only = NULL, mirror_primary = 'here', upstream_commit = NULL, mirror_state = 'ok', mirror_error = NULL, mirror_clash = NULL, mirror_fails = 0, mirror_down_since = NULL, mirror_next_at = ?, expires_at = NULL WHERE owner = ? AND name = ? AND mirror_url IS NULL")
        .bind(t.url, Date.now(), owner, repo).run();
      return null;
    }
    await must(["update-ref", `refs/upstream/${t.branch}`, t.commit], dir);
    // Its commits since the dig are restamped as the first push goes up (step's stamp), in the crew's copy too when that's the one pushed.
    await must(["update-ref", turnedRef(t.branch), t.commit], dir);
    const crew = (await repoRow<{ crew_artifact: string | null }>(env, owner, repo, "crew_artifact"))?.crew_artifact;
    if (crew && existsSync(lg.path(crew))) await git(["update-ref", turnedRef(t.branch), t.commit], lg.path(crew));
    await env.DB.prepare("UPDATE repos SET mirror_url = ?, mirror_state = 'ok', mirror_error = NULL, mirror_clash = NULL, mirror_fails = 0, mirror_down_since = NULL, mirror_next_at = ?, expires_at = NULL, mirror_pull_only = ? WHERE owner = ? AND name = ? AND mirror_url IS NULL")
      .bind(t.url, Date.now(), pullOnly ? 1 : null, owner, repo).run();
    return null;
  });
  if (turned) return turned;
  // Its first sync, now: upstream's news comes in, and this copy's commits since the dig go up. It asks before taking a side.
  await syncMirror(env, owner, repo, { ask: true });
  return json(await mirrorStatus(env, owner, repo), 201);
}
