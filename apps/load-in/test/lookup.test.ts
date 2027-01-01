// The compendium (compendium/, #8638) is entries written from the game's own data plus some by hand. A number that is gone,
// a file that moved, a rung nobody described or two entries of one name shows up here.
import { expect, test } from "bun:test";
import { open } from "../../../scripts/compendium.ts";
import { LADDER } from "../src/tour.ts";

test("every entry reads, points at something that is there, and has a name of its own", async () => {
  const { entries, problems } = await open("load-in");
  expect(problems).toEqual([]);
  // Every rung of the tour is a place a player can ask about.
  const places = entries.filter((e) => e.kind === "place").flatMap((e) => e.see);
  expect(LADDER.filter((r) => !places.includes(`src/venues/${r.level.name}.ts`)).map((r) => r.name)).toEqual([]);
});
