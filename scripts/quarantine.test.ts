// Quarantine (#7388) through the real wrapper: scripts/ci-test-count.ts runs a lane with QUARANTINE=true, a fake `gh`
// on PATH serves one open ci-blocker issue, and a fake test command prints bun's lines. Only the exit code and the
// annotations the job would show are checked.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { blockerMark } from "./ci-blockers.ts";
import { blockersIn } from "./quarantine.ts";

setDefaultTimeout(30_000);

const ROOT = join(import.meta.dir, "..");
const FLAKY = "test/a.test.ts › the room fills in";

/** A lane in a temp dir. `full` is what the run without --bail prints after the header. */
function lane(full: string) {
  const dir = mkdtempSync(join(tmpdir(), "quarantine-"));
  const issues = JSON.stringify([{ number: 42, body: `Red on 3 PRs.\n\n${blockerMark({ test: FLAKY, prs: [1, 2, 3] })}` }]);
  writeFileSync(join(dir, "issues.json"), issues);
  writeFileSync(join(dir, "gh"), `#!/bin/sh\ncat "${join(dir, "issues.json")}"\n`);
  writeFileSync(join(dir, "full.txt"), `${full}\n`);
  writeFileSync(join(dir, "run.sh"), [
    "#!/bin/sh",
    'echo "::group::test/a.test.ts:"',
    'case " $* " in *" --bail "*) echo "(fail) the room fills in [5.00ms]"; exit 1;; esac',
    `cat "${join(dir, "full.txt")}"`,
    `grep -q '^(fail)' "${join(dir, "full.txt")}" && exit 1`,
    "exit 0",
  ].join("\n"));
  chmodSync(join(dir, "gh"), 0o755);
  chmodSync(join(dir, "run.sh"), 0o755);
  return dir;
}

async function run(dir: string, changed = "") {
  const p = Bun.spawn(["bun", join(ROOT, "scripts/ci-test-count.ts"), `sh ${join(dir, "run.sh")} test --bail ./test/a.test.ts`], {
    cwd: dir,
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, QUARANTINE: "true", CHANGED_TESTS: changed, LANE: "", GITHUB_STEP_SUMMARY: "" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = await new Response(p.stdout).text();
  return { code: await p.exited, out };
}

describe("a test with an open ci-blocker issue", () => {
  test("fails no PR but its own: the lane reruns without --bail and passes with a warning", async () => {
    const { code, out } = await run(lane("(pass) the door opens [2.00ms]\n(fail) the room fills in [5.00ms]"));
    expect(out).toContain("title=quarantine::");
    expect(out).toContain("title=quarantined::test/a.test.ts › the room fills in is red on other PRs too (#42)");
    expect(code).toBe(0);
  });

  test("still fails the lane when the full run finds another failure", async () => {
    const { code, out } = await run(lane("(fail) the room fills in [5.00ms]\n(fail) the mixer comes up [3.00ms]"));
    expect(out).not.toContain("title=quarantined::");
    expect(code).toBe(1);
  });

  test("still fails a PR that edited the test file", async () => {
    const dir = lane("(fail) the room fills in [5.00ms]");
    const { code, out } = await run(dir, relative(ROOT, join(dir, "test/a.test.ts")));
    expect(out).not.toContain("title=quarantine");
    expect(code).toBe(1);
  });
});

test("an issue list of the wrong shape quarantines nothing", () => {
  expect(blockersIn([{ number: "42", body: blockerMark({ test: FLAKY, prs: [1] }) }])).toEqual([]);
  expect(blockersIn({ issues: [] })).toEqual([]);
  expect(blockersIn([{ number: 42, body: blockerMark({ test: FLAKY, prs: [1] }) }]).map((b) => b.issue)).toEqual([42]);
});
