import { expect, test } from "bun:test";
import { copies, creep, fresh, growth, print, slower, unloaded, type File, type Finding, type Open } from "./vitamins.ts";

const f = (path: string, size: number, sha = path): File => ({ path, size, sha });
const DIR = "apps/mythic-masters", NOW = Date.parse("2026-12-31T00:00:00Z");
const week = [f(`${DIR}/src/a.ts`, 1e6), f(`${DIR}/test/a.test.ts`, 2e5), f(`${DIR}/docs/a.jpg`, 5e7), f(`${DIR}/public/a.glb`, 1e7)];
const swap = (path: string, size: number) => week.map((x) => (x.path === path ? { ...x, size } : x));
const issue = (number: number, title: string, over: Partial<Open> = {}): Open => ({ number, title, body: "b".repeat(100), updatedAt: "2026-12-30T00:00:00Z", authorAssociation: "OWNER", comments: [], ...over });
const look = (open: Open[], opened: Open[] = [], closed: Open[] = []) => creep(open, opened, closed, ["mythic-masters", "fm-daw"], {}, NOW);
/** What a run says, and what the next run with nothing changed says. */
const twice = (all: Finding[]) => { const one = fresh(all, {}); return [print(one.say), print(fresh(all, one.told).say)]; };

test("a jump in each of the three areas says one line, and nothing the second time", () => {
  const pictures = growth(week, swap(`${DIR}/docs/a.jpg`, 6e7), () => [8667]);
  expect(twice(pictures)).toEqual([["[mythic-masters] review pictures grew 10.0 MB in 7 days, the game 0 KB. Move them to the private shots branch. Most from https://github.com/QuinnsCode/RustyBuns/pull/8667"], []]);
  const tests = growth(week, swap(`${DIR}/test/a.test.ts`, 3e5));
  expect(twice(tests)).toEqual([["[mythic-masters] tests grew 100 KB in 7 days, 50.0%, and its code 0.0%. Merge or delete the ones that overlap."], []]);
  const opened = look([], [1, 2, 3].map((n) => issue(n, "Mythic: more"))).filter((x) => x.app !== "repo");
  expect(twice(opened)).toEqual([["[mythic-masters] 3 issues opened and 0 closed in 7 days, 0 open. The aim is 0: close, merge or finish some. https://github.com/QuinnsCode/RustyBuns/issues"], []]);
});

test("the game may grow; only its copies and files nothing names are off", () => {
  expect(growth(week, [...week, f(`${DIR}/public/new.glb`, 9e7), f(`${DIR}/src/b.ts`, 5e5)])).toEqual([]);
  expect(copies([...week, f(`${DIR}/public/b.glb`, 1e7, `${DIR}/public/a.glb`)])[0]!.items).toEqual([`${DIR}/public/b.glb`]);
  const art = ["named.glb", "stem.glb", "dir/any.glb", "other/lost.glb"].map((p) => f(`${DIR}/public/${p}`, 1e5));
  expect(unloaded("mythic-masters", art, 'load("/named.glb"); const k = ["stem"]; load(`/dir/${k}.glb`); const other = 1;')[0]!.items).toEqual([`${DIR}/public/other/lost.glb`]);
});

test("a slower suite speaks up; an old test timed for the first time doesn't", () => {
  const was = new Map([["fm-daw", { "test/a.test.ts": 60_000 }]]), now = new Map([["fm-daw", { "test/a.test.ts": 61_000, "test/b.test.ts": 90_000 }]]);
  expect(slower(was, now)[0]!.text).toContain("takes 91 s longer than 7 days ago (151 s). Most from https://github.com/QuinnsCode/RustyBuns/blob/main/apps/fm-daw/test/b.test.ts");
  expect(slower(was, now, (_, file) => file === "test/b.test.ts")).toEqual([]);
});

test("issues: a climb at its target, a month untouched, and text that keeps growing; a stranger's score counts for nothing", () => {
  const said = (body: string, who = "OWNER") => [{ body, createdAt: "2026-12-30T00:00:00Z", authorAssociation: who }];
  const all = look([
    issue(1, "Mythic hill climb to 7/10", { comments: said("Score: 7.5/10 (target 7)") }),
    issue(2, "Mythic hill climb to 8/10", { comments: said("Score: 9/10 (target 8)", "NONE") }),
    issue(3, "Qollab: old", { updatedAt: "2026-11-01T00:00:00Z" }),
    issue(4, "Cut the docs", { comments: said("x".repeat(7000)) }),
  ]);
  expect(all.map((x) => [x.key, x.items])).toEqual([["mythic-masters:climbs", ["1"]], ["fm-daw:stale", ["3"]], ["repo:text", ["4"]]]);
});

test("said once: a quarter worse, or one more issue, says it again", () => {
  const at = (size: number, items: string[] = []): Finding => ({ key: "a:tests", app: "a", text: "t", weight: 1, size, items });
  const { told } = fresh([at(100, ["1"])], {});
  expect([at(120, ["1"]), at(130, ["1"]), at(100, ["1", "2"])].map((x) => fresh([x], told).say.length)).toEqual([0, 1, 1]);
  // Creeping up never resets what was last said.
  expect(fresh([at(120, ["1"])], told).told["a:tests"]!.size).toBe(100);
});
