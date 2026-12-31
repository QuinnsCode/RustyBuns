import { expect, setDefaultTimeout } from "bun:test";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { claudeModelsClient, claudeModelsServer, claudeRates } from "../scripts/models.ts";
import { askOf, read, unpackPinned, beforePinned, pinnedTest } from "./pinned.ts";

// the first run downloads the pinned release into .cache, as rustybunsify.ts does
setDefaultTimeout(30_000);

let pkg = "";
beforePinned(async () => { pkg = await unpackPinned(); });
const providers = () => path.join(pkg, "dist/server/shared/providers.js");
const usage = () => path.join(pkg, "dist/server/server/usage.js");

const MENU = [
  ["fable", "Fable 5.2"], ["claude-fable-5-1", "Fable 5.1"], ["opus", "Opus 5.6"], ["claude-opus-5-5", "Opus 5.5"],
  ["sonnet", "Sonnet 5.6"], ["haiku", "Haiku 5.5"],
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

// USD per million tokens, from https://platform.claude.com/docs/en/about-claude/pricing
const PUBLISHED: [model: string, tokens: number, input: number, write5m: number, write1h: number, read: number, output: number][] = [
  ["claude-fable-5-2", 50_000, 8, 10, 16, 0.2, 40],
  ["claude-fable-5-1", 50_000, 10, 12.5, 20, 0.25, 50],
  ["claude-opus-5-6", 50_000, 4, 5, 8, 0.2, 20],
  ["claude-opus-5-5", 50_000, 4, 5, 8, 0.2, 20],
  ["claude-opus-5", 50_000, 5, 6.25, 10, 0.5, 25],
  ["claude-sonnet-5-6", 50_000, 2, 2.5, 4, 0.1, 10],
  ["claude-sonnet-5", 50_000, 2, 2.5, 4, 0.2, 10],
  ["claude-haiku-5-5", 25_000, 0.1, 0.125, 0.2, 0.01, 0.5], // four kinds of input: a prompt of exactly 100,000
  ["claude-haiku-5-5", 25_001, 0.5, 0.625, 1, 0.05, 2.5],
  ["claude-haiku-4-5", 50_000, 1, 1.25, 2, 0.1, 5],
];

pinnedTest("a worker's session costs what Anthropic publishes for its model", async () => {
  const file = usage().replace(/\.js$/, ".patched.js");
  writeFileSync(file, claudeRates(read(usage())));
  const { newTracker, scanTracker, trackerUsage } = await import(file);
  for (const [model, n, input, write5m, write1h, cacheRead, output] of PUBLISHED) {
    // the transcript the office reads, one message with n tokens of each kind
    const transcript = path.join(pkg, `${model}-${n}.jsonl`);
    writeFileSync(transcript, `${JSON.stringify({ type: "assistant", message: { id: "m1", model, usage: {
      input_tokens: n, output_tokens: n, cache_read_input_tokens: n,
      cache_creation_input_tokens: 2 * n, cache_creation: { ephemeral_1h_input_tokens: n },
    } } })}\n`);
    const tracker = Object.assign(newTracker(), { transcript });
    scanTracker(tracker);
    expect(trackerUsage(tracker).cost, `${model}, ${n} of each`).toBeCloseTo(n * (input + write5m + write1h + cacheRead + output) / 1e6, 8);
  }
});

pinnedTest("a moved target fails loudly", () => {
  for (const [change, file] of [[claudeModelsServer, providers()], [claudeModelsClient, askOf(pkg)], [claudeRates, usage()]] as const) {
    expect(() => change(change(read(file)))).toThrow(/Claude models moved/);
    expect(() => change("")).toThrow(/Claude models moved/);
  }
});
