// A local copy of the open issues, for when GitHub is down (#7069). The office's issues board saves it every time its
// `gh issue list` comes back (every 90 s on a busy floor), and when `gh` fails the board and `bun run issue` read it
// instead and say "from the copy taken at HH:MM". It only ever reads GitHub: nothing here writes back.
//
// One file per repo, in the checkout's shared `.git` dir, so every worktree sees the same copy.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { arr, check, num, obj, opt, str } from "@rustybuns/util/guard";

const text = (max: number) => str(max, { min: 0, dflt: "" });
const who = obj({ login: text(100) });
/** An issue as `gh issue view/list --json` gives it, and as the copy keeps it. */
export const Issue = obj({
  number: num(1, 1e9), title: text(400), state: text(20), url: text(400), createdAt: text(40), updatedAt: text(40), body: text(200_000), author: who,
  labels: arr(obj({ name: text(100) }), 100, { drop: true }),
  assignees: arr(who, 100, { drop: true }),
  closedByPullRequestsReferences: arr(obj({ number: num(1, 1e9) }), 100, { drop: true }),
  comments: arr(obj({ author: who, createdAt: text(40), body: text(200_000), authorAssociation: opt(text(40)) }), 1000, { drop: true }),
});
export type Issue = ReturnType<typeof Issue>;

/** The comments the copy keeps per issue, newest last. */
export const COPY_COMMENTS = 20;
export const Copy = obj({ at: num(0, 1e15), issues: arr(Issue, 5000) });
export type Copy = ReturnType<typeof Copy>;

const dirs = new Map<string, string>();
/** Where `dir`'s copy lives: `RUSTYBUNS_ISSUE_COPY` when set (tests), else the checkout's shared git dir. */
export function copyPath(dir: string): string {
  if (process.env.RUSTYBUNS_ISSUE_COPY) return process.env.RUSTYBUNS_ISSUE_COPY;
  let common = dirs.get(dir);
  if (!common) {
    common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: dir, encoding: "utf8", timeout: 5_000 }).trim();
    dirs.set(dir, common);
  }
  return path.join(common, "rustybuns-issue-copy.json");
}

/** Saves `gh issue list --state open --json …`'s answer as the copy, each issue checked and cut to its last comments. */
export function saveCopy(dir: string, open: string, now = Date.now()) {
  const issues = (check(arr(Issue, 5000, { drop: true }), JSON.parse(open)) ?? []).map((i) => ({ ...i, comments: i.comments.slice(-COPY_COMMENTS) }));
  const file = copyPath(dir), tmp = `${file}.${process.pid}.tmp`;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(tmp, JSON.stringify({ at: now, issues } satisfies Copy));
  renameSync(tmp, file);
}

/** The copy, `null` when there is none yet, or what's wrong with it when it doesn't parse. */
export function readCopy(dir: string): Copy | { error: string } | null {
  let raw: string;
  try { raw = readFileSync(copyPath(dir), "utf8"); } catch { return null; }
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return { error: `the local issue copy (${copyPath(dir)}) isn't JSON` }; }
  return check(Copy, json) ?? { error: `the local issue copy (${copyPath(dir)}) isn't in the copy's shape` };
}

/** "from the copy taken at 14:05", with the day when it isn't today. */
export function takenAt(at: number, now = Date.now()) {
  const d = new Date(at), day = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `from the copy taken at ${hm}${day(d) === day(new Date(now)) ? "" : ` on ${day(d)}`}`;
}

/**
 * The board's two lists (server/github.js `listIssues`): GitHub's when it answers, saving the open one as the copy;
 * the copy's open issues (and no closed ones) when it doesn't, with `note` told why. No usable copy: GitHub's error.
 */
export async function orCopy(dir: string, lists: Promise<[string, string]>, note: (s: string) => void): Promise<[string, string]> {
  try {
    const got = await lists;
    try { saveCopy(dir, got[0]); } catch (e) { console.warn(`[issue copy] not saved: ${e instanceof Error ? e.message : e}`); }
    return got;
  } catch (err) {
    const c = readCopy(dir);
    if (!c) throw err;
    if ("error" in c) throw new Error(`${err instanceof Error ? err.message : err}; and ${c.error}`);
    note(`GitHub didn't answer: ${takenAt(c.at)}`);
    return [JSON.stringify(c.issues), "[]"];
  }
}
