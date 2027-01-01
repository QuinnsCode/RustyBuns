import { expect, test } from "bun:test";
import { readBest } from "../src/best.ts";

test("a save gives its best scores back, and a damaged one loses only what is damaged", () => {
  expect(readBest(JSON.stringify({ 1: 4200, 3: 900 }))).toEqual({ 1: 4200, 3: 900 });
  for (const broken of [null, "", "{\"1\":42", "null", "[]", "\"oops\"", "7"]) expect(readBest(broken)).toEqual({});
  expect(readBest(JSON.stringify({ 1: 4200, 2: "oops", 3: null, 4: -5, 99: 10, "<b>": 1 }))).toEqual({ 1: 4200 });
});
