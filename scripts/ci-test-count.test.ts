import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { countOf, failedSibling, firstFailure, hung, kitLimit, limits, limitOf, notice, reported, slow, testFiles, unfinished, stoppedLog, stoppedSaid } from "./ci-test-count.ts";

const parallelOut = "bun test v1.4.3 8x PARALLEL\n\ntest/a.test.ts:\n(pass) a1\n\n\x1b[1mtest/d.test.ts:\x1b[0m\n(pass) d1\n";

test("sums bun's closing summaries", () => {
  const t = countOf(" 3 pass\n 1 fail\n 2 skip\n 1 todo\n 4 pass\n")!;
  expect(t).toEqual({ pass: 7, fail: 1, skip: 3 });
  expect(notice(t)).toBe("::notice title=tests::7 pass, 1 fail, 3 skip");
  expect(countOf("no summary")).toBeUndefined();
});

test("reads the file headers bun printed, ANSI and all", () => {
  const r = reported(parallelOut + "src/not-a-test.ts:\nerror: x\n");
  expect([...r.seen]).toEqual(["test/a.test.ts", "test/d.test.ts"]);
  expect(r.last).toBe("test/d.test.ts");
});

test("one file at a time, the last header is the hung file", () => {
  expect(hung("bun test v1.4.3\n\ntest/b.test.ts:\n", ["test/a.test.ts", "test/b.test.ts"], 10, false))
    .toBe("::error title=hung::Still running after 10 min, killed. last to report: test/b.test.ts");
});

test("with --parallel, only the files that never reported are named: the last to report had finished", () => {
  const files = ["test/a.test.ts", "test/b.test.ts", "test/d.test.ts"];
  expect(hung(parallelOut, files, 10, true))
    .toBe("::error title=hung::Still running after 10 min, killed. never reported: test/b.test.ts");
  expect(hung("", files, 5, false)).toContain("never reported: test/a.test.ts, test/b.test.ts, test/d.test.ts");
  const many = Array.from({ length: 10 }, (_, i) => `t/${i}.test.ts`);
  expect(hung("", many, 5, true)).toEndWith("t/7.test.ts (+2 more)");
});

// #7037: "test fm-daw 2/5: Still running after 10 min" said nothing of the lane being planned too long.
test("a hung lane names itself and the minutes it was planned for", () => {
  expect(hung("test/b.test.ts:\n", ["test/b.test.ts"], 10, false, "test fm-daw 2/5", "7.3"))
    .toBe("::error title=hung::test fm-daw 2/5 (planned 7.3 min) Still running after 10 min, killed. last to report: test/b.test.ts");
});

// #7037: one lane killed for time on a slow runner stopped the other four and took the whole PR red.
test("a sibling that only ran out of time stops nobody", () => {
  const ran = (ms: number) => ({ name: "tests (ci-test-count.ts)", conclusion: "failure", started_at: "2026-12-03T01:00:00Z", completed_at: new Date(Date.parse("2026-12-03T01:00:00Z") + ms).toISOString() });
  const jobs = (step: ReturnType<typeof ran>) => [{ name: "test fm-daw 1/5", conclusion: undefined, steps: [] }, { name: "test fm-daw 2/5", conclusion: "failure", steps: [step] }];
  expect(failedSibling(jobs(ran(600_400)), "test fm-daw 1/5")).toBeUndefined();
  expect(failedSibling(jobs(ran(90_000)), "test fm-daw 1/5")).toBe("test fm-daw 2/5");
  expect(failedSibling(jobs({ ...ran(600_400), name: "Run bun scripts/boot.ts" }), "test fm-daw 1/5")).toBe("test fm-daw 2/5");
});

test("finds the files a bun test command would run", () => {
  const dir = mkdtempSync(join(tmpdir(), "ci-test-count-"));
  for (const f of ["test/a.test.ts", "test/sub/b_spec.tsx", "test/helper.ts", "tests/c.test.js", "node_modules/x/d.test.ts", ".cache/e.test.ts", "src/f.test.ts"]) {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), "");
  }
  expect(testFiles("bun test --parallel test", dir)).toEqual(["test/a.test.ts", "test/sub/b_spec.tsx"]);
  expect(testFiles("bun test", dir)).toEqual(["src/f.test.ts", "test/a.test.ts", "test/sub/b_spec.tsx", "tests/c.test.js"]);
  expect(testFiles("bun test c.test", dir)).toEqual(["tests/c.test.js"]);
  expect(testFiles("bun test ./src/f.test.ts", dir)).toEqual(["src/f.test.ts"]);
});

test("reads each test's limit from its file", () => {
  const src = [
    "setDefaultTimeout(240_000);",
    'test.skipIf(!hasChrome)("own limit", async () => { await f("a, b)"); }, 30_000);',
    'it("options first", { timeout: 9000 }, () => { spawnSync([], { timeout: 1 }); });',
    "test(`row ${n} loads`, () => {}, 2000);",
    'test("inner timeout only", () => { run({ timeout: 7 }); });',
    'test.skipIf(!chromePath())("behind a nested call", async () => { await f(/["(]/, 1); }, 120_000);',
    "const HEAVY = 60_000;",
    'test("a const of its own", () => {}, HEAVY + 2 * 5_000);',
    'test("an imported const", () => {}, chromeStartMs + 30_000);',
    'test.each(ids)("the %s\'s feet stay flat (%d fps)", async (id) => {}, 31_000);',
    'test.each<[string, number]>([["a", 1]])("typed %s", () => {}, 32_000);',
    'test.each(cases)("$name", () => {}, 33_000);',
    'test("100%s is no blank here", () => {}, 34_000);',
  ].join("\n");
  const l = limits(src, 5000);
  const rows: [string, number | undefined][] = [["own limit", 30_000], ["grp > options first", 9000], ["row 3 loads", 2000], ["inner timeout only", 240_000],
    ["behind a nested call", 120_000], ["a const of its own", 70_000], ["an imported const", undefined],
    ["beasts > the yeti's feet stay flat (60 fps)", 31_000], ["typed a", 32_000], ["any case at all", 33_000], ["100%s is no blank here", 34_000]];
  expect(rows.map(([t]): [string, number | undefined] => [t, limitOf(l, t)])).toEqual(rows);
  expect(limitOf(limits("test('x', () => {});", 30_000), "x")).toBe(30_000);
  // A file-wide sum: worked out when every part is in the file, else unknown rather than bun's 5 s (#8340).
  expect(limits("setDefaultTimeout(30_000 + 90_000);", 5000).file).toBe(120_000);
  expect(limits("setDefaultTimeout(chromeStartMs + 90_000);", 5000).file).toBeUndefined();
  expect(limitOf(limits("setDefaultTimeout(9000);\ntest('x', () => {}, 1000);", 5000), "unnamed")).toBe(9000);

  // Set in a kit the file imports, itself or through another file (#8346).
  const root = mkdtempSync(join(tmpdir(), "ci-kit-"));
  const write = (name: string, text: string) => { writeFileSync(join(root, name), text); return join(root, name); };
  const sets = 'import { setDefaultTimeout } from "bun:test";\n';
  write("kit.ts", `${sets}setDefaultTimeout(20_000);\n`);
  write("mid.ts", 'export * from "./kit.ts";\n');
  write("sum.ts", `${sets}setDefaultTimeout(startMs + 1);\n`);
  write("fn.ts", `${sets}export function parts() {\n  setDefaultTimeout(12_000);\n}\n`);
  write("says.ts", "// setDefaultTimeout(1) in a comment\n");
  const kits: [string, number | undefined][] = [["kit", 20_000], ["mid", 20_000], ["sum", undefined], ["fn", undefined], ["says", 5000]];
  expect(kits.map(([k]): [string, number | undefined] => [k, kitLimit(write(`${k}.test.ts`, `import {\n  a,\n} from "./${k}.ts";\n`), 5000)])).toEqual(kits);
  // 6 s in each of two files: under a third of the kit's 20 s, over bun's 5 s. A plain run loads the kit once, for the first.
  const out = "kit.test.ts:\n(pass) x [6000.00ms]\nmid.test.ts:\n(pass) y [6000.00ms]\n";
  const slowIn = (o: string, cmd: string) => slow(o, cmd, new Set(), root, root).map((v) => v.line.match(/file=([\w./]+),title=slow test/)?.[1]);
  expect(slowIn(out, "bun test --parallel test")).toEqual([]);
  expect(slowIn(out, "bun test test")).toEqual(["mid.test.ts"]);
  mkdirSync(join(root, "a"));
  write("a/z.test.ts", 'import "../kit.ts";\n');
  expect(slowIn(`ci-group: .\n${out}ci-group: a\nz.test.ts:\n(pass) z [6000.00ms]\n`, "bun scripts/ci-group.ts . 'bun test test' a 'bun test test'")).toEqual(["mid.test.ts"]);
});

test("a test near its limit warns, and fails only in a file the PR changed", () => {
  const root = mkdtempSync(join(tmpdir(), "ci-slow-"));
  mkdirSync(join(root, "apps/a/test"), { recursive: true });
  mkdirSync(join(root, "apps/b/test"), { recursive: true });
  writeFileSync(join(root, "apps/a/test/room.test.ts"), "setDefaultTimeout(240_000);\ntest('fast', () => {}, 1000);\n");
  writeFileSync(join(root, "apps/b/test/x.test.ts"), "");
  const out = (ms: number) => `apps/a/test/room.test.ts:\n(pass) room > walks in [${ms}.00ms]\n(pass) fast [600.00ms]\n`;
  const changed = new Set(["apps/a/test/room.test.ts"]);
  // ms, changed?, verdicts (fail or warn, per line)
  const rows: [number, boolean, ("fail" | "warn")[]][] = [
    [100_000, true, ["warn"]],          // 42% of 240 s: only the 600 of 1000 ms one
    [130_000, false, ["warn", "warn"]], // 54%
    [239_000, false, ["warn", "warn"]], // 99%, but the PR didn't touch it
    [239_000, true, ["fail", "warn"]],
  ];
  for (const [ms, touched, want] of rows) {
    const v = slow(`bun test v1.4.3\n\n${out(ms)}`, "bun test test", touched ? changed : new Set(), root, root);
    expect(v.map((x) => (x.fail ? "fail" : "warn"))).toEqual(want);
  }
  const [fail] = slow(out(239_000), "bun test", changed, root, root);
  expect(fail!.line).toBe("::error file=apps/a/test/room.test.ts,title=slow test::room > walks in took 239 s of its 240 s limit (100%). Make it faster or split it: raising the timeout isn't a fix, the next slower runner times it out.");
  // A lane runs in its app's folder; a group job marks each app's folder; --timeout is the default with no setDefaultTimeout.
  expect(slow("test/x.test.ts:\n(pass) y [4000.00ms]\n", "bun test --timeout 5000 test", new Set(), join(root, "apps/b"), root)[0]!.line)
    .toStartWith("::warning file=apps/b/test/x.test.ts,title=slow test::y took 4.0 s of its 5.0 s limit (80%).");
  expect(slow("ci-group: apps/b\ntest/x.test.ts:\n(fail) y [5001.00ms]\n", "bun scripts/ci-group.ts apps/b 'bun test test'", new Set(["apps/b/test/x.test.ts"]), root, root)[0]!.fail).toBe(true);
  // A limit that can't be read warns once for its file, and fails nothing.
  writeFileSync(join(root, "apps/b/test/sum.test.ts"), "setDefaultTimeout(chromeStartMs + 90_000);\n");
  const unread = slow("test/sum.test.ts:\n(pass) p [8000.00ms]\n(pass) q [9000.00ms]\n", "bun test", new Set(["apps/b/test/sum.test.ts"]), join(root, "apps/b"), root);
  expect(unread.map((v) => v.fail)).toEqual([false]);
  expect(unread[0]!.line).toStartWith("::warning file=apps/b/test/sum.test.ts,title=limit not read::apps/b/test/sum.test.ts: the time limit of \"p\" could not be read");
  // On GitHub Actions bun wraps each file in ::group::, and its closing list repeats a failure with no header.
  const actions = "::group::test/room.test.ts:\n(fail) room > walks in [239000.00ms]\n::endgroup::\n\n1 tests failed:\n(fail) room > walks in [239000.00ms]\n";
  expect(slow(actions, "bun test", changed, join(root, "apps/a"), root).map((v) => v.line.split("::")[1]))
    .toEqual(["error file=apps/a/test/room.test.ts,title=slow test"]);
});

test("a run past its budget is killed, process tree and all, and exits 124", async () => {
  const started = Date.now();
  const p = Bun.spawn(["bun", join(import.meta.dir, "ci-test-count.ts"), "--budget", "0.02", "sleep 30 & sleep 30"], { stdout: "pipe", stderr: "pipe", env: { ...process.env, GITHUB_STEP_SUMMARY: "", LANE: "" } });
  const out = await new Response(p.stdout).text();
  expect(await p.exited).toBe(124);
  expect(out).toContain("::error title=hung::Still running after 0.02 min, killed.");
  // The background sleep held the pipe open too: had it lived, reading stdout would have waited 30s.
  expect(Date.now() - started).toBeLessThan(10_000);
});

// What a bailed browser run does: bun is gone, and the dev server it started still holds stderr.
test("a command that exited is not waited on for what it left running, and keeps its exit code", async () => {
  const started = Date.now();
  const p = Bun.spawn(["bun", join(import.meta.dir, "ci-test-count.ts"), "sleep 30 >&2 & exit 3"], { stdout: "pipe", stderr: "pipe", env: { ...process.env, GITHUB_STEP_SUMMARY: "", LANE: "" } });
  const out = await new Response(p.stdout).text();
  expect(await p.exited).toBe(3);
  expect(out).toContain("::warning title=left running::The command exited 3");
  expect(Date.now() - started).toBeLessThan(15_000);
}, 20_000);

// #5920: a red lane names the file that failed first; a group job's files sit under their app's folder.
test("names the first file that failed, or the last one started when it threw before a test", () => {
  const rows: [string, string | undefined][] = [
    ["test/a.test.ts:\n(pass) a\n\ntest/b.test.ts:\n(fail) b > c [1.00ms]\nBailed out after 1 failure\n", "test/b.test.ts"],
    ["ci-group: apps/borg\ntest/a.test.ts:\n(pass) a\nci-group: apps/qcrm\n::group::test/z.test.ts:\n(fail) z\n::endgroup::\n", "apps/qcrm/test/z.test.ts"],
    ["test/a.test.ts:\n(pass) a\n\ntest/b.test.ts:\nerror: Cannot find module './gone'\n", "test/b.test.ts"],
    ["error: no tests\n", undefined],
  ];
  for (const [out, want] of rows) expect(firstFailure(out)).toBe(want);
});

test("a lane's siblings are the other lanes of its own app", () => {
  const job = (name: string, conclusion?: string, step?: string) => ({ name, conclusion, steps: step ? [{ conclusion: step }] : [] });
  const rows: [ReturnType<typeof job>[], string, string | undefined][] = [
    [[job("test fm-daw 1/6"), job("test fm-daw 3/6", "failure")], "test fm-daw 1/6", "test fm-daw 3/6"],
    [[job("test fm-daw 1/6"), job("test fm-daw 4/6", undefined, "failure")], "test fm-daw 1/6", "test fm-daw 4/6"],
    [[job("test fm-daw 1/6", "failure"), job("test two-fronts 2/4", "failure"), job("test fm-daw 2/6", "success")], "test fm-daw 1/6", undefined],
    [[job("test fm-daw 1/6"), job("test fm-daw-x 2/6", "failure")], "test fm-daw 1/6", undefined],
  ];
  for (const [jobs, lane, want] of rows) expect(failedSibling(jobs, lane)).toBe(want);
});

test("every stopped lane names the lane that went red first, not another stopped one (#7327)", () => {
  const at = (s: number) => new Date(Date.UTC(2026, 11, 6, 12, 0, s)).toISOString();
  const red = (n: number, s: number) => ({ name: `test fm-daw ${n}/10`, conclusion: "failure", completed_at: at(s + 5), steps: [{ conclusion: "failure", completed_at: at(s) }] });
  // 10 failed at 0 s; 5 and 2 were stopped by it later, and are listed ahead of it.
  const jobs = [red(5, 20), red(2, 35), { name: "test fm-daw 7/10", steps: [] }, red(10, 0)];
  for (const lane of ["test fm-daw 1/10", "test fm-daw 7/10", "test fm-daw 4/10"]) expect(failedSibling(jobs, lane)).toBe("test fm-daw 10/10");
});

test("a lane whose sibling failed stops its tests and says which lane went red first", async () => {
  const api = Bun.serve({ port: 0, fetch: () => Response.json({ jobs: [{ name: "test fm-daw 1/6", conclusion: null, steps: [] }, { name: "test fm-daw 2/6", conclusion: "failure", steps: [] }] }) });
  try {
    const started = Date.now();
    const env = { ...process.env, GITHUB_STEP_SUMMARY: "", LANE: "test fm-daw 1/6", LANE_POLL_MS: "50", GITHUB_API_URL: api.url.origin, GITHUB_REPOSITORY: "o/r", GITHUB_RUN_ID: "1", GH_TOKEN: "t" };
    const p = Bun.spawn(["bun", join(import.meta.dir, "ci-test-count.ts"), "sleep 30"], { stdout: "pipe", stderr: "pipe", env });
    const out = await new Response(p.stdout).text();
    expect(await p.exited).toBe(1);
    expect(out).toContain("::notice title=stopped::stopped, not failed: test fm-daw 2/6 failed first, so test fm-daw 1/6 stopped");
    expect(out).not.toContain("::error");
    // How the runner writes it into the job's log, which is all ci-report has.
    expect(stoppedLog(`2026-11-29T10:00:00Z ##[notice]${stoppedSaid("test fm-daw 2/6", "test fm-daw 1/6")}`)).toBe(true);
    expect(Date.now() - started).toBeLessThan(10_000);
  } finally { api.stop(true); }
});

// #5949: a handler left behind by an import exited 0 mid-run, and the packages job passed for it.
test("a run that exits 0 before bun's closing line fails", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ci-cut-"));
  writeFileSync(join(dir, "a.test.ts"), 'import { test } from "bun:test";\ntest("leaves early", () => process.exit(0));\n');
  const p = Bun.spawn(["bun", join(import.meta.dir, "ci-test-count.ts"), "bun test ./a.test.ts"], { cwd: dir, stdout: "pipe", stderr: "pipe", env: { ...process.env, GITHUB_STEP_SUMMARY: "", LANE: "" } });
  const out = await new Response(p.stdout).text();
  expect(await p.exited).toBe(1);
  expect(out).toContain("::error title=cut short::bun test exited 0");
  // A group job is held to one closing line per app: the next app's can't stand in for it.
  expect(unfinished("ci-group: apps/a\ntest/a.test.ts:\nci-group: apps/b\nRan 2 tests across 1 file. [3.00ms]\n")).toEqual(["apps/a"]);
});
