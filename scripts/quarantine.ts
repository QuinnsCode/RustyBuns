// Quarantine (#7388): a test with an OPEN `ci-blocker` issue (opened by `ci-report.ts --file` or Ester's
// apps/agent-office/live/spread.ts) doesn't fail other people's PRs. Over 14 days, 37% of named PR test failures were a
// test also red on 3+ other PRs (#7261), so the red landed on people who hadn't broken it.
//
// scripts/ci-test-count.ts asks `held` about a red lane when QUARANTINE=true (apps.yml's test jobs, pull requests only;
// desktop-hourly.yml never sets it, so main's hourly still sees the test red and its blocker stays open until the fix).
// A lane is let through only when every failing test is quarantined and the PR edited none of their files
// (CHANGED_TESTS). A lane stops at its first failure (--bail), so a quarantined failure could hide a real one later in
// the lane: the lane runs once more without --bail (`unbailed`), and that full run must also be quarantined-only.
// The test still runs every time: nothing is skipped.
import { join, normalize, relative } from "node:path";
import { arr, check, int, obj, str } from "../packages/util/src/guard.ts";
import { BLOCKER_LABEL, blockerOf, type Blocker } from "./ci-blockers.ts";
import { MARK } from "./ci-group.ts";

const TEST_FILE = /[._](test|spec)\.[cm]?[jt]sx?$/;
const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

/** One failing test: `key` as a blocker issue names it (`file › name`, the file as bun printed it), `path` repo-relative. */
export type Failing = { key: string; path: string };

/** The failing tests in a run's output, each once. `cwd` is where the command ran, `root` the repo root. */
export function failing(out: string, cwd: string, root: string): Failing[] {
  const seen = new Map<string, Failing>();
  let dir = "", file = "";
  for (const line of strip(out).split("\n")) {
    const at = line.indexOf(MARK);
    if (at >= 0) { dir = line.slice(at + MARK.length).trim(); file = ""; continue; }
    const h = line.match(/^(?:::group::)?(\S.*):\s*$/)?.[1];
    if (h && TEST_FILE.test(h)) { file = normalize(h); continue; }
    const f = line.match(/^\(fail\) (.+?)(?: \[[\d.]+m?s\])?$/);
    if (!f) continue;
    const key = `${file || "?"} › ${f[1]}`;
    if (!seen.has(key)) seen.set(key, { key, path: relative(root, join(cwd, dir, file)) });
  }
  return [...seen.values()];
}

/** The lane's app check without its shard ("test fm-daw 2/6" -> "test fm-daw"). */
const checkOf = (lane: string) => lane.replace(/ \d+\/\d+$/, "");

/** The open blocker that quarantines `f` on `lane`, if any: same `file › name`, and the blocker names this check or none. */
export function blockerFor(f: Failing, blockers: Blocker[], lane: string): Blocker | undefined {
  return blockers.find((b) => b.test === f.key && (!b.checks?.length || !lane || b.checks.includes(checkOf(lane))));
}

/** Whether a red run may pass: its failures, each with the blocker holding it; null when any isn't held or was edited. */
export function held(fails: Failing[], blockers: Blocker[], changed: Set<string>, lane: string): { f: Failing; issue: number }[] | null {
  if (!fails.length) return null;
  const out: { f: Failing; issue: number }[] = [];
  for (const f of fails) {
    const b = blockerFor(f, blockers, lane);
    if (!b?.issue || changed.has(f.path)) return null;
    out.push({ f, issue: b.issue });
  }
  return out;
}

/** `cmd` without --bail, so the rerun reaches every test the first run skipped. */
export const unbailed = (cmd: string) => cmd.split(/(\s+)/).filter((w) => w !== "--bail").join("").replace(/\s{2,}/g, " ");

const Issues = arr(obj({ number: int(1, 1e9), body: str(200_000, { min: 0 }) }), 500);

/** The open blockers in `gh issue list --json number,body` output; none (so nothing is quarantined) for a wrong shape. */
export function blockersIn(json: unknown): Blocker[] {
  return (check(Issues, json) ?? []).map(blockerOf).filter((b): b is Blocker => !!b);
}

/** The open blocker issues, read with the job's GH_TOKEN. Any error: none, and the lane fails as it would have. */
export async function openBlockers(repo = process.env.GITHUB_REPOSITORY ?? "QuinnsCode/RustyBuns"): Promise<Blocker[]> {
  const r = await Bun.$`gh issue list --repo ${repo} --label ${BLOCKER_LABEL} --state open --limit 500 --json number,body`.nothrow().quiet();
  if (r.exitCode) return [];
  let v: unknown = null;
  try { v = JSON.parse(r.stdout.toString()); } catch { v = null; }
  return blockersIn(v);
}

/** The `::warning` a let-through failure prints, and its job-summary line. */
export const heldLine = (h: { f: Failing; issue: number }) =>
  `::warning file=${h.f.path},title=quarantined::${h.f.key.replace(/[\r\n]/g, " ")} is red on other PRs too (#${h.issue}), so it doesn't fail this one. main's hourly still runs it.`;
