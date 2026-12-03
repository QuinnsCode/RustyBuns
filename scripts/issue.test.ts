import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { saveCopy } from "../apps/agent-office/live/issue-copy.ts";
import { BODY, COMMENT, brief, cut, tidy, type Issue } from "./issue.ts";

const issue = (over: Partial<Issue> = {}): Issue => ({
  number: 3046, title: "Spike: a party kit", state: "OPEN", url: "https://github.com/QuinnsCode/RustyBuns/issues/3046", createdAt: "2026-10-31T04:00:00Z", updatedAt: "2026-11-01T05:00:00Z",
  body: "<!-- template -->\nFirst paragraph.\n\n\n\n## Why\n\nBecause.", author: { login: "QuinnsCode" }, labels: [{ name: "manual run" }], assignees: [], closedByPullRequestsReferences: [{ number: 3112 }],
  comments: [], ...over,
});

test("the brief is a header, the tidied body and the last three comments, each cut", () => {
  const long = Array.from({ length: 40 }, (_, i) => `Paragraph ${i} of the body, long enough to matter here.`).join("\n\n");
  const comments = Array.from({ length: 5 }, (_, i) => ({ author: { login: `u${i}` }, createdAt: `2026-11-0${i + 1}T00:00:00Z`, body: i === 4 ? "w ".repeat(COMMENT) : `comment ${i}` }));
  const out = brief(issue({ body: long, comments })).join("\n");
  expect(out.split("\n")[0]).toBe("#3046 OPEN Spike: a party kit");
  expect(out.split("\n")[1]).toBe("  by QuinnsCode 2026-10-31, updated 2026-11-01, labels manual run, closed by #3112, 5 comments");
  expect(out).toContain("Paragraph 0 of the body");
  expect(out).not.toContain("Paragraph 39");
  expect(out).toMatch(/… \d+ more characters \(--full\)/);
  expect(out).toContain("… 2 earlier comments (--full)");
  expect(out).not.toContain("-- u0 ");
  expect(out).toContain("-- u2 2026-11-03\ncomment 2");
  expect(out).toContain("-- u4 2026-11-05\n" + "w ".repeat(COMMENT).slice(0, COMMENT - 1).trimEnd());
  expect(out.length).toBeLessThan(BODY + 3 * COMMENT + 600);
  const full = brief(issue({ body: long, comments }), true).join("\n");
  expect(full).toContain("Paragraph 39");
  expect(full).toContain("-- u0 ");
  expect(full).not.toContain("--full");
});

test("the body loses HTML comments and runs of blank lines; a short one is whole", () => {
  expect(tidy(issue().body)).toBe("First paragraph.\n\n## Why\n\nBecause.");
  expect(cut("short", 100)).toBe("short");
  expect(cut("one two three four five six", 12)).toBe("one two\n… 20 more characters (--full)");
});

test("with gh failing, `bun run issue` prints the local copy with the time it was taken, and says when the copy doesn't parse (#7069)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "rb-issue-copy-"));
  writeFileSync(path.join(dir, "gh"), "#!/bin/sh\necho 'error connecting to api.github.com' >&2\nexit 1\n");
  chmodSync(path.join(dir, "gh"), 0o755);
  const copy = path.join(dir, "copy.json");
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, RUSTYBUNS_ISSUE_COPY: copy };
  const run = () => spawnSync("bun", [path.join(import.meta.dir, "issue.ts"), "3046"], { encoding: "utf8", env });
  // as the board saves it: gh issue list's open issues, each cut to its last 20 comments
  const at = new Date(2026, 11, 3, 14, 5).getTime();
  const comments = Array.from({ length: 25 }, (_, k) => ({ author: { login: "a" }, createdAt: "2026-12-03T00:00:00Z", body: `comment ${k}` }));
  process.env.RUSTYBUNS_ISSUE_COPY = copy;
  try { saveCopy(dir, JSON.stringify([issue({ comments })]), at); } finally { delete process.env.RUSTYBUNS_ISSUE_COPY; }
  const out = run();
  expect(out.status).toBe(0);
  const today = new Date().toDateString() === new Date(at).toDateString();
  expect(out.stdout.split("\n").slice(0, 2)).toEqual([`GitHub didn't answer: from the copy taken at 14:05${today ? "" : " on 2026-12-03"}`, "#3046 OPEN Spike: a party kit"]);
  expect(out.stdout).toContain(", 20 comments");
  expect(out.stdout).toContain("comment 24");
  // a copy that doesn't parse: GitHub's error and what's wrong with the copy, never a crash
  writeFileSync(copy, "{ not json");
  const bad = run();
  expect(bad.status).toBe(1);
  expect(bad.stdout).toBe(`#3046: error connecting to api.github.com; and the local issue copy (${copy}) isn't JSON\n`);
});
