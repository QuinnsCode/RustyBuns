// The starter game (apps/starter-game in Rusty Buns): a new game's first files, under its own name. Both makers of a
// new game use it: `bun run new-game <id>` (scripts/new-game.ts) copies the folder into apps/, and POST
// /api/github/starter digs the folder up from GitHub into a codeSplitter repo. Each renames the same four words.
// Plain functions, no imports: the Worker and the script both run it.

/** Where the starter lives on GitHub, and the folder in it. */
export const STARTER = { repo: "QuinnsCode/RustyBuns", folder: "apps/starter-game" };

/** The starter's own id, window handle, title and page-command prefix (`starter_game_how_to_play`), as they appear in its files. */
const FROM = { id: "starter-game", handle: "starterGame", title: "Starter Game", prefix: "starter_game" } as const;

export interface StarterNames { id: string; handle: string; title: string; prefix: string }

/** A game id: lowercase letters and digits, single dashes between, 3 to 40 long (eqosys's listing id, and a repo name). */
export const GAME_ID = /^(?=.{3,40}$)[a-z0-9]+(-[a-z0-9]+)*$/;

/** `rocket-golf` as its window handle (`rocketGolf`), its page-command prefix (`rocket_golf`) and, with no title given, its title (`Rocket Golf`). Null for a bad id. */
export function starterNames(id: string, title?: string): StarterNames | null {
  if (!GAME_ID.test(id)) return null;
  const words = id.split("-");
  const up = (w: string) => w[0]!.toUpperCase() + w.slice(1);
  const camel = words[0] + words.slice(1).map(up).join("");
  // A handle is a name on `window` (and a prefix starts a tool name), so one that would start with a digit (3d-golf) gets a word in front.
  const lead = /^\d/.test(id) ? "game" : "";
  return { id, handle: lead ? `${lead}${camel}` : camel, title: title?.trim().slice(0, 60) || words.map(up).join(" "), prefix: (lead ? `${lead}_` : "") + words.join("_") };
}

/** The files a rename reads: text ones, by extension. Everything else is copied as it is. */
const TEXT = /\.(ts|tsx|js|json|jsonc|html|css|md|txt)$/;

/** One starter file's text under the new game's names; a file that isn't text comes back as it was. */
export function renameStarter(path: string, text: string, n: StarterNames): string {
  if (!TEXT.test(path)) return text;
  const named = text.replaceAll(FROM.title, n.title).replaceAll(FROM.handle, n.handle).replaceAll(FROM.id, n.id).replaceAll(FROM.prefix, n.prefix);
  return path === "package.json" ? standalone(named) : path === "README.md" ? makersReadme(named) : named;
}

/**
 * The starter's README as the maker's own repo reads it (#6989): its `<!-- monorepo -->` … `<!-- /monorepo -->` parts
 * (notes for us, in the Rusty Buns repo) dropped, and its `<!-- maker` … `-->` parts shown in their place.
 */
export function makersReadme(md: string): string {
  return md.replace(/^<!-- monorepo\b[^\n]*-->\n[\s\S]*?^<!-- \/monorepo -->\n/gm, "").replace(/^<!-- maker\n([\s\S]*?)^-->\n/gm, "$1").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "\n");
}

// A new game installs in its own repo, outside the monorepo (#6842). npm has @rustybuns/cli and shell-bun only up to
// 0.1.11, and no @rustybuns/util or ui at all, until the owner publishes 0.1.12 (rustybuns-manual#60). So a copy pins
// the two that are there to 0.1.11, and takes util and ui from tarballs packed into the starter's vendor/ folder
// (`bun run new-game --vendor` repacks them). Once 0.1.12 is on npm: return the text unchanged here (or delete
// standalone and VENDOR), delete apps/starter-game/vendor and the --vendor step in scripts/new-game.ts.
/** The packed packages a new game's package.json points at, from its own folder. */
export const VENDOR = { "@rustybuns/util": "vendor/rustybuns-util.tgz", "@rustybuns/ui": "vendor/rustybuns-ui.tgz" } as const;
/** The versions a new game asks npm for, where the starter's workspace ones aren't published yet. */
const PINNED = { "@rustybuns/cli": "0.1.11", "@rustybuns/shell-bun": "0.1.11", "@rustybuns/util": `file:./${VENDOR["@rustybuns/util"]}` } as const;

/** The starter's package.json as one that installs on its own: PINNED versions, and ui (util's dependency) overridden to its tarball. */
export function standalone(pkg: string): string {
  let out = pkg;
  for (const [name, spec] of Object.entries(PINNED)) out = out.replace(new RegExp(`("${name}": )"[^"]*"`), `$1"${spec}"`);
  const ui = `"@rustybuns/ui": "file:./${VENDOR["@rustybuns/ui"]}"`;
  return out.includes(ui) ? out : out.replace(/"overrides": \{\n(\s*)/, (m, pad: string) => `${m}${ui},\n${pad}`);
}

/** Where a game's eqosys client lives in the starter, from the game's folder. */
export const EQOSYS_FILE = "src/eqosys.ts";

/** The game's id in eqosys, as its src/eqosys.ts names it (`export const APP = "rocket-golf"`), or null. */
export const eqosysApp = (text: string) => /^export const APP = "([a-z0-9-]{3,40})";$/m.exec(text)?.[1] ?? null;

/** src/eqosys.ts with SIGN_IN_FROM set to `origin`, or null when it isn't the starter's empty list any more (the maker set it already). */
export function signInFrom(text: string, origin: string): string | null {
  const empty = /^export const SIGN_IN_FROM: string\[\] = \[\];$/m;
  return empty.test(text) ? text.replace(empty, `export const SIGN_IN_FROM: string[] = [${JSON.stringify(origin)}];`) : null;
}

/** Whether a starter file is renamed at all (text), so a copier knows to decode it. */
export const isStarterText = (path: string) => TEXT.test(path);
