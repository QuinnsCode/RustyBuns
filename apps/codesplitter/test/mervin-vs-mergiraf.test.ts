import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compare, judge } from "../scripts/mervin-vs-mergiraf.ts";

// A dozen git spawns plus Mervin's first merge (see mervin-corpus.test.ts, #3481).
setDefaultTimeout(30_000);

const sh = (dir: string, cmd: string) => {
  const r = Bun.spawnSync(["sh", "-c", cmd], { cwd: dir, env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } });
  if (r.exitCode > 1) throw new Error(r.stderr.toString());
  return r.stdout.toString().trim();
};

/** base / main / branch each add one line after `b = 2`: git conflicts, Mervin settles the branch's line first. */
function fight(dir: string, name: string, committed: string) {
  sh(dir, "git checkout -q main");
  writeFileSync(join(dir, name), "a = 1\nb = 2\nc = 3\n");
  sh(dir, `git add -A && git commit -qm 'base ${name}' && git checkout -qb pr-${name}`);
  writeFileSync(join(dir, name), "a = 1\nb = 2\nbranch = 5\nc = 3\n");
  sh(dir, "git commit -qam pr && git checkout -q main");
  writeFileSync(join(dir, name), "a = 1\nb = 2\nmain = 4\nc = 3\n");
  sh(dir, `git commit -qam main && git merge --no-ff -q pr-${name} -m merge || true`);
  writeFileSync(join(dir, name), committed);
  sh(dir, "git add -A && git commit -qm merge");
}

test("a clean merge that isn't what the person committed scores wrong, the one that is scores right, by language", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mervin-vs-mergiraf-"));
  sh(dir, "git init -q -b main && git commit -q --allow-empty -m root");
  fight(dir, "kept.rs", "a = 1\nb = 2\nbranch = 5\nmain = 4\nc = 3\n"); // what Mervin makes
  fight(dir, "flipped.rs", "a = 1\nb = 2\nmain = 4\nbranch = 5\nc = 3\n"); // the other order: Mervin's answer is wrong
  fight(dir, "asked.py", "a = 1\nb = 2\nmain = 4\nc = 3\n"); // in Python, which goes first is a card (#7151)
  const head = sh(dir, "git rev-parse HEAD");
  const r = await compare(dir, head, 10, 3000, false);
  const by = Object.fromEntries(r.pairs.map((p) => [p.path, p]));
  expect(by["kept.rs"]).toMatchObject({ lang: "Rust", mervin: "right", mergiraf: "not run" });
  expect(by["flipped.rs"]).toMatchObject({ lang: "Rust", mervin: "wrong" });
  expect(by["asked.py"]).toMatchObject({ lang: "Python", mervin: "card" });
  expect(judge(null, "x")).toBe("card");
  expect(judge("a\n\n\nb\n", "a\nb")).toBe("right"); // a blank line more or less is no other merge
});
