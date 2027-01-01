import { expect, test } from "bun:test";
import { bm25, bm25Index } from "../src/bm25.ts";

const ix = bm25Index([
  "Mythic Masters: the duel camera shakes on heavy hits",
  "Skate Tech Park: grinds on the sky rail",
  "Office: hire guard nudges a thin task once",
  "Skate Tech Park: rail grinds lean into the turn, grinds hold",
]);

test.each<[string, string, number[]]>([
  ["the nearest text shares the rare words", "duel camera", [0]],
  ["more of the query's words ranks higher", "skate grinds lean", [3, 1]],
  ["a text sharing no word is left out", "blender queue", []],
  ["a plural matches its singular", "grind", [3, 1]],
])("%s", (_, query, want) => {
  expect(bm25(ix, query).map((h) => h.doc)).toEqual(want);
});
