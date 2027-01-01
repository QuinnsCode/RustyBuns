import { expect, setDefaultTimeout } from "bun:test";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { claudeModelsClient, claudeModelsServer } from "../scripts/models.ts";
import { askOf, read, unpackPinned, beforePinned, pinnedTest } from "./pinned.ts";

// the first run downloads the pinned release into .cache, as rustybunsify.ts does
setDefaultTimeout(30_000);

let pkg = "";
beforePinned(async () => { pkg = await unpackPinned(); });
const providers = () => path.join(pkg, "dist/server/shared/providers.js");

const MENU = [
  ["fable", "Fable 5.2"], ["claude-fable-5-1", "Fable 5.1"], ["opus", "Opus 5.6"], ["claude-opus-5-5", "Opus 5.5"],
  ["sonnet", "Sonnet 5.5"], ["haiku", "Haiku 4.5"],
];

pinnedTest("the server offers and takes each Claude model, and refuses a made-up one", async () => {
  const file = providers().replace(/\.js$/, ".patched.js");
  writeFileSync(file, claudeModelsServer(read(providers())));
  const { CLAUDE_MODELS, CLAUDE_MODEL_NAMES, isClaudeModel } = await import(file);
  expect(CLAUDE_MODELS.map((id: string) => [id, CLAUDE_MODEL_NAMES[id]])).toEqual(MENU);
  expect(MENU.every(([id]) => isClaudeModel(id))).toBe(true);
  expect(isClaudeModel("claude-opus-9-9")).toBe(false);
});

pinnedTest("the hire dialog's bundle lists the same models in the same order", () => {
  // the list, its check and its names, lifted out of the minified bundle
  const src = claudeModelsClient(read(askOf(pkg))).match(/var I=\[`fable`.*?function L\(e\)\{.*?\}var te=\{.*?\};/)![0];
  const { I, L, te } = new Function(`${src}return{I,L,te}`)();
  expect(I.map((id: string) => [id, te[id]])).toEqual(MENU);
  expect(MENU.every(([id]) => L(id))).toBe(true);
  expect(L("claude-opus-9-9")).toBe(false);
});

pinnedTest("a moved target fails loudly", () => {
  for (const [change, file] of [[claudeModelsServer, providers()], [claudeModelsClient, askOf(pkg)]] as const) {
    expect(() => change(change(read(file)))).toThrow(/Claude models moved/);
    expect(() => change("")).toThrow(/Claude models moved/);
  }
});
