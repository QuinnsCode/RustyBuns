// Ask a game's compendium a question: the three entries that answer it best, from the game's own files, offline (#8638).
//
//   bun run compendium mythic-masters "how do I catch a creature"   the three nearest entries (--top 5 for more)
//   bun run compendium mythic-masters --check    what is wrong with it: a missing fact, file or date, a title used twice
//   bun run compendium mythic-masters --score    its questions.json: how often the right entry is in the first three
//   bun run compendium my-new-game --new         an empty one to grow: add an entry when you add a mechanic
//
// A compendium is apps/<game>/compendium/: any number of .md files of entries (the format is at the top of
// packages/util/src/compendium.ts) and facts.ts, which exports `facts`, the numbers the entries name, taken from the
// game's code. It may export `pages()` too: entries as markdown written from the game's data, one per creature say, and
// `same`: words that mean one thing in the game, so "monster" finds its creatures.
// Give a path to a folder or one .md file instead of a game's name to read entries kept somewhere else.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { answer, compendium, readEntries, twice, type Entry, type Facts, type Same } from "../packages/util/src/compendium.ts";
import { arr, check, obj, str } from "../packages/util/src/guard.ts";
import { appDir } from "./app-dirs.ts";
import { help } from "./help.ts";

const REPO = join(import.meta.dir, "..");
const Questions = arr(obj({ q: str(200), want: arr(str(100), 5) }), 500);

/** The folder a name or path means, and the .md files of entries in it. */
function place(where: string): { dir: string; files: string[] } {
  const at = where.includes("/") ? resolve(where) : join(REPO, appDir(where), "compendium");
  if (!existsSync(at)) throw new Error(`no compendium at ${at} (a new one: bun run compendium <game> --new)`);
  if (statSync(at).isFile()) return { dir: dirname(at), files: [basename(at)] };
  return { dir: at, files: readdirSync(at).filter((f) => f.endsWith(".md")).sort() };
}

/** Whether what an entry's `see` names is there: a file in the game or the repo, and after a `#`, a name in that file. */
function there(dir: string, see: string): boolean {
  const [file = "", name] = see.split("#"), at = [join(dir, ".."), REPO].map((d) => join(d, file)).find((f) => existsSync(f));
  return at !== undefined && (!name || new RegExp(`\\b${name.replace(/[^\w$]/g, "\\$&")}\\b`).test(readFileSync(at, "utf8")));
}

/** A game's entries with their numbers filled in, and everything wrong with them. A game's own test asks for no problems. */
export async function open(where: string): Promise<{ entries: Entry[]; problems: string[]; same: Same }> {
  const { dir, files } = place(where), code = join(dir, "facts.ts");
  const own: { facts?: Facts; pages?: () => string; same?: Same } = existsSync(code) ? await import(code) : {};
  const texts = files.map((f): [string, string] => [f, readFileSync(join(dir, f), "utf8")]);
  if (own.pages) texts.push(["facts.ts pages()", own.pages()]);
  const entries: Entry[] = [], problems: string[] = [];
  for (const [file, text] of texts) {
    const read = readEntries(text, own.facts);
    entries.push(...read.entries);
    problems.push(...read.problems.map((p) => `${file}: ${p}`));
    for (const e of read.entries) for (const s of e.see) if (!there(dir, s)) problems.push(`${file}: ${e.title}: ${s} isn't there`);
  }
  return { entries, same: own.same ?? [], problems: [...problems, ...twice(entries).map((t) => `"${t}" is the title of two entries`)] };
}

/** How often the wanted entry comes first, or in the first three, and how long the three are. A question no entry
 *  answers yet (`want` names none that exist) counts as a miss. */
export function score(entries: Entry[], questions: { q: string; want: string[] }[], same: Same = []) {
  const book = compendium(entries, same), missed: { q: string; want: string[]; got: string[] }[] = [];
  let first = 0, three = 0, chars = 0;
  for (const { q, want } of questions) {
    const got = book.ask(q), at = got.findIndex((e) => want.includes(e.id));
    if (at === 0) first++;
    if (at >= 0) three++; else missed.push({ q, want, got: got.map((e) => e.id) });
    chars += got.map(answer).join("\n\n").length;
  }
  return { of: questions.length, first, three, missed, chars: Math.round(chars / Math.max(1, questions.length)) };
}

/** An empty compendium for a game: nothing in it but where things go. Never writes over one. */
function start(game: string): string {
  const app = join(REPO, appDir(game)), dir = join(app, "compendium");
  if (!existsSync(app)) throw new Error(`no game at ${app}`);
  if (existsSync(dir)) throw new Error(`${dir} is already there`);
  mkdirSync(dir);
  writeFileSync(join(dir, "mechanics.md"), `# Mechanics\n\nWhat the game does, its numbers and why. Add an entry when you add a mechanic; ask it with \`bun run compendium ${game} "..."\`.\n`);
  writeFileSync(join(dir, "facts.ts"), "// The numbers the entries name in braces, taken from the game's own code so they can't go stale.\nexport const facts = {};\n");
  writeFileSync(join(dir, "questions.json"), "[]\n");
  return dir;
}

if (import.meta.main) {
  help(import.meta.path);
  const argv = process.argv.slice(2), i = argv.indexOf("--top"), top = i < 0 ? 3 : Number(argv[i + 1]);
  const [where, ...rest] = argv.filter((a, n) => !a.startsWith("--") && (i < 0 || n !== i + 1)), question = rest.join(" ");
  if (!where) { console.error('usage: bun run compendium <game> "<question>" | --check | --score | --new'); process.exit(2); }
  if (argv.includes("--new")) { console.log(`started ${start(where)}`); process.exit(0); }
  const { entries, problems, same } = await open(where);
  if (argv.includes("--score")) {
    const questions = check(Questions, JSON.parse(readFileSync(join(place(where).dir, "questions.json"), "utf8")));
    if (!questions) throw new Error('questions.json is a list of { "q": "a question", "want": ["the-entry"] }');
    const s = score(entries, questions, same);
    for (const m of s.missed) console.log(`missed: ${m.q}\n  want ${m.want.join(" or ")}, got ${m.got.join(", ") || "nothing"}`);
    console.log(`${s.three} of ${s.of} in the first three, ${s.first} first; an answer is ${s.chars} characters`);
  } else if (question) {
    console.log(compendium(entries, same).ask(question, top).map(answer).join("\n\n") || "Nothing in it shares a word with that.");
  } else {
    for (const p of problems) console.log(p);
    console.log(`${entries.length} entries, ${problems.length} problems, ${entries.filter((e) => e.kind === "open").length} open questions for the owner`);
  }
  if (problems.length && !question) process.exit(1);
}
