// Flake lint (#7263, part of #7261): a PR can't add the three waits that make tests flaky. Only lines the PR adds to a
// test file count (git diff against the merge base), so the old tests that have them today stay green until touched.
//
//   - a plain sleep: `await Bun.sleep(...)`, `await sleep(...)`, `new Promise((r) => setTimeout(r, ...))`.
//     Wait for the thing itself; a sleep that is the point (a debounce under test) says why: `// sleep: <reason>`.
//   - a browser test (one that imports scripts/chrome.ts) polling in its own loop: use `until()` / `untilValue()`
//     from scripts/chrome.ts, which waits, retries and says what it last saw.
//   - a per-test time limit over 30 s (`test(..., 60_000)`, `{ timeout: 60000 }`, `setDefaultTimeout(...)`) without
//     a `// slow: <reason>` on the same line.
//
//   bun scripts/flake-lint.ts [base]   base defaults to the merge base with origin/main; CI passes $BASE
//
// Exits 1 when an added line breaks a rule. The `flakes` job in .github/workflows/apps.yml runs it on every PR, and
// scripts/preflight.ts runs it before the PR opens (#8451).
import { help } from "./help.ts";

export interface Changed { path: string; text: string; added: Set<number> }
export interface Flake { path: string; line: number; rule: "sleep" | "own-poll" | "long-limit"; text: string; why: string }

export const TEST_FILE = /[._](test|spec)\.[cm]?[jt]sx?$/;
const LIMIT_MS = 30_000;
export const SLEEP = [/\bawait\s+(?:Bun\.)?sleep(?:Sync)?\s*\(/, /\bBun\.sleepSync\s*\(/, /new\s+Promise\s*(?:<[^>]*>)?\s*\(\s*\(?\s*\w*\s*\)?\s*=>\s*\{?\s*setTimeout\s*\(/];
const LOOP = /^\s*(?:\}\s*)?(?:while\s*\(|for\s*\(\s*;\s*;\s*\)|do\s*\{|for\s*\(\s*let\s+\w+\s*=)/;
const WAITS = /\bsleep(?:Sync)?\s*\(|\bsetTimeout\s*\(|Date\.now\(\)/;
export const BROWSER = /from\s+["'][^"']*\/chrome(?:\.ts)?["']/;
export const LIMITS = [/\bsetDefaultTimeout\s*\(\s*([^)]+)\)/, /\btimeout\s*:\s*([\d_][\d_\s*]*)/, /^\s*\}\s*\)?\s*,\s*([\d_][\d_\s*]*)\s*\)/];

/** A number written as `60_000` or `2 * 60 * 1000`; NaN for anything else (a named constant is left alone). */
export function ms(expr: string): number {
  const parts = expr.trim().split(/\s*\*\s*/);
  return parts.every((p) => /^\d[\d_]*$/.test(p)) ? parts.reduce((a, p) => a * Number(p.replaceAll("_", "")), 1) : NaN;
}

/** What the rules find on the added lines of each changed test file. */
export function flakes(files: Changed[]): Flake[] {
  const out: Flake[] = [];
  for (const f of files) {
    if (!TEST_FILE.test(f.path)) continue;
    const lines = f.text.split("\n"), browser = BROWSER.test(f.text);
    const add = (i: number, rule: Flake["rule"], why: string) => out.push({ path: f.path, line: i + 1, rule, text: lines[i]!.trim().slice(0, 120), why });
    for (const n of [...f.added].sort((a, b) => a - b)) {
      const i = n - 1, line = lines[i];
      if (line === undefined || /^\s*(\/\/|\*)/.test(line)) continue;
      if (SLEEP.some((re) => re.test(line)) && !/\/\/\s*sleep:/.test(line)) add(i, "sleep", "wait for the thing itself, or say why: // sleep: <reason>");
      if (browser && LOOP.test(line) && lines.slice(i, i + 12).some((l) => WAITS.test(l))) add(i, "own-poll", "a browser test waits with until() / untilValue() from scripts/chrome.ts, not its own loop");
      for (const re of LIMITS) {
        const m = line.match(re);
        if (m && ms(m[1]!) > LIMIT_MS && !/\/\/\s*slow:/.test(line)) { add(i, "long-limit", `over ${LIMIT_MS / 1000} s needs // slow: <reason> on the line`); break; }
      }
    }
  }
  return out;
}

/** The added line numbers per file in a `git diff -U0` (new side). */
export function addedLines(diff: string): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  let file = "";
  for (const line of diff.split("\n")) {
    const to = line.match(/^\+\+\+ b\/(.+)$/);
    if (to) { file = to[1]!; out.set(file, new Set()); continue; }
    const hunk = line.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/);
    if (hunk && file) for (let k = 0, s = Number(hunk[1]); k < Number(hunk[2] ?? 1); k++) out.get(file)!.add(s + k);
  }
  return out;
}

/** How many test files HEAD changes since `base`, and what the rules find on the lines it adds to them. */
export function branchFlakes(git: (...a: string[]) => string, base: string): { files: number; found: Flake[] } {
  const files: Changed[] = [];
  for (const [path, added] of addedLines(git("diff", "-U0", "--no-color", "--diff-filter=AMR", base, "HEAD"))) {
    if (TEST_FILE.test(path) && added.size) files.push({ path, added, text: git("show", `HEAD:${path}`) });
  }
  return { files: files.length, found: flakes(files) };
}

/** A finding as it is printed: where, which rule, what to do, and the line itself. */
export const flakeLine = (f: Flake) => `${f.path}:${f.line} ${f.rule}: ${f.why}\n    ${f.text}`;

if (import.meta.main) {
  help(import.meta.path);
  const git = (...a: string[]) => { const r = Bun.spawnSync(["git", ...a]); if (r.exitCode) throw new Error(`git ${a.join(" ")}: ${r.stderr}`); return r.stdout.toString(); };
  const { files, found } = branchFlakes(git, process.argv[2] ?? git("merge-base", "origin/main", "HEAD").trim());
  for (const f of found) console.log(flakeLine(f));
  console.log(found.length ? `\n${found.length} flaky wait(s) added (#7263)` : `flake lint: ${files} changed test file(s), no flaky waits added`);
  process.exit(found.length ? 1 : 0);
}
