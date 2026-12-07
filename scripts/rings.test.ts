import { expect, test } from "bun:test";
import { expressByOwner, previewApps, rangeLine, ringLines, rollbackCandidates, savesBuilds, versionFor, Versions, sinceLastGreen, soaked, soakedLanes, laneLine, type Commit, type LabelEvent, type Tested } from "./rings.ts";

const sha = (c: string) => c.repeat(40);
const [a, b, c, d] = ["a", "b", "c", "d"].map(sha) as [string, string, string, string];

test.each<[string, Tested[], { green?: string; shas: string[] }]>([
  // red at the head, two untested squash commits under it, then the green one
  ["red after a green", [{ sha: a, state: "FAILURE" }, { sha: b }, { sha: c }, { sha: d, state: "SUCCESS" }], { green: d, shas: [a, b, c] }],
  ["head is green", [{ sha: a, state: "SUCCESS" }, { sha: b, state: "FAILURE" }], { green: a, shas: [] }],
  ["an older red doesn't stop the walk", [{ sha: a, state: "FAILURE" }, { sha: b, state: "FAILURE" }, { sha: c, state: "SUCCESS" }], { green: c, shas: [a, b] }],
  ["no green in view", [{ sha: a, state: "FAILURE" }, { sha: b }], { shas: [a, b] }],
])("sinceLastGreen: %s", (_, history, want) => {
  expect(sinceLastGreen(history)).toEqual(want);
});

test.each([
  ["schedule", ".github/workflows/desktop-hourly.yml", true],
  ["pull_request_target", ".github/workflows/express.yml", true],
  ["pull_request", ".github/workflows/desktop-hourly.yml", false],
  ["push", ".github/workflows/other.yml", false],
])("a build is taken only from our build workflows: %s of %s", (event, path, ours) => {
  expect(savesBuilds({ event, path })).toBe(ours);
});

test("rangeLine links the compare view from the last green to the head", () => {
  expect(rangeLine("o/r", [{ sha: a, state: "FAILURE" }, { sha: b }, { sha: c, state: "SUCCESS" }]))
    .toBe(`Since the last green (ccccccc): 2 commits, https://github.com/o/r/compare/${c}...${a}`);
  expect(rangeLine("o/r", [{ sha: a, state: "FAILURE" }])).toBe("No green ring run in the last 1 commits; newest is aaaaaaa.");
});

const [e, f] = ["e", "f"].map(sha) as [string, string];
// main's newest first: a red head, a green, an untested one, a green, a red, a green
const line: Tested[] = [{ sha: a, state: "FAILURE" }, { sha: b, state: "SUCCESS" }, { sha: c }, { sha: d, state: "SUCCESS" }, { sha: e, state: "FAILURE" }, { sha: f, state: "SUCCESS" }];
test.each<[string, string | undefined, string[]]>([
  ["the ring is at a green: the older greens, skipping reds and untested", b, [d, f]],
  ["no ref yet: the newest green counts as current", undefined, [d, f]],
  ["the oldest green has nowhere to go", f, []],
  ["a SHA that scrolled out of view", "9".repeat(40), []],
])("rollbackCandidates: %s", (_, from, want) => {
  expect(rollbackCandidates(line, from)).toEqual(want);
});

test("versionFor: the Worker version a green commit deployed (#4519)", () => {
  const id = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;
  // wrangler's list, oldest first; tags are the start of the commit
  const versions = Versions([
    { id: id(1), annotations: { "workers/tag": f.slice(0, 12) } },
    { id: id(2), annotations: { "workers/tag": d.slice(0, 12) }, metadata: { created_on: "2026-12-06T00:00:00Z" } },
    { id: id(3) },
    { id: id(4), annotations: { "workers/tag": "dd" } },
    { id: id(5), annotations: { "workers/tag": d.slice(0, 12) } },
  ]);
  // the best candidate wins, and a redeploy of it means its newest version
  expect(versionFor([d, f], versions)).toEqual({ sha: d, id: id(5) });
  // a candidate never deployed falls through to the next
  expect(versionFor([b, f], versions)).toEqual({ sha: f, id: id(1) });
  // a short tag names no commit, an untagged version nothing
  expect(versionFor([b], versions)).toBeUndefined();
  // the wrong shape is refused, not guessed at
  expect(() => Versions([{ id: "not-a-version", annotations: {} }])).toThrow();
  expect(() => Versions({ id: id(1) })).toThrow();
});

const G = "SUCCESS", R = "FAILURE";
test.each<[string, Tested[], string | undefined]>([
  // newest first: the pick is the third green from the top of the newest streak (its own run and two after it)
  ["four greens: the third one", [{ sha: a, state: G }, { sha: b, state: G }, { sha: c, state: G }, { sha: d, state: G }], c],
  ["untested squash commits share a run", [{ sha: a, state: G }, { sha: b }, { sha: c, state: G }, { sha: d, state: G }], d],
  ["a red at the head: soak under it", [{ sha: a, state: R }, { sha: b, state: G }, { sha: c, state: G }, { sha: d, state: G }], d],
  ["a red breaks the streak", [{ sha: a, state: G }, { sha: b, state: G }, { sha: c, state: R }, { sha: d, state: G }, { sha: e, state: G }, { sha: f, state: G }], f],
  ["only two greens yet", [{ sha: a, state: G }, { sha: b, state: G }, { sha: c, state: R }], undefined],
])("soaked: %s", (_, history, want) => {
  expect(soaked(history, 3)).toBe(want);
});

test("previewApps: changed web apps with a vite build, all of them when shared code moved", () => {
  const builds = { "two-fronts": "vite build", "mythic-masters": "bun --bun vite build", "auto-rig": "vite build", "hello-world": "rustybuns build desktop" };
  const apps = ["two-fronts", "mythic-masters", "hello-world"];
  expect(previewApps(["apps/two-fronts/src/a.ts", "apps/auto-rig/x.ts", "apps/hello-world/y.ts", "notes/z.md"], builds, apps)).toEqual(["two-fronts"]);
  expect(previewApps(["packages/util/src/x.ts"], builds, apps)).toEqual(["mythic-masters", "two-fronts"]);
  expect(previewApps("all", builds, apps)).toEqual(["mythic-masters", "two-fronts"]);
});

// main, newest first, an hour apart: hourly went red on the head and green two commits down; daily took the fourth.
const now = Date.parse("2026-11-14T12:00:00Z");
const hour = (h: number) => new Date(now - h * 3600_000).toISOString();
const main: Commit[] = [a, b, c, d, e, f].map((s, i) => ({ sha: s, date: hour(i + 1), rings: {} }));
main[0]!.rings.hourly = { state: "FAILURE", at: hour(0.5) };
main[2]!.rings.hourly = { state: "SUCCESS", at: hour(2.5) };
main[3]!.rings.daily = { state: "SUCCESS", at: hour(3.5) };
test.each<[string, Record<string, string>, string[]]>([
  ["no refs yet: each ring sits at its newest green", {}, [
    "hourly  ccccccc   3h old (no ref)  red 30m ago aaaaaaa  2 waiting",
    "daily   ddddddd   4h old (no ref)  no red  1 waiting",
    "stable  not run yet",
  ]],
  ["the refs win over the newest green", { hourly: c, daily: f }, [
    "hourly  ccccccc   3h old  red 30m ago aaaaaaa  2 waiting",
    "daily   fffffff   6h old  no red  3 waiting",
    "stable  not run yet",
  ]],
  ["a ref older than the commits in view", { hourly: "9".repeat(40) }, [
    "hourly  9999999  older than main's last 6, red 30m ago aaaaaaa",
    "daily   ddddddd   4h old (no ref)  no red  ? waiting",
    "stable  not run yet",
  ]],
])("ringLines: %s", (_, refs, want) => {
  expect(ringLines(main, refs, now)).toEqual(want);
});

test("ringLines: an express sweep in flight gets its own line", () => {
  const flying: Commit[] = main.map((c) => ({ ...c, rings: { ...c.rings } }));
  flying[0]!.rings.daily = { state: "PENDING", at: hour(0.25) };
  expect(ringLines(flying, {}, now).at(-1)).toBe("express aaaaaaa  daily sweep running, started 15m ago");
  expect(ringLines(main, {}, now)).toHaveLength(3);
});

const labeled = (actor: string | null) => ({ event: "labeled", label: "express", actor });
test.each<[string, LabelEvent[], string[], boolean]>([
  ["the owner put it on", [labeled("QuinnsCode")], ["express"], true],
  ["someone else put it on", [labeled("drive-by")], ["express"], false],
  ["someone else re-labelled after the owner", [labeled("QuinnsCode"), { event: "unlabeled", label: "express", actor: "drive-by" }, labeled("drive-by")], ["express"], false],
  ["the owner took it off", [labeled("QuinnsCode"), { event: "unlabeled", label: "express", actor: "QuinnsCode" }], [], false],
  ["another label from the owner", [{ event: "labeled", label: "bug", actor: "QuinnsCode" }, labeled("drive-by")], ["bug", "express"], false],
])("expressByOwner: %s", (_, events, labels, want) => {
  expect(expressByOwner(events, labels, "quinnscode")).toBe(want);
});

const ok = "SUCCESS";
test.each<[string, Tested[], string | undefined]>([
  // newest first: c has 3 greens in a row (its own, b's, a's), so standby picks c
  ["fast PRs on top go after 1 green", [{ sha: a, state: ok, fast: true }, { sha: b, state: ok, fast: true }, { sha: c, state: ok }, { sha: d, state: ok }, { sha: e, state: ok }], a],
  ["a standby PR above holds the fast one back", [{ sha: a, state: ok, fast: true }, { sha: b, state: ok }, { sha: c, state: ok }], c],
  ["the fast pick takes the newest all-fast run", [{ sha: a, state: ok }, { sha: b, state: ok, fast: true }, { sha: c, fast: true }, { sha: d, state: ok, fast: true }, { sha: e, state: ok }, { sha: f, state: ok }], b],
  ["an untested standby commit under it blocks it", [{ sha: a, state: ok, fast: true }, { sha: b }, { sha: c, state: ok }, { sha: d, state: ok }], d],
  ["a red under a fast PR drops it to standby", [{ sha: a, state: ok, fast: true }, { sha: b, state: "FAILURE", fast: true }, { sha: c, state: ok }], undefined],
  ["nothing soaked and no fast PR", [{ sha: a, state: ok }], undefined],
  ["all fast with no standby pick in view", [{ sha: a, state: ok, fast: true }, { sha: b, fast: true }], a],
])("soakedLanes: %s", (_, history, want) => {
  expect(soakedLanes(history, 3, 1)).toBe(want);
});

test("laneLine counts each lane's open PRs", () => {
  expect(laneLine([{ labels: ["lane:fast"] }, { labels: ["lane:standby", "bug"] }, { labels: ["express", "lane:fast"] }, { labels: [] }]))
    .toBe("lanes   fast 2  standby 1  express 1  unscored 1  (open PRs)");
});
