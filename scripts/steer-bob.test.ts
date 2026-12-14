import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { takeModel } from "./steer-bob.ts";

test("a wrong-shaped model file fetched from Bob never replaces the one here", () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "steer-bob-")), "steer-model.json");
  writeFileSync(file, "the model here\n");
  for (const text of ["not json", JSON.stringify({ version: 1, merged: "trees", beats: 1 }), JSON.stringify({ version: 2 })]) {
    expect(takeModel(text, file)).toBe("Bob's model file is the wrong shape: kept the one here");
  }
  expect(readFileSync(file, "utf8")).toBe("the model here\n");
});
