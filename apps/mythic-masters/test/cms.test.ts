// The owner rewrites the game's words in the editor (`bun run cms`): each save changes only those words, in the file they live in.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { script } from "../../../scripts/flow/words.ts";
import mythic from "../scripts/flow.ts";

const JSON_FILE = `{ "title": { "id": "a", "name": "Old \\"name\\"",  "go": "Go to {city}." },
  "people": [ { "id": "doc", "line": "Fight" }] }\n`;
const TS_FILE = `import x from "./not words.ts";
export const over = (foe: { name: string }, n: number) => {
  if (!foe) throw new Error("no such foe here");
  el.className = "note paper";
  return \`<p class="big">\${icon("map")} The \${foe.name} got away.</p><button title="Try it again">Fight</button>\${n > 1 ? "They all ran." : ""}\`;
};\n`;

function game() {
  const root = mkdtempSync(join(tmpdir(), "mm-cms-"));
  for (const d of ["src", "content"]) mkdirSync(join(root, d));
  writeFileSync(join(root, "index.html"), "<body>\n    <section id=\"title\">\n      <b>Press start</b>\n    </section>\n</body>\n");
  writeFileSync(join(root, "content/landing.json"), JSON_FILE);
  writeFileSync(join(root, "src/main.ts"), TS_FILE);
  return { at: (f: string) => readFileSync(join(root, f), "utf8"), cms: script(root, [{ id: "title", from: ["index.html#title", "content/landing.json#title"] }], { files: mythic.words.files }) };
}
const find = async (cms: ReturnType<typeof script>, text: string) => [...(await cms.words()).values()].flat().find((w) => w.text === text)!;

test("a screen shows its own words, and words no screen asked for are not lost", async () => {
  const words = await game().cms.words();
  expect(words.get("title")!.map((w) => w.text)).toEqual(["Press start", 'Old "name"', "Go to {city}."]);
  expect(words.get("unplaced")!.map((w) => w.text)).toEqual(["Fight", "The {foe.name} got away.", "Try it again", "Fight", "They all ran."]);
});

test("saving changes only those words: quotes, holes and the rest of the file stay as written", async () => {
  const { cms, at } = game();
  const name = await find(cms, 'Old "name"');
  expect(await cms.save(name.key, name.text, 'A "new" name\nin two lines', false)).toEqual({ ok: true, places: 1 });
  expect(at("content/landing.json")).toBe(JSON_FILE.replace('Old \\"name\\"', () => 'A \\"new\\" name\\nin two lines'));
  const away = await find(cms, "The {foe.name} got away.");
  expect(await cms.save(away.key, away.text, "`Gone.` {foe.name} ran for ${5}.", false)).toEqual({ ok: true, places: 1 });
  expect(at("src/main.ts")).toBe(TS_FILE.replace("The ${foe.name} got away.", () => "\\`Gone.\\` ${foe.name} ran for \\${5}."));
  expect((await find(cms, "`Gone.` {foe.name} ran for ${5}.")).key).toBe(away.key);
});

test("the same words can change everywhere at once", async () => {
  const { cms, at } = game(), fight = await find(cms, "Fight");
  expect(fight.twins).toBe(1);
  expect(await cms.save(fight.key, "Fight", "Have at it", true)).toEqual({ ok: true, places: 2 });
  expect([at("src/main.ts").includes(">Have at it<"), at("content/landing.json").includes('"Have at it"')]).toEqual([true, true]);
});

test("a save that would break the game, or write over a newer line, is refused and nothing changes", async () => {
  const { cms, at } = game(), away = await find(cms, "The {foe.name} got away."), city = await find(cms, "Go to {city}.");
  for (const [w, now] of [[away, "It got away."], [away, "<b>{foe.name}</b> left"], [away, "  "], [city, "Go to town."]] as const) expect((await cms.save(w.key, w.text, now, false)).ok).toBe(false);
  expect((await cms.save(city.key, "What it said yesterday {city}", "New {city}", false)).ok).toBe(false);
  expect([at("src/main.ts"), at("content/landing.json")]).toEqual([TS_FILE, JSON_FILE]);
});

test("every button on the game's own screens leads to a screen that exists, and every screen has words", async () => {
  const STEPS = mythic.steps, ids = new Set(STEPS.map((s) => s.id)), words = await script(join(import.meta.dir, ".."), STEPS, mythic.words).words();
  expect(STEPS.flatMap((s) => (s.to ?? []).filter((t) => !ids.has(t.id)).map((t) => `${s.id} > ${t.id}`))).toEqual([]);
  expect(ids.size).toBe(STEPS.length);
  expect(STEPS.filter((s) => !words.get(s.id)?.length).map((s) => s.id)).toEqual([]);
}, 30_000);
