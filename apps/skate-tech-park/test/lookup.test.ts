// The compendium (compendium/, #8638) is entries written from the game's own data plus some by hand. A number that is gone,
// a file that moved, a park or a trick nobody described or two entries of one name shows up here.
import { expect, test } from "bun:test";
import { open } from "../../../scripts/compendium.ts";
import { GRIND_NAME, STALL_NAME } from "../src/grinds.ts";
import { PARKS } from "../src/levels/parks.ts";
import { TRICKS } from "../src/tricks.ts";

test("every entry reads, points at something that is there, and has a name of its own", async () => {
  const { entries, problems } = await open("skate-tech-park");
  expect(problems).toEqual([]);
  // Every trick and every national park is something a player can ask about.
  const titles = new Set(entries.map((e) => e.title.toLowerCase()));
  const tricks = [...Object.keys(TRICKS), ...Object.values(GRIND_NAME), ...Object.values(STALL_NAME)].map((t) => t.toLowerCase());
  expect(tricks.filter((t) => !titles.has(t))).toEqual([]);
  const places = entries.filter((e) => e.kind === "place").map((e) => `${e.title} ${e.text}`).join("\n");
  expect(PARKS.filter((p) => !places.includes(p.name)).map((p) => p.name)).toEqual([]);
});
