// Before and after (#8637): the game as its maker last said yes to it, beside the game as it is now. What is kept is the rev each file
// stood at, never its text: a file's Durable Object shows itself as it was at a rev, by the same rules as now, so a line made private
// since stays private in the game from before. play.ts has the routes, and serves that game at /play-before/.
import { fileDoc, handleFor, listDir, materialize, toFile } from "./archive.ts";
import type { Env } from "./env.ts";
import { FileDoc } from "./file-do.ts";
import { readJson } from "@rustybuns/util/http";
import { inBatches, sha256 } from "./util.ts";

/** The files that change what a player sees: notes, tests and locks don't, so nobody is asked to judge those. */
const SEEN = /^(index\.html|package\.json|(content|src|public)\/.+\.(ts|tsx|js|jsx|mjs|json|css|html|svg|txt|md|glsl))$/;
/** The most folders looked through for them. */
const DIRS_MAX = 60;

/** A file's whole text, as it is or as it was at `rev`. Without `crew`, its private lines are blank, as a visitor sees them; null when it can't be read. */
export async function textAt(env: Env, owner: string, repo: string, path: string, rev?: number, crew = false): Promise<string | null> {
  const res = await toFile(env, owner, repo, path, "anon", rev === undefined ? "file" : "at", { headers: { "x-codesplitter-crew": crew ? "1" : "0" } }, rev === undefined ? "" : `?rev=${rev}`).catch(() => null);
  const doc = res?.ok ? await readJson(res, FileDoc) : null;
  return doc ? doc.lines.map((l) => l.text).join("\n") : null;
}

/** A file's text as a save leaves it: plain line ends, and no blank last line. Two that differ in no more than that look the same to anyone. */
export const asSaved = (text: string) => text.replace(/\r\n/g, "\n").replace(/\n$/, "");

/** Whether a file says the same at two revs (`b` left out: as it is now). One that can't be read says nothing, so it is never the same. */
async function same(env: Env, owner: string, repo: string, path: string, a: number, b?: number) {
  const [x, y] = await Promise.all([a, b].map((rev) => textAt(env, owner, repo, path, rev, true)));
  return typeof x === "string" && typeof y === "string" && asSaved(x) === asSaved(y);
}

/** The rev each file stood at when the maker last said yes. Null: nothing is kept yet. */
export async function keptRevs(env: Env, owner: string, repo: string): Promise<Map<string, number> | null> {
  const { results } = await env.DB.prepare("SELECT path, rev FROM game_kept WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ path: string; rev: number }>();
  return results.length ? new Map(results.map((r) => [r.path, r.rev])) : null;
}

const put = (env: Env, owner: string, repo: string, path: string, rev: number) =>
  env.DB.prepare("INSERT OR REPLACE INTO game_kept (owner, repo, path, rev) VALUES (?, ?, ?, ?)").bind(owner, repo, path, rev);

/** Every file that counts and has been opened, with its rev now. */
async function revsNow(env: Env, owner: string, repo: string) {
  const { results } = await env.DB.prepare("SELECT path FROM files WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ path: string }>();
  const paths = results.map((r) => r.path).filter((x) => SEEN.test(x)).sort();
  return new Map(await inBatches(paths, async (path) => [path, (await fileDoc(env, owner, repo, path, "anon")).rev] as const));
}

/** The maker says yes: the game as it is now is the one to go back to. */
export async function keep(env: Env, owner: string, repo: string) {
  // Opened first, whatever its folder: a file opened only later would look like one the agent had added.
  const h = await handleFor(env, owner, repo), dirs = [""];
  for (let i = 0; h && i < dirs.length && i < DIRS_MAX; i++) {
    const entries = (await listDir(env, h.handle, h.branch, dirs[i]!))?.entries ?? [];
    dirs.push(...entries.filter((e) => e.type === "dir" && /^(content|src|public)(\/|$)/.test(e.path)).map((e) => e.path));
    await inBatches(entries.filter((e) => e.type === "file" && SEEN.test(e.path)), (e) => materialize(env, owner, repo, e.path));
  }
  const now = await revsNow(env, owner, repo);
  await env.DB.batch([env.DB.prepare("DELETE FROM game_kept WHERE owner = ? AND repo = ?").bind(owner, repo), ...[...now].map(([path, rev]) => put(env, owner, repo, path, rev))]);
}

/** The files that differ from the kept game, each with its rev then (undefined: it is new); one changed and changed back doesn't count. `seen` names
 *  the files just as they are, and moves with the save itself, where play-version moves a moment after. Null: nothing is kept yet. */
export async function changedSince(env: Env, owner: string, repo: string): Promise<{ changed: { path: string; was: number | undefined }[]; seen: string } | null> {
  const kept = await keptRevs(env, owner, repo);
  if (!kept) return null;
  const now = await revsNow(env, owner, repo), moved = [...now].flatMap(([path, rev]) => kept.get(path) === rev ? [] : [{ path, was: kept.get(path) }]);
  const undone = await inBatches(moved, async ({ path, was }) => was !== undefined && same(env, owner, repo, path, was));
  return { changed: moved.filter((_, i) => !undone[i]), seen: await sha256(JSON.stringify([...now])) };
}

/** The maker changed a file by hand, from `from` to `to`: nothing to ask them about, unless it already had a change they haven't judged. */
export async function keepOwn(env: Env, owner: string, repo: string, path: string, from: number | null, to: number) {
  const kept = SEEN.test(path) ? await keptRevs(env, owner, repo) : null, was = kept?.get(path) ?? null;
  // A change the agent made and undid moved the rev and nothing else, so it isn't one they have yet to judge.
  if (kept && (was === from || (was !== null && from !== null && await same(env, owner, repo, path, was, from)))) await put(env, owner, repo, path, to).run();
}
