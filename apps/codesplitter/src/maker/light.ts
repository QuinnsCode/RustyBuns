// Whether your agent is here, from what the server has seen and nothing else: a key was made, and that key was used (its
// last use is stamped where every call that carries it is let in, tokens.ts). Silence never reads as "here". Pure: no
// page, no clock of its own.

/** The key your agent works with, as the server knows it: when it was made, when it was last used, when it stops. Null: there is none. */
export interface Key { made: number; heard: number | null; expires: number }
/** none: no key out. waiting: a key is out and nothing has used it. help: still nothing after a minute. here: used just now. quiet: used, but not lately. */
export type Light = "none" | "waiting" | "help" | "here" | "quiet";

export const HELP_MS = 60_000, QUIET_MS = 10 * 60_000;

export const light = (k: Key | null, now: number): Light =>
  !k || k.expires <= now ? "none"
  : k.heard !== null ? (now - k.heard < QUIET_MS ? "here" : "quiet")
  : now - k.made < HELP_MS ? "waiting" : "help";

/** The first things to try, as the game's own guide lists them (apps/starter-game/AGENTS.md, "Three good first asks"): the bold words
 *  in quotes under a heading that says so. None once a maker has taken that part out. */
export function asksIn(guide: string): string[] {
  const part = /^##[^\n]*first asks[^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/im.exec(guide)?.[1] ?? "";
  return [...part.matchAll(/\*\*"([^"\n]{3,80})"\*\*/g)].slice(0, 3).map((m) => m[1]!.replace(/\.$/, ""));
}
