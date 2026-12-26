// Before you open a PR: will this branch merge after the other open PRs that change the same files? (#3118)
// First the cheap part (one `gh pr list`, one `git diff`): which open PRs share a file with you. When any do,
// Mervin's board runs in memory, those PRs first (they are older, they land first) and this branch's HEAD last,
// and says how each of your files merges: certain or agree (fine), mervin (git conflicts, Mervin settles it:
// rebase after they land), differ (both clean, different text: look), card (a person must choose), plus clashes
// that merge clean as text and break later (two migrations with one stamp, one export added twice).
//
//   bun scripts/preflight.ts [--base origin/main] [--json]
//
// When three or more of those PRs already wait on each other through their `Merge after` lines, it says so (#6562):
// yours would be one more in the line, and each landing dirties the rest again. A warning, exit code unchanged.
//
// Before all that it names any file the branch rolls back to a copy main had before a recent commit (#5687), and any
// flaky wait it adds to a test, which CI's `flakes` check would turn red (scripts/flake-lint.ts, #8451).
//
// When `gh pr list` never reaches GitHub (no network, a timeout; not a "no" GitHub gave) it says so in one line,
// skips the open-PR part and still runs the rest and writes its stamp (#7067). With CODESPLITTER_REPO=owner/name set
// (where and as whom: site() in packages/util/src/codesplitter-site.ts), it reads that codeSplitter repo instead:
// GET …/merge-plan and …/dispatch-hint?paths= give the open branches on your files, in merge order, and a
// `Merge after <branch>` line; its first line says it read codeSplitter, not GitHub. The stamp names no PRs then.
//
// Reads git and `gh` only; commit first, it merges HEAD, not the working tree. Exits 1 on a rollback, a flaky wait, a card or an
// unsettled clash in your files (so a hook can stop and ask), 0 otherwise. It prints a `Merge after #N` line for the PR body;
// scripts/after.ts (after.yml) merges main into the branch once those land (#5344). It notes the HEAD it read in the worktree's git folder
// (`rustybuns-preflight`) with the PRs it named, and .claude/hooks/guard.ts turns away `gh pr create` on a commit it
// hasn't read (#4956), or whose body lacks that `Merge after` line (#5344). Lock and generated files are listed apart:
// they are expected to clash and are regenerated. It also warns (exit code unchanged) on prose tells in the branch's
// commit messages: emojis, em dashes, filler words, a closing word on a manual run (scripts/prose-slop.ts, #5953).

import { arr, int, obj, opt, str, type Of } from "../packages/util/src/guard.ts";
import { GENERATED } from "../packages/util/src/overlap.ts";
import { blockers } from "./after-line.ts";
import { type Board, type Clash, type FileRow, run } from "../apps/codesplitter/scripts/mervin-board.ts";
import { noteSaved } from "./conflicts-saved.ts";
import { branchFlakes, flakeLine } from "./flake-lint.ts";
import { unreachable } from "../packages/util/src/github-rate.ts";
import { Hint, MergePlan } from "../packages/util/src/codesplitter.ts";
import { desk } from "../packages/util/src/codesplitter-site.ts";
import { commitMessages, proseSlop, report } from "./prose-slop.ts";

/** One row of `gh pr list --json number,title,headRefName,headRefOid,files`, with `body` when it was asked for. */
export const OpenPr = obj({
  number: int(1, Infinity), title: str(Infinity, { min: 0 }), headRefName: str(Infinity),
  headRefOid: str(40, { min: 40, re: /^[0-9a-f]+$/ }), files: arr(obj({ path: str(Infinity) }), Infinity),
  body: opt(str(Infinity, { min: 0 })),
});
export type OpenPr = Of<typeof OpenPr>;
export interface Overlap { pr: number; title: string; files: string[] }


/** The open PRs sharing at least one non-generated file with `mine`, most shared first; `branch` is skipped (your own PR). */
export function overlaps(mine: string[], prs: OpenPr[], branch = ""): { clash: Overlap[]; generated: Overlap[] } {
  const own = new Set(mine);
  const clash: Overlap[] = [], generated: Overlap[] = [];
  for (const p of prs) {
    if (p.headRefName === branch) continue;
    const shared = p.files.map((f) => f.path).filter((f) => own.has(f));
    const real = shared.filter((f) => !GENERATED.some((g) => g.test(f)));
    if (real.length) clash.push({ pr: p.number, title: p.title, files: real });
    else if (shared.length) generated.push({ pr: p.number, title: p.title, files: shared });
  }
  clash.sort((a, b) => b.files.length - a.files.length);
  return { clash, generated };
}

/**
 * The most of `prs` tied together by their `Merge after` lines (#6562), oldest first, each with the ones among them it
 * waits on; empty under three. A line naming a PR that isn't in `prs` (merged, or on other files) ties nothing.
 */
export function chain(prs: OpenPr[]): { pr: number; after: number[] }[] {
  const open = new Set(prs.map((p) => p.number));
  const rows = prs.map((p) => ({ pr: p.number, after: blockers(p.body ?? "").filter((n) => n !== p.number && open.has(n)) }));
  let best: typeof rows = [];
  const seen = new Set<number>();
  for (const row of rows) {
    if (seen.has(row.pr)) continue;
    const tied = [row];
    seen.add(row.pr);
    for (const a of tied) // grows while it is walked
      for (const b of rows)
        if (!seen.has(b.pr) && (a.after.includes(b.pr) || b.after.includes(a.pr))) { seen.add(b.pr); tied.push(b); }
    if (tied.length > best.length) best = tied;
  }
  return best.length < 3 ? [] : best.sort((a, b) => a.pr - b.pr);
}

/** An open codeSplitter branch on this branch's files, read while GitHub is down (#7067); `wave` counts from 1. */
export interface DeskBranch { branch: string; files: string[]; wave?: number }

/** The open codeSplitter branches dispatch-hint says share `mine`'s files, in merge-plan order, `branch` (yours) left out. */
export function deskOverlaps(plan: MergePlan, hint: Hint, branch: string): DeskBranch[] {
  const wave = new Map(plan.waves.flatMap((w, i) => w.map((b) => [b.branch, i + 1] as const)));
  const at = (b: string) => { const i = plan.order.indexOf(b); return i < 0 ? Infinity : i; };
  return hint.busy.filter((b) => b.branch !== branch)
    .map((b) => ({ branch: b.branch, files: b.files, ...(wave.has(b.branch) && { wave: wave.get(b.branch) }) }))
    .sort((a, b) => at(a.branch) - at(b.branch));
}

/** What preflight prints for the codeSplitter branches on your files, its first line saying where it read them. */
export function deskLines(repo: string, busy: DeskBranch[]): string[] {
  const out = [`Read codeSplitter (${repo}), not GitHub: GitHub did not answer.`];
  if (!busy.length) return [...out, "no open codeSplitter branch changes your files"];
  for (const b of busy) out.push(`${b.branch}${b.wave ? `  (merge wave ${b.wave})` : ""}\n  also changes: ${b.files.slice(0, 8).join(", ")}${b.files.length > 8 ? ` (+${b.files.length - 8})` : ""}`);
  return [...out, `\nThese are codeSplitter branches, not GitHub PRs; merge after them:\n  Merge after ${busy.map((b) => b.branch).join(", ")}`];
}

/** This branch's stage on the board, as PR `ME`. */
export const ME = 0;

/** What Mervin's board says about this branch's files: fine, settled by Mervin, to look at, or for a person. */
export function verdict(board: Board): { settles: FileRow[]; look: FileRow[]; cards: FileRow[]; clashes: Clash[]; skipped: Board["skipped"] } {
  const files = board.stages.find((s) => s.pr === ME)?.files ?? [];
  return {
    settles: files.filter((f) => f.tier === "mervin"),
    look: files.filter((f) => f.tier === "differ"),
    cards: files.filter((f) => f.tier === "card"),
    clashes: board.clashes.filter((c) => c.prs.includes(ME) && !c.settled),
    skipped: board.skipped,
  };
}

/** A file this branch puts back the way it was before `commit` (already on main) changed it. */
export interface Rollback { path: string; commit: string; subject: string }

/**
 * Files the branch rolls back (#5687): the branch's copy of a file is exactly the one main had just before a commit
 * from the last `days` days before the merge-base, a file it deletes being one such a commit created. A commit made
 * in a worktree that sat on an old main and was then reset onto the new one does this (#5600, #5626): the squash keeps
 * the old copies and undoes work nobody meant to touch. One `git diff` and one `git log`; generated files are skipped.
 */
export function rollbacks(git: (...a: string[]) => string, base: string, head = "HEAD", days = 14): Rollback[] {
  const mb = git("merge-base", base, head).trim();
  const raw = (line: string) => /^:\d+ \d+ ([0-9a-f]{40}) ([0-9a-f]{40}) \w+\t(.+)$/.exec(line);
  const mine = new Map<string, string>(); // path -> the branch's blob (zeros when it deletes the file)
  for (const line of git("diff", "--raw", "--no-abbrev", "--no-renames", mb, head).split("\n")) {
    const m = raw(line);
    if (m && !GENERATED.some((g) => g.test(m[3]!))) mine.set(m[3]!, m[2]!);
  }
  if (!mine.size) return [];
  const since = Number(git("log", "-1", "--format=%ct", mb).trim()) - days * 86400;
  const out: Rollback[] = [];
  let at: { commit: string; ct: number; subject: string } | undefined;
  for (const line of git("log", "--raw", "--no-abbrev", "--no-renames", "--format=@@ %H %ct %s", "-n", "500", mb, "--", ...mine.keys()).split("\n")) {
    const c = /^@@ ([0-9a-f]{40}) (\d+) (.*)$/.exec(line);
    if (c) { at = { commit: c[1]!, ct: Number(c[2]), subject: c[3]! }; continue; }
    const m = raw(line);
    if (!m || !at || at.ct < since || mine.get(m[3]!) !== m[1]) continue;
    out.push({ path: m[3]!, commit: at.commit, subject: at.subject });
    mine.delete(m[3]!); // newest such commit only
  }
  return out;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const base = args.includes("--base") ? args[args.indexOf("--base") + 1]! : "origin/main";
  const run$ = (cmd: string[]) => {
    const r = Bun.spawnSync(cmd, { stderr: "pipe" });
    if (r.exitCode !== 0) { console.error(`${cmd.join(" ")}: ${r.stderr.toString().trim()}`); process.exit(2); }
    return r.stdout.toString();
  };
  const mine = run$(["git", "diff", "--name-only", `${base}...HEAD`]).split("\n").filter(Boolean);
  const branch = run$(["git", "rev-parse", "--abbrev-ref", "HEAD"]).trim();
  const head = run$(["git", "rev-parse", "HEAD"]).trim();
  // GitHub not answering (no network, a timeout) skips only the open-PR part; a refusal it gave still stops here (#7067).
  const list = Bun.spawnSync(["gh", "pr", "list", "--state", "open", "--limit", "100", "--json", "number,title,headRefName,headRefOid,files,body"], { stderr: "pipe", timeout: 120_000 });
  const offline = list.exitCode !== 0 && (list.exitCode === null || unreachable(list.stderr.toString()));
  // With CODESPLITTER_REPO set, the codeSplitter repo's open branches stand in for the PRs (#7067).
  const cs = offline ? desk() : undefined;
  const onDesk = cs && await Promise.all([cs.read("/merge-plan", MergePlan), cs.read(`/dispatch-hint?paths=${encodeURIComponent(mine.join(","))}`, Hint)])
    .then(([plan, hint]) => deskOverlaps(plan, hint, branch))
    .catch((e: Error) => { console.log(`codeSplitter did not answer either (${e.message}).`); return undefined; });
  if (offline && !onDesk) console.log("GitHub did not answer (gh pr list), so the open-PR overlap check was skipped; the local checks below still ran.");
  else if (!offline && list.exitCode !== 0) { console.error(`gh pr list: ${list.stderr.toString().trim()}`); process.exit(2); }
  const prs = offline ? [] : arr(OpenPr, Infinity)(JSON.parse(list.stdout.toString()));
  const git = (...a: string[]) => run$(["git", ...a]);
  const back = rollbacks(git, base);
  const flaky = branchFlakes(git, git("merge-base", base, "HEAD").trim()).found;
  const { clash, generated } = overlaps(mine, prs, branch);
  const others = clash.map((o) => prs.find((p) => p.number === o.pr)!);
  const v = others.length ? verdict(run(undefined, run$(["git", "rev-parse", base]).trim(), [...others, { number: ME, title: "this branch", headRefOid: head, headRefName: branch }]).board) : undefined;
  const line = chain(others);
  // Each file Mervin settles for this branch is a conflict nobody fights: counted once per branch and file.
  for (const f of v?.settles ?? []) noteSaved("preflight", `preflight ${branch} ${f.path}`);
  if (args.includes("--json")) console.log(JSON.stringify({ clash, generated, rollbacks: back, flakes: flaky, chain: line, ...(v && { mervin: v }), ...(offline && { github: "did not answer" }), ...(cs && onDesk && { codesplitter: { repo: cs.repo, busy: onDesk } }) }, null, 2));
  else {
    if (back.length) {
      console.log("This branch puts back older copies of files main has changed since (#5687):");
      for (const r of back) console.log(`  ${r.path}  undoes ${r.commit.slice(0, 9)} ${r.subject}`);
      console.log(`Unless you meant to revert them, take main's copy and commit: git checkout ${base} -- ${back.map((r) => r.path).join(" ")}\n`);
    }
    if (flaky.length) console.log(`Flaky waits this branch adds to its tests; CI's flakes check fails on them, so fix them before the PR opens (#8451):\n${flaky.map((f) => `  ${flakeLine(f)}`).join("\n")}\n`);
    if (cs && onDesk) console.log(deskLines(cs.repo, onDesk).join("\n"));
    for (const o of clash) console.log(`#${o.pr} ${o.title}\n  also changes: ${o.files.slice(0, 8).join(", ")}${o.files.length > 8 ? ` (+${o.files.length - 8})` : ""}`);
    for (const o of generated) console.log(`#${o.pr} shares only generated files (${o.files.join(", ")}): regenerate after merging main`);
    if (!v) { if (!offline) console.log("no other open PR changes your files"); }
    else {
      const after = (f: FileRow) => f.after.length ? `  (after ${f.after.map((n) => `#${n}`).join(", ")})` : "";
      console.log(`\nMervin's board, your branch merged after ${others.map((p) => `#${p.number}`).join(" ")}:`);
      for (const s of v.skipped) console.log(`  skipped #${s.pr}: ${s.why}`);
      for (const f of v.cards) console.log(`  card    ${f.path}  ${f.why}${after(f)}`);
      for (const c of v.clashes) console.log(`  clash   ${c.kind} ${c.key} with ${c.prs.filter((n) => n !== ME).map((n) => `#${n}`).join(", ") || "main"}`);
      for (const f of v.look) console.log(`  differ  ${f.path}  ${f.why}${after(f)}`);
      for (const f of v.settles) console.log(`  mervin  ${f.path}  ${f.why}${after(f)}`);
      if (v.cards.length || v.clashes.length) console.log("\nA person must choose these: wait for those PRs to merge and rebase, or talk to their workers before opening yours.");
      else if (v.settles.length || v.look.length) console.log("\nIt merges, with conflicts Mervin settles: open the PR with the Merge after line below.");
      else console.log("  every shared file merges clean");
    }
    if (line.length) {
      console.log(`\n${line.length} open PRs on your files already wait on each other, and yours would make ${line.length + 1}: each landing dirties the rest again (a warning, #6562).`);
      for (const l of line) console.log(`  #${l.pr}${l.after.length ? ` after ${l.after.map((n) => `#${n}`).join(", ")}` : ""}`);
      console.log("Better: wait for them to land and rebase, or hand your change to one of their workers.");
    }
    const prose = commitMessages(git, base).flatMap(([sha, msg]) => report(sha, proseSlop(msg)));
    if (prose.length) console.log(`\nProse tells in your commit messages (a warning, #5953; check the PR body with bun scripts/prose-slop.ts body.md):\n${prose.join("\n")}`);
    if (others.length) console.log(`\nPut this line in the PR body; scripts/after.ts merges main in once they land:\n  Merge after ${others.map((p) => `#${p.number}`).join(", ")}`);
  }
  const code = back.length || flaky.length || (v && (v.cards.length || v.clashes.length)) ? 1 : 0;
  const stamp = run$(["git", "rev-parse", "--path-format=absolute", "--git-path", "rustybuns-preflight"]).trim();
  await Bun.write(stamp, `${head} ${code} ${others.map((p) => p.number).join(",")}\n`);
  process.exit(code);
}
