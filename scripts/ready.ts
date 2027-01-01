// Everything to do before a PR opens, in one call: CI's quick static checks side by side, then preflight, then the
// `Merge after #N` line put into your PR body for you. Agents did this by hand in about 8 replies a PR, and the guard
// turned away 75 `gh pr create` calls in a week (166 went through), mostly for a missing or stale preflight line.
//
//   bun run ready body.md    check the branch, fix the body's Merge after line, print the command that opens the PR
//   bun run ready            the checks alone
//
// Commit first: it reads HEAD. A check that passes costs one word; one that fails prints the end of its output. It
// writes nothing to GitHub: you run the line it prints, so the office can still ask the owner about the push and the PR.
// Not run here: typecheck, knip, the docs site and tests (CI has them). Exits 1 when something needs fixing.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { LINE, blockers } from "./after-line.ts";
import { help } from "./help.ts";

/** What typecheck.yml and apps.yml run that answers in seconds. Preflight runs the flake lint itself. */
export const CHECKS: Record<string, string[]> = {
  "lock-drift": ["scripts/lock-drift.ts"],
  "conflict-markers": ["scripts/conflict-markers.ts"],
  "boundary-audit": ["scripts/boundary-audit.ts"],
  lint: ["scripts/lint.ts"],
  "util-api": ["scripts/util-api.ts"],
  "migration-numbers": ["scripts/migration-numbers.ts"],
  docs: ["scripts/docs.ts", "--check"],
};

/** `body` naming every PR in `after` on the one line scripts/after.ts reads: unchanged when it already does. */
export function withAfter(body: string, after: number[]): string {
  const said = blockers(body);
  if (after.every((n) => said.includes(n))) return body;
  const line = `Merge after ${[...new Set([...said, ...after])].map((n) => `#${n}`).join(", ")}`;
  return said.length ? body.replace(LINE, line) : `${line}\n\n${body}`;
}

/** The PRs preflight named, from the stamp it leaves (`<head> <exit code> <n,n>`); null when it is about another commit. */
export function stamped(stamp: string, head: string): number[] | null {
  const [ran, , prs = ""] = stamp.trim().split(" ");
  return ran === head ? prs.split(",").filter(Boolean).map(Number) : null;
}

/** The end of a failed check's output, without blank lines. */
export const tail = (out: string, keep = 25) => out.split("\n").filter((l) => l.trim()).slice(-keep).join("\n");

if (import.meta.main) {
  help(import.meta.path);
  const body = process.argv[2];
  const stop = (why: string): never => { console.error(why); process.exit(1); };
  const run = async (...cmd: string[]) => {
    const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe", timeout: 180_000 });
    const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
    return { code: await p.exited, out: out + err };
  };
  const git = async (...a: string[]) => (await run("git", ...a)).out.trim();
  if (body && !existsSync(body)) stop(`no file ${body}: write the PR body there first`);
  const branch = await git("rev-parse", "--abbrev-ref", "HEAD");
  if (branch === "main" || branch === "HEAD") stop(`on ${branch}: a PR opens from its own branch`);
  const dirty = await git("status", "--porcelain");
  if (dirty) stop(`commit first, these aren't in HEAD:\n${tail(dirty, 15)}`);
  const fetched = await run("git", "fetch", "--quiet", "origin", "main");
  if (fetched.code) console.log("couldn't fetch origin/main, so this reads the copy you have");

  // lint and preflight take the time; the rest finish while they run
  const [flight, ...checks] = await Promise.all([
    run("bun", "scripts/preflight.ts"),
    ...Object.entries(CHECKS).map(async ([name, args]) => ({ name, ...(await run("bun", ...args)) })),
  ]);
  const failed = checks.filter((c) => c.code);
  console.log(`pass  ${checks.filter((c) => !c.code).map((c) => c.name).join(" | ") || "none"}`);
  for (const c of failed) console.log(`FAIL  ${c.name}\n${tail(c.out)}`);
  console.log(`${flight.code ? "FAIL" : "pass"}  preflight\n${flight.out.trim()}`);
  if (failed.length || flight.code) process.exit(1);

  if (!body) process.exit(0);
  const after = stamped(readFileSync(await git("rev-parse", "--path-format=absolute", "--git-path", "rustybuns-preflight"), "utf8"), await git("rev-parse", "HEAD"));
  if (!after) stop("HEAD moved while preflight ran: run this again");
  const text = readFileSync(body!, "utf8"), next = withAfter(text, after!);
  if (next !== text) { writeFileSync(body!, next); console.log(`\n${body}: now says "${next.match(LINE)![0]}"`); }
  console.log(`\nReady. Open it with:\n  git push -u origin ${branch} && gh pr create --title "<title>" --body-file ${body}`);
}
