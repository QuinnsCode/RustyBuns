import { expect, test } from "bun:test";
import { addedLines, flakes } from "./flake-lint.ts";

// This file is a changed test file too, so its own bad snippets carry a `zz` the lint doesn't match; `src` strips it.
const src = (...lines: string[]) => lines.join("\n").replaceAll("zz", "");
const all = (text: string) => new Set(text.split("\n").map((_, i) => i + 1));
const rules = (path: string, text: string, added = all(text)) => flakes([{ path, text, added }]).map((f) => `${f.rule}:${f.line}`);

test("plain sleeps are caught, a reasoned one and a real wait are not", () => {
  expect(rules("a.test.ts", src(
    "await Bun.zzsleep(500);",
    "await zzsleep(200);",
    "await new Promise((r) => zzsetTimeout(r, 100));",
    "await Bun.zzsleep(300); // sleep: the debounce under test is 250 ms",
    "await server.ready;",
  ))).toEqual(["sleep:1", "sleep:2", "sleep:3"]);
});

test("a browser test's own polling loop is caught, until() is not", () => {
  const head = 'import { until } from "../../scripts/zzchrome.ts";';
  expect(rules("apps/x/test/page.test.ts", src(head,
    "for (;;) {",
    "  if (await tab.eval(\"window.ready\")) break;",
    "  await Bun.zzsleep(100); // sleep: shown here only to make the loop a poll",
    "}",
    'await until(tab, "window.ready === true");',
  ))).toEqual(["own-poll:2"]);
  // the same loop outside a browser test is left to the sleep rule
  expect(rules("b.test.ts", src("while (!done) {", "  await new Promise((r) => zzsetTimeout(r, 50));", "}"))).toEqual(["sleep:2"]);
});

test("a time limit over 30 s needs a slow: reason", () => {
  expect(rules("c.test.ts", src(
    "zzsetDefaultTimeout(60_000);",
    "test(\"boots\", async () => {}, { zztimeout: 2 * 60 * 1000 });",
    "}, 45000);",
    "}, 90_000); // slow: builds the desktop bundle",
    "zzsetDefaultTimeout(30_000);",
  ))).toEqual(["long-limit:1", "long-limit:2", "long-limit:3"]);
});

test("only added lines of test files count", () => {
  const text = src("await Bun.zzsleep(500);", "await Bun.zzsleep(500);");
  expect(rules("d.test.ts", text, new Set([2]))).toEqual(["sleep:2"]);
  expect(rules("src/d.ts", text)).toEqual([]);
  const diff = ["+++ b/d.test.ts", "@@ -1,0 +2,2 @@", "+x", "+y", "@@ -9 +11 @@", "+z", "+++ b/e.ts", "@@ -3,2 +3,0 @@"].join("\n");
  expect([...addedLines(diff)].map(([p, s]) => [p, [...s]])).toEqual([["d.test.ts", [2, 3, 11]], ["e.ts", []]]);
});
