// Layout: GitHub: a token from wherever there is one, your repos, digging one up as a fork
// GitHub: find a token wherever this host has one, list the caller's repos, and
// dig one up. Digging up is a fork: the repo is cloned into a git repo the
// caller owns (local git on the desktop, Cloudflare Artifacts on the edge) and
// GitHub never hears about the edits.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { symmetricDecrypt } from "better-auth/crypto";
import { accountsOn, isAdmin } from "./identity.ts";
import { artifactsFor, stubAll } from "./archive.ts";
import { fail, json, NAME, need, type Env, readBody } from "./env.ts";
import { arr, bool, check, field, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import { readJson } from "@rustybuns/util/http";
import { importTarball, tooBigToImport } from "./tarball.ts";
import { GIT_EMAIL_DOMAIN, type TreeFile } from "./git.ts";
import { clearOwn } from "./deploy-review.ts";
import { STARTER, isStarterText, renameStarter, starterNames } from "./starter.ts";
import { git, mirrorsOn, seeGit } from "./mirror.ts";
import { wipeSearch } from "./search.ts";
import { repoRow } from "./repos.ts";
import { hex, inBatches, listOf, sha256 } from "./util.ts";
import { charge, SITE, spend } from "./limits.ts";

/** A visitor's dig lasts a day; past the cap, the oldest goes first. Admins' digs keep. */
export const DIG_TTL = 24 * 3600_000;
/** Who owns the shared read-only copies the wrecking link digs. */
export const WRECK_OWNER = "github";
/**
 * The wrecking room's name for GitHub's `owner/repo`: readable, and a hash of the whole name (GitHub's are case-blind),
 * so `a/b-c` and `a-b/c`, or two long names that start alike, are two copies and not one.
 */
export const wreckName = async (full: string) => {
  const key = full.toLowerCase();
  const slug = key.replace(/[^a-z0-9]+/g, "-").slice(0, 30).replace(/^-+|-+$/g, "");
  return `${slug}-${(await sha256(key)).slice(0, 8)}`;
};
export const digCap = (env: Env) => Math.max(1, Number(env.DIG_CAP) || 20);

const API = "https://api.github.com";

/**
 * Can this host's Artifacts clone a private repo? The desktop's local git can,
 * with the token. Cloudflare Artifacts imports public HTTPS remotes only.
 */
const privateDigs = (env: Env) => (env.ARTIFACTS as { privateImports?: boolean } | undefined)?.privateImports === true;

/**
 * A GitHub token, and where it came from: a GITHUB_TOKEN secret, the caller's
 * GitHub sign-in (accounts on), or the GitHub CLI on this machine (the desktop,
 * which is one person's). Null means public repos only, at GitHub's lower rate limit.
 */
export async function githubToken(env: Env, user: string | null): Promise<{ token: string; via: "secret" | "account" | "gh" } | null> {
  if (env.GITHUB_TOKEN) return { token: env.GITHUB_TOKEN, via: "secret" };
  if (accountsOn(env)) {
    if (!user) return null;
    const accounts = await githubAccounts(env, user);
    const a = accounts.find((x) => x.active);
    return a ? { token: await a.token(), via: "account" } : null;
  }
  if (typeof Bun === "undefined" || env.GH_CLI === "off") return null;
  try {
    const out = Bun.spawnSync(["gh", "auth", "token"], { stderr: "ignore" });
    const token = out.success ? out.stdout.toString().trim() : "";
    return token ? { token, via: "gh" } : null;
  } catch { return null; }   // no gh installed
}

/**
 * The GitHub accounts linked to `user`'s sign-in, oldest first, which one digs: the
 * one they picked (users.github_account), else the one linked last; and which one
 * their hosted agents work as (users.agent_github), if they picked one. Tokens stay
 * encrypted until asked for; ones stored before encryption was on read as they are.
 */
export async function githubAccounts(env: Env, user: string) {
  const { results } = await env.DB.prepare(`SELECT a.id, a.accessToken, u.github_account AS pick, u.agent_github AS agent FROM account a JOIN users u ON u.auth_id = a.userId
    WHERE u.name = ? AND a.providerId = 'github' AND a.accessToken IS NOT NULL ORDER BY a.createdAt, a.id`).bind(user).all<{ id: string; accessToken: string; pick: string | null; agent: string | null }>();
  const rows = results;
  const active = rows.find((r) => r.id === r.pick)?.id ?? rows.at(-1)?.id;
  return rows.map((r) => ({ id: r.id, active: r.id === active, agent: r.id === r.agent, token: () => openToken(env, r.accessToken) }));
}

/**
 * The token `owner`'s hosted agents work on GitHub with: the linked GitHub they picked
 * for agents, never the one they dig as unless they picked that too. Null when none is
 * picked (or it was unlinked), so an agent stays off GitHub as its human.
 */
export async function agentGithubToken(env: Env, owner: string): Promise<string | null> {
  if (!accountsOn(env)) return null;
  const a = (await githubAccounts(env, owner)).find((x) => x.agent);
  return a ? a.token() : null;
}

/** Better Auth's encrypted token ($ba$ envelope, or hex from older versions) back to the token. */
export const openToken = async (env: Env, t: string) =>
  t.startsWith("$ba$") || (t.length % 2 === 0 && /^[0-9a-f]+$/i.test(t)) ? symmetricDecrypt({ key: env.BETTER_AUTH_SECRET!, data: t }) : t;

export const gh = (path: string, token?: string) => fetch(API + path, {
  headers: { accept: "application/vnd.github+json", "user-agent": "codesplitter", ...(token ? { authorization: `Bearer ${token}` } : {}) },
});

// GitHub's replies, the few fields we read of each. `readJson(res, X)` is null for a failed or odd reply.
const anyText = str(Infinity, { min: 0 });
/** GET /user */
export const GhUser = obj({ login: str() });
/** GET /repos/:repo, and each of GET /user/repos */
const GhRepo = obj({ full_name: str(), default_branch: str(), private: bool(false), description: opt(anyText) });
/** GET /user/repos: a repo GitHub sends oddly is left out */
const GhRepos = arr(GhRepo, Infinity, { drop: true });
/** GET /repos/:repo/branches */
const GhBranches = arr(obj({ name: str(Infinity) }), Infinity, { drop: true });
/** GET /repos/:repo/contents/:path: a file's base64 `content`, or a submodule's commit */
const GhContents = obj({ type: opt(str()), sha: opt(str()), content: opt(anyText) });
const Person = obj({ name: opt(anyText), email: opt(anyText), date: opt(anyText) });
/** GET /repos/:repo/commits/:ref */
const GhCommit = obj({ sha: str(), commit: obj({ message: anyText, author: opt(Person) }) });

/**
 * owner/name out of anything copied from GitHub: owner/name, a page URL (a
 * file, a branch, a PR...), an https or ssh remote, a raw file URL, or a
 * whole `git clone ...` or `gh repo clone ...` line.
 */
export function parseRepo(s: string): string | null {
  const words = s.trim().replace(/^(?:gh\s+repo\s+(?:clone|view|fork)|git\s+clone)\s+/, "").split(/\s+/);
  for (const w of words) {
    if (w.startsWith("-")) continue;   // a flag, like --depth
    const m = /^(?:(?:(?:https?|ssh|git):\/\/)?(?:[^@/\s]+@)?(?:www\.)?github\.com[:/]|(?:https?:\/\/)?raw\.githubusercontent\.com\/)?([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:[/?#].*)?$/.exec(w);
    if (m) return `${m[1]}/${m[2]}`;
  }
  return null;
}

/**
 * The `<branch>/<path>` of a GitHub folder URL (`.../tree/main/apps/example`), still run together,
 * since either may hold slashes (`branchAndPath` splits it). Null for anything else (#381).
 */
export function parseFolder(s: string): string | null {
  const m = /github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/tree\/([^?#\s]+)/.exec(s);
  if (!m) return null;
  const rest = m[1]!.split("/").filter(Boolean).map((w) => { try { return decodeURIComponent(w); } catch { return w; } }).join("/");
  return rest || null;
}

/** Split a folder URL's `<branch>/<path>` at the longest branch `repo` has, or its first slash if GitHub won't list them. */
export async function branchAndPath(repo: string, rest: string, token?: string): Promise<{ branch: string; path: string }> {
  const words = rest.split("/");
  if (words.length > 1) {
    let heads: Set<string> | null = null;
    const advert = await gitAdvert(repo).catch(() => null);
    if (advert) heads = new Set([...advert.matchAll(/[0-9a-f]{40} refs\/heads\/([^\0\n]+)/g)].map((m) => m[1]!.trim()));
    else if (token) {
      const res = await gh(`/repos/${repo}/branches?per_page=100`, token);
      const list = await readJson(res, GhBranches);
      if (list) heads = new Set(list.map((b) => b.name));
    }
    for (let i = words.length; i > 1 && heads; i--) {
      const branch = words.slice(0, i).join("/");
      if (heads.has(branch)) return { branch, path: words.slice(i).join("/") };
    }
  }
  return { branch: words[0]!, path: words.slice(1).join("/") };
}

/**
 * Every table keyed by a repo's (owner, repo) that a delete clears. A test reads the schema for tables with both
 * columns, so a new one is either here or in KEPT_ON_DELETE. `table|where` for one keyed another way.
 */
export const REPO_TABLES = ["repos|owner = ? AND name = ?", "collaborators", "files", "repo_search", "branches", "branch_files", "shares", "beams", "stamps", "tracks", "webhooks", "webhook_deliveries",
  "cuts", "deploys", "deploy_settings", "deploy_keys", "deploy_cleared", "dep_watches", "fit_cache", "check_runs", "check_settings", "check_watches", "ci_tokens", "follows", "line_events", "authors", "invites", "worktrees",
  "agent_runs", "presence", "mal_hits", "held", "leftover_answers", "uncommitted", "protect_main", "board_prs", "board_meta", "board_rounds", "rollbacks", "mervin_learning", "mervin_events",
  "dep_issues", "train_cars", "hook_verdicts", "mentions", "lane_counts", "bus_seats", "bus_passes", "ester_verdicts", "dexter_repos", "dexter_runs", "dexter_days", "dexter_trims", "handed_tokens",
  "fresh_starts", "fresh_objects", "game_kept", "git_pending", "repo_backups"];
/** Repo-keyed tables a delete keeps: the audit trail, for its owner until the account goes (REFERENCE.md, "Your destruction"). */
export const KEPT_ON_DELETE = ["audit"];

/** Forget a repo: its rows, its files' Durable Objects, and its git. An expired dig goes this way, and so does a repo its owner deletes. */
export async function evict(env: Env, owner: string, name: string) {
  const r = await repoRow(env, owner, name, "artifact, crew_artifact, old_artifacts, namespace");
  await stubAll(env, owner, name, "wipe");
  await wipeSearch(env, owner, name);
  // Checkouts off its git, on the desktop (worktrees.ts).
  await (await import("./worktrees.ts")).dropWorktrees(env, owner, name).catch(() => {});
  // Its agent threads' messages, files and session logs: a thread is named by its first run's id.
  const { results: runs } = await env.DB.prepare("SELECT id FROM agent_runs WHERE owner = ? AND repo = ?").bind(owner, name).all<{ id: number }>();
  const { threadFetch } = await import("./thread-do.ts");
  await inBatches(runs, (r) => threadFetch(env, owner, name, r.id, "/wipe", { method: "POST" }).catch(() => null));
  // Its git, the crew's copy, any it moved off with a fresh start, and one still being copied.
  const fresh = await env.DB.prepare("SELECT artifact, state FROM fresh_starts WHERE owner = ? AND repo = ?").bind(owner, name).first<{ artifact: string; state: string }>();
  await env.DB.batch([...REPO_TABLES.map((t) => {
    const [table, where = "owner = ? AND repo = ?"] = t.split("|");
    return env.DB.prepare(`DELETE FROM ${table} WHERE ${where}`).bind(owner, name);
  }), env.DB.prepare("DELETE FROM api_tokens WHERE repo = ?").bind(`${owner}/${name}`)]);
  const arts = [r?.artifact, r?.crew_artifact, ...JSON.parse((r?.old_artifacts as string) ?? "[]"), fresh && fresh.state !== "done" ? fresh.artifact : null];
  // Deleted from the namespace the repo's git lives in (an EU repo's is ARTIFACTS_EU), the same one every read goes through.
  const store = artifactsFor(env, r?.namespace);
  for (const a of arts) if (a) await store?.delete?.(a as string).catch(() => false);
}

/**
 * The submodules at `sha` and the commit each points at: in .gitmodules, then one contents call
 * each. Without a token that's github.com instead of the API (#394): .gitmodules raw, and each
 * gitlink from the trees down to it, fetched with git's own protocol.
 */
export async function submodules(repo: string, sha: string, token?: string) {
  let text: string;
  if (token) {
    const file = await readJson(await gh(`/repos/${repo}/contents/.gitmodules?ref=${sha}`, token), GhContents);
    if (!file) return [];
    text = atob(file.content?.replace(/\s/g, "") ?? "");
  } else {
    const res = await fetch(`https://raw.githubusercontent.com/${repo}/${sha}/.gitmodules`, { headers: { "user-agent": "codesplitter" } });
    if (!res.ok) return [];
    text = await res.text();
  }
  const paths = [...text.matchAll(/^\s*path\s*=\s*(.+?)\s*$/gm)].map((m) => m[1]!).slice(0, 50);
  if (!paths.length) return [];
  const gitlink = token ? async (path: string) => {
    const r = await gh(`/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${sha}`, token);
    const j = await readJson(r, GhContents);
    return j?.type === "submodule" && j.sha ? j.sha : null;
  } : gitWalker(repo, sha);
  const found = await Promise.all(paths.map(async (path) => {
    const commit = await gitlink(path).catch(() => null);
    return commit ? { path, commit } : null;
  }));
  return found.filter((m) => m !== null);
}

/**
 * One object from a public repo on github.com, by git's protocol v2 rather than the API: a fetch
 * that wants just it (a commit without its parents or tree, a tree without what's in it), which
 * comes back as a pack of that one object, whole. Null when GitHub won't give it.
 */
async function gitObject(repo: string, sha: string, commit: boolean) {
  const pkt = (s: string) => (s.length + 4).toString(16).padStart(4, "0") + s;
  const res = await fetch(`https://github.com/${repo}.git/git-upload-pack`, {
    method: "POST",
    headers: { "git-protocol": "version=2", "content-type": "application/x-git-upload-pack-request", "user-agent": "git/2.45 codesplitter" },
    body: pkt("command=fetch\n") + "0001" + pkt("no-progress\n") + pkt(`want ${sha}\n`) + (commit ? pkt("deepen 1\n") : "") + pkt("filter tree:0\n") + pkt("done\n") + "0000",
  });
  if (!res.ok) return null;
  // pkt-lines: section headers, then the packfile section's lines on band 1.
  const buf = new Uint8Array(await res.arrayBuffer()), parts: Uint8Array<ArrayBuffer>[] = [], ascii = new TextDecoder();
  let inPack = false;
  for (let i = 0; i + 4 <= buf.length;) {
    const n = parseInt(ascii.decode(buf.subarray(i, i + 4)), 16);
    if (!(n >= 4)) { i += 4; continue; }   // flush or delimiter
    const line = buf.subarray(i + 4, i + n);
    i += n;
    if (inPack) { if (line[0] === 1) parts.push(line.subarray(1)); }
    else if (ascii.decode(line) === "packfile\n") inPack = true;
  }
  const pack = new Uint8Array(await new Blob(parts).arrayBuffer());
  if (pack.length < 32 || ascii.decode(pack.subarray(0, 4)) !== "PACK" || new DataView(pack.buffer).getUint32(8) !== 1) return null;
  let j = 12, c = pack[j++]!;
  if (((c >> 4) & 7) !== (commit ? 1 : 2)) return null;
  while (c & 0x80) c = pack[j++]!;
  // The object's zlib stream runs up to the pack's 20-byte checksum.
  const body = new Blob([pack.subarray(j, pack.length - 20)]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(body).arrayBuffer());
}

/** Trees at `sha` from github.com's git, each fetched once: `walk(path)` is the entry at a path, from the commit's tree down. */
function gitTrees(repo: string, sha: string) {
  const trees = new Map<string, Promise<Map<string, { mode: string; sha: string }>>>();
  const tree = (id: string) => {
    if (!trees.has(id)) trees.set(id, gitObject(repo, id, false).then((b) => {
      const entries = new Map<string, { mode: string; sha: string }>(), utf8 = new TextDecoder();
      for (let i = 0; b && i < b.length;) {   // "<mode> <name>\0<20-byte id>", over and over
        const sp = b.indexOf(32, i), nul = b.indexOf(0, sp);
        entries.set(utf8.decode(b.subarray(sp + 1, nul)), { mode: utf8.decode(b.subarray(i, sp)), sha: hex(b.subarray(nul + 1, nul + 21)) });
        i = nul + 21;
      }
      return entries;
    }));
    return trees.get(id)!;
  };
  const root = gitObject(repo, sha, true).then((b) => /^tree ([0-9a-f]{40})/.exec(b ? new TextDecoder().decode(b) : "")?.[1] ?? null);
  const walk = async (path: string) => {
    let id = await root;
    const names = path.split("/").filter(Boolean);
    for (const [k, name] of names.entries()) {
      const e = id ? (await tree(id)).get(name) : undefined;
      if (!e) return null;
      if (k === names.length - 1) return e;
      if (e.mode !== "40000") return null;
      id = e.sha;
    }
    return null;
  };
  return { tree, walk };
}

/** Gitlinks at `sha` by path, from github.com's git (gitTrees). */
function gitWalker(repo: string, sha: string) {
  const { walk } = gitTrees(repo, sha);
  return async (path: string) => { const e = await walk(path); return e?.mode === "160000" ? e.sha : null; };
}

/** The most files a folder comes file by file (folderFiles); past it, the tarball. */
const FOLDER_FILES = 300;

/** `path` at `sha` on GitHub, raw: the API with a token (a private repo), else raw.githubusercontent.com. */
export function rawAt(repo: string, sha: string, path: string, token?: string) {
  const enc = path.split("/").map(encodeURIComponent).join("/");
  return token
    ? fetch(`${API}/repos/${repo}/contents/${enc}?ref=${sha}`, { headers: { accept: "application/vnd.github.raw", "user-agent": "codesplitter", authorization: `Bearer ${token}` } })
    : fetch(`https://raw.githubusercontent.com/${repo}/${sha}/${enc}`, { headers: { "user-agent": "codesplitter" } });
}

/** GET /repos/:repo/git/trees/:sha:folder?recursive=1, the fields read. */
const GhTree = obj({ truncated: bool(false), tree: arr(obj({ path: str(4096), mode: str(10), type: str(10), sha: str(64) }), Infinity) });

/**
 * Just `folder`'s files at `sha`, relative to it, one fetch each, rather than the whole repo's tarball: the starter
 * game is 14 files in a repo of over a gigabyte, whose tarball took minutes (#6816). The listing comes from the API
 * with a token, else from github.com's git (gitTrees), which a rate-limited Worker IP still reaches. Null when GitHub
 * won't list it, past FOLDER_FILES, or with a symlink in it (raw serves what it points at): the tarball then.
 */
export async function folderFiles(repo: string, sha: string, folder: string, token?: string): Promise<TreeFile[] | null> {
  let entries: { path: string; mode: string; sha: string }[] = [];
  if (token) {
    const t = await readJson(await gh(`/repos/${repo}/git/trees/${sha}:${folder.split("/").map(encodeURIComponent).join("/")}?recursive=1`, token), GhTree);
    if (!t || t.truncated) return null;
    entries = t.tree.filter((e) => e.type !== "tree");
  } else {
    const { tree, walk } = gitTrees(repo, sha);
    const top = await walk(folder);
    if (top?.mode !== "40000") return null;
    const todo: [string, string][] = [["", top.sha]];
    for (let next; (next = todo.shift());) {
      const [dir, id] = next;
      for (const [name, e] of await tree(id)) {
        const path = dir + name;
        if (e.mode === "40000") todo.push([path + "/", e.sha]);
        else entries.push({ path, ...e });
        if (entries.length > FOLDER_FILES) return null;
      }
    }
  }
  if (!entries.length || entries.length > FOLDER_FILES || entries.some((e) => e.mode === "120000")) return null;
  const got = await inBatches(entries, async (e): Promise<TreeFile | null> => {
    if (e.mode === "160000") return { path: e.path, mode: "160000", commit: e.sha };
    const res = await rawAt(repo, sha, `${folder}/${e.path}`, token);
    return res.ok ? { path: e.path, mode: e.mode === "100755" ? "100755" : "100644", data: new Uint8Array(await res.arrayBuffer()) } : null;
  }, 16);
  return got.every((f) => f !== null) ? got : null;
}

/** git's ref list for a public repo on github.com, not the API (see gitRefs). Null when GitHub won't list it. */
async function gitAdvert(repo: string) {
  const res = await fetch(`https://github.com/${repo}.git/info/refs?service=git-upload-pack`, { headers: { "user-agent": "git/2.45 codesplitter" } });
  return res.ok ? res.text() : null;
}

/** A folder's files read off this machine, and the commit they're at: a dig that needs no GitHub. */
type LocalFolder = { files: TreeFile[]; sha: string };

/**
 * On the desktop, the starter as this machine's Rusty Buns checkout holds it: the files git tracks there (so no
 * node_modules or builds), as they are on disk. A new game then needs no GitHub, so it works through an outage.
 * Null on the Worker, or when the desktop isn't running from a checkout that has the starter.
 */
async function localStarter(env: Env): Promise<LocalFolder | null> {
  if (!privateDigs(env) || !mirrorsOn(env)) return null;
  const top = await git(["rev-parse", "--show-toplevel", "HEAD"]);
  const [root, sha] = top.out.trim().split("\n");
  if (top.code || !root || !sha || !existsSync(join(root, STARTER.folder, "package.json"))) return null;
  const ls = await git(["ls-files", "-s", "-z", "--", STARTER.folder], root);
  const files: TreeFile[] = [];
  for (const line of ls.out.split("\0").filter(Boolean)) {
    const m = /^(\d{6}) ([0-9a-f]{40}) \d\t(.+)$/s.exec(line);
    if (!m || m[1] === "120000") return null;
    const path = m[3]!.slice(STARTER.folder.length + 1);
    if (m[1] === "160000") files.push({ path, mode: "160000", commit: m[2]! });
    // A sparse or half-made checkout lacks some: then GitHub's copy, never a game with files missing.
    else if (!existsSync(join(root, m[3]!))) return null;
    else files.push({ path, mode: m[1] === "100755" ? "100755" : "100644", data: new Uint8Array(readFileSync(join(root, m[3]!))) });
  }
  return ls.code || !files.length ? null : { files, sha };
}

/**
 * On the desktop, a repo's default branch and tip as this machine's own git reads it (its credential
 * helper or keychain), for one the token can't see: a private repo you were invited to as another
 * login, or no token at all. The mirror box's clone gets in that way, so a dig should too.
 */
export async function machineRefs(env: Env, repo: string): Promise<{ branch: string; sha: string } | null> {
  if (!privateDigs(env) || !mirrorsOn(env)) return null;
  const r = await git(["ls-remote", "--symref", `https://github.com/${repo}.git`, "HEAD"], undefined, {}, 30_000);
  const m = /^ref: refs\/heads\/(\S+)\tHEAD\n([0-9a-f]{40})\tHEAD/m.exec(r.out);
  return r.code || !m ? null : { branch: m[1]!, sha: m[2]! };
}

/**
 * A public repo's default branch and its tip, from git's own ref list on github.com rather than
 * the API: without a token, the API's 60-an-hour limit is per IP, and Cloudflare's are shared,
 * so it's usually spent. Null when GitHub won't list it (missing, or private).
 */
export async function gitRefs(repo: string): Promise<{ branch: string; sha: string } | null> {
  const m = /([0-9a-f]{40}) HEAD\0[^\n]*?symref=HEAD:refs\/heads\/(\S+)/.exec((await gitAdvert(repo)) ?? "");
  return m ? { sha: m[1]!, branch: m[2]! } : null;
}

/** A public repo's commit at the tip of `branch`, from git's ref list. */
export async function gitTip(repo: string, branch: string) {
  const want = ` refs/heads/${branch}`;
  for (const line of ((await gitAdvert(repo)) ?? "").split("\n")) {
    const m = /([0-9a-f]{40})( [^\0]*)/.exec(line);
    if (m?.[2] === want) return m[1]!;
  }
  return null;
}

/** RFC 2047's =?charset?B|Q?...?= words in a mail header, as text. */
const unmime = (s: string) => s.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=\s*/gi, (_, cs: string, enc: string, t: string) => {
  const bytes = enc.toLowerCase() === "b" ? Uint8Array.from(atob(t), (c) => c.charCodeAt(0))
    : Uint8Array.from(t.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16))), (c) => c.charCodeAt(0));
  try { return new TextDecoder(cs).decode(bytes); } catch { return t; }
});

/**
 * A public commit's message and author from its .patch on github.com, which isn't the API: the
 * mail header and message, read up to the diff and no further. Null when GitHub won't give one.
 */
async function gitCommit(repo: string, sha: string) {
  const res = await fetch(`https://github.com/${repo}/commit/${sha}.patch`, { headers: { "user-agent": "codesplitter" } });
  if (!res.ok || !res.body) return null;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  while (!/^---$/m.test(text) && text.length < 64 * 1024) {
    const { done, value } = await reader.read();
    if (done) break;
    text += value;
  }
  await reader.cancel().catch(() => {});
  const blank = text.indexOf("\n\n");
  if (!text.startsWith("From ") || blank < 0) return null;
  const head = text.slice(0, blank).replace(/\n[ \t]+/g, " ");
  const field = (k: string) => new RegExp(`^${k}: (.*)$`, "m").exec(head)?.[1];
  const from = /^(.*?)\s*<([^>]*)>$/.exec(unmime(field("From") ?? "")), subject = unmime(field("Subject") ?? "").replace(/^\[PATCH[^\]]*\]\s*/, "");
  const body = text.slice(blank + 2).split(/^---$/m)[0]!.trim();
  if (!subject) return null;
  return { message: body ? `${subject}\n\n${body}` : subject, author: { name: from?.[1]?.replace(/^"|"$/g, ""), email: from?.[2], date: field("Date") } };
}

/**
 * The commit at the tip of `repo`'s `branch`. Without a token it asks github.com, not the
 * API (#386): git for the tip, the commit's .patch for who and why.
 */
export async function githubHead(repo: string, branch: string, token?: string): Promise<{ sha: string; message: string; author?: { name?: string; email?: string; date?: string } }> {
  if (!token) {
    const sha = await gitTip(repo, branch);
    if (!sha) throw new Error(`GitHub has no public ${repo} with a ${branch} branch`);
    return { sha, ...((await gitCommit(repo, sha).catch(() => null)) ?? { message: `${branch} on GitHub` }) };
  }
  const head = await gh(`/repos/${repo}/commits/${branch}`, token);
  if (!head.ok) throw new Error(`GitHub said ${head.status} for ${repo}'s ${branch}`);
  const c = await readJson(head, GhCommit);
  if (!c) throw new Error(`GitHub sent no commit for ${repo}'s ${branch}`);
  return { sha: c.sha, message: c.commit.message, author: c.commit.author };
}

/** GitHub's tarball of `repo` at `sha`: without a token, straight from codeload, where the API sends you anyway. */
export const githubTarball = (repo: string, sha: string, token?: string) =>
  token ? gh(`/repos/${repo}/tarball/${sha}`, token) : fetch(`https://codeload.github.com/${repo}/tar.gz/${sha}`, { headers: { "user-agent": "codesplitter" } });

/**
 * Import `repo`'s `branch` at depth 1 into Artifact `target`. Past Cloudflare's
 * 40 MB import cap, which depth 1 can't get under, it comes from GitHub's
 * tarball instead, as one commit (tarball.ts).
 */
export async function importRepo(env: Env, src: { repo: string; branch: string; token?: string; private?: boolean; folder?: string; map?: (f: TreeFile) => TreeFile; as?: Own; local?: LocalFolder },
  target: { name: string; opts?: { description?: string; readOnly?: boolean } }) {
  const ns = env.ARTIFACTS!;
  // This machine's own copy of the folder: no GitHub at all.
  if (src.local && src.folder && src.as) {
    const files = src.local.files;
    return importTarball(ns, { tarball: () => Promise.reject(new Error("a local folder has no tarball")), repo: src.repo, sha: src.local.sha, branch: src.branch, target, folder: src.folder, map: src.map, picked: async () => files, ...src.as });
  }
  try {
    // One folder (#381) comes from the tarball, only its files kept, so the rest never lands in git.
    if (src.folder) throw Object.assign(new Error("one folder"), { code: "FOLDER" });
    return await ns.import({ source: { url: `https://github.com/${src.repo}.git`, branch: src.branch, depth: 1, ...(src.private ? { token: src.token } : {}) }, target });
  } catch (e) {
    if (!src.folder && !tooBigToImport(e)) throw e;
    const c = await githubHead(src.repo, src.branch, src.token);
    return importTarball(ns, {
      tarball: () => githubTarball(src.repo, c.sha, src.token), submodules: () => submodules(src.repo, c.sha, src.token), repo: src.repo, sha: c.sha, branch: src.branch, target, folder: src.folder, map: src.map,
      picked: src.folder ? () => folderFiles(src.repo, c.sha, src.folder!, src.token) : undefined,
      ...(src.as ?? { message: c.message, author: (c.author?.name ?? src.repo.split("/")[0]!).replace(/[<>\n]/g, ""),
        email: c.author?.email?.replace(/[<>\n\s]/g, "") || undefined, at: Date.parse(c.author?.date ?? "") || undefined }),
    });
  }
}

/**
 * Drop the expired digs, then, to make room for `more` of `owner`'s, the oldest past the cap. The wrecking room's
 * shared copies and people's own digs are capped apart, so visitors' copies never push out someone's day-long dig.
 */
async function makeRoom(env: Env, more: number, owner: string) {
  const { results } = await env.DB.prepare("SELECT owner, name, expires_at FROM repos WHERE expires_at IS NOT NULL ORDER BY expires_at").all<{ owner: string; name: string; expires_at: number }>();
  const now = Date.now(), wreck = owner === WRECK_OWNER;
  for (const r of results.filter((r) => r.expires_at <= now)) await evict(env, r.owner, r.name);
  const pool = results.filter((r) => r.expires_at > now && (r.owner === WRECK_OWNER) === wreck);
  for (const r of pool.slice(0, Math.max(0, pool.length - digCap(env) + more))) await evict(env, r.owner, r.name);
}

/** Fork a GitHub repo into one `user` owns: the body of POST /api/github/dig, and of the wrecking link's shared copy. */
/** A dig's body: `repo` is read as owner/name or a URL after, so a bad one gets the long message. */
const DIG_BODY = obj({ repo: str(4096, { min: 0, dflt: "" }), name: opt(str(100)), visibility: opt(oneOf(["public", "private"])), path: opt(str(1000)) });

/** The starter's body: the new game's id (its repo's name too) and, if not from the id, its title. */
const STARTER_BODY = obj({ name: str(40), title: opt(str(60)), visibility: opt(oneOf(["public", "private"])) });

/** Who a dug-up commit is by, in place of upstream's tip: the starter's first commit is the maker's own. */
type Own = { message: string; author: string; email: string };

/**
 * `map` changes each file as it lands; `keep` makes a repo of the person's own that never expires, like an empty one (the starter game).
 * `own`: the one commit is theirs, by them with this message, and cleared for their deploys like a commit they made (deploy-review.ts),
 * so a new game previews without approving someone else's code first (#6816).
 */
async function digRepo(env: Env, user: string, t: Awaited<ReturnType<typeof githubToken>>, b: Of<typeof DIG_BODY>, o: { map?: (f: TreeFile) => TreeFile; keep?: boolean; own?: string; local?: LocalFolder | null } = {}): Promise<Response> {
  const full = parseRepo(b.repo);
  if (!full) return fail("BadInput", "give a GitHub repo as owner/name or its URL");
  // A folder's URL (or a path) digs up just that folder, at the branch the URL names (#381).
  const tree = o.local ? null : parseFolder(b.repo);
  const at = tree ? await branchAndPath(full, tree, t?.token) : null;
  const folder = (b.path ?? at?.path ?? "").split("/").filter((w) => w && w !== "." && w !== "..").join("/");
  const name = b.name || (folder.split("/").at(-1) || full.split("/")[1]!).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!NAME.test(name)) return fail("BadInput", "name: lowercase letters and digits, single dashes between");
  const visibility = b.visibility ?? "public";
  const expires = o.keep || isAdmin(env, user) ? null : Date.now() + DIG_TTL;
  // The housekeeping runs alongside the lookups on GitHub, not before them. The name check skips
  // an expired dig of yours, which makeRoom is about to evict. Only once the name is known to be
  // free is an Artifact under it an orphan to delete: an import cut off halfway stays "being
  // imported" on Cloudflare and would block the name for good (#348).
  const ready = (async () => {
    await makeRoom(env, 0, user);
    if (await repoRow(env, user, name, "1")) return false;
    await env.ARTIFACTS!.delete?.(`${user}--${name}`).catch(() => false);
    return true;
  })();
  ready.catch(() => {});

  let info: Of<typeof GhRepo>, sha: string | null;
  // Set when only this machine's git can read it: the clone then goes without the token too.
  let machine = false;
  // Asking GitHub throws when it can't be reached (an outage, no network, a firewall): a sentence, never a bare 500.
  const away = () => fail("GitHubUnreachable", `GitHub can't be reached from here right now, so ${full} can't be dug up: try again once it answers`);
  const hidden = privateDigs(env)
    ? `GitHub has no ${full} that this machine can read. If it's private, accept its invite on GitHub, then sign in to git as that account (gh auth login)`
    : `GitHub has no public ${full}. A private one, even one you're invited to, can't be dug up here (Cloudflare Artifacts imports public repos only): dig it up in the desktop app`;
  if (o.local) {
    info = { full_name: full, default_branch: "main", private: false };
    sha = o.local.sha;
  } else if (t) {
    // The tip rides along with the metadata (HEAD is the default branch), one round trip, not two.
    const got = await Promise.all([gh(`/repos/${full}`, t.token), gh(`/repos/${full}/commits/HEAD`, t.token)]).catch(() => null);
    if (!got) return away();
    const [meta, head] = got;
    if (meta.status === 404) {
      // The token can't see it, but this machine's git might: logged in to git as the account that was invited.
      const refs = await machineRefs(env, full);
      if (!refs) return fail("NotOnGitHub", hidden);
      info = { full_name: full, default_branch: refs.branch, private: true };
      sha = refs.sha;
      machine = true;
    } else {
      if (!meta.ok) return json({ error: `GitHub said ${meta.status}` }, 502);
      const got = await readJson(meta, GhRepo);
      if (!got) return json({ error: `GitHub sent no repo for ${full}` }, 502);
      info = got;
      // A private repo needs a clone that carries the token, which only local git does.
      if (info.private && !privateDigs(env)) return fail("PrivateOnGitHub", `${full} is private on GitHub. Cloudflare Artifacts can only import public repos, so dig it up in the desktop app instead`);
      sha = (await readJson(head, obj({ sha: str() })))?.sha ?? null;
    }
  } else {
    // No token: ask git, not the API (see gitRefs). Only public repos answer it, unless this machine's git can read it.
    const pub = await gitRefs(full).catch(() => undefined);
    if (pub === undefined) return away();
    const refs = pub ?? await machineRefs(env, full);
    if (!refs) return fail("NotOnGitHub", hidden);
    info = { full_name: full, default_branch: refs.branch, private: !pub };
    sha = refs.sha;
    machine = !pub;
  }

  if (at && at.branch !== info.default_branch) {
    const c = await githubHead(info.full_name, at.branch, t?.token).catch(() => null);
    if (!c) return fail("NoUpstreamBranch", `GitHub has no ${at.branch} branch on ${info.full_name}`);
    info = { ...info, default_branch: at.branch };
    sha = c.sha;
  }
  // A renamed copy (the starter) is a new repo, not a fork: no upstream to pull the old names back from.
  const upstream = o.map ? null : `github:${info.full_name}${folder ? `/tree/${info.default_branch}/${folder}` : ""}`;

  if (!(await ready)) return fail("RepoExists", "you already have a repo with that name");
  if (expires) await makeRoom(env, 1, user);

  // Shallow, like the levels; writable, because it's yours now.
  let art;
  try {
    art = await importRepo(env, { repo: info.full_name, branch: info.default_branch, token: machine ? undefined : t?.token, private: info.private && !machine, folder: folder || undefined, map: o.map, local: o.local ?? undefined,
      ...(o.own ? { as: { message: o.own, author: user, email: `${user}@${GIT_EMAIL_DOMAIN}` } } : {}) },
      { name: `${user}--${name}`, opts: { description: `${user}'s fork of ${info.full_name}${folder ? `'s ${folder}` : ""}` } });
  } catch (e) {
    // What the import said (git's or Artifacts' own words) goes to the log; the person reads a sentence. A 502, untagged: a client retries it.
    console.warn(`dig: ${info.full_name}: ${String((e as Error).message ?? e)}`);
    return json({ error: `couldn't dig up ${info.full_name} just now: try again in a minute` }, 502);
  }
  await env.DB.prepare("INSERT INTO repos (owner, name, visibility, created_at, artifact, artifact_remote, branch, upstream, upstream_commit, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(user, name, visibility, Date.now(), art.name, art.remote, info.default_branch, upstream, upstream ? sha : null, expires).run();
  const first = o.own ? check(str(64), field(art, "commit")) : null;
  if (first) await clearOwn(env, user, name, first);
  // On the desktop its git takes pushes from the start: land them from here on (#788). That
  // waits for the background clone, so the dig answers without it.
  void seeGit(env, user, name).catch(() => {});
  return json({ owner: user, name, upstream, commit: sha, ...(expires ? { expires_at: expires } : {}) }, 201);

}

/** /api/github/... */
export async function githubRoutes(req: Request, env: Env, p: string[], user: string | null): Promise<Response | null> {
  if (p[1] !== "github") return null;
  const t = await githubToken(env, user);

  // GET /api/github/repos  who GitHub thinks you are, and your repos, newest push first
  if (p[2] === "repos" && req.method === "GET") {
    const privateOk = privateDigs(env);
    const temp = { temporary: !isAdmin(env, user), ttlHours: DIG_TTL / 3600_000, mirrorsOk: mirrorsOn(env) };
    // Every GitHub linked to this sign-in, by login, so the page can switch between them.
    const accounts = accountsOn(env) && user ? await Promise.all((await githubAccounts(env, user)).map(async (a) => {
      const me = await gh("/user", await a.token());
      return { id: a.id, active: a.active, agent: a.agent, login: (await readJson(me, GhUser))?.login ?? null };
    })) : undefined;
    const more = accounts ? { accounts } : {};
    if (!t) return json({ via: null, login: null, repos: [], privateOk, ...temp, ...more });
    const [me, list] = await Promise.all([gh("/user", t.token), gh("/user/repos?per_page=100&sort=pushed", t.token)]);
    if (!me.ok) return json({ via: t.via, login: null, repos: [], privateOk, ...temp, ...more, error: `GitHub said ${me.status}` });
    const repos = ((await readJson(list, GhRepos)) ?? []).map((r) => ({ repo: r.full_name, private: r.private, branch: r.default_branch, description: r.description ?? null }));
    return json({ via: t.via, login: (await readJson(me, GhUser))?.login ?? null, repos, privateOk, ...temp, ...more });
  }

  // POST /api/github/active {id}  dig and list as this one of your linked GitHubs.
  // Linking and unlinking are Better Auth's (/api/auth/link-social, /api/auth/unlink-account).
  if (p[2] === "active" && req.method === "POST") {
    if (!user || !accountsOn(env)) return fail("SignInFirst", "sign in first");
    const { id } = await readBody<"id">(req);
    if (!(await githubAccounts(env, user)).some((a) => a.id === id)) return fail("NotYourGitHub", "that GitHub isn't linked to you");
    await env.DB.prepare("UPDATE users SET github_account = ? WHERE name = ?").bind(id, user).run();
    return json({ id });
  }

  // POST /api/github/agent {id|null}  your hosted agents work as this one of your linked GitHubs
  // (a bot account, say), so theirs and yours stay apart on GitHub; null: as none.
  if (p[2] === "agent" && req.method === "POST") {
    if (!user || !accountsOn(env)) return fail("SignInFirst", "sign in first");
    const { id = null } = await readBody<"id">(req);
    if (id !== null && !(await githubAccounts(env, user)).some((a) => a.id === id)) return fail("NotYourGitHub", "that GitHub isn't linked to you");
    await env.DB.prepare("UPDATE users SET agent_github = ? WHERE name = ?").bind(id, user).run();
    return json({ id });
  }

  // GET /api/github/search?q=  public repos on GitHub, best match first
  if (p[2] === "search" && req.method === "GET") {
    const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 200);
    if (!q) return json({ repos: [] });
    const res = await gh(`/search/repositories?per_page=12&q=${encodeURIComponent(q + " is:public")}`, t?.token);
    if (!res.ok) return json({ repos: [], error: res.status === 403 || res.status === 429 ? "GitHub's search is rate limited; try again in a minute" : `GitHub said ${res.status}` }, 200);
    const items = listOf(await res.json().catch(() => null), "items");
    return json({ repos: items.map((r) => ({ repo: r.full_name, description: r.description, stars: r.stargazers_count, language: r.language })) });
  }

  // POST /api/github/dig {repo, name?, visibility?}  fork a GitHub repo into one you own here
  if (p[2] === "dig" && req.method === "POST") {
    if (!user) return fail("SignInFirst", "sign in first");
    const b = need(await readBody(req), DIG_BODY);
    return b instanceof Response ? b : digRepo(env, user, t, b);
  }

  // POST /api/github/starter {name, title?}  a new game of your own from the starter (apps/starter-game, #4053): that
  // folder dug up from GitHub with the starter's id, window handle and title renamed to the new game's. Kept, not a day's dig.
  if (p[2] === "starter" && req.method === "POST") {
    if (!user) return fail("SignInFirst", "sign in first");
    const b = need(await readBody(req), STARTER_BODY);
    if (b instanceof Response) return b;
    const n = starterNames(b.name, b.title);
    if (!n) return fail("BadInput", "name: a game id, lowercase letters and digits with single dashes between, 3 to 40 long");
    const text = new TextDecoder(), bytes = new TextEncoder();
    const map = (f: TreeFile): TreeFile => "data" in f && isStarterText(f.path) ? { ...f, data: bytes.encode(renameStarter(f.path, text.decode(f.data), n)) } : f;
    // The desktop takes it from this machine's checkout, so a new game needs no GitHub (#6654).
    return digRepo(env, user, t, { repo: STARTER.repo, path: STARTER.folder, name: n.id, visibility: b.visibility }, { map, keep: true, own: `${n.title}, a new game from the starter`, local: await localStarter(env) });
  }

  // POST /api/github/wreck {repo}  anyone, signed in or not: the one shared read-only copy of a public
  // GitHub repo for the wrecking room (/play#gh/<owner>/<repo>?mode=wreck), dug on first visit and reused.
  if (p[2] === "wreck" && req.method === "POST") {
    const full = parseRepo(String((await readBody<"repo">(req)).repo ?? ""));
    if (!full) return fail("BadInput", "give a GitHub repo as owner/name or its URL");
    const name = await wreckName(full);
    const room = (r: { owner: string; name: string }) => json({ owner: r.owner, name: r.name });
    const cached = () => repoRow(env, WRECK_OWNER, name, "1", { liveAt: Date.now() });
    if (await cached()) return room({ owner: WRECK_OWNER, name });
    // Only a new copy costs an import, so only that counts against the site's hourly budget, and one that
    // didn't come (no such repo, GitHub said no) is handed back: bad names never spend it for everyone.
    const over = await spend(env, "wreck", SITE);
    if (over) return over;
    const res = await digRepo(env, WRECK_OWNER, null, { repo: full, name, visibility: "public" });
    // A second visitor racing the first finds the copy already there.
    if (res.status === 409 || (await cached())) return room({ owner: WRECK_OWNER, name });
    if (!res.ok) await charge(env, "wreck", SITE, -1);
    return res.ok ? room({ owner: WRECK_OWNER, name }) : res;
  }
  return null;
}
