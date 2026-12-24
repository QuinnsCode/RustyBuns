// The Journal is one page the Book never stops writing: what happened to you, what it said, and what you said back, in
// the order it came. New ink goes in at the foot and the older lines slide up (main.ts `scribe`). No DOM here.
import type { Happening } from "./happenings.ts";
import type { Journey } from "./journey.ts";
import type { Talk } from "./book.ts";

export type Told = NonNullable<Journey["told"]>[number];
/** How many lines the save keeps. */
export const KEPT = 80;
export function keepTold(j: Journey, t: Told) { j.told = [...(j.told ?? []), { ...t, line: t.line.slice(0, 400) }].slice(-KEPT); }

export type Entry = { at: number | null; line: string } & ({ by: Told["by"] } | { by: "page"; kind: Happening["kind"] });
/** The page, oldest first: the happenings (as happenings.ts gives them, newest first) with what was said between them. */
export function living(log: readonly Happening[], told: readonly Told[]): Entry[] {
  const page: Entry[] = [...log].reverse().map((h) => ({ at: h.at, by: "page", kind: h.kind, line: h.line }));
  const said = [...told].sort((a, b) => a.at - b.at);
  for (const t of said) { let i = page.length; while (i > 0 && (page[i - 1]!.at ?? -1) > t.at) i--; page.splice(i, 0, t); }
  return page;
}

/** The beats the story turns on: the Book opens itself for these, and does not shut until you answer. The rest only
 *  buzz, and you may leave them. */
const STORY: ReadonlySet<Talk["beat"]> = new Set(["last-stone", "trail-end", "mythic", "leader", "contacts"]);
export const mustAnswer = (t: Pick<Talk, "beat">) => STORY.has(t.beat);

/** What it writes after you when you shut it on a question. */
const SHRUGS = [
  "You shut me in the middle of a question. I have written that down.",
  "No answer. I will put: rude.",
  "Fine. I was only making conversation. I have four hundred years of it saved up.",
  "I heard that. That was my own cover.",
];
export const shrugOf = (n: number) => SHRUGS[n % SHRUGS.length]!;
/** What it writes when you try to shut it on a question that matters. */
export const BALK = "No. Answer me first. I have a very strong spine.";
