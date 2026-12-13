import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pushShots, shotsMarkdown } from "./pr-shots.ts";

test("shots push to a new shots branch and then onto it, and the PR body points at them (#5951)", () => {
  const bare = mkdtempSync(join(tmpdir(), "shots-bare-")), src = mkdtempSync(join(tmpdir(), "shots-src-"));
  const git = (...a: string[]) => Bun.spawnSync(["git", "-C", bare, ...a]).stdout.toString().trim();
  git("init", "-q", "--bare");
  const files = ["before.png", "after.png"].map((n) => join(src, n));
  for (const f of files) writeFileSync(f, f);

  pushShots(files, "golf/one", `file://${bare}`);
  pushShots(files.slice(1), "golf/two", `file://${bare}`);
  expect(git("ls-tree", "-r", "--name-only", "shots").split("\n")).toEqual(["golf/one/after.png", "golf/one/before.png", "golf/two/after.png"]);

  const md = shotsMarkdown("golf/one", files);
  expect(md).toContain("| before | after |");
  expect(md).toContain("/blob/shots/golf/one/after.png?raw=true");
  const jpg = shotsMarkdown("golf/one", [join(src, "speaker.jpg")]);
  expect(jpg).toContain("| speaker |");
  expect(jpg).toContain("/blob/shots/golf/one/speaker.jpg?raw=true");
  expect(jpg).not.toContain(".jpg.png");
  expect(() => pushShots(files, "golf/three", `file://${src}/nowhere`)).toThrow("could not push the shots");
});

test("eight probes pushing shots at once all land, nobody's folder dropped (#7450)", async () => {
  const bare = mkdtempSync(join(tmpdir(), "shots-bare-")), src = mkdtempSync(join(tmpdir(), "shots-src-"));
  const git = (...a: string[]) => Bun.spawnSync(["git", "-C", bare, ...a]).stdout.toString().trim();
  git("init", "-q", "--bare");
  const file = join(src, "after.png");
  writeFileSync(file, "after");
  const lib = join(import.meta.dir, "pr-shots.ts");
  const runs = Array.from({ length: 8 }, (_, i) => Bun.spawn(["bun", "-e",
    `import { pushShots } from ${JSON.stringify(lib)}; pushShots([${JSON.stringify(file)}], "race/${i}", ${JSON.stringify(`file://${bare}`)});`],
    { stdout: "ignore", stderr: "pipe" }));
  const codes = await Promise.all(runs.map((r) => r.exited));
  expect(codes).toEqual(Array(8).fill(0));
  const want = Array.from({ length: 8 }, (_, i) => `race/${i}/after.png`).sort();
  expect(git("ls-tree", "-r", "--name-only", "shots").split("\n").sort()).toEqual(want);
}, 60_000); // slow: eight bun processes race git pushes with a growing random back-off
