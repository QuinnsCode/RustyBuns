import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../apps/codesplitter/scripts/mervin-board.ts";
import { chain, ME, OpenPr, overlaps, rollbacks, verdict } from "./preflight.ts";

const SHA = "a".repeat(40);
const pr = (number: number, headRefName: string, ...files: string[]): OpenPr => ({ number, title: `t${number}`, headRefName, headRefOid: SHA, files: files.map((path) => ({ path })) });

test("open PRs sharing a file are listed, most shared first; generated-only and your own PR are not clashes", () => {
  const prs = [
    pr(1, "a", "x.ts"),
    pr(2, "b", "x.ts", "y.ts"),
    pr(3, "c", "bun.lock", "z.ts"),
    pr(4, "me", "x.ts", "y.ts"),
    pr(5, "d", "unrelated.ts"),
  ];
  const r = overlaps(["x.ts", "y.ts", "bun.lock"], prs, "me");
  expect(r.clash.map((o) => o.pr)).toEqual([2, 1]);
  expect(r.generated.map((o) => o.pr)).toEqual([3]);
});

test("three open PRs tied by Merge after lines are a chain; a pair, or a line to a merged PR, is not", () => {
  const waits = (number: number, body = "") => ({ ...pr(number, `b${number}`, "x.ts"), body });
  // #6487's three: the first waits only on a PR that has merged, the others on each other. #9 is on its own.
  const tied = [waits(6497, "Merge after #6495, #6494, #6493"), waits(6495, "Merge after #6493, #6494"), waits(6493, "Merge after #6492"), waits(9)];
  expect(chain(tied)).toEqual([{ pr: 6493, after: [] }, { pr: 6495, after: [6493] }, { pr: 6497, after: [6495, 6493] }]);
  expect(chain([waits(1), waits(2, "Merge after #1"), waits(3, "Merge after #100")])).toEqual([]);
});

test("a gh row without its files list is refused, not read as no files", () => {
  expect(() => OpenPr({ number: 7, title: "t", headRefName: "b", headRefOid: SHA })).toThrow("files");
});

test("Mervin merges your branch after the open PR: same line is a card, a different stretch merges clean", () => {
  const dir = mkdtempSync(join(tmpdir(), "preflight-"));
  try {
    const git = (...a: string[]) => {
      const r = Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: dir });
      if (r.exitCode !== 0) throw new Error(r.stderr.toString());
      return r.stdout.toString().trim();
    };
    const commit = (files: Record<string, string>) => {
      for (const [f, t] of Object.entries(files)) writeFileSync(join(dir, f), t);
      git("add", "-A"); git("commit", "-qm", "c");
      return git("rev-parse", "HEAD");
    };
    const lines = (n: number, at: Record<number, string> = {}) => Array.from({ length: n }, (_, i) => at[i] ?? `line ${i}`).join("\n") + "\n";
    git("init", "-q", "-b", "main");
    const main = commit({ "a.ts": lines(20), "b.ts": lines(20) });
    const theirs = commit({ "a.ts": lines(20, { 2: "theirs" }), "b.ts": lines(20, { 2: "theirs" }) });
    git("checkout", "-q", main);
    const mine = commit({ "a.ts": lines(20, { 2: "mine" }), "b.ts": lines(20, { 17: "mine" }) });
    const v = verdict(run(dir, main, [
      { number: 9, title: "theirs", headRefOid: theirs, headRefName: "theirs" },
      { number: ME, title: "this branch", headRefOid: mine, headRefName: "me" },
    ]).board);
    expect(v.cards.map((f) => [f.path, f.after])).toEqual([["a.ts", [9]]]);
    expect([...v.settles, ...v.look]).toEqual([]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a branch reset onto a newer main from an old worktree is caught putting back the old copies; its own edits are not", () => {
  const dir = mkdtempSync(join(tmpdir(), "preflight-"));
  try {
    const git = (...a: string[]) => {
      const r = Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: dir });
      if (r.exitCode !== 0) throw new Error(r.stderr.toString());
      return r.stdout.toString();
    };
    const commit = (files: Record<string, string | null>, msg = "c") => {
      for (const [f, t] of Object.entries(files)) if (t === null) git("rm", "-q", f); else writeFileSync(join(dir, f), t);
      git("add", "-A"); git("commit", "-qm", msg);
      return git("rev-parse", "HEAD").trim();
    };
    git("init", "-q", "-b", "main");
    commit({ "a.ts": "a\n", "mine.ts": "m\n" });
    const steam = commit({ "steam.ts": "s\n", "a.ts": "a2\n" }, "Steam lane");
    // An honest branch off that main edits only its own file.
    git("checkout", "-q", "-b", "good");
    commit({ "mine.ts": "m2\n" });
    expect(rollbacks(git, "main", "good")).toEqual([]);
    // A worktree still on the old main, reset onto the new one and committed: steam.ts gone, a.ts back to "a".
    git("checkout", "-q", "-b", "stale", "main");
    commit({ "steam.ts": null, "a.ts": "a\n", "mine.ts": "m2\n" });
    expect(rollbacks(git, "main", "stale")).toEqual([
      { path: "a.ts", commit: steam, subject: "Steam lane" },
      { path: "steam.ts", commit: steam, subject: "Steam lane" },
    ]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// #7067: a stub `gh` on PATH. With no network preflight skips only the open-PR part and still stamps; a 404 still stops it.
test("GitHub not answering skips the open-PR check and still stamps; a 404 from GitHub still exits 2 with no stamp", () => {
  const dir = mkdtempSync(join(tmpdir(), "preflight-off-")), bin = mkdtempSync(join(tmpdir(), "gh-stub-"));
  try {
    const git = (...a: string[]) => Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: dir }).stdout.toString().trim();
    git("init", "-q", "-b", "main");
    writeFileSync(join(dir, "a.ts"), "1\n"); git("add", "-A"); git("commit", "-qm", "base");
    git("checkout", "-qb", "mine");
    writeFileSync(join(dir, "a.ts"), "2\n"); git("commit", "-qam", "change a");
    const stamp = join(dir, ".git", "rustybuns-preflight");
    const preflight = (err: string) => {
      writeFileSync(join(bin, "gh"), `#!/bin/sh\necho '${err}' >&2\nexit 1\n`);
      Bun.spawnSync(["chmod", "+x", join(bin, "gh")]);
      return Bun.spawnSync(["bun", join(import.meta.dir, "preflight.ts"), "--base", "main"], { cwd: dir, env: { ...process.env, PATH: `${bin}:${process.env.PATH}` }, stdout: "pipe", stderr: "pipe" });
    };
    const no = preflight("HTTP 404: Not Found (https://api.github.com/graphql)");
    expect(no.exitCode).toBe(2);
    expect(no.stdout.toString()).not.toContain("GitHub did not answer");
    expect(() => readFileSync(stamp, "utf8")).toThrow();
    const off = preflight("error connecting to api.github.com\ncheck your internet connection or https://githubstatus.com");
    expect(off.exitCode).toBe(0);
    expect(off.stdout.toString()).toContain("GitHub did not answer (gh pr list), so the open-PR overlap check was skipped");
    expect(readFileSync(stamp, "utf8")).toBe(`${git("rev-parse", "HEAD")} 0 \n`);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(bin, { recursive: true, force: true }); }
});

// #8451: four PRs in one night went red on CI's flakes check alone. The snippet carries a `zz` so this file passes the lint itself.
test("a plain sleep the branch adds to a test fails preflight and is named; one with its reason passes", () => {
  const dir = mkdtempSync(join(tmpdir(), "preflight-flaky-")), bin = mkdtempSync(join(tmpdir(), "gh-stub-"));
  try {
    const git = (...a: string[]) => Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: dir });
    writeFileSync(join(bin, "gh"), "#!/bin/sh\necho '[]'\n", { mode: 0o755 });
    const preflight = (line: string) => {
      writeFileSync(join(dir, "a.test.ts"), `old();\n${line.replace("zz", "")}\n`);
      git("add", "-A"); git("commit", "-qm", "a test");
      const r = Bun.spawnSync(["bun", join(import.meta.dir, "preflight.ts"), "--base", "main"], { cwd: dir, env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
      return { code: r.exitCode, out: r.stdout.toString() };
    };
    git("init", "-q", "-b", "main");
    writeFileSync(join(dir, "a.test.ts"), "old();\n"); git("add", "-A"); git("commit", "-qm", "base");
    git("checkout", "-qb", "mine");
    const bad = preflight("await Bun.zzsleep(500);");
    expect(bad.out).toContain("a.test.ts:2 sleep: wait for the thing itself, or say why: // sleep: <reason>");
    expect(bad.code).toBe(1);
    const good = preflight("await Bun.zzsleep(500); // sleep: the debounce under test is 400 ms");
    expect(good.out).not.toContain("Flaky waits");
    expect(good.code).toBe(0);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(bin, { recursive: true, force: true }); }
});
