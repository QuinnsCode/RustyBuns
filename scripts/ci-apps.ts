// The apps CI knows about: how each one tests, and how it builds desktop binaries.
// apps.yml and desktop-drop.yml both read this, so adding an app is one entry here.
//
//   bun scripts/ci-apps.ts test <base-ref>     apps a PR touched (all of them if the CI pipeline itself changed;
//                                              code under packages/ also runs the apps that import it (packageUsers),
//                                              only their test files and pages that reach it (testsReaching),
//                                              and a crate under native/crates/ the apps that depend on it (crateUsers);
//                                              packages/ or the lockfile moving runs bun test packages, and every
//                                              other app waits for the hourly ring), whether .claude/ moved
//                                              (the guard hook tests). With the root commit as base: every app.
//                                              Each app's tests run in up to LANES time-balanced jobs ("test mythic-masters 2/3")
//                                              A suite under a minute is one lane, and with no prep or boot it shares a
//                                              job with up to five others ("test borg+qcrm+...", scripts/ci-group.ts)
//                                              Every lane fails fast: the PR's test files first, --bail (#5920)
//   bun scripts/ci-apps.ts lanes <app>         that app's lanes as `bun run builder run` lines, to run one locally
//   --lanes n (or CI_LANES=n)                  lanes per app instead of 3, for every row without its own `shards`
//                                              A plan over the 20-job ceiling gives each app a lane per ~5 min of tests (wideLanes)
//   bun scripts/ci-apps.ts smoke               every app's desktop smoke, one job per Mac and Linux target,
//                                              plus a job per bootOn target: desktop-hourly.yml, not PRs
//   bun scripts/ci-apps.ts drop <all|a,b,c>    the build matrix for desktop-drop.yml
//   bun scripts/ci-apps.ts drop pr <base-ref>  a PR's dry run: the apps whose rows below changed
//                                              (one app per build path if the pipeline itself changed: dropSample)
//
// Prints `key=json` lines for $GITHUB_OUTPUT.
type App = {
  test?: string;        // run in the app's folder: apps/<name>, or apps/frameworks/<name> (scripts/app-dirs.ts)
  shards?: number;      // lanes for this app instead of LANES (below): test's files spread over that many jobs by their time
  prep?: string;        // before test and build: cargo for native/ (cdylib or wasm)
  perOs?: boolean;      // Rust cdylibs don't cross-compile: one runner per OS
  build?: string;       // default: rustybuns build desktop --target <t>, for each target
  check?: boolean;      // typecheck before building (--check)
  noBrowser?: boolean;  // its desktop builds skip the tests that open Chrome (CHROME=none, test by test); its web lanes run them
  drop?: false;         // tests only: no desktop binaries to build
  smoke?: string;       // build the host's binary and check it runs, on every Mac and Linux runner, when the app changes
  boot?: boolean;       // borg tier 1: build the dev host and boot it on the local twins (scripts/boot.ts)
  bootOn?: string[];    // build the release binary on these targets' own runners and boot it (boot.ts --bin), when the app changes
  with?: string[];      // other apps whose code this one runs: a change to them tests this one too, and its lane installs them
  slow?: { when: RegExp; run: string }; // a longer check its first lane runs after the tests, only when a PR changes a file `when` matches or this row
};

import { shard } from "../apps/codesplitter/scripts/ester.ts";
import { check, num, obj, opt, rec, str } from "../packages/util/src/guard.ts";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { appDir, appDirs, appOf, upFrom } from "./app-dirs.ts";
import { testFiles } from "./ci-test-count.ts";

export const APPS: Record<string, App> = {
  "agent-demo":        { test: "bun test test", drop: false },
  "alien-disc-golf":   { test: "bun test test", drop: false },
  "agent-office":      { test: "bun test test", with: ["excalibrawl"], build: "bun scripts/rustybunsify.ts compile --all", smoke: "bun run desktop:build && bun run desktop:smoke" },
  "auto-rig":          { test: "bun test test", prep: "bun run build:native", perOs: true, boot: true },
  "at-lens":           { test: "bun test test", drop: false },
  "artstewengine":     { test: "bun test test", drop: false },
  "eqosys":            { test: "bun test test", drop: false },
  "qollab":            { test: "bun test test", drop: false, with: ["codesplitter", "eqosys", "starter-game"] },
  "geoboxq":            { test: "bun test test", drop: false },
  "geoboxq-shopify":   { test: "bun test test", drop: false },
  "sharesplat":        { test: "bun test test", drop: false },
  "copy-desk":         { test: "bun test test", drop: false },
  "agentworld":        { test: "bun test test", drop: false },
  "starter-game":      { test: "bun test test", drop: false },
  "blood-game":        { test: "bun test test", drop: false },
  "bubbling-muck":    { test: "bun test test", drop: false },
  "page-ninja":       { test: "bun test test", drop: false },
  "fleet-commander":   { test: "bun test test", drop: false },
  "stage":             { test: "bun test test", drop: false, with: ["fleet-commander"] },
  "load-in":           { test: "bun test test", drop: false },
  "pwa-example":       { test: "bun test test", drop: false, boot: true },
  "qview3d":           { test: "bun test test", drop: false },
  "astro-example":     { test: "bun test test", boot: true },
  "borg":              { test: "bun test test", drop: false },
  "borg-postgres":     { test: "bun test test", drop: false },
  "excalibrawl":       { test: "bun test test", drop: false },
  "elysia-example":    { test: "bun test test", boot: true },
  "elysia-conduit":    { test: "bun test ./test", drop: false },   // ./: "test" alone is a name filter and would run their src/ unit tests, which need their .env
  "example":           { boot: true, drop: false },
  "fm-daw":            { test: "bun test test", noBrowser: true, smoke: "bun run desktop:smoke", shards: 10, prep: "bun run build:native", perOs: true, check: true, boot: true }, // 10: a lane of its browser tests runs ~2 min, one journey a file (#5919, #5922)
  "cron-swanson":      { test: "bun test test", drop: false },
  "work-map":          { test: "bun test test", drop: false },
  "hemyviz":           { test: "bun test test", drop: false },
  "test-swarm":        { test: "bun test test", drop: false },
  "codesplitter":     { test: "bun test --parallel test", boot: true, with: ["starter-game"], slow: { when: /^apps\/codesplitter\/(src\/client\.html$|src\/features\/|scripts\/tour-smoke\.ts$)/, run: "bun scripts/tour-smoke.ts" } },
  "delayed-reaction":  { test: "bun test test", drop: false },
  "git-recon":         { test: "bun test", drop: false },
  "hono-example":      { test: "bun test test", boot: true },
  "express-example":   { test: "bun test test", boot: true },
  "nextjs-example":    { test: "bun test test", boot: true },
  "nuxt-example":      { test: "bun test test", boot: true },
  "svelte-spa-example": { test: "bun test test", boot: true },
  "vue-spa-example":   { test: "bun test test", boot: true },
  "solid-spa-example": { test: "bun test test", boot: true },
  "hippo-tycoon":      { test: "bun test --parallel test", prep: "bun run build:native", check: true, boot: true },
  "meshy-studio":      { test: "bun test --parallel tests", check: true, boot: true },
  "motion-midi":       { test: "bun test test", prep: "bun run build:native", perOs: true, check: true, boot: true },
  "pixel-rag":         { test: "bun test test", prep: "bun run build:native", perOs: true },
  "park-hide-seek":    { test: "bun test", boot: true },
  "playground":        { test: "bun test test", drop: false },
  "qcrm":              { test: "bun test --isolate test", drop: false },
  "react-router-example": { test: "bun test test", boot: true },
  "qwik-example":      { test: "bun test test", boot: true },
  "skate-tech-park":   { test: "bun test --parallel --timeout 30000 test", drop: false },
  "solidstart-example": { test: "bun test test", boot: true },
  "splat-desktop":     { test: "bun test", boot: true },
  "splat-rooms":       { test: "bun test test", boot: true },
  "splat-spray":       { test: "bun test --parallel", boot: true, bootOn: ["windows-arm64"] },
  "sveltekit-example": { test: "bun test test", boot: true },
  "two-fronts":        { test: "bun test test", shards: 4, drop: false },
  "terraviz-demo":     { test: "bun test test", drop: false },
  "tscircuit-desktop": { test: "bun test", prep: "bun run native", perOs: true, boot: true },
  "tanstack-start-example": { test: "bun test test", boot: true },
  "what-would-fantano-say": { test: "bun test test", drop: false },
  "mythic-masters":    { test: "bun test test", shards: 6, drop: false }, // 6: 27 min of tests, so 4.5 min a lane; at 4 a slow runner hit the 10 min limit (#8503)
};

const RUNNERS = [
  { runner: "ubuntu-latest", target: "linux-x64" },
  { runner: "ubuntu-24.04-arm", target: "linux-arm64" },
  { runner: "macos-latest", target: "darwin-arm64" },
  // GitHub's Intel Mac runs fm-daw's suite about twice as slow as the arm one (#5498): a test near bun's 5 s
  // default there gets a longer one. A file's own setDefaultTimeout still wins, so heavy files set theirs.
  { runner: "macos-15-intel", target: "darwin-x64", timeout: 30_000 },
  { runner: "windows-latest", target: "windows-x64" },
  { runner: "windows-11-arm", target: "windows-arm64" },
];
// The Cargo workspace rust-cache keys on.
const cargo = (app: string) => `${appDir(app)}/native`;
// Commands run in the app's folder, one or two levels under apps/; `up` climbs back to the repo root.
const up = (app: string) => upFrom(appDir(app));
const cli = (app: string) => `bun ${up(app)}packages/cli/src/index.ts build desktop`;
const where = (app: string) => ({ app, dir: appDir(app), up: up(app) });

// Each binary is named for the app's folder, which is what the upload looks for, even when the
// config's name differs (codesplitter keeps the name codesplitters for its state).
const binFile = (app: string, t: string) => `dist/${app}-${t}${t.startsWith("windows") ? ".exe" : ""}`;
function buildCmd(app: string, a: App, targets: string[]) {
  if (a.build) return a.build;
  return targets.map((t) => `${cli(app)}${a.check ? " --check" : ""} --target ${t} --outfile ${binFile(app, t)}`).join(" && ");
}

// How many lanes each app's tests split into unless its row says `shards`: one knob for the whole matrix, so the same
// buckets can go to more boxes later. `--lanes n` on the command line, else CI_LANES, else 3.
const laneArg = import.meta.main ? process.argv.indexOf("--lanes") : -1;
export const LANES = Math.max(1, Number(laneArg > 0 ? process.argv.splice(laneArg, 2)[1] : process.env.CI_LANES || 3) || 3);

// A lane fails fast (#5920): bun runs the files in the order they're named and --bail stops it at the first failing
// test, so a PR's own breakage shows in its first minute and the rest of the lane's runner time is freed.
const BAIL = "--bail";
/** `test` with --bail after its `test` word, unless it already has it. */
export const bail = (test: string) => test.split(/\s+/).includes(BAIL) ? test : test.replace(/\btest\b/, `test ${BAIL}`);

const sum = (fs: { ms: number }[]) => fs.reduce((t, f) => t + f.ms, 0);

/** `test` as one command per lane, its files spread by Ester's shard() on their times: the same files and times always
 *  give the same lanes, and never an empty one (an app with two files gets two lanes). Flags stay, paths and filters go.
 *  Each lane comes with its planned `ms`, which its hung error names (ci-test-count.ts, #7037).
 *  In each lane the files `first` picks (the PR's own test files) run before the rest, and the lane stops at its first failure. */
export function laneCommands(test: string, files: { name: string; ms: number }[], n: number, first: (name: string) => boolean = () => false): { test: string; ms: number }[] {
  const words = bail(test).split(/\s+/), at = words.indexOf("test");
  const flags = words.slice(at + 1).filter((w, i, all) => w.startsWith("-") || (/^\d+$/.test(w) && !!all[i - 1]?.startsWith("-")));
  const prefix = [...words.slice(0, at + 1), ...flags].join(" ");
  const rank = (name: string) => first(name) ? 0 : 1;
  return shard(files, n).filter((s) => s.length).map((s) => ({
    test: `${prefix} ${s.map((t) => t.name).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map((f) => `./${f}`).join(" ")}`,
    ms: sum(s),
  }));
}

// An app's test files and their weights. A file's weight is its recorded ms (<app dir>/test-times.json, written by
// scripts/test-times.ts from CI's own logs). One with none weighs what the app's average recorded file does, or its size
// if that is more (or nothing is recorded): by size alone a browser journey counted as ~0.3 s, so four new ones shared
// one fm-daw lane, planned at 5 min and killed at 10 (#8317).
export function weigh(files: { name: string; size: number }[], times: Record<string, number>): { name: string; ms: number }[] {
  const known = files.flatMap((f) => times[f.name] ?? []);
  const mean = known.reduce((t, ms) => t + ms, 0) / (known.length || 1);
  return files.map((f) => ({ name: f.name, ms: times[f.name] ?? Math.round(Math.max(mean, f.size / 20)) }));
}
async function weighed(app: string, test: string, dir = appDir(app), timesFile = `${dir}/test-times.json`): Promise<{ name: string; ms: number }[]> {
  const times = check(rec(num(0, Infinity)), await Bun.file(timesFile).json().catch(() => null)) ?? {};
  return weigh(testFiles(test, dir).map((name) => ({ name, size: Bun.file(`${dir}/${name}`).size })), times);
}

// A wide PR (packages/ or the lockfile) plans ~70 jobs against the account's 20-job ceiling (notes/CI_STALL_2026-11-21.md),
// and a job waits ~450 s at p90 for a runner (#6770). Past the ceiling a short lane only waits longer than it runs, and
// pays ~28 s of setup again: on such a plan each app gets a lane per QUEUE_MS of its tests (at least one, at most its own).
// QUEUE_MS is half of ci-test-count.ts's 10 min hung budget, not the full queue wait: recorded times come from PR runs,
// and the hourly ring's runners took up to twice as long, so 7.5 min lanes were killed as hung (#7023).
export const CEILING = 20, QUEUE_MS = 300_000;
/** An app's lanes on a plan of `planned` jobs: `want` within the ceiling, else one per QUEUE_MS of its `ms`. */
export const wideLanes = (want: number, ms: number, planned: number) =>
  planned <= CEILING ? want : Math.max(1, Math.min(want, Math.ceil(ms / QUEUE_MS)));

// Every job pays ~28 s of checkout, setup and install before its first test, and most suites take less than a minute
// (notes/CI_STALL_2026-11-21.md, #5564). A suite under SMALL_MS isn't split into lanes (each lane would pay that again,
// and a native build too), and one with nothing to build or boot shares a job with up to GROUP - 1 others. Six was the
// reassessment's pick: at most ~6 min a job, one install.
export const SMALL_MS = 60_000, GROUP = 6;
export const oneLane = (a: App, files: { ms: number }[]) => !!a.test && !a.shards && files.reduce((t, f) => t + f.ms, 0) < SMALL_MS;
export const isSmall = (a: App, files: { ms: number }[]) => oneLane(a, files) && !a.prep && !a.boot;
/** The small apps, GROUP to a job, in APPS order. */
export const groups = (apps: string[], size = GROUP) =>
  Array.from({ length: Math.ceil(apps.length / size) }, (_, i) => apps.slice(i * size, (i + 1) * size));

// An app's lanes (one when its suite is small), each failing fast with the `changed` test files (repo-relative) first.
// A one-lane suite keeps its own command unless the PR changed one of its test files, which then has to be named first.
// With `only` (the files a package change reaches, testsReaching) the lanes run those files and no others.
async function shardedTests(app: string, test: string, n: number, changed = new Set<string>(), only?: Set<string>): Promise<{ test: string; ms: number }[]> {
  const files = (await weighed(app, test)).filter((f) => !only || only.has(f.name)), mine = (name: string) => changed.has(`${appDir(app)}/${name}`);
  if (!files.length) return [];
  if (only) return laneCommands(test, files, oneLane(APPS[app] ?? { test }, files) ? 1 : n, mine);
  if (!oneLane(APPS[app] ?? { test }, files)) return laneCommands(test, files, n, mine);
  return files.some((f) => mine(f.name)) ? laneCommands(test, files, 1, mine) : [{ test: bail(test), ms: sum(files) }];
}
// The root scripts' own tests (preflight, pr, docs, ...), which no app row covers: lanes like a long app's, run from the
// repo root, their times in scripts/test-times.json (scripts/test-times.ts). One lane was the last job of 42 in 175 PR
// runs (#6640); two, since how-to-play.test.ts alone is a third of the suite.
export const SCRIPTS = { test: "bun test ./scripts", shards: 2, times: "scripts/test-times.json" };
/** The scripts job's lanes, each failing fast with the PR's `changed` test files (repo-relative) first. */
export async function scriptLanes(changed = new Set<string>(), only?: Set<string>) {
  const files = (await weighed("scripts", SCRIPTS.test, ".", SCRIPTS.times)).filter((f) => !only || only.has(f.name));
  const lanes = laneCommands(SCRIPTS.test, files, SCRIPTS.shards, (f) => changed.has(f));
  return { include: lanes.map(({ test }, i, all) => ({ test, shard: `${i + 1}/${all.length}` })) };
}
/** What a lane installs: its own apps and the apps whose code they run (`with`), or that code's packages are missing. */
export const filters = (apps: string[]) =>
  [...new Set(apps.flatMap((n) => [n, ...(APPS[n]!.with ?? [])]))].map((n) => `--filter ./${appDir(n)}`).join(" ");

const [cmd, arg = "", base = ""] = import.meta.main ? process.argv.slice(2) : [];

// Code every app leans on: shared packages, the lockfile, this workflow. Prose isn't, so a README or skill under
// packages/ runs only its own package's tests (`packageTests`), not the hooks and scripts tests a code change brings.
// The other apps an app's code reaches by a relative path: an import ("../../geoboxq/src/worker.ts") or a folder it
// reads (join(import.meta.dir, "../../hello-world")). Every quoted "../" string in its code files that lands in another
// app's folder counts, so a lane's sparse checkout has them without anyone listing them.
export function reachedApps(app: string, root = join(import.meta.dir, "..")): string[] {
  const dirs = [...appDirs(root)], own = appDir(app, root), found = new Set<string>();
  for (const file of new Bun.Glob("**/*.{ts,tsx,js,jsx,mjs,cjs,css,html}").scanSync({ cwd: join(root, own) })) {
    if (file.includes("node_modules/")) continue;
    const text = readFileSync(join(root, own, file), "utf8");
    for (const [, rel] of text.matchAll(/["'`]((?:\.\.\/)+[^"'`\s?]*)/g)) {
      const to = relative(root, resolve(root, own, dirname(file), rel!));
      const hit = dirs.find(([, d]) => d !== own && (to === d || to.startsWith(d + "/")));
      if (hit) found.add(hit[0]);
    }
  }
  return [...found].sort();
}

// The apps a change under packages/ can break (#6419): each app whose code or tests reach a changed file by imports,
// its own or through other files (an app imports @rustybuns/models/human; a barrel re-exports the module that
// changed). Module by module, not by package.json dependencies: nearly every app depends on @rustybuns/util, and few
// of them import any one of its modules. Every quoted "@rustybuns/..." or "./" "../" string that names a file counts.
// A file the code finds some other way (a folder read, a built name, a package's bin) slips by: the hourly ring runs it.
// A root script under scripts/ counts too, but only when an app's test files reach it (#7481: agent-office's checks
// test imports scripts/ci-test-count.ts, a PR that changed it ran no agent-office lane, and main went red). Its dev
// tools reaching scripts/remote-ci.ts don't count, or every CI script edit would run a dozen apps' tests for nothing.
const SPECIFIER = /["'`]((?:\.{1,2}\/|@rustybuns\/)[^"'`\s?#$]*)/g;
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|css|html)$/;
const PackageJson = obj({ exports: opt(rec(str())) });

// The apps a change to a shared crate under native/crates/ can break: each app with a Cargo.toml (its crate or a
// crate in its own workspace) that takes it as a path dependency, as Mythic Masters and Hippo Tycoon take rb_core.
const CARGO_TOMLS = ["apps/*/*/Cargo.toml", "apps/*/*/crates/*/Cargo.toml"];
export function crateUsers(changed: string[], root = join(import.meta.dir, "..")): string[] {
  const crates = new Set(changed.flatMap((f) => (/\.md$/i.test(f) ? [] : /^native\/crates\/([^/]+)\//.exec(f)?.[1] || [])));
  if (!crates.size) return [];
  const found = new Set<string>();
  for (const pattern of CARGO_TOMLS)
    for (const f of new Bun.Glob(pattern).scanSync({ cwd: root })) {
      const text = readFileSync(join(root, f), "utf8"), app = appOf(f);
      if (app && [...crates].some((c) => text.includes(`native/crates/${c}"`))) found.add(app);
    }
  return [...found].sort();
}

// One import walk over a PR's changed shared code: the changed package files and root scripts it looks for, and
// whether a set of entry files reaches one of them by imports, however far. Its reads are cached, so one walk serves
// every app, package and test file of a plan. An .html page counts as code too: its "/src/main.ts" names a file
// under the page's own folder (the vite root), as its "./" and "../" ones name files beside it.
export function importWalk(changed: string[], root = join(import.meta.dir, "..")) {
  const packaged = new Set(changed.filter((f) => f.startsWith("packages/") && sharedCode(f)));
  const scripts = new Set(changed.filter((f) => f.startsWith("scripts/") && CODE.test(f)));
  const any = new Set([...packaged, ...scripts]);
  const isFile = (f: string) => !!statSync(join(root, f), { throwIfNoEntry: false })?.isFile();
  const exported = new Map<string, Record<string, string>>();
  // "@rustybuns/util/guard" -> the file its package.json exports it as (no install needed: CI's plan job has none).
  const fromPackage = (spec: string) => {
    const [, name, ...rest] = spec.split("/");
    const dir = `packages/${name}`, key = [".", ...rest].join("/");
    let map = exported.get(dir);
    if (!map) {
      const json = isFile(`${dir}/package.json`) ? check(PackageJson, JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"))) : null;
      exported.set(dir, map = json?.exports ?? {});
    }
    for (const [pattern, to] of Object.entries(map)) {
      const [head = "", tail] = pattern.split("*");
      if (tail === undefined ? key === pattern : key.startsWith(head) && key.endsWith(tail))
        return join(dir, tail === undefined ? to : to.replace("*", key.slice(head.length, key.length - tail.length)));
    }
  };
  const texts = new Map<string, string>();
  const text = (file: string) => texts.get(file) ?? (texts.set(file, isFile(file) ? readFileSync(join(root, file), "utf8") : ""), texts.get(file)!);
  const seen = new Map<string, string[]>();
  const imports = (file: string) => {
    let found = seen.get(file);
    if (found) return found;
    seen.set(file, found = []);
    const specs = [...text(file).matchAll(SPECIFIER)].map((m) => m[1]!);
    if (file.endsWith(".html")) specs.push(...[...text(file).matchAll(/["'](\/[\w@][^"'\s?#]*)/g)].map((m) => `.${m[1]}`));
    for (const spec of specs) {
      const to = spec.startsWith("@") ? fromPackage(spec) : join(dirname(file), spec);
      if (!to) continue;
      // A deleted or renamed module is in `changed` but not on disk: whoever still names it is broken, so it counts.
      const hit = [to, `${to}.ts`, `${to}.tsx`, `${to}.js`, `${to}/index.ts`, to.replace(/\.js$/, ".ts")].find((c) => any.has(c) || isFile(c));
      if (hit) found.push(hit);
    }
    return found;
  };
  /** The files `from` (repo-relative) reach, and whether one of them is in `targets`. */
  const walk = (from: string[], targets: Set<string> = any) => {
    const todo = from.map((f) => join(f)), walked = new Set(todo);
    if (todo.some((f) => targets.has(f))) return { hit: true, walked };
    for (let file = todo.pop(); file; file = todo.pop()) {
      for (const to of imports(file)) {
        if (targets.has(to)) return { hit: true, walked };
        if (walked.has(to) || !CODE.test(to) || to.includes("node_modules/") || !isFile(to)) continue;
        walked.add(to);
        todo.push(to);
      }
    }
    return { hit: false, walked };
  };
  return { root, packaged, scripts, any, isFile, text, walk };
}
export type ImportWalk = ReturnType<typeof importWalk>;

export const packageUsers = (changed: string[], root = join(import.meta.dir, "..")): string[] => reachers(importWalk(changed, root), appDirs(root));

// The package folders whose tests a PR runs (#8058 ran all 1,171 package tests for a change to two of them): each
// package with a changed file of its own, and each whose code reaches a changed package file by imports, as for apps.
// A lockfile or root dependency bump runs none of them here; the hourly ring sweeps those, as it does for apps.
export function packageTests(changed: string[], root = join(import.meta.dir, "..")): string[] {
  const dirs = new Map(readdirSync(join(root, "packages"), { withFileTypes: true }).flatMap((e): [string, string][] =>
    e.isDirectory() && existsSync(join(root, "packages", e.name, "package.json")) ? [[e.name, `packages/${e.name}`]] : []));
  const own = [...dirs].flatMap(([n, d]) => changed.some((f) => f.startsWith(`${d}/`)) ? [n] : []);
  return [...new Set([...own, ...reachers(importWalk(changed.filter((f) => f.startsWith("packages/")), root), dirs)])].sort().map((n) => `./packages/${n}`);
}

function reachers(w: ImportWalk, dirs: Map<string, string>): string[] {
  const root = w.root;
  if (!w.any.size) return [];
  const code = (dir: string) => [...new Bun.Glob("**/*").scanSync({ cwd: join(root, dir) })].flatMap((f) => CODE.test(f) && !f.includes("node_modules/") ? [join(dir, f)] : []);
  return dirs.entries().filter(([, dir]) => (w.packaged.size && w.walk(code(dir), w.packaged).hit) || (w.scripts.size && w.walk(testFiles("bun test", join(root, dir)).map((f) => join(dir, f)), w.scripts).hit))
    .map(([id]) => id).toArray();
}

// The test files in `dir` (repo-relative; "." for the root scripts) a shared-code change reaches (#8066), of `files`,
// the suite's own (relative to `dir`). An app that runs only because it imports a changed package file runs these, not
// its whole suite: fm-daw's 886 tests for a one-module change in @rustybuns/models was a bug to find (#6872). A file runs if
//   - the PR changed it, or
//   - it, or a code file or page its text names ("scripts/foo.ts", "jam.html", which a spawn or a page load uses
//     without importing), reaches a changed file by imports, or
//   - it is a page test (its walk reaches startVite or launchChrome) and a page it loads reaches one. Its pages are the
//     .html files its walk names in its app (`${vite.url}jam.html`, paths.ts's DOOR), else every page of the app, and
//     the dev server's config (vite.config.ts, rustybuns.config.ts) counts with them. A root script's page test always runs.
// What it can't see (a module built from a name at run time, a folder read) is the hourly ring's, as for apps.
export function testsReaching(w: ImportWalk, dir: string, files: string[]): string[] {
  if (!w.any.size) return [];
  const under = (f: string) => dir === "." || f.startsWith(`${dir}/`);
  const named = (file: string) => [...w.text(file).matchAll(/[\w@./-]*[\w-]+\.(?:html|[cm]?[jt]sx?)\b/g)].flatMap((m) =>
    [join(dirname(file), m[0]), join(dir, m[0]), join(m[0])].filter((f) => f !== file && !f.startsWith("..") && w.isFile(f)));
  let pages: string[] | undefined;
  const allPages = () => pages ??= [...new Bun.Glob("**/*.html").scanSync({ cwd: join(w.root, dir) })].flatMap((f) => /(^|\/)(node_modules|dist)\//.test(f) ? [] : [join(dir, f)]);
  const configs = () => [...new Bun.Glob("{vite.config,vite.*.config,rustybuns.config}.{ts,js,mjs}").scanSync({ cwd: join(w.root, dir) })].map((f) => join(dir, f));
  return files.filter((name) => {
    const file = join(dir, name);
    const first = w.walk([file, ...named(file)]);
    if (first.hit) return true;
    const walked = [...first.walked];
    if (!walked.some((f) => /\b(startVite|launchChrome)\b/.test(w.text(f)))) return false;
    if (dir === ".") return true;
    const own = new Set(allPages().map((p) => p.split("/").pop()!));
    const loads = [...new Set(walked.filter(under).flatMap((f) => [...w.text(f).matchAll(/[\w-]+\.html\b/g)].flatMap((m) => own.has(m[0]) ? [m[0]] : [])))];
    const entries = loads.length ? allPages().filter((p) => loads.includes(p.split("/").pop()!)) : allPages();
    return w.walk([...entries, ...configs()]).hit;
  });
}

// The app folders a test lane checks out (apps.yml's sparse checkout, #5509): its own, its `with` apps and the ones
// its code reaches (reachedApps).
export const sparseDirs = (app: string, root?: string) =>
  [...new Set([app, ...(APPS[app]!.with ?? []), ...reachedApps(app, root)])].map((n) => `/${appDir(n, root)}/`).join("\n");
// A doc in an app that the app's code names in a quoted path ("../docs/RULES.md", join(APP, "REFERENCE.md")) may be
// read by a test, so changing it runs the app's suite. Any other .md there is prose: a PR that only edits those runs
// none of it (#5952). A doc read by a name the code builds at run time slips by here; the hourly ring still runs it.
const codeText = new Map<string, string>();
export function docRead(file: string, root = join(import.meta.dir, "..")): boolean {
  const app = appOf(file);
  if (!app || !/\.md$/i.test(file)) return true;
  const key = `${root}\0${app}`, dir = appDir(app, root);
  if (!codeText.has(key)) {
    const parts: string[] = [];
    for (const f of new Bun.Glob("**/*.{ts,tsx,js,jsx,mjs,cjs}").scanSync({ cwd: join(root, dir) }))
      if (!f.includes("node_modules/")) parts.push(readFileSync(join(root, dir, f), "utf8"));
    codeText.set(key, parts.join("\n"));
  }
  const name = file.split("/").pop()!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`["'\`/]${name}["'\`]`).test(codeText.get(key)!);
}
// Generated output: files a script writes from sources in this repo. A PR whose changed files are ALL on this list runs
// no app tests, and the required `apps` check passes with nothing to run (#7231): 23 per-board fab PRs were starting
// ~230 jobs to re-test files that had already passed together. A PR that mixes one of these with anything else (source,
// package.json, bun.lock) runs as before. The after-the-fact check is the hourly ring on main (desktop-hourly.yml),
// which runs every suite and names the merged PR when it goes red. Add an app's generated paths here, never a source file.
export const GENERATED: RegExp[] = [
  // fm-daw boards, from scripts/pcb.ts and scripts/boards.ts: each board's folder (Gerbers, drill, pcb.svg, pnp/bom csv,
  // panel/) and the circuits/<board>.circuit.json and .svg files beside its .tsx source.
  /^apps\/fm-daw\/circuits\/(q|wall)-[^/]+\/.+\.(gbr|drl|svg|csv)$/,
  /^apps\/fm-daw\/circuits\/[^/]+\.(circuit\.json|svg)$/,
];
export const generatedOnly = (changed: string[]) => changed.length > 0 && changed.every((f) => GENERATED.some((r) => r.test(f)));
export const sharedCode = (f: string) => /^(packages\/|bun\.lock$|\.github\/workflows\/apps\.yml$)/.test(f) && !/\.md$/i.test(f);
// The apps whose tests a changed file can break: the app whose folder it is in, and playground for a package's
// package.json or an app's. playground's shelf.json is built from each package.json (its description and shelf field)
// and each app's dependencies (usedBy), and its apps test checks they match, so a stale shelf used to merge green and
// turn the hourly main run red (#5899, #7924: fm-daw took @rustybuns/terrain).
export const appsFor = (f: string) => [...new Set([appOf(f), /^(packages|apps(\/frameworks)?)\/[^/]+\/package\.json$/.test(f) ? "playground" : undefined])].filter((a): a is string => !!a);
// A PR that changes the drop pipeline (drop.ts, scripts/mac/, the workflow, this file's machinery) dry-runs one app per
// build path, not every app: every app was up to about 70 jobs a push, 26 of them macOS drop jobs, and in the week to
// 2026-11-21 that was two thirds of the runner time of apps.yml and typecheck.yml put together (notes/CI_STALL_2026-11-21.md, #4136).
// The paths: the default cross-compile from Linux, a row with its own build command, and a Rust cdylib on one runner
// per OS. The cost: an app-specific build break from a pipeline change shows at its next real drop, or in a dry run of
// "all" from the Actions tab, which a pipeline PR should still get before it merges. An app whose row the PR `edited` too
// is its path's sample (#8418 changed fm-daw's row and how it is read, and would have built auto-rig).
export function dropSample(apps: Record<string, App>, edited = new Set<string>()): string[] {
  const dropping = Object.keys(apps).filter((n) => apps[n]!.drop !== false);
  const paths = [(a: App) => !a.perOs && !a.build, (a: App) => !a.perOs && !!a.build, (a: App) => !!a.perOs];
  return paths.flatMap((is) => {
    const on = dropping.filter((n) => is(apps[n]!)), mine = on.filter((n) => edited.has(n));
    return mine.length ? mine : on.slice(0, 1);
  });
}

const out = (k: string, v: unknown) => console.log(`${k}=${JSON.stringify(v)}`);
/** The app's slow check, if this PR changed what it covers (a file `slow.when` matches, or the app's own row); else "". */
export const slowRun = (a: App, changed: string[], rowChanged = false): string =>
  a.slow && (rowChanged || changed.some((f) => a.slow!.when.test(f))) ? a.slow.run : "";

const changedFiles = async (base: string) => (await Bun.$`git diff --name-only --no-renames ${base}...HEAD`.text()).split("\n").filter(Boolean);

// Editing one app's row in APPS should only rerun that app. Returns the apps whose rows changed,
// or "all" when any other line of this file did.
const ownDiff = (base: string) => Bun.$`git diff -U0 ${base}...HEAD -- scripts/ci-apps.ts`.text();
const rowChanges = async (base: string) => rowsIn(await ownDiff(base));
/** The apps whose rows a `git diff -U0` of this file changes, or "all". A row may end in a // comment. */
export function rowsIn(diff: string): Set<string> | "all" {
  const { apps, more } = editsIn(diff);
  return more ? "all" : apps;
}
/** The apps whose rows such a diff changes, and whether it changes any `more` of the file. */
export function editsIn(diff: string): { apps: Set<string>; more: boolean } {
  const apps = new Set<string>();
  let more = false;
  for (const line of diff.split("\n")) {
    if (!/^[+-](?![+-])/.test(line) || /^[+-]\s*$/.test(line)) continue;
    const row = line.match(/^[+-]\s*"([\w-]+)":\s*\{.*\},?\s*(?:\/\/.*)?$/);
    if (!row) more = true;
    else if (APPS[row[1]!]) apps.add(row[1]!);
  }
  return { apps, more };
}

if (cmd === "drop") {
  let names: string[];
  if (arg === "pr") {
    if (!base) throw new Error("drop pr needs a base ref");
    const pipeline = (await changedFiles(base)).some((f) => /^(scripts\/drop\.ts$|scripts\/mac\/|\.github\/workflows\/desktop-drop\.yml$)/.test(f));
    const rows = pipeline ? "all" : await rowChanges(base);
    names = rows === "all" ? dropSample(APPS, editsIn(await ownDiff(base)).apps) : [...rows];
  } else names = arg === "all" || !arg ? Object.keys(APPS) : arg.split(/[\s,]+/).filter(Boolean);
  names = names.filter((n) => APPS[n]?.drop !== false);
  const unknown = names.filter((n) => !APPS[n]);
  if (unknown.length) throw new Error(`unknown app(s): ${unknown.join(", ")}. Known: ${Object.keys(APPS).join(", ")}`);
  const include = names.flatMap((app) => {
    const a = APPS[app]!;
    const base = { ...where(app), prep: a.prep ?? "", cargo: cargo(app) };
    if (a.perOs) return RUNNERS.map(({ timeout, ...r }) => ({ ...base, ...r, test: a.test ? `${a.noBrowser ? "CHROME=none " : ""}${a.test}${timeout ? ` --timeout ${timeout}` : ""}` : "", build: buildCmd(app, a, [r.target]) }));
    // Pure TS (or wasm, same on every OS): one Linux job builds every target.
    return [{ ...base, runner: "ubuntu-latest", target: "all", test: "", build: buildCmd(app, a, RUNNERS.map((r) => r.target)) }];
  });
  out("build", { include });
  out("apps", names);
  out("any", names.length > 0);
} else if (cmd === "test") {
  if (!arg) throw new Error("test needs a base ref");
  const changed = await changedFiles(arg);
  // A change to the pipeline (this file's machinery, apps.yml) runs every app here. Shared code runs the packages' own
  // tests and the apps whose imports reach what changed (packageUsers). The lockfile or the root package.json's
  // dependencies can break any app too, but that sweep is the hourly ring's (desktop-hourly.yml, release rings step 5, #4492).
  const rows = changed.includes("scripts/ci-apps.ts") ? await rowChanges(arg) : new Set<string>();
  const shared = rows === "all" || changed.includes(".github/workflows/apps.yml");
  const touched = new Set([...(generatedOnly(changed) ? [] : changed.filter((f) => docRead(f)).flatMap(appsFor)), ...(rows === "all" ? [] : rows)]);
  const walk = importWalk(changed), crates = new Set(crateUsers(changed));
  const users = new Set([...reachers(walk, appDirs()), ...crates]);
  const whole = (n: string) => shared || touched.has(n) || crates.has(n) || !!APPS[n]!.with?.some((w) => touched.has(w));
  // An app that runs only because its imports reach a changed package file or root script runs the test files that
  // reach it (testsReaching, #8066), and none at all, nor a job, when none do and it has nothing to boot.
  const only = new Map(Object.keys(APPS).filter((n) => APPS[n]!.test && users.has(n) && !whole(n)).map((n) =>
    [n, new Set(testsReaching(walk, appDir(n), testFiles(APPS[n]!.test!, appDir(n))))] as const));
  const names = Object.keys(APPS).filter((n) => (APPS[n]!.test || APPS[n]!.boot) && (whole(n) || users.has(n)) && (APPS[n]!.boot || only.get(n)?.size !== 0));
  const files = new Map(await Promise.all(names.map(async (n) => [n, APPS[n]!.test ? (await weighed(n, APPS[n]!.test!)).filter((f) => !only.has(n) || only.get(n)!.has(f.name)) : []] as const)));
  const small = names.filter((n) => isSmall(APPS[n]!, files.get(n)!));
  const own = new Set(changed);
  // A group job is one lane too: the apps the PR touched run first, each with its changed test files first (#5920).
  const grouped = await Promise.all(groups(small).filter((g) => g.length > 1).map(async (g) => {
    const order = [...g].sort((a, b) => Number(!touched.has(a)) - Number(!touched.has(b)));
    const tests = await Promise.all(order.map(async (n) => `${appDir(n)} '${(await shardedTests(n, APPS[n]!.test!, 1, own, only.get(n)))[0]!.test}'`));
    return {
      app: g.join("+"), dir: ".", up: "", boot: false, slow: "", prep: "", cargo: "", shard: "", minutes: "", filters: filters(g),
      sparse: [...new Set(g.flatMap((n) => sparseDirs(n).split("\n")))].join("\n"), test: `bun scripts/ci-group.ts ${tests.join(" ")}`,
    };
  }));
  const alone = names.filter((n) => !grouped.some((g) => g.app.split("+").includes(n)));
  const want = Object.fromEntries(alone.map((n) => {
    const a = APPS[n]!, f = files.get(n)!;
    return [n, a.test && !oneLane(a, f) ? Math.max(1, Math.min(a.shards ?? LANES, f.length)) : 1];
  }));
  const planned = grouped.length + Object.values(want).reduce((t, n) => t + n, 0);
  const fit = Object.fromEntries(alone.map((n) => [n, wideLanes(want[n]!, files.get(n)!.reduce((t, f) => t + f.ms, 0), planned)]));
  const include = (await Promise.all(alone.map(async (app) => {
    const a = APPS[app]!, row = { ...where(app), boot: !!a.boot, slow: slowRun(a, changed, rows !== "all" && rows.has(app)), prep: a.prep ?? "", cargo: cargo(app), sparse: sparseDirs(app), filters: filters([app]) };
    const lanes = a.test ? await shardedTests(app, a.test, fit[app]!, own, only.get(app)) : [];
    if (lanes.length < 2) return [{ ...row, test: lanes[0]?.test ?? (only.has(app) ? "" : a.test ?? ""), shard: "", minutes: "" }];
    // Boot and the slow check run once, with the first lane. `minutes` is the lane's planned time, for its hung error.
    return lanes.map(({ test, ms }, i, all) => ({ ...row, boot: row.boot && i === 0, slow: i === 0 ? row.slow : "", test, shard: `${i + 1}/${all.length}`, minutes: (ms / 60_000).toFixed(1) }));
  }))).flat().concat(grouped);
  out("apps", { include });
  out("any", names.length > 0);
  // The package tests to run: all of them for a pipeline change, else the packages a change reaches (packageTests).
  const pkgs = shared ? ["packages"] : packageTests(changed);
  out("packages", pkgs.length > 0);
  console.log(`packageTests=${pkgs.join(" ")}`);
  // The shared skin test (packages/util/test/skin.test.ts) reads three games' skins and stylesheets (its skin-server.ts
  // GAMES), so a game PR that changes one runs it too: #4210 turned it red on main from an app-only PR.
  out("skins", changed.some((f) => /^apps\/(two-fronts|mythic-masters|skate-tech-park)\/src\/(eqosys|account)\.ts$|^apps\/(two-fronts|skate-tech-park)\/src\/styles\.css$|^apps\/mythic-masters\/src\/tome\.css$/.test(f)));
  // bun test skips dot directories, so the agent guard hook's tests (.claude/hooks) get their own job: a .claude/ change
  // runs them, and so does a package file or root script their imports reach (the guard, remote-ci.ts). The root scripts'
  // own tests (SCRIPTS above) run whole for a pipeline change or a scripts/ file that isn't code, else only the ones a
  // changed package file or root script reaches (testsReaching), the PR's own test files with them. The lockfile and
  // the root dependencies are the hourly ring's sweep, as for the apps and the packages.
  const hooks = ".claude/hooks";
  out("hooks", shared || changed.some((f) => f.startsWith(".claude/")) || testsReaching(walk, hooks, testFiles("bun test", hooks)).length > 0);
  const scriptsWhole = shared || changed.some((f) => f.startsWith("scripts/") && !CODE.test(f));
  const scriptsRun = scriptsWhole ? undefined : new Set(testsReaching(walk, ".", testFiles(SCRIPTS.test, ".")));
  out("scripts", !scriptsRun || scriptsRun.size > 0);
  out("scriptLanes", await scriptLanes(own, scriptsRun));
  // The test files this PR adds or changes, space-separated: ci-test-count.ts fails a test there over 80% of its limit.
  console.log(`tests=${changed.filter((f) => /[._](test|spec)\.[cm]?[jt]sx?$/.test(f)).join(" ")}`);
} else if (cmd === "lanes") {
  // The lanes apps.yml gives one app, one line each, to run a single lane here or on the builder.
  const a = APPS[arg];
  if (!a?.test) throw new Error(`no tests for app "${arg}". Known: ${Object.keys(APPS).filter((n) => APPS[n]!.test).join(", ")}`);
  const lanes = await shardedTests(arg, a.test, a.shards ?? LANES);
  for (const [i, t] of lanes.entries()) console.log(`${i + 1}/${Math.max(1, lanes.length)}  ${(t.ms / 60_000).toFixed(1)} min  bun run builder run ${appDir(arg)} ${t.test}`);
} else if (cmd === "smoke") {
  const smokes = Object.keys(APPS).filter((n) => APPS[n]!.smoke)
    .flatMap((app) => RUNNERS.flatMap((r) => (r.target.startsWith("windows") ? [] : [{ ...where(app), ...r, smoke: APPS[app]!.smoke }])))
    .concat(Object.keys(APPS).filter((n) => APPS[n]!.bootOn).flatMap((app) =>
      RUNNERS.flatMap((r) => (APPS[app]!.bootOn!.includes(r.target) ? [{ ...where(app), ...r, smoke: `${buildCmd(app, APPS[app]!, [r.target])} && bun ${up(app)}scripts/boot.ts --bin ${binFile(app, r.target)}` }] : []))));
  out("smoke", { include: smokes });
  out("smokes", smokes.length > 0);
} else if (import.meta.main) {
  throw new Error("usage: bun scripts/ci-apps.ts test <base-ref> | lanes <app> | smoke | drop <all|a,b,c>");
}
