// A package.json as the CLI reads it: one guard for every place that opens one. A field of the
// wrong kind reads as missing, so a hand-edited or odd package.json never crashes a command.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { maybe, obj, raw, rec, str, type Of } from "@rustybuns/shell-bun/guard";

// min 0: "" is a real dependency range ("any version").
const text = str(10_000, { min: 0 });
const strings = maybe(rec(text));
const s = maybe(text);

export const Manifest = obj({
  name: s, version: s, main: s, module: s, exports: raw,
  dependencies: strings, devDependencies: strings, scripts: strings, engines: strings,
  workspaces: raw,
});
export type Manifest = Of<typeof Manifest>;

/** `v` read as a package.json; anything that isn't an object reads as an empty one. */
export const manifestOf = (v: unknown): Manifest => maybe(Manifest)(v) ?? {};

/** The package.json in `dir`, or null when it is missing or isn't JSON. */
export function readManifest(dir: string): Manifest | null {
  try { return manifestOf(JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))); } catch { return null; }
}

/** dependencies and devDependencies together, as name -> version. */
export const depsOf = (m: Manifest): Record<string, string> => ({ ...m.dependencies, ...m.devDependencies });

/** The workspace globs: `workspaces` as a list, or Yarn's `{ packages: [...] }`. */
export function workspacesOf(m: Manifest): string[] {
  const w = m.workspaces;
  const list = maybe(obj({ packages: raw }))(w)?.packages ?? w;
  return Array.isArray(list) ? list.filter((p): p is string => typeof p === "string") : [];
}
