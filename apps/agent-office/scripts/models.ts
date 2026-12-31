// The Claude models the hire dialog offers. Upstream v0.1.211 knows four aliases and names them as of its release;
// Claude Code has moved all four on since (https://code.claude.com/docs/en/model-config). So the aliases get today's
// names, and Fable 5.1 and Opus 5.5 stay choices of their own: a full id goes to `claude --model` as it is.
// The cost panel's rates are patched here too, so a new model's name and its price change together.

/** Each target once in the file and swapped, or the build stops: a release that moved one needs a look. */
function swap(js: string, file: string, pairs: [from: string, to: string][]) {
  for (const [from, to] of pairs) {
    if (js.split(from).length !== 2) throw new Error(`Agent Office changed: the Claude models moved in ${file}: ${from}`);
    js = js.replace(from, () => to);
  }
  return js;
}

const EXPECTED: [string, string] = [
  "(expected fable, opus, sonnet or haiku)",
  "(expected fable, claude-fable-5-1, opus, claude-opus-5-5, sonnet or haiku)",
];

/** dist/server/shared/providers.js: the list, the check on a hire, and the names. */
export const claudeModelsServer = (js: string) => swap(js, "shared/providers.js", [
  ["['fable', 'opus',", "['fable', 'claude-fable-5-1', 'opus', 'claude-opus-5-5',"],
  ["value === 'fable' || value === 'opus' ||",
    "value === 'fable' || value === 'claude-fable-5-1' || value === 'opus' || value === 'claude-opus-5-5' ||"],
  ["fable: 'Fable 5.1',", "fable: 'Fable 5.2',\n    'claude-fable-5-1': 'Fable 5.1',"],
  ["opus: 'Opus 5.5',", "opus: 'Opus 5.6',\n    'claude-opus-5-5': 'Opus 5.5',"],
  ["sonnet: 'Sonnet 5.5',", "sonnet: 'Sonnet 5.6',"],
  ["haiku: 'Haiku 4.5',", "haiku: 'Haiku 5.5',"],
  EXPECTED,
]);

/** The same table in the client bundle (assets/ask-*.js), minified. */
export const claudeModelsClient = (js: string) => swap(js, "assets/ask-*.js", [
  ["[`fable`,`opus`,", "[`fable`,`claude-fable-5-1`,`opus`,`claude-opus-5-5`,"],
  ["e===`fable`||e===`opus`||", "e===`fable`||e===`claude-fable-5-1`||e===`opus`||e===`claude-opus-5-5`||"],
  ["fable:`Fable 5.1`,", "fable:`Fable 5.2`,\"claude-fable-5-1\":`Fable 5.1`,"],
  ["opus:`Opus 5.5`,", "opus:`Opus 5.6`,\"claude-opus-5-5\":`Opus 5.5`,"],
  ["sonnet:`Sonnet 5.5`", "sonnet:`Sonnet 5.6`"],
  ["haiku:`Haiku 4.5`", "haiku:`Haiku 5.5`"],
  EXPECTED,
]);

/**
 * dist/server/server/usage.js: what the cost panel and the daily budget charge, [input, output, cache read] in USD per
 * million tokens, from https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-12-30). First match wins.
 * Haiku 5.5 costs five times as much on a prompt over 100,000 tokens, cache included.
 */
export const claudeRates = (js: string) => swap(js, "server/usage.js", [
  ["[/fable-5-1|mythos-5-1/,", "[/fable-5-2|mythos-5-2/, [8, 40, 0.2]],\n    [/fable-5-1|mythos-5-1/,"],
  ["[/opus-5-5/,", "[/opus-5-[56]/,"],
  ["[/sonnet-5/,", "[/sonnet-5-[56]/, [2, 10, 0.1]],\n    [/sonnet-5/,"],
  ["[/haiku-4/,", "[/haiku-5-5/, [0.1, 0.5, 0.01]],\n    [/haiku-4/,"],
  ["function priceOf(model) {\n    const m = model.toLowerCase();",
    "function priceOf(model, prompt = 0) {\n    const m = model.toLowerCase();\n    if (prompt > 100_000 && /haiku-5-5/.test(m))\n        return [0.5, 2.5, 0.05];"],
  ["= priceOf(model);", "= priceOf(model, input + cacheWrite + cacheRead);"],
]);
