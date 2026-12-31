// A question rarely uses an entry's own words: it bends them ("dodging"), uses the short ones every player does ("xp"), or
// calls the thing something else ("monster"). And "who is Gary" means the entry called Gary, not one of the many about him.
import { expect, test } from "bun:test";
import { compendium, readEntries } from "../src/compendium.ts";

const { entries } = readEntries(`
## Dodge
\`mechanic\`

Safe for a moment.

## Experience
\`mechanic\`

What a win gives.

## Guard
\`mechanic\`

Cuts a blow down.
`);

test("a question finds its entry when its words are bent or short", () => {
  const book = compendium(entries), first = (q: string) => book.ask(q)[0]?.title;
  expect(first("how does dodging work")).toBe("Dodge");
  expect(first("is guarding worth it")).toBe("Guard");
  expect(first("who gets the xp")).toBe("Experience");
});

test("a question finds its entry by another word for it, when the game says they are the same", () => {
  expect(compendium(entries).ask("can I block")).toEqual([]);
  expect(compendium(entries, [["guard", "block"]]).ask("can I block")[0]?.title).toBe("Guard");
});

test("an entry asked for by its whole name comes before the ones about it", () => {
  const { entries: tapes } = readEntries("## Gary and the cedar water\n`story` · also: Gary's documentary\n\nGary films a tape.\n\n## Gary at the sandbar film\n`story` · also: Gary's documentary\n\nGary films a tape.\n\n## Gary\n`person` · also: cameraman, tapes\n\nA voice one region ahead, making a film about the woods.\n\n## Dodge\n`mechanic`\n\nSafe for a moment.\n\n## Guard\n`mechanic`\n\nCuts a blow down.\n");
  expect(compendium(tapes).ask("who is Gary")[0]?.title).toBe("Gary");
});
