import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dial, learn, readVerdicts } from "./ci-tier.ts";
import { MISS_AFTER, STUCK_AFTER, appsRed, gapAfter, headRuns, runsDue, jobOf, missedRun, outcomes, repoDown, rowLine, settled, stoppedLanes, summarize, trimLog, type Pr, type Runs } from "./pr.ts";

const now = Date.parse("2026-11-01T10:00:00Z");
const run = (name: string, conclusion: string | undefined, status = "COMPLETED", workflowName = "apps") =>
  ({ name, status, conclusion, workflowName, detailsUrl: "https://github.com/QuinnsCode/RustyBuns/actions/runs/41292692684/job/124807173865", startedAt: "2026-11-01T09:20:19Z", completedAt: status === "COMPLETED" ? "2026-11-01T09:21:40Z" : undefined });
const pr = (over: Partial<Pr> = {}): Pr => ({
  number: 3155, title: "A title", url: "https://github.com/QuinnsCode/RustyBuns/pull/3155", state: "OPEN", isDraft: false, mergeable: "MERGEABLE", mergeStateStatus: "CLEAN",
  baseRefName: "main", headRefName: "office/x", headRefOid: "875bd8d0000", commits: [{ committedDate: "2026-11-01T09:19:00Z" }],
  statusCheckRollup: [run("typecheck", "SUCCESS", "COMPLETED", "typecheck"), run("test mythic-masters", "SUCCESS"), run("packages", "SKIPPED")], ...over,
});

test("a green PR is one pass line with each check's time, and settled", () => {
  const p = pr();
  expect(settled(p, now)).toBe(true);
  expect(summarize(p, now)).toEqual(["#3155 OPEN clean main <- office/x 875bd8d  A title", "  pass    typecheck 1m21s | test mythic-masters 1m21s", "  skip    packages"]);
});

test("the board gives a PR one line: where its merge stands, and red checks by name", () => {
  expect(rowLine(pr())).toBe("#3155 875bd8d00 clean | green | office/x | A title");
  const red = ["a", "b", "c", "d"].map((n) => run(`test ${n}`, "FAILURE"));
  expect(rowLine(pr({ isDraft: true, mergeable: "CONFLICTING", mergeStateStatus: "DIRTY", statusCheckRollup: [...red, run("typecheck", undefined, "IN_PROGRESS", "typecheck")] })))
    .toBe("#3155 875bd8d00 draft conflicts | RED test a, test b, test c +1, 1 running | office/x | A title");
  // GitHub works the merge out after a push: "not known yet" must not read as clean
  expect(rowLine(pr({ mergeable: "UNKNOWN", mergeStateStatus: "UNKNOWN", statusCheckRollup: [] }))).toBe("#3155 875bd8d00 merge not known yet | no checks | office/x | A title");
  expect(rowLine(pr({ state: "MERGED", mergeable: "UNKNOWN" }))).toContain(" merged | ");
});

test("a running check keeps it unsettled; a failed one gets its own line with the link", () => {
  const p = pr({ statusCheckRollup: [run("typecheck", undefined, "IN_PROGRESS", "typecheck"), run("test codesplitter", "FAILURE")] });
  expect(settled(p, now)).toBe(false);
  expect(outcomes(p).map((o) => o.outcome)).toEqual(["pending", "fail"]);
  const lines = summarize(p, now);
  expect(lines[1]).toBe("  running typecheck");
  expect(lines[2]).toBe("  FAIL    test codesplitter 1m21s  https://github.com/QuinnsCode/RustyBuns/actions/runs/41292692684/job/124807173865");
  expect(jobOf(lines[2]!)).toEqual({ run: "41292692684", job: "124807173865" });
});

test("a head minutes old with no typecheck or apps run is the GitHub miss, and a merged PR is settled whatever its checks", () => {
  const fresh = pr({ statusCheckRollup: [], commits: [{ committedDate: new Date(now - 30_000).toISOString() }] });
  expect(settled(fresh, now)).toBe(false);
  expect(summarize(fresh, now)[1]).toBe("  no checks yet");
  const stale = pr({ statusCheckRollup: [], commits: [{ committedDate: new Date(now - (MISS_AFTER + 60) * 1000).toISOString() }] });
  expect(missedRun(stale, now)).toBe(true);
  expect(settled(stale, now)).toBe(true);
  expect(summarize(stale, now)[1]).toContain("#2828");
  expect(settled(pr({ state: "MERGED", statusCheckRollup: [run("typecheck", undefined, "IN_PROGRESS")] }), now)).toBe(true);
});

test("when main's head has gone minutes with no run too, Actions is down repo-wide and a rebase won't help (#6651)", () => {
  const ago = (s: number) => new Date(now - s * 1000).toISOString();
  const main = { sha: "6c4457c22", date: ago(MISS_AFTER + 600) };
  expect(repoDown(main, [], now)).toBe(true);
  expect(repoDown(main, [{ workflowName: "typecheck", status: "completed", conclusion: "success" }], now)).toBe(false);
  expect(repoDown({ ...main, date: ago(30) }, [], now)).toBe(false);
  const stale = pr({ statusCheckRollup: [], commits: [{ committedDate: ago(MISS_AFTER + 60) }] });
  const said = summarize(stale, now, [], new Set(), true)[1];
  expect(said).toContain("#6651");
  expect(said).not.toContain("force-with-lease");
});

test("a head that is the after workflow's merge of main says a push of your own starts CI, not a rebase (#5733)", () => {
  const at = new Date(now - (MISS_AFTER + 600) * 1000).toISOString();
  const bot = pr({ statusCheckRollup: [], commits: [{ committedDate: at, authors: [{ name: "rustybuns-after" }] }] });
  expect(settled(bot, now)).toBe(true);
  expect(summarize(bot, now)[1]).toContain("git commit --allow-empty");
  const own = pr({ statusCheckRollup: [], commits: [{ committedDate: at, authors: [{ name: "Ryan Quinn" }] }] });
  expect(summarize(own, now)[1]).toContain("force-with-lease");
});

test.each<[string, Runs, ReturnType<typeof headRuns>]>([
  ["queued", [{ workflowName: "apps", status: "queued" }, { workflowName: "typecheck", status: "queued" }], "queued"],
  ["in progress", [{ workflowName: "apps", status: "in_progress" }, { workflowName: "typecheck", status: "queued" }], "running"],
  ["none (another workflow only)", [{ workflowName: "cache-sweep", status: "completed", conclusion: "success" }], "none"],
  ["completed", [{ workflowName: "typecheck", status: "completed", conclusion: "success" }], "done"],
])("the head's Actions runs read %s", (_, runs, want) => expect(headRuns(runs)).toBe(want));

test("a stale head whose runs are only queued is a wait for a runner, not a miss (#4240)", () => {
  const stale = pr({ statusCheckRollup: [], commits: [{ committedDate: new Date(now - (MISS_AFTER + 60) * 1000).toISOString() }] });
  const queued: Runs = [{ workflowName: "apps", status: "queued" }, { workflowName: "typecheck", status: "queued" }];
  expect(missedRun(stale, now, queued)).toBe(false);
  expect(settled(stale, now, queued)).toBe(false);
  const lines = summarize(stale, now, queued).join("\n");
  expect(lines).toContain("waiting for a runner");
  expect(lines).not.toContain("force-with-lease");
  expect(summarize({ ...stale, mergeStateStatus: "DIRTY" }, now)[1]).toContain("conflicts with main");
});

test("a non-Actions status context reads by its state", () => {
  const p = pr({ statusCheckRollup: [{ context: "deploy/preview", state: "PENDING" }, { context: "deploy/prod", state: "SUCCESS" }] });
  expect(outcomes(p).map((o) => `${o.name}:${o.outcome}`)).toEqual(["deploy/preview:pending", "deploy/prod:pass"]);
});

test("the failed log keeps the tail without the job, step and timestamp prefix, colour or group markers", () => {
  const log = ["test x\tRun tests\t2026-11-01T09:20:32.1234567Z ##[group]Run bun test", "test x\tRun tests\t2026-11-01T09:20:32.1234567Z \x1b[31mexpect(received).toBe(expected)\x1b[0m", "test x\tRun tests\t2026-11-01T09:20:33.0000000Z ", "test x\tRun tests\t2026-11-01T09:20:33.0000000Z ##[endgroup]", "test x\tRun tests\t2026-11-01T09:20:34.0000000Z 1 fail", "test x\tRun tests\t2026-11-01T09:20:34.0000000Z Post job cleanup."].join("\n");
  expect(trimLog(log)).toEqual(["expect(received).toBe(expected)", "1 fail"]);
  expect(trimLog(Array.from({ length: 50 }, (_, i) => `line ${i}`).join("\n"), 3)).toEqual(["… 47 earlier lines", "line 47", "line 48", "line 49"]);
});

test("a check still running minutes after its run finished is stuck, and names the fix (#5391)", () => {
  const p = pr({ number: 5338, statusCheckRollup: [run("typecheck", "SUCCESS", "COMPLETED", "typecheck"), run("apps", undefined, "IN_PROGRESS")] });
  const finished = (secondsAgo: number): Runs => [{ databaseId: 41292692684, workflowName: "apps", status: "completed", conclusion: "success", updatedAt: new Date(now - secondsAgo * 1000).toISOString() }];
  // Just finished: the check may still catch up, so keep waiting.
  expect(settled(p, now, finished(10))).toBe(false);
  expect(summarize(p, now, finished(10))).toContain("  running apps");
  // Minutes later it is stuck: stop waiting and say how to clear it.
  expect(settled(p, now, finished(STUCK_AFTER + 60))).toBe(true);
  const lines = summarize(p, now, finished(STUCK_AFTER + 60));
  expect(lines.some((l) => l.startsWith("  running"))).toBe(false);
  expect(lines.at(-1)).toContain("STUCK   apps");
  expect(lines.at(-1)).toContain("gh pr update-branch 5338 --rebase");
});

test("a worker's red apps run costs it the targeted run once, however often `bun run pr` looks (#5605)", async () => {
  const red = pr({ statusCheckRollup: [run("typecheck", "SUCCESS", "COMPLETED", "typecheck"), run("test wildclash 2/3", "FAILURE")] });
  expect(appsRed(red)).toEqual({ who: "x", run: "41292692684", at: Date.parse("2026-11-01T09:21:40Z") });
  expect(appsRed(pr())).toBeUndefined();
  expect(appsRed({ ...red, headRefName: "someone/fix" })).toBeUndefined();
  expect(appsRed(pr({ statusCheckRollup: [run("test wildclash", "CANCELLED")] }))).toBeUndefined();
  expect(appsRed(pr({ statusCheckRollup: [run("typecheck", "FAILURE", "COMPLETED", "typecheck")] }))).toBeUndefined();

  process.env.BUILDER_TRUST = `${mkdtempSync(`${tmpdir()}/trust-`)}/trust.jsonl`;
  try {
    const day = 86_400_000, t = Date.parse("2026-11-01T09:21:40Z");
    for (let i = 5; i >= 1; i--) await learn({ who: "x", tier: 1, passed: true, at: t - i * day });
    expect(dial(await readVerdicts(), "x", 1, t + 1).targeted).toBe(true);
    const v = { ...appsRed(red)!, tier: 1, passed: false };
    expect([await learn(v), await learn(v)]).toEqual([true, false]);
    expect((await readVerdicts()).filter((h) => !h.passed)).toHaveLength(1);
    expect(dial(await readVerdicts(), "x", 1, t + 1).targeted).toBe(false);
  } finally {
    delete process.env.BUILDER_TRUST;
  }
});

test("a lane another lane stopped is counted, not listed as a failure", async () => {
  const lane = (name: string, job: number) => ({ ...run(name, "FAILURE"), detailsUrl: `https://github.com/o/r/actions/runs/1/job/${job}` });
  const red = pr({ statusCheckRollup: [lane("test fm-daw 1/3", 1), lane("test fm-daw 2/3", 2), lane("test fm-daw 3/3", 3), lane("apps", 4)] });
  // Job 2 is the real failure; job 3's annotations can't be read, so it stays listed.
  const stopped = await stoppedLanes(red, async (job) => (job === "1" ? [{ title: "stopped" }] : job === "2" ? [{ title: "first failure" }] : []));
  const said = summarize(red, now, [], stopped).join("\n");
  expect(said).toContain("stopped 1 lane, not failures");
  expect(said.match(/FAIL {4}.*?(?=  http)/g)?.map((l) => l.replace(/^FAIL +/, "").replace(/ \d+(m\d+)?s$/, ""))).toEqual(["test fm-daw 2/3", "test fm-daw 3/3", "apps"]);
});

test("a 20-minute wait on running CI asks Actions (REST) at most every STUCK_AFTER, and looks less often as it goes (#6999)", () => {
  const busy = pr({ statusCheckRollup: [run("typecheck", "SUCCESS", "COMPLETED", "typecheck"), run("apps", undefined, "IN_PROGRESS")] });
  let t = now, looks = 0, asks = 0, lastAt: number | undefined;
  for (let i = 0; t < now + 20 * 60_000; i++) {
    looks++;
    if (runsDue(busy, lastAt, t)) { asks++; lastAt = t; }
    t += gapAfter(i);
  }
  // before: a look every 20 s, each with a run list: 60 and 60
  expect(looks).toBeLessThanOrEqual(25);
  expect(asks).toBeLessThanOrEqual(1 + (20 * 60) / STUCK_AFTER);
  // with no CI check attached yet, every look asks: a missed run is told as soon as it shows
  const bare = pr({ statusCheckRollup: [] });
  expect([runsDue(bare, now, now + 1), runsDue(busy, now, now + 1)]).toEqual([true, false]);
});

// #7067: a stub `gh` on PATH that fails the way gh does with no network, and one that gets GitHub's own "no".
const ghSays = (err: string) => {
  const bin = mkdtempSync(`${tmpdir()}/gh-stub-`);
  writeFileSync(`${bin}/gh`, `#!/bin/sh\necho '${err}' >&2\nexit 1\n`);
  chmodSync(`${bin}/gh`, 0o755);
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
};
const prRun = (env: Record<string, string | undefined>) => Bun.spawnSync(["bun", `${import.meta.dir}/pr.ts`, "99999", "--no-wait"], { env, stdout: "pipe", stderr: "pipe" });

test("GitHub not answering is one plain line and exit 75; GitHub's own 404 still exits 2 with its words", () => {
  const off = prRun(ghSays("error connecting to api.github.com"));
  expect(off.exitCode).toBe(75);
  expect(off.stdout.toString()).toContain("GitHub did not answer, so #99999's checks can't be read now");
  expect(off.stderr.toString()).not.toContain("error:");
  const no = prRun(ghSays("GraphQL: Could not resolve to a PullRequest with the number of 99999. (repository.pullRequest)"));
  expect(no.exitCode).toBe(2);
  expect(no.stderr.toString()).toContain("Could not resolve to a PullRequest");
  expect(no.stdout.toString()).not.toContain("GitHub did not answer");
});
