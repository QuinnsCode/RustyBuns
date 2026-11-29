// Layout: backup copies: a repo's git, pushed to two or three more places after each commit (desktop)
// Backup copies (desktop). The repo's bare git in ~/.codesplitters is one copy on one disk. A
// backup is another: a folder on this machine or another disk (made a bare repo the first time),
// or any git remote this machine can reach (another Mac over ssh). After every commit and every
// mirror sync the desktop pushes branches, tags and notes to each one, never forced: a backup that
// has a commit the repo doesn't is left as it is and says so, so a bad rewrite here can't wipe it.
// GitHub can be gone for a day and the repo still lives in three places you own.
//
//   GET    /api/repos/:o/:r/backups            each backup, where it is and when it last took a copy
//   POST   /api/repos/:o/:r/backups {target}   (owner) add one; it takes a copy now
//   POST   /api/repos/:o/:r/backups {run: true} (owner) copy to all of them now
//   DELETE /api/repos/:o/:r/backups {target}   (owner) stop copying there (the copy itself stays)

import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, resolve } from "node:path";
import { bool, obj, opt, str } from "@rustybuns/util/guard";
import { fail, json, need, readBody, type Env } from "./env.ts";
import { git, localGit, shownUrl } from "./mirror.ts";
import { repoRow } from "./repos.ts";

/** At most this many backups a repo: three spares is plenty, and each push takes a moment. */
export const MAX_BACKUPS = 3;
/** What every backup gets: branches, tags and the notes (the "why" layer). Not forced. */
const REFSPECS = ["refs/heads/*:refs/heads/*", "refs/tags/*:refs/tags/*", "refs/notes/*:refs/notes/*"];

export interface Backup { target: string; shown: string; kind: "folder" | "remote"; lastSha: string | null; lastAt: number | null; error: string | null }
interface BackupRow { target: string; last_sha: string | null; last_at: number | null; error: string | null }

/** A folder (absolute, or ~/...) as a full path, or null when `t` is a git remote URL. */
function folderOf(t: string): string | null {
  if (/^(ssh|https?|git|file):\/\//i.test(t) || /^[\w.-]+@[\w.-]+:/.test(t)) return null;
  const p = t.startsWith("~/") ? resolve(homedir(), t.slice(2)) : t;
  return isAbsolute(p) ? resolve(p) : null;
}
/** Where a backup is, or why it can't be one. */
function targetOf(t: string): { target: string } | { error: string } {
  const s = t.trim();
  if (!s || s.length > 1024 || /[\0\n]/.test(s) || s.startsWith("-")) return { error: "give a folder (like /Volumes/Spare/RustyBuns.git or ~/backups/RustyBuns.git) or a git remote" };
  const f = folderOf(s);
  if (f) return { target: f };
  if (/^(ssh|https?|git|file):\/\//i.test(s) || /^[\w.-]+@[\w.-]+:/.test(s)) return { target: s };
  return { error: "a folder must be a full path (it starts with / or ~/)" };
}

export async function backupsOf(env: Env, owner: string, repo: string): Promise<Backup[]> {
  const { results } = await env.DB.prepare("SELECT target, last_sha, last_at, error FROM repo_backups WHERE owner = ? AND repo = ? ORDER BY added_at")
    .bind(owner, repo).all<BackupRow>();
  return results.map((b) => ({ target: b.target, shown: shownUrl(b.target), kind: folderOf(b.target) ? "folder" : "remote", lastSha: b.last_sha, lastAt: b.last_at, error: b.error }));
}

/** One backup takes a copy: made as an empty bare repo first when it's a folder that isn't there yet. */
async function copyTo(dir: string, target: string, tip: string | null): Promise<{ sha: string | null; error: string | null }> {
  const f = folderOf(target);
  if (f && !existsSync(f)) {
    try { mkdirSync(dirname(f), { recursive: true }); } catch { return { sha: null, error: `couldn't make the folder ${dirname(f)}: is that disk plugged in?` }; }
    const made = await git(["init", "--quiet", "--bare", f]);
    if (made.code) return { sha: null, error: `couldn't make a git copy at ${f}` };
  }
  // A mirror's git is a shallow clone (upstream's recent history only): a folder backup takes it as it is.
  if (f) await git(["--git-dir", f, "config", "receive.shallowUpdate", "true"]);
  const p = await git(["push", "--porcelain", f ?? target, ...REFSPECS], dir);
  if (!p.code) return { sha: tip, error: null };
  const said = `${p.out}\n${p.err}`;
  if (/shallow update not allowed/i.test(said)) return { sha: null, error: `this repo's git is a shallow copy, and ${shownUrl(target)} won't take one: run git config receive.shallowUpdate true in it` };
  if (/\[rejected\]|non-fast-forward|fetch first/.test(said)) {
    const refs = [...said.matchAll(/^!\s+\S+:(refs\/\S+)/gm)].map((m) => m[1]!.replace(/^refs\/(heads|tags)\//, ""));
    return { sha: null, error: `this backup has commits the repo doesn't${refs.length ? ` on ${refs.slice(0, 3).join(", ")}` : ""}, so nothing there was written over: look at it before you trust either copy` };
  }
  if (f) return { sha: null, error: `couldn't write to ${f}: is that disk plugged in?` };
  console.warn(`backup ${shownUrl(target)}: ${said.slice(0, 1000)}`);
  return { sha: null, error: `${shownUrl(target)} didn't answer, so it tries again after the next commit` };
}

const running = new Map<string, Promise<void>>();
/** Every backup of the repo takes a copy, one repo's at a time (a second ask while one runs waits for it, then runs). */
export function runBackups(env: Env, owner: string, repo: string): Promise<void> {
  const key = `${owner}/${repo}`;
  const next = (running.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
    const lg = localGit(env);
    if (!lg) return;
    const r = await repoRow(env, owner, repo, "artifact, branch");
    if (!r) return;
    const dir = lg.path(String(r.artifact));
    const head = await git(["rev-parse", "--verify", "--quiet", `refs/heads/${r.branch ?? "main"}`], dir);
    const tip = head.code ? null : head.out.trim();
    for (const b of await backupsOf(env, owner, repo)) {
      const c = await copyTo(dir, b.target, tip);
      await env.DB.prepare("UPDATE repo_backups SET last_sha = COALESCE(?, last_sha), last_at = CASE WHEN ? IS NULL THEN last_at ELSE ? END, error = ? WHERE owner = ? AND repo = ? AND target = ?")
        .bind(c.sha, c.sha, Date.now(), c.error, owner, repo, b.target).run();
    }
  });
  running.set(key, next);
  next.finally(() => { if (running.get(key) === next) running.delete(key); }).catch(() => {});
  return next;
}

/** After a commit: copy to the backups without making the caller wait. */
export function backupSoon(env: Env, owner: string, repo: string) {
  if (localGit(env)) runBackups(env, owner, repo).catch(() => {});
}

const BODY = obj({ target: opt(str(1024)), run: opt(bool()) });

/** GET|POST|DELETE /api/repos/:o/:r/backups. Reading is for whoever can read the repo; changing, the owner's. */
export async function backupRoute(req: Request, env: Env, owner: string, repo: string, user: string | null) {
  if (!localGit(env)) return fail("GitUnavailable", "backup copies live on your machine: use the desktop app");
  if (req.method !== "GET") {
    if (user !== owner) return fail("OwnerOnly", "owner only");
    const b = need(await readBody(req), BODY);
    if (b instanceof Response) return b;
    if (req.method === "DELETE") {
      const t = b.target && targetOf(b.target);
      if (!t || "error" in t) return fail("BadInput", "{target}: the backup to stop copying to");
      await env.DB.prepare("DELETE FROM repo_backups WHERE owner = ? AND repo = ? AND target = ?").bind(owner, repo, t.target).run();
    } else if (b.target !== undefined) {
      const t = targetOf(b.target);
      if ("error" in t) return fail("BadInput", t.error);
      const r = await repoRow(env, owner, repo, "artifact");
      if (r && folderOf(t.target) === localGit(env)!.path(String(r.artifact))) return fail("BadInput", "that's the repo itself: a backup goes somewhere else");
      const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM repo_backups WHERE owner = ? AND repo = ?").bind(owner, repo).first<number>("n");
      if ((n ?? 0) >= MAX_BACKUPS) return fail("BadInput", `${MAX_BACKUPS} backups at most: stop one first`);
      await env.DB.prepare("INSERT OR IGNORE INTO repo_backups (owner, repo, target, added_at) VALUES (?, ?, ?, ?)").bind(owner, repo, t.target, Date.now()).run();
      await runBackups(env, owner, repo);
    } else if (b.run) await runBackups(env, owner, repo);
    else return fail("BadInput", "{target} to add one, or {run: true} to copy now");
  }
  return json(await backupsOf(env, owner, repo));
}
