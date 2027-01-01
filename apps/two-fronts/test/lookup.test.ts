// The compendium (compendium/, #8638) is entries written from the game's own data plus some by hand. A number that is gone,
// a file that moved, a card or a kind of ground nobody described or two entries of one name shows up here.
import { expect, test } from "bun:test";
import { open } from "../../../scripts/compendium.ts";
import { GALAXIES } from "../src/war/galaxy.ts";
import { CARD_NAMES } from "../src/war/rules.ts";

test("every entry reads, points at something that is there, and has a name of its own", async () => {
  const { entries, problems } = await open("two-fronts");
  expect(problems).toEqual([]);
  // Every map and every card is something a player can ask about.
  const titles = new Set(entries.map((e) => e.title));
  const asked = [...Object.values(GALAXIES).map((g) => `${g.name}: the map`), ...Object.values(CARD_NAMES).map((n) => `${n} card`)];
  expect(asked.filter((t) => !titles.has(t))).toEqual([]);
});
