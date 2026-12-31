import { expect, test } from "bun:test";
import path from "node:path";
import { notYoursWatch } from "../live/not-yours.ts";
import { spreadWatch, type Gh } from "../live/spread.ts";

// The repo itself, for which apps import which packages (scripts/ci-reach.ts reads the checkout it is given).
const ROOT = path.join(import.meta.dir, "../../..");
const NOW = Date.parse("2026-12-06T06:00:00Z");
const ago = (h: number) => new Date(NOW - h * 3600_000).toISOString();
const SLOW = "room setup > the stage loads its rigs";

/** A `gh run view --log-failed` log as Actions writes it: job, step, timestamp, then the line. */
const log = (...fails: string[]) => ["$ bun test test/room-setup.test.ts", ...fails.map((f) => `(fail) ${f} [240001.52ms]`), ` ${fails.length} fail`]
  .map((l) => `test fm-daw 1/3\tRun tests\t2026-12-06T05:00:00.0000000Z ${l}`).join("\n");

/** Recorded gh replies: two open PRs plus another one red on the slow test, its failed run, and each PR's files. */
function repo(files: Record<number, string>) {
  const prs = [{ number: 7250, headRefName: "office/other" }, { number: 7301, headRefName: "office/qcrm" }, { number: 7302, headRefName: "office/fm" }]
    .map((p) => ({ ...p, title: "Some feature", body: "" }));
  const runs = [
    { databaseId: 11, headBranch: "office/other", createdAt: ago(2), url: "https://x/runs/11" },
    { databaseId: 12, headBranch: "office/qcrm", createdAt: ago(1), url: "https://x/runs/12" },
    { databaseId: 13, headBranch: "office/fm", createdAt: ago(1), url: "https://x/runs/13" },
  ].map((r) => ({ event: "pull_request", headRepo: "o/r", repo: "o/r", ...r }));
  const logs: Record<string, string> = { 11: log(SLOW), 12: log(SLOW), 13: log("mixer > pans") };
  const calls: string[][] = [];
  const gh: Gh = async (_dir, args) => {
    calls.push(args);
    const [a, b, c] = args;
    if (a === "pr" && b === "list") return JSON.stringify(prs);
    if (a === "pr" && b === "view") return files[Number(c)] ?? "";
    if (a === "api") return JSON.stringify(b!.includes("apps.yml") ? runs : []);
    if (a === "run" && b === "view") return logs[c!] ?? "";
    if (a === "issue" && b === "list") return JSON.stringify([{ number: 7300, title: `CI: ${SLOW} fails on 3 PRs`, body: "" }]);
    throw new Error(`unexpected gh ${args.join(" ")}`);
  };
  return { watch: notYoursWatch({ gh, watch: spreadWatch(gh, () => NOW) }), calls };
}

const files = (...paths: string[]) => JSON.stringify({ files: paths.map((p) => ({ path: p, additions: 1, deletions: 0 })) });

test("a red test the PR didn't touch and another PR shares is not yours; one only this PR breaks is", async () => {
  const { watch, calls } = repo({ 7301: files("apps/qcrm/src/deal.ts"), 7302: files("apps/fm-daw/src/mixer.ts") });
  expect(await watch.verdict(ROOT, 7301, [{ job: "test fm-daw 1/3", tests: [SLOW] }], "RustyBuns"))
    .toBe(`${SLOW} is not yours (red on #7250 too; #7301 changes nothing test fm-daw 1/3 tests; #7300), don't rerun or fix it`);
  expect(await watch.verdict(ROOT, 7302, [{ job: "test fm-daw 1/3", tests: ["mixer > pans"] }], "RustyBuns")).toBe("yours: nothing else is red on it");
  expect(watch.lines()).toEqual(["RustyBuns #7302 red: yours", `RustyBuns #7301 red: 1 of 1 not yours (${SLOW})`]);
  // it only reads: nothing rerun, commented, filed or merged
  expect(calls.filter(([a, b]) => !(["pr list", "pr view", "run view", "issue list"].includes(`${a} ${b}`) || a === "api"))).toEqual([]);
});

test("a gh reply in the wrong shape gives no verdict, never a 'not yours'", async () => {
  const { watch } = repo({ 7301: JSON.stringify({ files: [{ name: "apps/qcrm/src/deal.ts" }] }) });
  expect(await watch.verdict(ROOT, 7301, [{ job: "test fm-daw 1/3", tests: [SLOW] }], "RustyBuns")).toBeUndefined();
  expect(watch.lines()).toEqual([]);
});
