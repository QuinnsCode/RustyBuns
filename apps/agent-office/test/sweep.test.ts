import { expect, spyOn, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CLAUDE_TREES, cacheKey, dueDaily, inUse, lockVersions, playwrightBuilds, pruneBunCache, pruneBunDaily, prunePlaywright, slug, sweepBuilt, sweepClaudeTrees, sweepFloor, sweepHalfGone, sweepHalfRemoved, sweepScratch, sweepUntracked, WORKTREES } from "../live/sweep.ts";

const tmp = () => mkdtempSync(path.join(tmpdir(), "rb-sweep-"));
/** Makes `dir` and everything in it look last changed `hours` ago. */
const age = (dir: string, hours = 30) => {
  const at = Date.now() / 1000 - hours * 3600;
  for (const p of [...readdirSync(dir, { recursive: true, encoding: "utf8" }).map((e) => path.join(dir, e)), dir]) utimesSync(p, at, at);
};

test("a sent-home worker's scratch folder goes; live worktrees, their subfolders and anything unparsed stay", async () => {
  const root = tmp();
  const repo = path.join(root, "my.repo");
  mkdirSync(path.join(repo, WORKTREES, "nibble-1"), { recursive: true });
  const other = path.join(root, "unscanned"); // its worktrees folder doesn't exist: none of its folders go
  const base = path.join(root, "claude-501");
  const trees = (r: string) => slug(path.join(r, WORKTREES));
  const names = {
    live: `${trees(repo)}-nibble-1`,
    liveSub: `${trees(repo)}-nibble-1-apps-agent-office`,
    gone: `${trees(repo)}-nibble-2`,
    project: slug(repo),
    otherRepo: `${trees(other)}-bolt-1`,
    stray: "notes",
  };
  for (const n of Object.values(names)) mkdirSync(path.join(base, n), { recursive: true });
  writeFileSync(path.join(base, names.gone, "big"), Buffer.alloc(1 << 20));

  const dry = await sweepScratch([repo, other], false, base);
  expect(dry.paths).toEqual([path.join(base, names.gone)]);
  expect(dry.bytes).toBeGreaterThanOrEqual(1 << 20);
  expect(existsSync(path.join(base, names.gone))).toBe(true);

  const done = await sweepScratch([repo, other], true, base);
  expect(done.paths).toEqual([path.join(base, names.gone)]);
  for (const [k, n] of Object.entries(names)) expect([k, existsSync(path.join(base, n))]).toEqual([k, k !== "gone"]);
});

// #4798: a worker sent home with unpushed work keeps its worktree, and its scratch (a 2.9 GB log in one) stayed with it
test("an empty desk's scratch folder goes once idle a day; a seated worker's, a fresh one's, and any without the seating list stay", async () => {
  const root = tmp();
  const repo = path.join(root, "repo");
  for (const t of ["nibble-1", "sprocket-2", "echo-3"]) mkdirSync(path.join(repo, WORKTREES, t), { recursive: true });
  const base = path.join(root, "claude-501");
  const scratch = (tree: string, hoursOld: number) => {
    const dir = path.join(base, `${slug(path.join(repo, WORKTREES))}-${tree}`);
    const file = path.join(dir, "session", "scratchpad", "desktop2.log");
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, Buffer.alloc(1 << 20));
    const at = (Date.now() - hoursOld * 3_600_000) / 1000;
    for (const p of [file, path.dirname(file), path.join(dir, "session"), dir]) utimesSync(p, at, at);
    return dir;
  };
  const seated = scratch("nibble-1", 48), left = scratch("sprocket-2", 48), fresh = scratch("echo-3", 2);
  const live = [path.join(repo, WORKTREES, "nibble-1")];

  expect((await sweepScratch([repo], true, base)).paths).toEqual([]);
  const done = await sweepScratch([repo], true, base, live);
  expect(done.paths).toEqual([left]);
  expect(done.bytes).toBeGreaterThanOrEqual(1 << 20);
  expect([seated, left, fresh].map((p) => existsSync(p))).toEqual([true, false, true]);
  expect(existsSync(path.join(repo, WORKTREES, "sprocket-2"))).toBe(true);
});

test("node_modules and ignored build output go from worktrees nobody sits at; a seated one, a fresh hire's, a checked-in dist and the code stay", async () => {
  const repo = tmp();
  const git = (dir: string, ...a: string[]) => Bun.spawnSync(["git", "-C", dir, ...a], { stdout: "ignore", stderr: "ignore" });
  const tree = (name: string, hoursOld: number) => {
    const dir = path.join(repo, WORKTREES, name);
    for (const m of ["node_modules/effect", "apps/game/node_modules/three", "apps/game/dist", "apps/tool/target/debug", "apps/game/.wrangler/tmp", "apps/docs/dist"]) mkdirSync(path.join(dir, m), { recursive: true });
    writeFileSync(path.join(dir, "node_modules/effect/index.js"), Buffer.alloc(1 << 20));
    writeFileSync(path.join(dir, "apps/game/main.ts"), "work");
    writeFileSync(path.join(dir, "bun.lock"), "{}");
    writeFileSync(path.join(dir, "apps/docs/dist/index.html"), "checked in");
    writeFileSync(path.join(dir, ".gitignore"), "node_modules\ndist\ntarget\n.wrangler\n");
    git(dir, "init", "-q");
    git(dir, "add", "-f", ".gitignore", "apps/game/main.ts", "apps/docs/dist/index.html");
    age(dir, hoursOld);
    return dir;
  };
  const seated = tree("gizmo-1", 30), left = tree("nibble-2", 30), hiring = tree("bolt-3", 0.1);
  const gone = ["node_modules", "apps/game/node_modules", "apps/game/dist", "apps/tool/target", "apps/game/.wrangler/tmp"].map((p) => path.join(left, p));

  const dry = await sweepBuilt(repo, [seated], false);
  expect(dry.paths.sort()).toEqual([...gone].sort());
  expect(dry.bytes).toBeGreaterThanOrEqual(1 << 20);
  expect(existsSync(path.join(left, "node_modules"))).toBe(true);

  await sweepBuilt(repo, [seated], true);
  expect(gone.filter((p) => existsSync(p))).toEqual([]);
  expect([existsSync(path.join(left, "apps/game/main.ts")), existsSync(path.join(left, "apps/docs/dist/index.html"))]).toEqual([true, true]);
  expect([existsSync(path.join(seated, "apps/game/dist")), existsSync(path.join(hiring, "node_modules"))]).toEqual([true, true]);
  // the empty desk's root node_modules went to the pool for the next hire (#5656), not the bin
  expect(readdirSync(path.join(repo, ".agent-office/node-pool")).map((n) => readdirSync(path.join(repo, ".agent-office/node-pool", n)))).toEqual([["node_modules"]]);
});

test("Claude Code's own worktrees lose node_modules and ignored dist when idle a day; one a process runs in, one changed today and the code stay", async () => {
  const repo = tmp();
  const tree = (name: string, fresh = false) => {
    const dir = path.join(repo, CLAUDE_TREES, name);
    for (const m of ["node_modules/effect", "apps/game/node_modules/three", "apps/game/dist"]) mkdirSync(path.join(dir, m), { recursive: true });
    writeFileSync(path.join(dir, "node_modules/effect/index.js"), Buffer.alloc(1 << 20));
    writeFileSync(path.join(dir, ".gitignore"), "node_modules\ndist\n");
    writeFileSync(path.join(dir, "apps/game/main.ts"), "work");
    Bun.spawnSync(["git", "-C", dir, "init", "-q"], { stdout: "ignore", stderr: "ignore" });
    if (!fresh) age(dir);
    return dir;
  };
  const idle = tree("idle-1"), busy = tree("busy-2"), fresh = tree("fresh-3", true);
  const procs = () => [{ pid: 999_999, ppid: 1, pgid: 999_999, age: 0, stat: "S", cwd: path.join(busy, "apps/game"), args: "claude" }];
  const gone = ["node_modules", "apps/game/node_modules", "apps/game/dist"].map((p) => path.join(idle, p));

  const dry = await sweepClaudeTrees(repo, false, procs);
  expect([dry.paths.sort(), dry.skipped]).toEqual([[...gone].sort(), 2]);
  expect(dry.bytes).toBeGreaterThanOrEqual(1 << 20);
  expect(existsSync(path.join(idle, "node_modules"))).toBe(true);

  await sweepClaudeTrees(repo, true, procs);
  expect(gone.filter((p) => existsSync(p))).toEqual([]);
  expect([idle, busy, fresh].map((t) => existsSync(path.join(t, "apps/game/main.ts")))).toEqual([true, true, true]);
  expect([busy, fresh].map((t) => existsSync(path.join(t, "node_modules")))).toEqual([true, true]);
});

// #8504: a worker hired without a worktree of its own was working in one the office lists nobody at, and lost its node_modules four times
test("a floor sweep clears a long-idle worktree and keeps a seated one, one a process runs in and one changed lately, saying why", async () => {
  const repo = tmp();
  const tree = (name: string) => {
    const dir = path.join(repo, WORKTREES, name);
    for (const d of ["node_modules/effect", "apps/game/node_modules/three"]) mkdirSync(path.join(dir, d), { recursive: true });
    writeFileSync(path.join(dir, "apps/game/main.ts"), "work");
    Bun.spawnSync(["git", "-C", dir, "init", "-q"], { stdout: "ignore", stderr: "ignore" });
    age(dir);
    return dir;
  };
  const idle = tree("idle-1"), seated = tree("seated-2"), running = tree("running-3"), edited = tree("edited-4");
  writeFileSync(path.join(edited, "apps/game/main.ts"), "more work");
  const run = Bun.spawn(["sleep", "60"], { cwd: path.join(running, "apps/game") });
  const log = spyOn(console, "log").mockImplementation(() => {});
  let said = "", kept: string[] = [];
  try {
    said = await sweepFloor(repo, inUse(repo, [{ id: "s", worktree: { path: path.join(WORKTREES, "seated-2") } }, { id: "shell" }]));
    kept = log.mock.calls.map(([line]) => String(line)).sort();
  } finally { log.mockRestore(); run.kill(); }
  const has = (dir: string) => ["node_modules", "apps/game/node_modules"].map((m) => existsSync(path.join(dir, m)));
  expect([idle, seated, running, edited].map(has)).toEqual([[false, false], [true, true], [true, true], [true, true]]);
  expect(existsSync(path.join(idle, "apps/game/main.ts"))).toBe(true);
  expect(said).toContain("2 node_modules and build folders");
  expect(kept).toEqual(["🧹 Kept edited-4: apps/game/main.ts changed in the last 4 hours", `🧹 Kept running-3: sleep (pid ${run.pid}) runs in it`]);
});

test("when the running processes can't be read, no worktree is cleared", async () => {
  const repo = tmp(), dir = path.join(repo, WORKTREES, "idle-1");
  mkdirSync(path.join(dir, "node_modules/effect"), { recursive: true });
  Bun.spawnSync(["git", "-C", dir, "init", "-q"], { stdout: "ignore", stderr: "ignore" });
  age(dir);
  expect((await sweepBuilt(repo, [], true, () => [])).paths).toEqual([]);
  expect(existsSync(path.join(dir, "node_modules/effect"))).toBe(true);
});

test("Playwright keeps the builds any installed playwright-core names and drops the rest", async () => {
  const root = tmp();
  const dir = path.join(root, "ms-playwright"), cache = path.join(root, "cache"), checkout = path.join(root, "checkout");
  const core = (at: string, builds: Record<string, string>) => {
    mkdirSync(at, { recursive: true });
    writeFileSync(path.join(at, "browsers.json"), JSON.stringify({ browsers: Object.entries(builds).map(([name, revision]) => ({ name, revision })) }));
  };
  core(path.join(cache, "playwright-core@1.62.1@@@1"), { chromium: "1234", "chromium-headless-shell": "1234" });
  core(path.join(checkout, "node_modules", ".pnpm", "playwright-core@1.57.0", "node_modules", "playwright-core"), { firefox: "1497" });
  const elsewhere = path.join(root, "elsewhere", "playwright-core"); // known only through Playwright's own .links
  core(elsewhere, { webkit: "2227" });
  mkdirSync(path.join(dir, ".links"), { recursive: true });
  writeFileSync(path.join(dir, ".links", "abc"), elsewhere);
  writeFileSync(path.join(dir, ".links", "old"), path.join(root, "deleted-project"));
  const kept = ["chromium-1234", "chromium_headless_shell-1234", "firefox-1497", "webkit-2227", "notes"];
  const old = ["chromium-1200", "chromium_headless_shell-1200", "ffmpeg-1011"];
  for (const n of [...kept, ...old, "chromium-1300"]) mkdirSync(path.join(dir, n), { recursive: true });
  const at = (Date.now() - 2 * 3_600_000) / 1000;
  for (const n of [...kept, ...old]) utimesSync(path.join(dir, n), at, at); // chromium-1300 is an install running now

  const dry = await prunePlaywright([checkout], false, dir, cache);
  expect([dry.paths.map((p) => path.basename(p)).sort(), dry.locks]).toEqual([[...old].sort(), 3]);
  await prunePlaywright([checkout], true, dir, cache);
  expect(old.filter((n) => existsSync(path.join(dir, n)))).toEqual([]);
  expect([...kept, "chromium-1300"].filter((n) => !existsSync(path.join(dir, n)))).toEqual([]);

  // no playwright-core found: nothing is known to be unused, so nothing goes
  expect((await prunePlaywright([], true, path.join(root, "empty"), path.join(root, "none"))).refused).toContain("nothing is known");
  expect(playwrightBuilds({ browsers: [{ name: "webkit", revision: "2227", revisionOverrides: { mac12: "2009" } }] })).toEqual(["webkit-2227", "webkit-2009"]);
});

test("the bun cache keeps what any bun.lock names and recent downloads, and drops other versions with their links", async () => {
  const root = tmp();
  const cache = path.join(root, "cache");
  const checkout = path.join(root, "checkout");
  mkdirSync(path.join(checkout, "apps", "x"), { recursive: true });
  writeFileSync(path.join(checkout, "bun.lock"), `{
  "packages": {
    "a": ["a@1.0.0", "", { "optionalPeers": ["@s/b"] }, "sha512-x"],
    "@s/b": ["@s/b@1.0.0-rc.1", "", {}, "sha512-y"],
  }
}`);
  writeFileSync(path.join(checkout, "apps", "x", "bun.lock"), `{ "packages": { "c": ["c@3.0.0", "", {}, "sha512-z"] } }`);
  const dirs = ["a@1.0.0@@@1", "a@2.0.0@@@1", "@s/b@1.0.0-rc.1@@@1", "@s/b@0.9.0@@@1", "c@3.0.0@@@1", "c@2.0.0@@@1", "@GH@user-repo-abc@@@1", "fresh@1.0.0@@@1"];
  const old = new Date(Date.now() - 2 * 3_600_000);
  for (const d of dirs) {
    mkdirSync(path.join(cache, d), { recursive: true });
    if (d !== "fresh@1.0.0@@@1") utimesSync(path.join(cache, d), old, old);
  }
  writeFileSync(path.join(cache, "0019245d1f12eeb3.npm"), "{}");
  mkdirSync(path.join(cache, "a"));
  symlinkSync(path.join(cache, "a@1.0.0@@@1"), path.join(cache, "a", "1.0.0@@@1"));
  symlinkSync(path.join(cache, "a@2.0.0@@@1"), path.join(cache, "a", "2.0.0@@@1"));

  const dry = await pruneBunCache([checkout], false, cache);
  expect(dry.locks).toBe(2);
  expect(dry.paths.map((p) => path.relative(cache, p)).sort()).toEqual(["@s/b@0.9.0@@@1", "a@2.0.0@@@1", "c@2.0.0@@@1"]);
  expect(existsSync(path.join(cache, "a@2.0.0@@@1"))).toBe(true);

  await pruneBunCache([checkout], true, cache);
  const left = (p: string) => { try { lstatSync(path.join(cache, p)); return true; } catch { return false; } };
  expect(["a@1.0.0@@@1", "@s/b@1.0.0-rc.1@@@1", "c@3.0.0@@@1", "@GH@user-repo-abc@@@1", "fresh@1.0.0@@@1", "0019245d1f12eeb3.npm", "a/1.0.0@@@1"].filter((p) => !left(p))).toEqual([]);
  expect(["a@2.0.0@@@1", "@s/b@0.9.0@@@1", "c@2.0.0@@@1", "a/2.0.0@@@1"].filter(left)).toEqual([]);
});

test("with no lockfile to go by, the cache is left alone", async () => {
  const root = tmp();
  mkdirSync(path.join(root, "cache", "a@1.0.0@@@1"), { recursive: true });
  const r = await pruneBunCache([path.join(root, "empty")], true, path.join(root, "cache"), 0);
  expect(r.refused).toContain("no bun.lock");
  expect(existsSync(path.join(root, "cache", "a@1.0.0@@@1"))).toBe(true);
});

test("the floor prunes the Bun cache once a day, and an install running puts it off without using up the day", async () => {
  const root = tmp();
  const day = 24 * 3_600_000, t0 = Date.now();
  const stamp = path.join(root, "stamp");
  expect([dueDaily(stamp, t0), dueDaily(stamp, t0 + 3_600_000), dueDaily(stamp, t0 + day - 1), dueDaily(stamp, t0 + day), dueDaily(stamp, t0 + day + 1)]).toEqual([true, false, false, true, false]);

  const checkout = path.join(root, "repo"), cache = path.join(root, "install", "cache");
  mkdirSync(checkout, { recursive: true });
  writeFileSync(path.join(checkout, "bun.lock"), `{ "packages": { "a": ["a@1.0.0", "", {}, "sha512-x"] } }`);
  const old = new Date(t0 - 2 * 3_600_000);
  for (const d of ["a@1.0.0@@@1", "a@0.9.0@@@1"]) { mkdirSync(path.join(cache, d), { recursive: true }); utimesSync(path.join(cache, d), old, old); }

  expect(await pruneBunDaily([checkout], cache, t0, () => true)).toBe("");
  expect(existsSync(path.join(cache, "a@0.9.0@@@1"))).toBe(true);
  expect(await pruneBunDaily([checkout], cache, t0, () => false)).toMatch(/^🧹 Bun cache: removed 1 version no bun.lock names/);
  expect([existsSync(path.join(cache, "a@0.9.0@@@1")), existsSync(path.join(cache, "a@1.0.0@@@1"))]).toEqual([false, true]);
  mkdirSync(path.join(cache, "a@0.8.0@@@1"));
  utimesSync(path.join(cache, "a@0.8.0@@@1"), old, old);
  expect(await pruneBunDaily([checkout], cache, t0 + 3_600_000, () => false)).toBe("");
  expect(existsSync(path.join(cache, "a@0.8.0@@@1"))).toBe(true);
});

test("lockfile and cache names parse the same way, and odd ones parse to nothing", () => {
  const keep = lockVersions(`"x": ["@alchemy.run/acme@2.0.0-beta.84", ""], "w": ["w@workspace:packages/w"], "p": { "optionalPeers": ["@alchemy.run/domain"] }`);
  expect([...keep]).toEqual(["@alchemy.run/acme@2.0.0-beta.84", "w@workspace:packages/w"]);
  expect(cacheKey("@alchemy.run/acme@2.0.0-beta.84@@@1")).toBe("@alchemy.run/acme@2.0.0-beta.84");
  expect([cacheKey("@T@24e5fbdaf51fd700@@@1"), cacheKey("accepts"), cacheKey("x.npm"), cacheKey("a@1.0.0@@hash@@@1")]).toEqual([undefined, undefined, undefined, undefined]);
});

// #5657: 50 folders a cut-off send-home left behind (no .git, forgotten by git), 400 MB each, that no rule removed
test("a half-deleted worktree folder an hour old goes after what runs in it ends; a live worktree and a fresh checkout stay", async () => {
  const repo = tmp();
  const git = (...a: string[]) => Bun.spawnSync(["git", "-C", repo, ...a], { stdout: "ignore", stderr: "ignore" });
  git("init", "-q", "-b", "main");
  writeFileSync(path.join(repo, "a.txt"), "a\n");
  git("add", ".");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "a");
  const trees = path.join(repo, WORKTREES);
  const live = path.join(trees, "live-1"), half = path.join(trees, "bolt-2fe0"), fresh = path.join(trees, "hiring-1");
  git("worktree", "add", "-q", "-b", "office/live-1", live);
  for (const d of [half, fresh]) mkdirSync(path.join(d, "apps/game"), { recursive: true });
  writeFileSync(path.join(half, "apps/game/main.ts"), Buffer.alloc(1 << 20));
  const old = (Date.now() - 2 * 3_600_000) / 1000;
  for (const d of [live, half]) utimesSync(d, old, old);

  const ended: string[] = [];
  const done = await sweepHalfGone(repo, true, async (d) => { ended.push(d); });
  expect(done.paths).toEqual([half]);
  expect(ended).toEqual([half]);
  expect(done.bytes).toBeGreaterThanOrEqual(1 << 20);
  expect([existsSync(half), existsSync(path.join(live, "a.txt")), existsSync(fresh)]).toEqual([false, true, true]);
});

test("a worker's folder of worktrees across repositories is not a half-deleted one, however old", async () => {
  const repo = tmp();
  const git = (...a: string[]) => Bun.spawnSync(["git", "-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdout: "ignore", stderr: "ignore" });
  git("init", "-q", "-b", "main");
  git("commit", "-q", "--allow-empty", "-m", "a");
  // its own repo's worktree one level down, and a second folder holding only another repository's
  const trees = path.join(repo, WORKTREES), ours = path.join(trees, "ws", "repo"), theirs = path.join(trees, "ws2", "other");
  git("worktree", "add", "-q", "-b", "office/ws", ours);
  mkdirSync(theirs, { recursive: true });
  writeFileSync(path.join(theirs, ".git"), "gitdir: elsewhere\n");
  for (const d of [ours, theirs]) writeFileSync(path.join(d, "uncommitted.txt"), "work\n");
  const old = (Date.now() - 2 * 3_600_000) / 1000;
  for (const d of ["ws", "ws2"]) utimesSync(path.join(trees, d), old, old);

  expect((await sweepHalfGone(repo, true, async () => {})).paths).toEqual([]);
  expect([ours, theirs].map((d) => existsSync(path.join(d, "uncommitted.txt")))).toEqual([true, true]);
});

// #5913: a remove cut off part way that kept its .git (git still lists it, every deleted file an "uncommitted change")
test("a listed worktree with only deleted files goes through git; one with work, one unpushed, a seated one and a fresh one stay", async () => {
  const root = tmp();
  const remote = path.join(root, "remote.git"), repo = path.join(root, "repo");
  const git = (dir: string, ...a: string[]) => Bun.spawnSync(["git", "-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdout: "ignore", stderr: "ignore" });
  Bun.spawnSync(["git", "init", "-q", "--bare", remote]);
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  for (const f of ["a.txt", "b.txt"]) writeFileSync(path.join(repo, f), `${f}\n`);
  git(repo, "add", ".");
  git(repo, "commit", "-qm", "a");
  git(repo, "remote", "add", "origin", remote);
  git(repo, "push", "-q", "origin", "main");
  const trees = path.join(repo, WORKTREES);
  const at = (n: string) => path.join(trees, n);
  const names = ["cut-1", "work-1", "ahead-1", "seated-1", "fresh-1", "running-1"];
  for (const n of names) { git(repo, "worktree", "add", "-q", "-b", `office/${n}`, at(n), "main"); rmSync(path.join(at(n), "a.txt")); }
  writeFileSync(path.join(at("work-1"), "new.ts"), "work");
  writeFileSync(path.join(at("ahead-1"), "b.txt"), "changed");
  git(at("ahead-1"), "commit", "-qam", "unpushed");
  rmSync(path.join(at("ahead-1"), "b.txt"));
  for (const n of names.filter((n) => n !== "fresh-1")) age(at(n));

  const ended: string[] = [];
  const run = Bun.spawn(["sleep", "60"], { cwd: at("running-1") });
  const done = await sweepHalfRemoved(repo, [at("seated-1")], true, async (d) => { ended.push(d); }).finally(() => run.kill());
  expect(done.paths).toEqual([at("cut-1")]);
  expect(ended).toEqual([at("cut-1")]);
  expect(names.map((n) => [n, existsSync(at(n))])).toEqual(names.map((n) => [n, n !== "cut-1"]));
  const listed = Bun.spawnSync(["git", "-C", repo, "worktree", "list"]).stdout.toString();
  expect(listed).not.toContain("cut-1");
});

// #5946: send-home keeps a worktree whose only changes are untracked files; the sweep saves them to rescue/<name>, then removes it
test("a worktree with only untracked files is pushed to rescue/<name> and removed; one holding an env file, or whose push fails, stays", async () => {
  const root = tmp();
  const remote = path.join(root, "remote.git"), repo = path.join(root, "repo");
  const git = (dir: string, ...a: string[]) => Bun.spawnSync(["git", "-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdout: "pipe", stderr: "ignore" }).stdout.toString().trim();
  Bun.spawnSync(["git", "init", "-q", "--bare", remote]);
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  writeFileSync(path.join(repo, "a.txt"), "a\n");
  git(repo, "add", ".");
  git(repo, "commit", "-qm", "a");
  git(repo, "remote", "add", "origin", remote);
  git(repo, "push", "-q", "origin", "main");
  const at = (n: string) => path.join(repo, WORKTREES, n);
  const names = ["scratch-1", "env-1"];
  for (const n of names) { git(repo, "worktree", "add", "-q", "-b", `office/${n}`, at(n), "main"); writeFileSync(path.join(at(n), "try.ts"), `// ${n}\n`); }
  writeFileSync(path.join(at("env-1"), ".env.local"), "TOKEN=x\n");
  for (const n of names) age(at(n));

  // origin unreachable: nothing pushed, so nothing removed
  expect((await sweepUntracked(repo, [], async () => {}, Date.now(), path.join(root, "nowhere.git"))).paths).toEqual([]);
  expect(names.map((n) => existsSync(at(n)))).toEqual([true, true]);

  const ended: string[] = [];
  const done = await sweepUntracked(repo, [], async (d) => { ended.push(d); });
  expect([done.paths, ended]).toEqual([[at("scratch-1")], [at("scratch-1")]]);
  expect(names.map((n) => existsSync(at(n)))).toEqual([false, true]);
  expect(git(remote, "show", "rescue/scratch-1:try.ts")).toBe("// scratch-1");
  expect(git(remote, "branch", "--list", "rescue/env-1")).toBe("");
});

// #6982: one git status per idle worktree, twice a sweep, was 23.5% of the office's time with 8 busy workers
test("a floor sweep reads every idle worktree's status from one child, and still keeps worktrees with real work", async () => {
  const repo = path.join(tmp(), "repo");
  const git = (dir: string, ...a: string[]) => Bun.spawnSync(["git", "-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdout: "ignore", stderr: "ignore" });
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  writeFileSync(path.join(repo, "a.txt"), "a\n");
  git(repo, "add", ".");
  git(repo, "commit", "-qm", "a");
  const at = (n: string) => path.join(repo, WORKTREES, n);
  const names = ["w-1", "w-2", "w-3", "w-4"];
  const old = (Date.now() - 2 * 3_600_000) / 1000;
  for (const n of names) { git(repo, "worktree", "add", "-q", "-b", `office/${n}`, at(n), "main"); writeFileSync(path.join(at(n), "a.txt"), "edited\n"); utimesSync(at(n), old, old); }

  const spawn = spyOn(Bun, "spawn");
  try {
    await sweepFloor(repo, []);
    const statuses = spawn.mock.calls.filter(([cmd]) => Array.isArray(cmd) && cmd.join(" ").includes(" status "));
    expect(statuses.length).toBe(1);
  } finally { spawn.mockRestore(); }
  expect(names.map((n) => existsSync(at(n)))).toEqual([true, true, true, true]);
});
