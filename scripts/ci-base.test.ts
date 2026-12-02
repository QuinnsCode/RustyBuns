import { expect, test } from "bun:test";
import { pickBase } from "./ci-base.ts";

test.each([
  ["a PR's merge commit diffs against main as merged in", ["main-now", "pr-head"], "pr-head", "main-then", "main-now"],
  ["a plain commit keeps the PR's base", ["parent"], "pr-head", "main-then", "main-then"],
  ["no PR base diffs against the root commit", ["parent"], "", "", "root"],
] as const)("%s", (_, parents, head, base, want) => {
  expect(pickBase([...parents], head, base, "root")).toBe(want);
});
