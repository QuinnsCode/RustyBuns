// The compendium (compendium/, #8638) is entries written from the game's own data plus some by hand. A number that is gone,
// a file that moved, a new scene nobody named or two entries of one name shows up here.
import { expect, test } from "bun:test";
import { CRAFT_NAME, SHIP_NAME } from "../src/names.ts";
import { open } from "../../../scripts/compendium.ts";

test("every entry reads, points at something that is there, and has a name of its own", async () => {
  const { entries, problems } = await open("fleet-commander");
  expect(problems).toEqual([]);
  // A ship or a craft the player can meet is one they can ask about.
  const titles = new Set(entries.map((e) => e.title));
  const named = [...Object.values(SHIP_NAME), ...Object.values(CRAFT_NAME).flatMap((side) => Object.values(side))];
  expect(named.filter((n) => !titles.has(n))).toEqual([]);
});
