// Layout: Artifacts: trees (cached), files, first-open materializing, catalogue pushes
// Everything that touches a repo's git history in Artifacts: tokens, browsing
// trees, reading files, turning a file into a live Durable Object on first
// open, and pushing a catalogue as a commit.

import { arr, bool, check, int, nul, obj, opt, str, type Guard, type Of } from "@rustybuns/util/guard";
import { parseJson } from "./util.ts";
import { FileCommit, MAX_TEXT, fromText, isDoc, text, type Doc } from "./lines.ts";
import { FileReply, Names, type FileLine } from "./file-do.ts";
import { readJson } from "@rustybuns/util/http";
import { GIT_BOT, GIT_EMAIL_DOMAIN, push, type Change } from "./git.ts";
import { mirrorIdentity } from "./mirror.ts";
import { noodles, type Noodle } from "./noodles.ts";
import { code, copying, fail, stillCopying, unread, type ArtifactsRepo, type Env, type TreeEntry } from "./env.ts";
import { repoRow } from "./repos.ts";
import { TreeItem, TreeReply } from "./reply-shapes.ts";
export { TreeItem, TreeReply };

/**
 * A file's DO; on a branch, the branch's own copy of it ("@" can't appear in a repo name).
 * The branch is URI-encoded, so feat/x's a.ts and feat's x/a.ts are two files; a name of
 * letters, digits and dashes encodes to itself, so branches from before keep their copies.
 */
export const fileStub = (env: Env, owner: string, repo: string, path: string, branch?: string) =>
  env.FILES.get(env.FILES.idFromName(`${owner}/${repo}${branch ? "@" + encodeURIComponent(branch) : ""}/${path}`));

/**
 * Call a file's DO (or its copy on `branch`) as `user`. The app's own calls
 * see private lines; a read made for someone passes `x-codesplitter-crew`
 * ("0" unless they're crew), so they see placeholders instead.
 */
export function toFile(env: Env, owner: string, repo: string, path: string, user: string, op: string, init: RequestInit = {}, search = "", branch?: string) {
  const headers = new Headers(init.headers);
  headers.set("x-codesplitter-user", user);
  if (!headers.has("x-codesplitter-crew")) headers.set("x-codesplitter-crew", "1");
  // Main's copy learns where it lives, for the feed; a branch's edits reach it when the branch merges.
  if (!branch) headers.set("x-codesplitter-file", encodeURIComponent(JSON.stringify([owner, repo, path])));
  // A branch's copy learns which branch it is, so its edits mark the branch changed (checks.ts).
  else headers.set("x-codesplitter-branch", encodeURIComponent(JSON.stringify([owner, repo, branch])));
  return fileStub(env, owner, repo, path, branch).fetch(new Request(`https://file/${op}${search}`, { ...init, headers }));
}

/**
 * A file's lines doc from its Durable Object: `op` "file" (the default), "upstream" or "base", on `branch` when given.
 * A read made for someone passes `crew` (their write access), so private lines are placeholders unless they're crew.
 */
export async function fileDoc(env: Env, owner: string, repo: string, path: string, user: string, op = "file", branch?: string, crew?: boolean): Promise<Doc> {
  const init = crew === undefined ? {} : { headers: { "x-codesplitter-crew": crew ? "1" : "0" } };
  const v: unknown = await (await toFile(env, owner, repo, path, user, op, init, "", branch)).json();
  if (!isDoc(v)) throw new Error(`${path}: its ${op} isn't a lines doc`);
  return v;
}

/** A file's `private` line ids or who is `here` in it, or null when its Durable Object answered something else. */
export async function fileIds(env: Env, owner: string, repo: string, path: string, user: string, op: "private" | "here") {
  return readJson(await toFile(env, owner, repo, path, user, op), Names);
}

/** A file Durable Object's reply as a lines doc, or null when it isn't one (not found, an error body). */
export const docIn = async (res: Response): Promise<Doc | null> => {
  const v: unknown = await res.json().catch(() => null);
  return isDoc(v) ? v : null;
};

/** The file as of its latest commit (private lines blank when `crew` is "0"), or null when it has none. */
async function lastDoc(env: Env, owner: string, repo: string, path: string, crew = "1"): Promise<Doc | null> {
  const last = (await readJson(await toFile(env, owner, repo, path, "codesplitters", "commits"), arr(FileCommit, Infinity)))?.[0];
  if (!last) return null;
  return docIn(await toFile(env, owner, repo, path, "codesplitters", "at", { headers: { "x-codesplitter-crew": crew } }, `?rev=${last.rev}`));
}

/** Close the live sockets that access was taken from: `user`'s, or everyone's but those in `keep` (`mainOnly`: only on main's files). A socket's access is checked once, at the upgrade. */
export async function revokeSockets(env: Env, owner: string, repo: string, who: { user: string } | { keep: string[] }, mainOnly = false) {
  await stubAll(env, owner, repo, "user" in who ? `revoke?user=${encodeURIComponent(who.user)}` : `revoke?keep=${encodeURIComponent(who.keep.join(","))}`, mainOnly);
}

/** POSTs `op` to the Durable Object of every file in the repo: main's, and (unless `mainOnly`) each branch's copy. Errors are let go. */
export async function stubAll(env: Env, owner: string, repo: string, op: string, mainOnly = false) {
  const { results } = await env.DB.prepare(`SELECT path, NULL AS branch FROM files WHERE owner = ? AND repo = ?${mainOnly ? "" : " UNION ALL SELECT path, branch FROM branch_files WHERE owner = ? AND repo = ?"}`)
    .bind(...(mainOnly ? [owner, repo] : [owner, repo, owner, repo])).all<{ path: string; branch: string | null }>();
  await Promise.all(results.map((f) => fileStub(env, owner, repo, f.path, f.branch ?? undefined).fetch(new Request(`https://file/${op}`, { method: "POST" })).catch(() => null)));
}

export type { FileLine };
/** The file's lines as `user` sees them; without `crew`, private lines are placeholders. */
export async function fileLines(env: Env, owner: string, repo: string, path: string, user: string, crew: boolean) {
  const res = await toFile(env, owner, repo, path, user, "file", { headers: { "x-codesplitter-crew": crew ? "1" : "0" } });
  const reply = await readJson(res, FileReply);
  if (!reply) throw new Error(`${path}: the file's Durable Object sent lines this Worker can't read`);
  return reply.lines;
}

/** The Artifacts binding a repo's git lives in: `namespace` is the repo row's (null for the default). */
export function artifactsFor(env: Env, namespace?: unknown) {
  return namespace === "eu" ? env.ARTIFACTS_EU : env.ARTIFACTS;
}

/**
 * The repo row's artifact handle and branch, or null when it has none. With
 * `crew`, the crew's remote when the repo has one (it holds private lines'
 * real text): what previews, deploys and the crew's own clone use.
 */
export async function handleFor(env: Env, owner: string, repo: string, crew = false) {
  type Text = string | null;
  const r = await repoRow<{ artifact: Text; artifact_remote: Text; crew_artifact: Text; crew_remote: Text; branch: Text; namespace: Text }>(env, owner, repo, "artifact, artifact_remote, crew_artifact, crew_remote, branch, namespace");
  const arts = artifactsFor(env, r?.namespace);
  if (!arts || !r?.artifact) return null;
  const [name, remote] = crew && r.crew_artifact ? [r.crew_artifact, r.crew_remote] : [r.artifact, r.artifact_remote];
  return { handle: await arts.get(name), branch: r.branch ?? "main", remote: remote ?? "", crew: name !== r.artifact };
}

/**
 * Give the repo its crew remote, once: a fork of its remote ("--crew" can't end
 * a two-part "owner--repo" name, so it can't collide), or a new repo before the
 * first commit. Commits push the real text there from then on, and the one
 * that makes it owes the files already pushed blank a backfill (all but
 * `except`, which its caller is about to push), tried again until it lands.
 */
export async function ensureCrewRemote(env: Env, owner: string, repo: string, except?: string) {
  const r = await repoRow<{ artifact: string | null; crew_artifact: string | null; crew_backfill: number | null; branch: string | null; namespace: string | null; git_bytes: number | null }>(env, owner, repo, "artifact, crew_artifact, crew_backfill, branch, namespace, git_bytes");
  const arts = artifactsFor(env, r?.namespace);
  if (!arts || !r?.artifact) return;
  if (r.crew_artifact) return r.crew_backfill ? payBackfill(env, owner, repo, except) : undefined;
  const name = `${r.artifact}--crew`, branch = r.branch ?? "main", description = `codeSplitter ${owner}/${repo}, the crew's copy`;
  const pub = await arts.get(r.artifact);
  let mine = true;
  const made = await (async () => {
    // A git that took a push (git_bytes) has a tip, whatever a log that failed to read says: made empty instead,
    // the crew's copy would lack every file already pushed (#3659). A fork that fails leaves it to the next call.
    const pushed = r.git_bytes != null || (await pub.log({ ref: branch, limit: 1 }).catch(() => [])).length > 0;
    return pushed ? pub.fork(name, { description, defaultBranchOnly: true }) : arts.create(name, { description, setDefaultBranch: branch });
  })().catch(async (e: Error) => {
    // Someone else made it a moment ago.
    const info = await (await arts.get(name)).info().catch(() => null);
    if (!info) throw e;
    mine = false;
    return info;
  });
  await env.DB.prepare("UPDATE repos SET crew_artifact = ?, crew_remote = ?, crew_backfill = CASE WHEN ? THEN 1 ELSE crew_backfill END WHERE owner = ? AND name = ?")
    .bind(made.name, made.remote, mine ? 1 : 0, owner, repo).run();
  if (mine) await payBackfill(env, owner, repo, except);
}

/** Run the crew remote's backfill, if it's still owed. One that fails doesn't stop the commit; the next one tries again. */
export async function payBackfill(env: Env, owner: string, repo: string, except?: string) {
  if ((await repoRow(env, owner, repo, "crew_backfill"))?.crew_backfill !== 1) return;
  try {
    await backfillCrew(env, owner, repo, except);
    await env.DB.prepare("UPDATE repos SET crew_backfill = NULL WHERE owner = ? AND name = ?").bind(owner, repo).run();
  } catch (e) {
    console.warn(`codesplitter: crew backfill for ${owner}/${repo}: ${(e as Error).message}`);
  }
}

/** What git keeps of a text file that its lines don't (#4774): a UTF-8 BOM at its start, and whether it ends in a newline. */
export type Ends = { bom: boolean; eol: boolean };
/** A new (or empty) file's: no BOM, a final newline. */
const NEW_FILE: Ends = { bom: false, eol: true };

/** The ends of `bytes`, a file as git has it now; null (no such file) or empty is a new file's. */
export function endsOf(bytes: Uint8Array | null | undefined): Ends {
  if (!bytes?.length) return NEW_FILE;
  return { bom: bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, eol: bytes[bytes.length - 1] === 0x0a };
}

/** The ends of `path` on `ref` in `handle`'s git. */
export async function endsAt(handle: ArtifactsRepo, ref: string, path: string): Promise<Ends> {
  const blob = await handle.readFile({ ref, path }).catch(() => null);
  return endsOf(blob && new Uint8Array(await blob.arrayBuffer()));
}

/** A file's lines as git gets them: ending in one newline and without a BOM, unless the file it was read from (`ends`) had none or had one. */
export function asGit(lines: string, ends: Ends = NEW_FILE): string {
  const t = ends.eol && !lines.endsWith("\n") ? lines + "\n" : lines;
  return ends.bom && !t.startsWith("\uFEFF") ? "\uFEFF" + t : t;
}

/**
 * A fork of the remote holds private lines blank where they were committed
 * before the crew remote was there (#341). Each such file's real text, as last
 * committed, goes to the crew remote in one commit; files it already has right are left out.
 */
async function backfillCrew(env: Env, owner: string, repo: string, except?: string) {
  const crew = await handleFor(env, owner, repo, true);
  if (!crew?.crew) return;
  const { results } = await env.DB.prepare("SELECT path FROM files WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ path: string }>();
  const changes: Record<string, string> = {};
  for (const { path } of results) {
    if (path === except) continue;
    if (!(await fileIds(env, owner, repo, path, "codesplitters", "private"))?.length) continue;
    const doc = await lastDoc(env, owner, repo, path);
    if (!doc) continue;
    const was = await crew.handle.readFile({ ref: crew.branch, path }).catch(() => null);
    const bytes = was && new Uint8Array(await was.arrayBuffer()), real = asGit(text(doc), endsOf(bytes));
    if (!bytes || new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes) !== real) changes[path] = real;
  }
  if (!Object.keys(changes).length) return;
  const a = await access(crew.handle, crew.remote, "write", 300);
  await push(a.remote, a.token, { changes, message: `Private lines' real text: ${Object.keys(changes).join(", ")}`, author: GIT_BOT, branch: crew.branch, base: crew.handle });
}

/** A remote and a fresh token for it. */
export async function access(handle: ArtifactsRepo, fallbackRemote: string, scope: "read" | "write", ttl: number) {
  const [info, token] = await Promise.all([handle.info().catch(() => null), handle.createToken(scope, ttl)]);
  return { remote: info?.remote ?? fallbackRemote, token: token.plaintext };
}

/** A tree is named by its hash and never changes, so D1 keeps every one we read forever. */
export async function readTree(env: Env, handle: ArtifactsRepo, hash: string): Promise<TreeEntry[] | null> {
  const hit = await env.DB.prepare("SELECT entries FROM tree_cache WHERE hash = ?").bind(hash).first<{ entries: string }>();
  if (hit) return JSON.parse(hit.entries);
  const entries = await handle.readTree(hash);
  if (entries) await env.DB.prepare("INSERT OR IGNORE INTO tree_cache (hash, entries) VALUES (?, ?)").bind(hash, JSON.stringify(entries)).run();
  return entries;
}

/** The entries of directory `dir` ("" for the root) at the tip of `ref`, folders first. */
export async function listDir(env: Env, handle: ArtifactsRepo, ref: string, dir: string) {
  const [tip] = await handle.log({ ref, limit: 1 });
  if (!tip) return { commit: null, entries: [] as TreeItem[] };
  let tree = tip.treeHash;
  for (const seg of dir.split("/").filter(Boolean)) {
    const next = (await readTree(env, handle, tree))?.find((e) => e.name === seg && e.type === "tree");
    if (!next) return { commit: tip, entries: null };
    tree = next.hash;
  }
  const entries = ((await readTree(env, handle, tree)) ?? [])
    .map((e) => ({ name: e.name, path: dir ? `${dir}/${e.name}` : e.name, type: e.type === "tree" ? "dir" : e.type === "blob" || e.type === "exec" ? "file" : e.type }))
    .sort((a, b) => (a.type === "dir" ? 0 : 1) - (b.type === "dir" ? 0 : 1) || a.name.localeCompare(b.name));
  return { commit: tip, entries };
}

export const MAX_BYTES = 256 * 1024, MAX_LINES = 5000;

/** A file's text, or why it can't be dug: missing, binary or too big. */
export async function readText(handle: ArtifactsRepo, ref: string, path: string): Promise<{ text: string } | { error: string; status: number }> {
  const blob = await handle.readFile({ ref, path });
  if (!blob) return { error: "no such file", status: 404 };
  if (blob.size > MAX_BYTES) return { error: `too big to dig (${Math.round(blob.size / 1024)} KB, the limit is ${MAX_BYTES / 1024} KB)`, status: 413 };
  const text = await blob.text();
  if (text.includes("\u0000")) return { error: "binary file", status: 415 };
  const lines = text.split("\n");
  if (lines.length > MAX_LINES) return { error: `too long to dig (over ${MAX_LINES} lines)`, status: 413 };
  // A line the file's Durable Object would refuse (lines.ts MAX_TEXT) would leave an empty doc behind, read later as every line deleted.
  if (lines.some((l) => l.length > MAX_TEXT)) return { error: `too long to dig (a line over ${MAX_TEXT} characters)`, status: 413 };
  return { text };
}

/**
 * Make sure a file exists as a live Durable Object. Files written in the app
 * already do; a file from the repo's git history (an imported level, a fork)
 * becomes one the first time someone opens it, seeded from its last commit
 * and attributed to "upstream". Only touched files ever cost a DO.
 */
export async function materialize(env: Env, owner: string, repo: string, path: string): Promise<{ ok: true } | { error: string; status: number }> {
  if (await env.DB.prepare("SELECT 1 FROM files WHERE owner = ? AND repo = ? AND path = ?").bind(owner, repo, path).first()) return { ok: true };
  const h = await handleFor(env, owner, repo);
  if (!h) return { error: "no such file", status: 404 };
  const got = await readText(h.handle, h.branch, path);
  if ("error" in got) return got;
  // The lines before the row, so nobody reads the file empty (#8479). Two people opening it at once: `ifRev: 0` lets one seed the DO; the other's 409 says it's done.
  const seeded = await toFile(env, owner, repo, path, "upstream", "ops", { method: "POST", body: JSON.stringify({ ops: fromText(got.text.replace(/\n$/, "")), ifRev: 0 }) });
  if (!seeded.ok && seeded.status !== 409) return { error: "couldn't open the file, try again", status: seeded.status };
  await env.DB.prepare("INSERT OR IGNORE INTO files (owner, repo, path) VALUES (?, ?, ?)").bind(owner, repo, path).run();
  return { ok: true };
}

/** What to answer when reading the repo's git threw: StillCopying while it's landing, CopyFailed when it never did. Anything else is thrown on. */
export async function notLanded(env: Env, owner: string, repo: string, e: unknown): Promise<Response> {
  if (copying(e)) return stillCopying();
  // No git behind the repo's row: its import failed. Asked of the repo itself, so a NOT_FOUND from anything else stays an error.
  if (code(e) === "NOT_FOUND" && await handleFor(env, owner, repo).then(() => false, (x) => code(x) === "NOT_FOUND"))
    return fail("CopyFailed", "this repo's copy never landed: dig it up again under another name");
  throw e;
}

/** materialize, for a route that only needs the file there: null once it is, or the answer that says why not. */
export async function unopened(env: Env, owner: string, repo: string, path: string): Promise<Response | null> {
  try {
    const m = await materialize(env, owner, repo, path);
    return "error" in m ? unread(m) : null;
  } catch (e) { return notLanded(env, owner, repo, e); }
}

/**
 * Push one catalogued file as a commit on top of the repo's branch; everything
 * else stays. The remote gets `published` (private lines blank); the crew
 * remote, when the file has private lines or the repo already has one, gets
 * `content`. The result is the remote's push; a crew push that failed is in `crewError`.
 * Files whose push to the remote didn't land before ride along. One that doesn't
 * land now waits in git_pending, and so does every commit while git moves to a fresh start.
 * `deployCommit` is the commit on the remote deploys clone (the crew's, when there is one),
 * when that commit carries this file alone.
 */
/** What a file's commit route answers (worker.ts), as far as callers read it: the commit, `git` (its git commit and remote, or `error` when the push didn't land), and the `published` text (private lines blanked). */
export const CommitReply = obj({
  sha: str(64), rev: int(0, Number.MAX_SAFE_INTEGER),
  git: opt(nul(obj({ commit: opt(str(64)), remote: opt(str(Infinity, { min: 0 })), error: opt(str(Infinity, { min: 0 })) }))),
});

export function pushCatalogue(env: Env, owner: string, repo: string, path: string, files: { content: string; published: string }, author: string, message: string, note?: string | null) {
  return pushCatalogues(env, owner, repo, { [path]: files }, author, message, note);
}

/**
 * pushCatalogue for several files at once, as one commit (a revert, #880); null takes a file out, and bytes go in as they are (#888).
 * `note` goes on the remote's commit as a git note (why.ts); the crew's copy, a commit of its own, doesn't carry it.
 */
export async function pushCatalogues(env: Env, owner: string, repo: string, files: Record<string, { content: string; published: string } | { bytes: Uint8Array; mode?: string } | null>, author: string, message: string, note?: string | null) {
  const paths = Object.keys(files), lines = (p: string) => { const f = files[p]; return f && "content" in f ? f : null; };
  const secret = paths.find((p) => lines(p) && lines(p)!.content !== lines(p)!.published);
  await (secret ? ensureCrewRemote(env, owner, repo, secret) : payBackfill(env, owner, repo, paths[0]));
  const [h, crew] = await Promise.all([handleFor(env, owner, repo), handleFor(env, owner, repo, true)]);
  if (!h) return null;
  if (await env.DB.prepare("SELECT 1 FROM fresh_starts WHERE owner = ? AND repo = ? AND state IN ('walking', 'copying')").bind(owner, repo).first()) {
    await pend(env, owner, repo, paths);
    throw new Error("git is moving to a fresh start; this commit lands when it's done");
  }
  // Each file keeps its BOM and its missing final newline, as git has it now.
  const ends = new Map(await Promise.all(paths.filter(lines).map(async (p) => [p, await endsAt(h.handle, h.branch, p)] as const)));
  const changes = (side: "content" | "published"): Record<string, Change> => Object.fromEntries(paths.map((p) => [p, lines(p) ? asGit(lines(p)![side], ends.get(p)) : files[p] as Change]));
  const crewPush = async (to: Handle) => {
    const a = await access(to.handle, to.remote, "write", 300);
    return push(a.remote, a.token, { changes: changes("content"), ...(await byline(env, owner, repo, author, message)), branch: to.branch, base: to.handle });
  };
  const pending = await pendingChanges(env, owner, repo, h);
  const [pub, crewed] = await Promise.allSettled([
    pushChanges(env, owner, repo, h, { ...pending, ...changes("published") }, author, message, note ?? undefined),
    crew?.crew ? crewPush(crew) : null,
  ]);
  if (pub.status === "rejected") throw pub.reason;
  if (crewed.status === "rejected") return { ...pub.value, crewError: (crewed.reason as Error).message, deployCommit: undefined };
  // Only a commit this push made: one that changed nothing names the tip under it, which may be someone else's (deploy-review.ts).
  const made = (c: { commit: string; commits: string[] } | null | undefined) => c?.commits.length ? c.commit : undefined;
  const deployCommit = crew?.crew ? made(crewed.value) : Object.keys(pending).some((p) => !(p in files)) ? undefined : made(pub.value);
  // Files that waited rode along: their newest commit is in git now. The commit route tells this commit's own file.
  await Promise.all(Object.keys(pending).filter((p) => !(p in files) && pending[p] !== null).map((p) => learnGit(env, owner, repo, p, pub.value.commit)));
  return { ...pub.value, deployCommit };
}

/**
 * Take `path` out of the repo's git (and the crew's, if it has one), as one
 * commit. If it doesn't land, it waits in git_pending like a commit does.
 */
export async function uncatalogue(env: Env, owner: string, repo: string, path: string, author: string, message: string) {
  const [h, crew] = await Promise.all([handleFor(env, owner, repo), handleFor(env, owner, repo, true)]);
  if (!h) return null;
  if (await env.DB.prepare("SELECT 1 FROM fresh_starts WHERE owner = ? AND repo = ? AND state IN ('walking', 'copying')").bind(owner, repo).first()) {
    await pend(env, owner, repo, [path]);
    throw new Error("git is moving to a fresh start; this deletion lands when it's done");
  }
  const [pub] = await Promise.allSettled([
    (async () => pushChanges(env, owner, repo, h, { ...(await pendingChanges(env, owner, repo, h)), [path]: null }, author, message))(),
    crew?.crew ? (async () => {
      const a = await access(crew.handle, crew.remote, "write", 300);
      return push(a.remote, a.token, { changes: { [path]: null }, ...(await byline(env, owner, repo, author, message)), branch: crew.branch, base: crew.handle });
    })() : null,
  ]);
  if (pub.status === "rejected") throw pub.reason;
  return pub.value;
}

/**
 * Write a binary file into main's git (and the crew's copy, when there is one): a branch's
 * binary file, merging (#446). It doesn't wait out a fresh start: the merge says so and is tried again.
 */
export async function catalogueBlob(env: Env, owner: string, repo: string, path: string, blob: { bytes: Uint8Array; mode?: string }, author: string, message: string) {
  const [h, crew] = await Promise.all([handleFor(env, owner, repo), handleFor(env, owner, repo, true)]);
  if (!h) throw new Error("this repo has no git");
  if (await env.DB.prepare("SELECT 1 FROM fresh_starts WHERE owner = ? AND repo = ? AND state IN ('walking', 'copying')").bind(owner, repo).first())
    throw new Error("git is moving to a fresh start; merge again when it's done");
  const [pub] = await Promise.allSettled([
    (async () => pushChanges(env, owner, repo, h, { ...(await pendingChanges(env, owner, repo, h)), [path]: blob }, author, message))(),
    crew?.crew ? (async () => {
      const a = await access(crew.handle, crew.remote, "write", 300);
      return push(a.remote, a.token, { changes: { [path]: blob }, ...(await byline(env, owner, repo, author, message)), branch: crew.branch, base: crew.handle });
    })() : null,
  ]);
  if (pub.status === "rejected") throw pub.reason;
  return pub.value;
}

/** Push the files still waiting, if any, as one commit. */
export async function flushPending(env: Env, owner: string, repo: string) {
  const h = await handleFor(env, owner, repo), changes = h ? await pendingChanges(env, owner, repo, h) : {};
  if (!h || !Object.keys(changes).length) return null;
  const r = await pushChanges(env, owner, repo, h, changes, GIT_BOT, `Catalogued while git was away: ${Object.keys(changes).join(", ")}`);
  await Promise.all(Object.keys(changes).filter((p) => changes[p] !== null).map((p) => learnGit(env, owner, repo, p, r.commit)));
  return r;
}

/** A file's commit learns the git commit that carries it (#7044): the one with codeSplitter's id `sha`, or the newest still waiting. */
export const learnGit = (env: Env, owner: string, repo: string, path: string, git: string, sha?: string) =>
  toFile(env, owner, repo, path, GIT_BOT, "git", { method: "POST", body: JSON.stringify({ git, ...sha && { sha } }) }).catch(() => null);

/** A mirror's commits go upstream (the crew's copy's too, when it's the one pushed), so they're this machine's git identity's, crediting the handle that made them. */
async function byline(env: Env, owner: string, repo: string, author: string, message: string): Promise<{ author: string; email?: string; message: string }> {
  const id = await mirrorIdentity(env, owner, repo);
  return id ? { author: id.name, email: id.email, message: author === owner || author === GIT_BOT ? message : `${message}\n\nCo-authored-by: ${author} <${author}@${GIT_EMAIL_DOMAIN}>` } : { author, message };
}

type Handle = NonNullable<Awaited<ReturnType<typeof handleFor>>>;
async function pushChanges(env: Env, owner: string, repo: string, h: Handle, changes: Record<string, Change>, author: string, message: string, note?: string) {
  try {
    const a = await access(h.handle, h.remote, "write", 300);
    const r = await push(a.remote, a.token, { changes, ...(await byline(env, owner, repo, author, message)), branch: h.branch, base: h.handle, note });
    await env.DB.batch([
      env.DB.prepare("UPDATE repos SET git_error = NULL, git_bytes = COALESCE(git_bytes, 0) + ? WHERE owner = ? AND name = ?").bind(r.bytes, owner, repo),
      ...Object.keys(changes).map((p) => env.DB.prepare("DELETE FROM git_pending WHERE owner = ? AND repo = ? AND path = ?").bind(owner, repo, p)),
      // Its git takes pushes from outside too (#773 the desktop's, #5699 ssh:// on Cloudflare; mirror.ts landPushes): a commit built on what the app had seen is seen.
      env.DB.prepare("UPDATE repos SET git_seen = ? WHERE owner = ? AND name = ? AND (git_seen IS NULL OR git_seen IS ?)").bind(r.commit, owner, repo, r.parent ?? ""),
    ]);
    return { remote: a.remote, ...r };
  } catch (e) {
    // Bytes can't wait in git_pending (it rebuilds text from the file's lines): their caller retries.
    await pend(env, owner, repo, Object.entries(changes).filter(([, c]) => c === null || typeof c === "string").map(([p]) => p));
    await env.DB.prepare("UPDATE repos SET git_error = ? WHERE owner = ? AND name = ?").bind(String((e as Error).message ?? e), owner, repo).run();
    throw e;
  }
}

const pend = (env: Env, owner: string, repo: string, paths: string[]) =>
  env.DB.batch(paths.map((p) => env.DB.prepare("INSERT OR IGNORE INTO git_pending (owner, repo, path) VALUES (?, ?, ?)").bind(owner, repo, p)));

/** Each waiting file as it was last catalogued, private lines blank, as git gets it; null for one deleted since. */
async function pendingChanges(env: Env, owner: string, repo: string, h: Handle): Promise<Record<string, string | null>> {
  const { results } = await env.DB.prepare("SELECT path FROM git_pending WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ path: string }>();
  const out: Record<string, string | null> = {};
  for (const { path } of results) {
    if (!(await env.DB.prepare("SELECT 1 FROM files WHERE owner = ? AND repo = ? AND path = ?").bind(owner, repo, path).first())) { out[path] = null; continue; }
    const doc = await lastDoc(env, owner, repo, path, "0");
    if (doc) out[path] = asGit(text(doc), await endsAt(h.handle, h.branch, path));
  }
  return out;
}

const anyLine = str(Infinity, { min: 0 });
const NoodleShape = obj({ name: str(), start: int(0, Number.MAX_SAFE_INTEGER), end: int(0, Number.MAX_SAFE_INTEGER), lines: arr(anyLine, Infinity), record: bool() }) satisfies Guard<Noodle>;
/** One room of the backrooms, as it is cached: its doors (subfolders) and the first lines of its files. */
const Walls = obj({ commit: nul(str()), doors: arr(obj({ name: str(4096), path: str(4096, { min: 0 }) }), Infinity), files: arr(obj({ name: str(4096), path: str(4096), lines: arr(anyLine, Infinity), noodles: opt(arr(NoodleShape, Infinity)) }), Infinity) });
export type Walls = Of<typeof Walls>;
// Bumped when a room carries something new, so cached rooms are built again.
const WALLS_V = "v2:";
const WALL_FILES = 12, WALL_DOORS = 12, WALL_LINES = 48, WALL_WIDTH = 90;

/**
 * One room of the backrooms: folder `dir`'s subfolders (doors) and the first
 * lines of its files (the walls). Cached in D1 by commit and folder, so a
 * level's room costs Artifacts reads once, ever; pass `commit` when it's known
 * (a level's import) to skip even the log read. Each file also carries its
 * type guards, the noodle monsters, when it has any.
 */
export async function walls(env: Env, handle: ArtifactsRepo, ref: string, dir: string, commit?: string | null): Promise<Walls | null> {
  const cached = async (c: string) => {
    const hit = await env.DB.prepare("SELECT data FROM walls_cache WHERE key = ?").bind(`${WALLS_V}${c}:${dir}`).first<{ data: string }>();
    return hit ? check(Walls, parseJson<unknown>(hit.data, null)) : null;
  };
  if (commit) { const hit = await cached(commit); if (hit) return hit; }
  const listing = await listDir(env, handle, ref, dir);
  if (!listing.entries) return null;
  const key = listing.commit?.hash ?? null;
  if (key && key !== commit) { const hit = await cached(key); if (hit) return hit; }
  const files = listing.entries.filter((e) => e.type === "file").slice(0, WALL_FILES);
  const out: Walls = {
    commit: key,
    doors: listing.entries.filter((e) => e.type === "dir").slice(0, WALL_DOORS).map(({ name, path }) => ({ name, path })),
    files: await Promise.all(files.map(async ({ name, path }) => {
      const got = await readText(handle, ref, path).catch(() => ({ error: "unreadable", status: 500 }));
      if (!("text" in got)) return { name, path, lines: [] };
      const lines = got.text.split("\n").slice(0, WALL_LINES).map((l) => l.replace(/\t/g, "  ").slice(0, WALL_WIDTH));
      const found = noodles(got.text, WALL_WIDTH);
      return found.length ? { name, path, lines, noodles: found } : { name, path, lines };
    })),
  };
  if (key) await env.DB.prepare("INSERT OR IGNORE INTO walls_cache (key, data) VALUES (?, ?)").bind(`${WALLS_V}${key}:${dir}`, JSON.stringify(out)).run();
  return out;
}
