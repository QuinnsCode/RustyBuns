import { expect, test } from "bun:test";
import { APPS, appsFor, crateUsers, docRead, dropSample, filters, generatedOnly, importWalk, laneCommands, packageTests, packageUsers, rowsIn, sharedCode, slowRun, sparseDirs, testsReaching, weigh, wideLanes } from "./ci-apps.ts";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { appDir } from "./app-dirs.ts";
import { testFiles } from "./ci-test-count.ts";

// A docs-only PR under packages/ used to run every app's suite (PR #5404: 4635 tests for a skill file).
test("only code under packages/, the lockfile and the apps workflow fan out to every app", () => {
  const cases: [string, boolean][] = [
    ["packages/util/src/guard.ts", true],
    ["packages/cli/package.json", true],
    ["bun.lock", true],
    [".github/workflows/apps.yml", true],
    ["packages/cli/skills/rustybuns/SKILL.md", false],
    ["packages/util/README.md", false],
    ["apps/two-fronts/src/main.ts", false],
    ["README.md", false],
  ];
  for (const [file, shared] of cases) expect([file, sharedCode(file)]).toEqual([file, shared]);
});

// #5952: an app README edit ran the whole app suite; a doc its tests read (Mythic Masters' docs/RULES.md) still must.
// #5899: playground's shelf.json is built from each package's package.json, so editing one runs playground's tests.
test("an app's .md counts as touching the app only when its code names that doc in a path", () => {
  const root = mkdtempSync(join(tmpdir(), "ci-docs-"));
  const put = (f: string, s: string) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), s); };
  put("apps/game/package.json", "{}");
  put("apps/game/test/rules.test.ts", "expect(await Bun.file(join(import.meta.dir, \"../docs/RULES.md\")).text()).toBe(md);\n");
  put("apps/game/src/a.ts", "// see NOTES.md for why\nexport const a = 1;\n");
  const cases: [string, boolean][] = [
    ["apps/game/docs/RULES.md", true],
    ["apps/game/README.md", false],
    ["apps/game/NOTES.md", false],
    ["apps/game/src/a.ts", true],
  ];
  for (const [file, runs] of cases) expect([file, docRead(file, root)]).toEqual([file, runs]);
});

test("a package's or an app's package.json runs playground's tests besides its own folder's", () => {
  const cases: [string, string[]][] = [
    ["packages/models/package.json", ["playground"]],
    ["packages/models/src/human.ts", []],
    ["apps/two-fronts/src/main.ts", ["two-fronts"]],
    ["apps/fm-daw/package.json", ["fm-daw", "playground"]],
    ["package.json", []],
  ];
  for (const [file, apps] of cases) expect([file, appsFor(file)]).toEqual([file, apps]);
});

// #6419: a change to packages/models/src/human.ts broke Park Hide & Seek's triangle cap, and only the hourly run saw it.
test("a packages/ change runs the apps whose imports reach the changed file, however far", () => {
  const root = mkdtempSync(join(tmpdir(), "ci-users-"));
  const put = (f: string, s: string) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), s); };
  put("packages/models/package.json", JSON.stringify({ exports: { ".": "./src/index.ts", "./human": "./src/human.ts", "./lab/*": "./src/lab/*.ts" } }));
  put("packages/models/src/index.ts", "export * from \"./flora.ts\";\n");
  for (const f of ["flora", "human", "lab/wild"]) put(`packages/models/src/${f}.ts`, "export const a = 1;\n");
  const apps = {
    hunt: "import { a } from \"@rustybuns/models/human\";",      // the module itself
    garden: "import { a } from \"@rustybuns/models\";",         // through the barrel
    mirror: "import \"../../hunt/src/a.ts\";",                  // through another app's code
    wild: "await import(\"@rustybuns/models/lab/wild\");",
    bypath: "import { a } from \"../../../packages/models/src/flora\";",
    alone: "export const a = 1;",
  };
  for (const [app, code] of Object.entries(apps)) {
    put(`apps/${app}/package.json`, "{}");
    put(`apps/${app}/src/a.ts`, code);
  }
  const cases: [string, string[]][] = [
    ["packages/models/src/human.ts", ["hunt", "mirror"]],
    ["packages/models/src/flora.ts", ["bypath", "garden"]],
    ["packages/models/src/lab/wild.ts", ["wild"]],
    ["packages/models/README.md", []],
    ["apps/hunt/src/a.ts", []], // an app's own change is appsFor's
  ];
  for (const [file, users] of cases) expect([file, packageUsers([file], root).sort()]).toEqual([file, users]);
});

// #7481: a PR that changed scripts/ci-test-count.ts ran only codeSplitter's lanes, and agent-office's checks test,
// which imports it, went red on main. A root script counts as shared code for the apps that import it.
test("a change to a root script runs the apps whose tests import it", () => {
  expect(packageUsers(["scripts/ci-test-count.ts"])).toContain("agent-office");
  expect(packageUsers(["scripts/ci-test-count.ts"])).not.toContain("fm-daw"); // only its dev tools reach it
  expect(packageUsers(["scripts/README.md"])).toEqual([]);
});

// #8058 changed two packages and the root dependencies, and the packages job ran every package's tests (1,171).
test("a package change runs the packages it reaches, not every package", () => {
  expect(packageTests(["packages/models/src/glb.ts", "packages/util/src/credits.ts", "bun.lock", "package.json"])).toEqual(["./packages/models", "./packages/util"]);
  expect(packageTests(["packages/util/src/guard.ts"])).toContain("./packages/shell-bun"); // imports the guard
  expect(packageTests(["bun.lock"])).toEqual([]); // the hourly ring's sweep
});

// #8066: a one-module package change ran fm-daw's 886 tests and skate's 712. An app a package change reaches runs the
// test files that reach it, and a page test runs when a page it loads reaches it, though the test imports none of it.
test("a package change runs an app's test files whose imports, spawns or pages reach it", () => {
  const root = mkdtempSync(join(tmpdir(), "ci-reach-"));
  const put = (f: string, s: string) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), s); };
  put("packages/models/package.json", JSON.stringify({ exports: { "./human": "./src/human.ts" } }));
  put("packages/models/src/human.ts", "export const a = 1;\n");
  const app = "apps/band";
  put(`${app}/src/human-use.ts`, `import { a } from "@rustybuns/models/human";`);
  put(`${app}/src/quiet.ts`, "export const q = 1;");
  put(`${app}/src/server.ts`, `import "./human-use.ts";`);
  put(`${app}/jam.html`, `<script type="module" src="/src/human-use.ts"></script>`);
  put(`${app}/quiet.html`, `<script type="module" src="/src/quiet.ts"></script>`);
  put(`${app}/test/kit.ts`, "export const startVite = async (dir: string) => ({ url: dir });");
  const tests: Record<string, string> = {
    "unit.test.ts": `import "../src/human-use.ts";`,                                   // imports it
    "spawn.test.ts": `Bun.spawn(["bun", "src/server.ts"]);`,                            // runs a file that imports it
    "jam.test.ts": `import { startVite } from "./kit.ts"; const v = await startVite("."); load(\`\${v.url}jam.html\`);`, // its page does
    "quiet-page.test.ts": `import { startVite } from "./kit.ts"; const v = await startVite("."); load(\`\${v.url}quiet.html\`);`,
    "any-page.test.ts": `import { startVite } from "./kit.ts"; const v = await startVite("."); load(v.url);`, // names no page: every one
    "plain.test.ts": `import { q } from "../src/quiet.ts";`,
  };
  for (const [f, code] of Object.entries(tests)) put(`${app}/test/${f}`, code);
  const names = Object.keys(tests).map((f) => `test/${f}`);
  expect(testsReaching(importWalk(["packages/models/src/human.ts"], root), app, names).sort())
    .toEqual(["test/any-page.test.ts", "test/jam.test.ts", "test/spawn.test.ts", "test/unit.test.ts"]);
  expect(testsReaching(importWalk(["packages/models/README.md"], root), app, names)).toEqual([]);
});

// The issue's own check, on this repo.
test("a change to the shared human model runs Park Hide & Seek", () => {
  expect(packageUsers(["packages/models/src/human.ts"])).toContain("park-hide-seek");
});

// The game kit's core crate: a change to it runs the games built on it, and a README edit runs nothing.
test("a change to native/crates/rb_core runs Mythic Masters and Hippo Tycoon", () => {
  expect(crateUsers(["native/crates/rb_core/src/rng.rs"])).toEqual(["hippo-tycoon", "mythic-masters"]);
  expect(crateUsers(["native/crates/rb_core/README.md"])).toEqual([]);
  expect(crateUsers(["apps/hippo-tycoon/src/main.ts"])).toEqual([]);
});

// #5229: every app's tests in up to three lanes by time, the heavy files apart, and never an empty job.
test("a table of file times becomes balanced lanes, with no empty one", () => {
  const ms = (o: Record<string, number>) => Object.entries(o).map(([name, ms]) => ({ name, ms }));
  const files = (cmd: string) => cmd.split(" ").filter((w) => w.startsWith("./"));
  const cases: [Record<string, number>, string[][]][] = [
    [{ "test/a.test.ts": 229, "test/b.test.ts": 140, "test/c.test.ts": 98, "test/d.test.ts": 60, "test/e.test.ts": 30 },
      [["./test/a.test.ts"], ["./test/b.test.ts", "./test/e.test.ts"], ["./test/c.test.ts", "./test/d.test.ts"]]],
    [{ "test/a.test.ts": 5, "test/b.test.ts": 5 }, [["./test/a.test.ts"], ["./test/b.test.ts"]]],
    [{ "test/a.test.ts": 5 }, [["./test/a.test.ts"]]],
  ];
  for (const [times, want] of cases) expect(laneCommands("bun test test", ms(times), 3).map((l) => files(l.test))).toEqual(want);
  // Flags and their values stay; the folder they ran over goes, since each lane names its files. Every lane bails.
  expect(laneCommands("bun test --parallel --timeout 30000 test", ms({ "test/a.test.ts": 1 }), 3))
    .toEqual([{ test: "bun test --bail --parallel --timeout 30000 ./test/a.test.ts", ms: 1 }]);
});

// #8317: four new browser journeys with no recorded time weighed ~0.3 s each, shared one lane, and it was killed at 10 min.
test("a test file with no recorded time weighs the app's average file, so new ones spread over the lanes", () => {
  const sized = (...names: string[]) => names.map((name) => ({ name, size: 6000 }));
  const files = weigh(sized("a.test.ts", "b.test.ts", "new1.test.ts", "new2.test.ts"), { "a.test.ts": 40_000, "b.test.ts": 20_000, "gone.test.ts": 900_000 });
  expect(files.map((f) => f.ms)).toEqual([40_000, 20_000, 30_000, 30_000]);
  expect(weigh(sized("a.test.ts"), {})).toEqual([{ name: "a.test.ts", ms: 300 }]); // nothing recorded: its size
});

// #5920: a lane runs the PR's own test files first and stops at its first failure, so its breakage shows in a minute.
test("in each lane the PR's changed test files run first", () => {
  const files = ["test/a.test.ts", "test/b.test.ts", "test/c.test.ts", "test/d.test.ts"].map((name) => ({ name, ms: 10 }));
  expect(laneCommands("bun test test", files, 1, (f) => f === "test/c.test.ts").map((l) => l.test))
    .toEqual(["bun test --bail ./test/c.test.ts ./test/a.test.ts ./test/b.test.ts ./test/d.test.ts"]);
  expect(laneCommands("bun test --bail test", files, 1).map((l) => l.test)).toEqual(["bun test --bail ./test/a.test.ts ./test/b.test.ts ./test/c.test.ts ./test/d.test.ts"]);
});

// #6770: a wide PR planned ~70 jobs against a 20-job ceiling; there a lane carries half the 10 min hung budget of tests (#7023).
test("past the job ceiling an app gets a lane per 5 min of tests, and within it the lanes it asks for", () => {
  const min = 60_000;
  expect([wideLanes(10, 37 * min, 71), wideLanes(3, 9 * min, 71), wideLanes(3, 2 * min, 71), wideLanes(3, 90 * min, 71)]).toEqual([8, 2, 1, 3]);
  expect(wideLanes(10, 37 * min, 20)).toBe(10);
});

// #4136: a drop-pipeline PR dry-ran every app (~70 jobs a push, more runner time than the test suites); now one per build path.
test("a pipeline PR's dry drop builds one app per build path, never a tests-only app", () => {
  const apps = {
    "tests-only": { test: "bun test", drop: false as const },
    plain: {}, "plain-2": {},
    custom: { build: "bun run x" },
    native: { perOs: true }, "native-2": { perOs: true },
  };
  expect(dropSample(apps)).toEqual(["plain", "custom", "native"]);
  expect(dropSample({ plain: {} })).toEqual(["plain"]);
  expect(dropSample(apps, new Set(["native-2", "tests-only"]))).toEqual(["plain", "custom", "native-2"]); // the row the PR edited, not another
});

// #8418: fm-daw's browser journeys took the desktop builds on GitHub's Macs past their 45 minutes. The builds act as if
// they had no Chrome, so each test that needs one skips itself; the web lanes still run every file, Chrome and all.
test("fm-daw's desktop builds run its tests with no Chrome, and its web lanes run every test file with one", async () => {
  const ci = async (...args: string[]) => (await Bun.$`bun ${import.meta.dir}/ci-apps.ts ${args}`.text()).trim().split("\n");
  const builds: { target: string; test: string }[] = JSON.parse((await ci("drop", "fm-daw"))[0]!.slice("build=".length)).include;
  expect(builds.map((b) => b.target).sort()).toEqual(["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64", "windows-arm64", "windows-x64"]);
  for (const b of builds) expect(b.test).toStartWith("CHROME=none bun test test");
  const lanes = await ci("lanes", "fm-daw");
  expect(lanes.filter((l) => l.includes("CHROME="))).toEqual([]);
  expect(lanes.flatMap((l) => l.match(/\.\/test\/\S+/g) ?? []).sort()).toEqual(testFiles("bun test test", join(import.meta.dir, "../apps/fm-daw")).map((f) => `./${f}`).sort());
});

// #5509: a lane checks out its own app, plus any app whose code it runs, and none of the other ~900 MB.
// The first run of it went red where an app reached another by a relative path nobody listed (PR #5537).
test("a test lane's sparse checkout is its app, its `with` apps and the apps its code reaches", () => {
  expect(sparseDirs("two-fronts")).toBe("/apps/two-fronts/");
  expect(sparseDirs("agent-office")).toBe("/apps/agent-office/\n/apps/excalibrawl/");
  expect(sparseDirs("geoboxq-shopify")).toBe("/apps/geoboxq-shopify/\n/apps/geoboxq/"); // imports its worker
  expect(sparseDirs("codesplitter")).toContain("/apps/hello-world/"); // the welcome tour digs the folder up
});

// #5564: each job pays ~28 s before its first test, so the sub-minute suites run six to a job, and none splits into lanes.
test("a full run puts every sub-minute suite with nothing to build or boot in a job of at most six, and lanes only the long ones", async () => {
  const root = (await Bun.$`git rev-list --max-parents=0 HEAD`.text()).trim();
  const plan = (await Bun.$`bun ${import.meta.dir}/ci-apps.ts test ${root}`.text()).split("\n");
  const line = plan.find((l) => l.startsWith("apps="))!;
  // The root scripts' suite runs in lanes too (#6640): each fails fast, and every scripts test file is in exactly one.
  const scripts: { test: string; shard: string }[] = JSON.parse(plan.find((l) => l.startsWith("scriptLanes="))!.slice(12)).include;
  expect(scripts.map((l) => l.shard)).toEqual(["1/2", "2/2"]);
  const named = scripts.flatMap((l) => { expect(l.test).toStartWith("bun test --bail ./scripts/"); return l.test.split(" ").slice(3); });
  expect(named.sort()).toEqual(testFiles("bun test ./scripts", join(import.meta.dir, "..")).map((f) => `./${f}`).sort());
  const rows: { app: string; dir: string; test: string; shard: string; filters: string; sparse: string }[] = JSON.parse(line.slice(5)).include;
  const groups = rows.filter((r) => r.app.includes("+"));
  expect(groups.length).toBeGreaterThan(1);
  for (const g of groups) {
    const apps = g.app.split("+");
    expect(apps.length).toBeLessThanOrEqual(6);
    expect(g.dir).toBe(".");
    for (const a of apps) {
      expect(APPS[a]!.prep ?? APPS[a]!.boot ?? false).toBe(false);
      expect(g.test).toContain(`${appDir(a)} 'bun test --bail`);
      expect(g.filters).toContain(`--filter ./${appDir(a)}`);
      expect(g.sparse).toContain(`/${appDir(a)}/`);
    }
  }
  // Every app with tests is in exactly one job or one set of lanes.
  const grouped = groups.flatMap((g) => g.app.split("+")), alone = new Set(rows.flatMap((r) => (r.app.includes("+") ? [] : [r.app])));
  expect(new Set(grouped).size).toBe(grouped.length);
  for (const a of Object.keys(APPS).filter((n) => APPS[n]!.test || APPS[n]!.boot)) expect([a, grouped.includes(a) !== alone.has(a)]).toEqual([a, true]);
  // Past the job ceiling a long suite gets a lane per QUEUE_MS of its recorded tests, up to its own shards (#6770); a tiny one
  // with a native build gets one job, not three builds. How many of fm-daw's ten it fills follows its test-times.json
  // (#7645's refresh fills all ten), so only the bounds are fixed here; wideLanes' own test has the arithmetic.
  const fm = rows.filter((r) => r.app === "fm-daw").length;
  expect([fm > 1, fm <= APPS["fm-daw"]!.shards!]).toEqual([true, true]);
  expect(rows.filter((r) => r.app === "auto-rig").length).toBe(1);
});

// #5783: codeSplitter's tour smoke runs in CI, but only on a PR that changes what it walks (the page, the strip, the script).
test("codeSplitter's tour smoke runs only when the page, the feature strip or the script changes", () => {
  const cs = APPS.codesplitter!, tour = "bun scripts/tour-smoke.ts";
  const cases: [string[], boolean, string][] = [
    [["apps/codesplitter/src/client.html"], false, tour],
    [["apps/codesplitter/src/features/order.txt"], false, tour],
    [["apps/codesplitter/scripts/tour-smoke.ts"], false, tour],
    [["apps/codesplitter/src/worker.ts", "apps/codesplitter/test/a.test.ts"], false, ""],
    [["scripts/ci-apps.ts"], true, tour], // its row changed
    [["apps/two-fronts/src/client.html"], false, ""],
  ];
  for (const [changed, row, want] of cases) expect([changed, slowRun(cs, changed, row)]).toEqual([changed, want]);
  expect(slowRun(APPS["two-fronts"]!, ["apps/two-fronts/src/client.html"], true)).toBe("");
});

// #7231: 23 per-board fab PRs each started fm-daw's 10 lanes to re-test Gerbers; the hourly ring on main tests them after.
test("a PR of only generated board files runs no app tests; one more file of any other kind runs them as before", () => {
  const fab = [
    "apps/fm-daw/circuits/wall-bbd/gerbers/B_Cu.gbr", "apps/fm-daw/circuits/wall-bbd/panel/gerbers/drill_npth.drl",
    "apps/fm-daw/circuits/wall-bbd/pcb.svg", "apps/fm-daw/circuits/q-fuzz/bom.csv",
    "apps/fm-daw/circuits/q-fuzz.circuit.json", "apps/fm-daw/circuits/autowah.pcb.svg",
  ];
  expect(generatedOnly(fab)).toBe(true);
  for (const extra of ["apps/fm-daw/circuits/q-fuzz.tsx", "apps/fm-daw/circuits/q-fuzz/board.ts", "apps/fm-daw/scripts/pcb.ts", "apps/fm-daw/package.json", "bun.lock"])
    expect([extra, generatedOnly([...fab, extra])]).toEqual([extra, false]);
  expect(generatedOnly([])).toBe(false);
});

// #8408: fm-daw's row ends in a // comment, so editing it counted as a pipeline change: every app's tests ran and
// desktop-drop dry-ran its samples, not fm-daw.
test("a PR that edits an app's row runs that app, whether or not the row ends in a comment; any other line runs all", () => {
  const diff = (...lines: string[]) => ["--- a/scripts/ci-apps.ts", "+++ b/scripts/ci-apps.ts", "@@ -74 +74 @@", ...lines].join("\n");
  const bare = ['-  "two-fronts":        { test: "bun test test" },', '+  "two-fronts":        { test: "bun test test", drop: false },'];
  const noted = ['-  "fm-daw":            { test: "bun test test", shards: 10 }, // 10: one journey a file (#5919)', '+  "fm-daw":            { test: "bun test test", shards: 12 }, // 12: one journey a file (#5919)'];
  expect(rowsIn(diff(...bare))).toEqual(new Set(["two-fronts"]));
  expect(rowsIn(diff(...noted))).toEqual(new Set(["fm-daw"]));
  expect(rowsIn(diff(...bare, ...noted))).toEqual(new Set(["two-fronts", "fm-daw"]));
  for (const other of ['+  // "fm-daw": { test: "bun test test" },', '+  { runner: "ubuntu-latest", target: "linux-x64" },', "+}; // the end"]) expect(rowsIn(diff(...noted, other))).toBe("all");
});

// #8420: stage runs fleet-commander's code, and failed on a missing package once the two landed in different lanes.
test("a lane installs the apps its own apps run code from, each once", () => {
  expect(filters(["stage", "load-in"]).split(" --filter ").sort()).toEqual(["--filter ./apps/stage", "./apps/fleet-commander", "./apps/load-in"].sort());
  expect(filters(["fleet-commander", "stage"])).toBe("--filter ./apps/fleet-commander --filter ./apps/stage");
});
