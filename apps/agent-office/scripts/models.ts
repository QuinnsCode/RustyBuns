// The Claude models the hire dialog offers. Upstream v0.1.211 knows four aliases and names them as of its release;
// Claude Code has moved `fable` on to Fable 5.2 and `opus` to Opus 5.6 since. So the aliases get today's names, and
// the model each stood for before stays a choice of its own: its full id goes to `claude --model` as it is.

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
  EXPECTED,
]);

/** The same table in the client bundle (assets/ask-*.js), minified. */
export const claudeModelsClient = (js: string) => swap(js, "assets/ask-*.js", [
  ["[`fable`,`opus`,", "[`fable`,`claude-fable-5-1`,`opus`,`claude-opus-5-5`,"],
  ["e===`fable`||e===`opus`||", "e===`fable`||e===`claude-fable-5-1`||e===`opus`||e===`claude-opus-5-5`||"],
  ["fable:`Fable 5.1`,", "fable:`Fable 5.2`,\"claude-fable-5-1\":`Fable 5.1`,"],
  ["opus:`Opus 5.5`,", "opus:`Opus 5.6`,\"claude-opus-5-5\":`Opus 5.5`,"],
  EXPECTED,
]);
