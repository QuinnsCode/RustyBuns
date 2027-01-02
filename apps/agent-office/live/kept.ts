// #8686: two hires in three were refused, mostly for the worker limit, and each had written its whole task for nothing
// and wrote it again on the next try. A hire turned away because the office is full now keeps the task in a file, and the
// refusal ends with the one command that sends it again. Nothing is queued and nobody starts by it: a worker has to run
// that command, and it meets every check a first hire does.
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { bool, check, int, maybe, obj, str } from "@rustybuns/util/guard";

const Hire = obj({
  prompt: str(Infinity), provider: maybe(str(200)), model: maybe(str(200)), effort: maybe(str(20)), desk: maybe(str(200)),
  issue: maybe(int(1, Infinity)), worktree: maybe(bool()), anyway: maybe(bool()), hold: maybe(bool()),
});

const quote = (s: string | number) => (/^[\w./-]+$/.test(String(s)) ? String(s) : `'${String(s).replaceAll("'", `'\\''`)}'`);

// a folder only this user can read, new for each run of the office: a task may say something the whole Mac shouldn't see
let folder: string | undefined;

/** Keeps a refused hire's task; the words to end the refusal with, or "" when it couldn't be kept. */
export function keptLine(body: unknown): string {
  const h = check(Hire, body);
  if (!h) return "";
  try {
    folder ??= mkdtempSync(path.join(tmpdir(), "rb-kept-hires-"));
    const file = path.join(folder, `${createHash("sha256").update(h.prompt).digest("hex").slice(0, 12)}.md`);
    writeFileSync(file, h.prompt, { mode: 0o600 });
    const flags = (["provider", "model", "effort", "desk", "issue"] as const).flatMap((k) => (h[k] ? [`--${k} ${quote(h[k])}`] : []));
    const command = ["office-workers hire", ...flags, ...(h.worktree === false ? ["--no-worktree"] : []), ...(h.anyway ? ["--anyway"] : []), ...(h.hold ? ["--hold"] : []), `< ${quote(file)}`];
    return `. Nobody was hired and nothing is queued, but your task is kept, so don't write it again. When there is room, send it with \`${command.join(" ")}\``;
  } catch { return ""; }
}
