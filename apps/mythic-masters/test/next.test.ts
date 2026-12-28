import { expect, test } from "bun:test";
import { CASES, hear } from "../src/cases.ts";
import { bind, clearSection, loadJourney, newJourney, sections, wound } from "../src/journey.ts";
import { next, recap, usesOf } from "../src/next.ts";
import { REGIONS } from "../src/regions.ts";
import { creature } from "../src/roster.ts";

const PINES = REGIONS[0]!, TRAIL = sections(PINES);

test("a new game, a save mid-region, a reload: the Book recaps where you are and the objective moves on after the keeper", () => {
  const j = newJourney(["hodag", "squonk", "jackalope"], 1000)!;
  expect(next(j)).toMatchObject({ kind: "keeper", n: 1, k: 0 });
  expect(next(j).line).toContain(TRAIL[0]!.name);

  // four stones in, a wild one bound on the way, then saved and loaded back as the page does it
  for (let k = 0; k < 4; k++) clearSection(j, 1, k);
  bind(j, "champ", 9, `${TRAIL[3]!.name}, ${PINES.name}`, 2000);
  const back = loadJourney(JSON.stringify(j))!;
  const lines = recap(back);
  expect(lines.length).toBe(3);
  expect(lines[0]).toContain(PINES.name);
  expect(lines[0]).toContain(TRAIL[4]!.name);
  expect(lines[1]).toContain("Champ");
  expect(lines[2]).toContain(next(back).line);

  // beat the keeper at the fifth stone: the objective is the sixth's keeper now, and the recap says so
  const before = next(back);
  clearSection(back, 1, 4);
  expect(next(back)).not.toEqual(before);
  expect(next(back)).toMatchObject({ kind: "keeper", n: 1, k: 5 });
  expect(recap(back)[1]).toContain(TRAIL[4]!.name);
});

test("the trail's corners: a flat line-up, the mythic, the gorge that wants a flier, the Book's notes on a line-up", () => {
  const j = newJourney(["hodag", "squonk", "jackalope"])!;
  for (const m of j.party) wound(m, 0);
  expect(next(j).kind).toBe("heal");
  for (const m of j.party) wound(m, 1);
  for (let k = 0; k < 11; k++) clearSection(j, 1, k);
  // the lair is empty until its case is solved (#8224): the case comes first, then the mythic
  expect(next(j)).toMatchObject({ kind: "case", n: 1, k: 11 });
  expect(next(j).line).toContain("what it is, when it walks and where it sleeps");
  // and it names the next place that can help: the city, then the mine a kilometre off the road
  expect(next(j).line).toContain("Quillpoint");
  // the card in the corner has room for what to do, not for all of it (on a phone it covered you and the run button)
  expect(next(j).short).toBe("Somebody in Quillpoint knows. Ask.");
  expect(next(j).line).toEndWith(next(j).short!);
  for (const c of CASES.get(1)!.clues) if (!c.at.startsWith("cave:")) hear(j, 1, c.id);
  expect(next(j).line).toContain("the old bog-iron mine");
  hear(j, 1, "swim");
  expect(next(j)).toMatchObject({ kind: "mythic", n: 1, k: 11 });
  clearSection(j, 1, 11);
  // the Devil got away: the next region's gorge needs a flier, or the third along the road opens first
  const n = next(j);
  expect(n.n).not.toBe(1);
  if (n.kind === "flier") expect(n.line).toContain(REGIONS[1]!.name);
  expect(usesOf(creature("champ"))).toContain("water");
  // two starters of one archetype on one page each write their own note
  expect(usesOf(creature("jackalope"))).not.toBe(usesOf(creature("squonk")));
});
