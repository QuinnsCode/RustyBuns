// The lore corpus (content/lore/*.json, docs/LORE.md, docs/UNDERGROUND.md): every cryptid's papers pass their guard and
// name real things, and a bad paper is caught. docs/LORE.md is not checked here, so two PRs that add papers do not fight over it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readCorpus } from "../scripts/lore.ts";

setDefaultTimeout(30_000);

test("every lore file passes its guard and names real things", () => {
  expect(readCorpus().flatMap((r) => r.problems)).toEqual([]);
});

test("a tale not from the folk, a licence we may not show, a cryptid not in the roster and a made-up region are caught", () => {
  const dir = mkdtempSync(join(tmpdir(), "lore-"));
  const good = JSON.parse(readFileSync(join(import.meta.dir, "../content/lore/mothman.json"), "utf8"));
  good.docs[0].from = "deepcut";
  good.photos[0].license = "CC BY-NC 2.0";
  good.cave.region = "atlantis";
  writeFileSync(join(dir, "mothman.json"), JSON.stringify(good));
  writeFileSync(join(dir, "not-a-cryptid.json"), JSON.stringify({ ...good, id: "not-a-cryptid" }));
  writeFileSync(join(dir, "squonk.json"), JSON.stringify({ id: "squonk", fate: "eaten", docs: [], photos: [], ties: [] }));
  const p = readCorpus(dir).flatMap((r) => r.problems).join("\n");
  expect(p).toContain("a tale is the folk's own");
  expect(p).toContain("is not a licence we may show");
  expect(p).toContain('no region "atlantis"');
  expect(p).toContain("not-a-cryptid is not in the roster");
  expect(p).toContain("content/lore/squonk.json");
});
