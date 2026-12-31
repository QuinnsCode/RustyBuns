import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answer, compendium } from "../packages/util/src/compendium.ts";
import { open, score } from "./compendium.ts";

const made: string[] = [];
afterAll(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
const game = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), "compendium-"));
  made.push(dir);
  for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
  return dir;
};

test("a question gets the entry that answers it, with its number from the game's code", async () => {
  const { entries, problems } = await open(game({
    "facts.ts": "export const facts = { dodge: { safe: 14 } };\nexport const pages = () => '## Kelpie\\n`creature`\\n\\nA horse that drowns its rider.';\n",
    "mechanics.md": "# Mechanics\n\n## Dodge roll\n`mechanic` · also: evade · see: scripts/compendium.ts#open\n\nSafe for {dodge.safe} frames.\n\n- Used by: two games\n\n## Guard\n`mechanic`\n\nHolds off a jab.\n",
  }));
  expect(problems).toEqual([]);
  const [best] = compendium(entries).ask("can I evade a hit");
  expect(best && answer(best)).toBe("## Dodge roll (mechanic)\nSafe for 14 frames.\n\n- Used by: two games\nsee: scripts/compendium.ts#open");
  expect(score(entries, [{ q: "horse", want: ["kelpie"] }, { q: "evade", want: ["guard"] }])).toMatchObject({ of: 2, first: 1, three: 1, missed: [{ got: ["dodge-roll"] }] });
});

test.each<[string, string, string]>([
  ["a number the code no longer has", "## A\n`mechanic`\n\nTakes {dodge.gone} frames.", "a.md: A: {dodge.gone} isn't in facts.ts"],
  ["a file that moved", "## A\n`mechanic` · see: src/gone.ts\n\nText.", "a.md: A: src/gone.ts isn't there"],
  ["a name the file no longer has", "## A\n`mechanic` · see: scripts/help.ts#nothingLikeThis\n\nText.", "a.md: A: scripts/help.ts#nothingLikeThis isn't there"],
  ["a ruling with no date", "## A\n`ruling`\n\nNo stripes.", "a.md: A: a ruling needs its date (ruled: 2026-12-25)"],
  ["an entry too long to be an answer", `## A\n\`lore\`\n\n${"word ".repeat(121)}`, "a.md: A: 121 words, over 120: cut it or split it"],
  ["a title used twice", "## A\n`lore`\n\nOne.\n\n## A\n`lore`\n\nTwo.", '"A" is the title of two entries'],
])("the check catches %s", async (_, text, want) => {
  expect((await open(game({ "a.md": text }))).problems).toEqual([want]);
});
