import { expect, test } from "bun:test";
import { ghTrain, type PrNow, Train, type TrainGh } from "../src/train.ts";

// The journey of two PRs that pass alone but break together runs through the office: apps/agent-office/test/train.test.ts.
import { fakeGitHub } from "./fake-gh.ts";

function trainOn(fake: ReturnType<typeof fakeGitHub>) {
  const told: [number, string][] = [];
  const said: string[] = [];
  const train = new Train({ gh: fake.gh, tell: (pr, text) => (told.push([pr, text]), true), say: (l) => said.push(l) });
  const drive = async (max = 30) => { for (let i = 0; i < max && train.moving; i++) await train.step(); };
  return { train, told, said, drive };
}

test("an updated branch merges once its required check passes on the new head, not on the quick checks before it", async () => {
  const fake = fakeGitHub({ defines: ["A"], uses: [] });
  fake.open(1, { add: ["B"] });
  fake.open(2, { use: ["B"] });
  fake.open(3, { add: ["C"] });
  const { train, told, said, drive } = trainOn(fake);
  // GitHub also turns one merge away for its own reasons: the train looks again instead of giving up
  fake.refuse(1);
  for (const n of [1, 2, 3]) train.join(n);
  await drive();

  // 2 uses what 1 adds: it only passes once it is updated onto 1, and it merges on that head
  expect([1, 2, 3].map((n) => fake.prs.get(n)!.state)).toEqual(["MERGED", "MERGED", "MERGED"]);
  expect(said.filter((l) => l.includes("refused"))).toHaveLength(1);
  expect(told).toEqual([]);
  expect(fake.mainGreen()).toBe(true);
});

test("a fork's PR is never merged by the train", async () => {
  const fake = fakeGitHub({ defines: [], uses: [] });
  fake.open(1, { add: ["A"] });
  const train = new Train({ gh: { ...fake.gh, pr: async (n) => ({ ...(await fake.gh.pr(n)), fork: true }) } });
  train.join(1);
  await train.step();
  expect([train.spot(1)?.state, fake.prs.get(1)!.state]).toEqual(["pulled", "OPEN"]);
});

test("a check that fails on main too holds the line and tells one worker, then the line moves once main is fixed", async () => {
  const fake = fakeGitHub({ defines: [], uses: ["GONE"] });
  fake.open(1, { add: ["A"] });
  fake.open(2, { add: ["B"] });
  const { train, told, drive } = trainOn(fake);
  train.join(1);
  train.join(2);
  await drive(10);

  expect(train.line().map((s) => s.state)).toEqual(["main-red", "waiting"]);
  expect(told).toHaveLength(1);
  expect(told[0]![1]).toContain("main is red");

  fake.fixMain({ add: ["GONE"] });
  await drive();
  expect([fake.prs.get(1)!.state, fake.prs.get(2)!.state]).toEqual(["MERGED", "MERGED"]);
  expect(told).toHaveLength(1);
  expect(fake.mainGreen()).toBe(true);
});

test("a summary check that only shows once its lanes finish isn't a GitHub miss while they run past the quiet time (#6797)", async () => {
  let at = 0, checks: PrNow["checks"] = [];
  const merged: number[] = [];
  const gh: TrainGh = {
    pr: async () => ({ state: merged.length ? "MERGED" : "OPEN", head: "h1", base: "main", conflicts: false, checks }),
    behind: async () => ({ by: 0, tip: "m1" }),
    failingOn: async () => [],
    update: async () => {},
    merge: async (n) => { merged.push(n); },
    required: async () => ["apps"],
  };
  const train = new Train({ gh, now: () => at, quietMs: 5 * 60_000 });
  train.join(1);
  const look = async (min: number, now: PrNow["checks"]) => { at = min * 60_000; checks = now; await train.step(); return train.spot(1)?.state; };
  const lanes = (state: "pass" | "pending") => [1, 2, 3].map((n) => ({ name: `test agentworld ${n}/3`, state }));
  // [minute, checks on the head, what the train makes of it]
  const table: [number, PrNow["checks"], string | undefined][] = [
    [0, lanes("pending"), "checking"],
    [8, lanes("pending"), "checking"], // past quietMs, but lanes are running: apps is still to come
    [9, lanes("pass"), "checking"], // the lanes just finished: apps shows in a moment
    [10, [...lanes("pass"), { name: "apps", state: "pass" }], "merged"],
  ];
  const seen = [];
  for (const [min, now] of table) seen.push(await look(min, now));
  expect(seen).toEqual(table.map((r) => r[2]));
  expect(merged).toEqual([1]);
});

test("gh's rollup reads as the train's checks: a running check run (conclusion \"\") is pending, never dropped (#6797)", async () => {
  const view = (rollup: object[]) => async () => JSON.stringify({ state: "OPEN", headRefOid: "h1", baseRefName: "main", mergeable: "MERGEABLE", statusCheckRollup: rollup });
  // [what gh sends for one check, what the train makes of it]
  const table: [object, PrNow["checks"][number]][] = [
    [{ name: "lane", status: "IN_PROGRESS", conclusion: "" }, { name: "lane", state: "pending" }],
    [{ name: "queued", status: "QUEUED", conclusion: "" }, { name: "queued", state: "pending" }],
    [{ name: "typecheck", status: "COMPLETED", conclusion: "SUCCESS" }, { name: "typecheck", state: "pass" }],
    [{ name: "apps", status: "COMPLETED", conclusion: "FAILURE" }, { name: "apps", state: "fail" }],
    [{ context: "deploy", state: "PENDING" }, { name: "deploy", state: "pending" }],
  ];
  const { checks } = await ghTrain(view(table.map((r) => r[0])), "o/r").pr(1);
  expect(checks).toEqual(table.map((r) => r[1]));
});

test("a rate-limit answer makes the line wait for GitHub's reset, then the PR merges in its place (#6999)", async () => {
  const fake = fakeGitHub({ defines: [], uses: [] });
  fake.open(1, { add: ["A"] });
  let clock = Date.now();
  const reset = Math.ceil(clock / 1000) + 600;
  let limited = 1, asked = 0;
  const run = async (a: string[]) => {
    if (a[0] === "api" && a[1] === "rate_limit") return JSON.stringify({ resources: { core: { limit: 5000, used: 5000, remaining: 0, reset } } });
    asked++;
    if (a[0] === "pr" && a[1] === "view" && limited-- > 0) throw new Error("gh: API rate limit exceeded for user ID 1. If you reach out to GitHub Support for help, please include the request ID");
    return fake.run(a);
  };
  const said: string[] = [];
  const train = new Train({ gh: ghTrain(run, "o/r"), say: (l) => said.push(l), now: () => clock });
  train.join(1);
  await train.step();
  expect([train.spot(1)?.state, train.spot(1)?.why]).toEqual(["waiting", `rate limited until ${new Date(reset * 1000).toISOString().slice(11, 16)} UTC`]);

  // before the reset the line asks GitHub nothing
  const before = asked;
  clock += 300_000;
  await train.step();
  expect(asked).toBe(before);

  clock = reset * 1000 + 1;
  for (let i = 0; i < 10 && train.moving; i++) await train.step();
  expect([train.spot(1)?.state, fake.prs.get(1)!.state]).toEqual(["merged", "MERGED"]);
  expect(said.filter((l) => l.includes("rate limit"))).toHaveLength(1);
});

test("a rate_limit answer of the wrong shape waits a minute instead of guessing a reset", async () => {
  const { limitedUntil } = await import("../src/github-rate.ts");
  expect(await limitedUntil(async () => "{\"resources\":{\"core\":{\"reset\":\"soon\"}}}", 1000)).toBe(61_000);
});
