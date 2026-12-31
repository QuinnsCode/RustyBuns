// A question rarely uses an entry's own words: it bends them ("dodging"), or uses the short ones every player does ("xp").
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
