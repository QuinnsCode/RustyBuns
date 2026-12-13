// Who made an app's models, and under what licence. `bun run bake <app> --go` (scripts/bake.ts) writes
// `public/baked/credits.json` from each GLB's own metadata (glTF `asset.copyright`, `asset.extras`, XMP), with
// `apps/<app>/credits.json` filling in or overriding by file. The page reads it back through `creditsCommand`: a
// Cmd+K entry (and a WebMCP tool) that lists the credits in words. One guard for both ends.
import { arr, check, obj, opt, str, type Of } from "./guard.ts";

/** One model's credit. `author` and `license` are blank when nobody wrote them down yet. */
const CREDIT = {
  title: opt(str(200)),
  author: str(200, { dflt: "" }),
  license: str(200, { dflt: "" }),
  source: opt(str(500)),
};
export const isCredit = obj(CREDIT);
export type Credit = Of<typeof isCredit>;

/** A credits list: each baked file (its path under `public/`) and its credit. */
export const isCredits = obj({ files: arr(obj({ file: str(500), ...CREDIT }), 5000) });
export type Credits = Of<typeof isCredits>;

/** A credits list as lines a person reads: "Afanc by Jane Doe (CC-BY 4.0) <source>". */
export function creditLines(c: Credits): string {
  if (!c.files.length) return "No models to credit.";
  const line = (f: Credits["files"][number]) =>
    `${f.title ?? f.file}${f.author ? ` by ${f.author}` : ""}${f.license ? ` (${f.license})` : ""}${f.source ? ` ${f.source}` : ""}`;
  const missing = c.files.filter((f) => !f.author && !f.license).length;
  return [...c.files.map(line), ...(missing ? [`${missing} with no credit written down yet.`] : [])].join("\n");
}

/** The Cmd+K "Credits" entry for an app (a `Command` for `addCommands`; shaped, not typed, so this file stays shared):
 *  it fetches `url` (the bake's credits.json) and lists it. */
export function creditsCommand(url = "baked/credits.json", prefix = "app") {
  return {
    name: `${prefix}_credits`,
    title: "Credits",
    description: "Who made this game's models and under what licence, one per line.",
    annotations: { readOnlyHint: true },
    icon: "award",
    async execute() {
      const res = await fetch(url).catch(() => null);
      const list = res?.ok ? check(isCredits, await res.json().catch(() => null)) : null;
      return list ? creditLines(list) : "No credits list yet: the models haven't been baked.";
    },
  };
}
