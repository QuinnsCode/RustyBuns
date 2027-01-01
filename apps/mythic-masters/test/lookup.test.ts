// The compendium (compendium/, #8638) is entries written from the game's own data plus a few by hand. A creature, a rule
// or a constant that changes under it shows up here: a number that is gone, a file that moved, two entries of one name.
import { expect, test } from "bun:test";
import { ROSTER } from "../src/roster.ts";
import { open } from "../../../scripts/compendium.ts";

test("every entry reads, points at something that is there, and has a name of its own", async () => {
  const { entries, problems } = await open("mythic-masters");
  expect(problems).toEqual([]);
  // A creature added to the roster has its entry the same day.
  const creatures = new Set(entries.filter((e) => e.kind === "creature").map((e) => e.title));
  expect(ROSTER.filter((c) => !creatures.has(c.name)).map((c) => c.id)).toEqual([]);
});
