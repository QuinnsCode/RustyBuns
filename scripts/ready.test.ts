import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { blockers } from "./after-line.ts";
import { CHECKS, stamped, withAfter } from "./ready.ts";

test.each([
  ["no line yet", "Fixes it.\n", [12, 34], [12, 34]],
  ["a line missing one", "Fixes it.\n\nMerge after #12\n\nMore.", [12, 34], [12, 34]],
  ["a PR the author named stays", "Merge after #7 and #12\n", [34], [7, 12, 34]],
] as const)("the body names every PR preflight found: %s", (_, body, after, want) => {
  const next = withAfter(body, [...after]);
  expect(blockers(next)).toEqual([...want]);
  expect(next.match(/merge after/gi)).toHaveLength(1);
  expect(withAfter(next, [...after])).toBe(next); // running it twice changes nothing
});

test("a body that needs no line is left alone", () => {
  expect(withAfter("Fixes it.\n", [])).toBe("Fixes it.\n");
  expect(withAfter("Merge after #12, #34\n", [34])).toBe("Merge after #12, #34\n");
});

test("preflight's stamp counts only for the commit it read", () => {
  expect(stamped("abc 0 12,34\n", "abc")).toEqual([12, 34]);
  expect(stamped("abc 0 \n", "abc")).toEqual([]);
  expect(stamped("abc 0 12\n", "def")).toBeNull();
});

test("every check it runs is one CI runs", () => {
  const ci = readFileSync(new URL("../.github/workflows/typecheck.yml", import.meta.url), "utf8");
  for (const [name, [file, ...args]] of Object.entries(CHECKS)) {
    const ran = ci.includes(`bun ${[file, ...args].join(" ")}`) || ci.includes(`bun run ${[name, ...args].join(" ")}`);
    expect({ name, ran }).toEqual({ name, ran: true });
  }
});
