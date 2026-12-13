// A cryptid's papers on its folio (#7798 round 10): bound, every paper, tie and credited picture is in the Book; only
// seen, the tale is, and the rest waits for the ink.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { folio } from "../src/compendium.ts";
import { Lore } from "../src/lore/corpus.ts";
import { esc } from "@rustybuns/util";
import { papersOf, sealedBy } from "../src/lore/papers.ts";
import { creature } from "../src/roster.ts";
import { CAVES } from "../src/world/caves.ts";

const hodag = Lore(JSON.parse(readFileSync(join(import.meta.dir, "../content/lore/hodag.json"), "utf8")));

test("a bound folio carries every paper, tie and credited picture; a seen one only the tale", () => {
  const page = folio(creature("hodag"), "bound", { tier: "common", member: null, item: 1, rests: "in these pages", papers: papersOf(hodag, false) });
  for (const d of hodag.docs) expect(page).toContain(`data-doc="${d.id}"`);
  for (const p of hodag.photos) expect(page).toContain(p.artist!);
  for (const t of hodag.ties) expect(page).toContain(t.how.replace(/'/g, "&#39;"));
  const seen = papersOf(hodag, true);
  expect(seen.match(/data-doc=/g)?.length).toBe(hodag.docs.filter((d) => d.kind === "tale").length);
  expect(seen).not.toContain("<img");
});

test("the slips go over both leaves: the hodag's song and pictures stand on the right, its file and memo on the left", () => {
  const page = papersOf(hodag, false);
  const right = page.slice(page.indexOf('class="stack r"'));
  const left = page.slice(page.indexOf('class="stack l"'), page.indexOf('class="stack r"'));
  expect(left).toContain('data-doc="quist-frame"');
  expect(left).toContain('data-doc="grist-frame"');
  expect(right).toContain('data-doc="frame-song"');
  expect(right).toContain("<img");
});

test("a bound mothman's Deepcut memo stays sealed until the bearer has been down cave 2, the tale open all along", () => {
  const mothman = Lore(JSON.parse(readFileSync(join(import.meta.dir, "../content/lore/mothman.json"), "utf8")));
  const cave = [...CAVES.values()].find((c) => c.n === 2)!;
  const memo = mothman.docs.find((d) => d.from === "deepcut")!, tale = mothman.docs.find((d) => d.kind === "tale")!;
  const before = folio(creature("mothman"), "bound", { tier: "common", member: null, item: 1, rests: "in these pages", papers: papersOf(mothman, false, sealedBy(mothman, [])) });
  expect(before).toContain(`data-doc="${tale.id}"`);
  expect(before).toContain(`data-doc="${memo.id}" data-sealed`);
  expect(before).toContain(cave.name.replace(/^The /, "the "));
  expect(before).not.toContain(esc(memo.text.split("\n")[0]!));
  expect(sealedBy(mothman, [cave.id])).toBeUndefined();
  const after = papersOf(mothman, false, sealedBy(mothman, [cave.id]));
  expect(after).not.toContain("data-sealed");
  expect(after).toContain(esc(memo.text.split("\n")[0]!));
});
