// A game's compendium: what its mechanics do, its story, its places and people, and what its owner has ruled, as short
// entries in plain markdown kept in the game's own repo, and a word search over them (bm25.ts) that a person's page and
// an agent both use, offline. Pure: text in, entries out. `bun run compendium` (scripts/compendium.ts) reads the files.
//
//   ## Dodge roll
//   `mechanic` · also: dash, evade · see: src/fight.ts, content/moves.json · ruled: 2026-12-25
//
//   A roll is safe for {dodge.safe} frames, then slow for {dodge.slow}.
//
// `also` is what else people call it, `see` the files it describes. A number in braces comes from the game's own code
// (facts.ts beside the entries), so it can't go stale. A `ruling` needs its date. A gap is an `open` entry: a question
// for the owner, never a guess. A `piece` is a card on the shelf of game parts (#8636): lines for When, Feel and Wrong.
import { bm25, bm25Index, tokens } from "./bm25.ts";

export const KINDS = ["mechanic", "story", "lore", "place", "person", "creature", "ruling", "piece", "open"] as const;
export type Kind = (typeof KINDS)[number];
const kindOf = (s: string | undefined) => KINDS.find((k) => k === s);

/** One entry. `id` is its title as a slug ("Dodge roll" is `dodge-roll`), one of a kind in a game. */
export interface Entry { id: string; title: string; kind: Kind; also: string[]; see: string[]; ruled?: string; text: string }
/** Values out of the game's code by name, in as many levels as they need: `{ dodge: { safe: 14 } }` fills `{dodge.safe}`. */
export interface Facts { [name: string]: string | number | Facts }

/** An entry's most words: three of them are an answer, and an answer has to stay cheap to read. */
export const WORDS_MAX = 120;

const slug = (title: string) => title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const list = (s: string | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

function fact(facts: Facts, name: string): string | undefined {
  let at: string | number | Facts | undefined = facts;
  for (const key of name.split(".")) at = typeof at === "object" && Object.hasOwn(at, key) ? at[key] : undefined;
  return at === undefined || typeof at === "object" ? undefined : String(at);
}

/** The entries in one markdown file, and everything wrong with it in words an agent can act on. Text before the first
 *  `##` is the file's own note. An entry with a problem is still read, as far as it goes. */
export function readEntries(markdown: string, facts: Facts = {}): { entries: Entry[]; problems: string[] } {
  const entries: Entry[] = [], problems: string[] = [];
  for (const part of markdown.split(/^## /m).slice(1)) {
    const [title = "", ...rest] = part.trim().split("\n"), body = rest.join("\n").trim(), [head = "", ...lines] = body.split("\n");
    const [first = "", ...fields] = head.split("·").map((s) => s.trim()), kind = kindOf(/^`(\w+)`$/.exec(first)?.[1]);
    const say = (what: string) => { problems.push(`${title}: ${what}`); };
    if (!kind) { say(`the line under the title starts with its kind, one of ${KINDS.map((k) => `\`${k}\``).join(" ")}`); continue; }
    const field = new Map(fields.map((f): [string, string] => { const i = f.indexOf(":"); return [f.slice(0, i), f.slice(i + 1).trim()]; }));
    for (const k of field.keys()) if (!["also", "see", "ruled"].includes(k)) say(`no field called "${k}" (also, see, ruled)`);
    const text = lines.join("\n").trim().replace(/\{([\w.-]+)\}/g, (whole, name: string) => {
      const v = fact(facts, name);
      if (v === undefined) say(`${whole} isn't in facts.ts`);
      return v ?? whole;
    });
    const ruled = field.get("ruled");
    if (!text) say("it says nothing");
    if (words(text) > WORDS_MAX) say(`${words(text)} words, over ${WORDS_MAX}: cut it or split it`);
    if (kind === "ruling" && !ruled) say("a ruling needs its date (ruled: 2026-12-25)");
    if (ruled !== undefined && !/^\d{4}-\d\d-\d\d$/.test(ruled)) say(`ruled: ${ruled} isn't a date like 2026-12-25`);
    entries.push({ id: slug(title), title, kind, also: list(field.get("also")), see: list(field.get("see")), ...(ruled !== undefined && { ruled }), text });
  }
  return { entries, problems };
}

// What a game's facts.ts writes entries with, for the ones that come from its data.

/** Whole paragraphs together, as many as fit in one entry (a little under `WORDS_MAX`, so a last word never tips one over). */
export function fit(says: readonly string[], max = WORDS_MAX - 10): string[][] {
  const out: string[][] = [[]];
  for (const s of says) {
    if (out.at(-1)!.length && words([...out.at(-1)!, s].join(" ")) > max) out.push([]);
    out.at(-1)!.push(s);
  }
  return out;
}
/** One entry as the markdown `readEntries` reads. Its text goes in as plain words: a brace in it isn't a number to fill. */
export const written = (title: string, kind: Kind, text: string, more: { also?: string[]; see?: string[] } = {}) =>
  `## ${title}\n\`${kind}\`${more.also?.length ? ` · also: ${more.also.map((a) => a.replaceAll(",", "")).join(", ")}` : ""}${more.see?.length ? ` · see: ${more.see.join(", ")}` : ""}\n\n${text.replace(/[{}]/g, "").replace(/\s*\n\s*/g, " ")}\n`;
/** A doc's tables, a row at a time, cells as plain words. */
export const rows = (doc: string) => doc.split("\n").filter((l) => l.startsWith("|") && !/^\|[\s|:-]+$/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.replace(/[`*]/g, "").trim()));

/** Titles used twice: an answer has to point at one entry. */
export const twice = (entries: Entry[]) => [...new Set(entries.flatMap((e, i) => entries.findIndex((f) => f.id === e.id) === i ? [] : [e.title]))];

/** Words cut back to the part they share, so "dodging" finds "dodge" and "catches" finds "catch". Rough on purpose: it
 *  only has to do the same to a question as to an entry. */
const stems = (text: string) => text.replace(/[a-z]{5,}/g, (word) => {
  const one = word.replace(/ies$/, "y").replace(/s$/, ""), cut = one.replace(/(ing|ed|er)$/, "");
  const root = cut === one || cut.length < 3 ? one : /([bdgmnprt])\1$/.test(cut) ? cut.slice(0, -1) : cut;
  return root.length > 4 ? root.replace(/e$/, "") : root;
});

/** Words that mean one thing in a game, the word its entries use first: `["creature", "monster", "beast"]`. A player asks
 *  about "the boss" where the game says "the mythic", and a word search only finds words. */
export type Same = readonly (readonly string[])[];
/** The short words every game's players use: the search drops a word under three letters. */
const SHORT: Same = [["experience", "xp"], ["health", "hp"], ["computer opponent", "ai"]];
function oneWord(same: Same): (text: string) => string {
  const to = new Map(same.flatMap(([first = "", ...rest]) => rest.map((w): [string, string] => [w, first])));
  const any = [...to.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[^\w ]/g, "\\$&")).join("|");
  return any ? (text) => text.replace(new RegExp(`\\b(${any})(s?)\\b`, "g"), (_, w: string, s: string) => to.get(w)! + s) : (text) => text;
}

/** How much more an entry counts when the question holds its whole title. */
const NAMED = 0.5;

/** The lookup over a game's entries: a question in plain words, the nearest entries back, best first. What an entry is
 *  called counts for more than what it says. */
export function compendium(entries: Entry[], same: Same = []) {
  const short = oneWord(SHORT), own = oneWord(same), plain = (text: string) => stems(own(short(text.toLowerCase())));
  const ix = bm25Index(entries.map((e) => [e.title, e.title, e.title, ...e.also, ...e.also, e.kind, e.text].join(" ")).map(plain));
  const titles = entries.map((e) => new Set(tokens(plain(e.title))));
  const ask = (question: string, top = 3): Entry[] => {
    const q = plain(question), asked = new Set(tokens(q));
    // "Who is Gary" means the entry called Gary, not one of the many about Gary: the more of its title is asked for, the better.
    const named = (t: Set<string>) => 1 + NAMED * (t.size ? [...t].filter((w) => asked.has(w)).length / t.size : 0);
    return bm25(ix, q, entries.length).map((h) => ({ e: entries[h.doc]!, s: h.score * named(titles[h.doc]!) }))
      .sort((a, b) => b.s - a.s).slice(0, top).map((h) => h.e);
  };
  return { entries, ask };
}

/** An entry as an answer: its title, what it says, and where to look next. */
export const answer = (e: Entry) => [`## ${e.title} (${e.kind}${e.ruled ? `, ruled ${e.ruled}` : ""})`, e.text, ...(e.see.length ? [`see: ${e.see.join(", ")}`] : [])].join("\n");
