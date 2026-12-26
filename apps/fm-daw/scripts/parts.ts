// Checks the parts library (content/parts/<id>.json, shape in src/learn/parts/corpus.ts) and writes docs/PARTS.md,
// the course catalogue: every unit, every entry's one-line "tell a middle-schooler" version, and how much is written.
//   bun scripts/parts.ts          check, then write docs/PARTS.md
//   bun scripts/parts.ts --check  check, and exit 1 if docs/PARTS.md is out of date
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { help } from "../../../scripts/help.ts";
import { LESSON_ORDER } from "../src/learn/concept.ts";
import { PLAN, PLANNED, UNIT_NAMES, UNITS, Part, partProblems, type Part as PartT } from "../src/learn/parts/corpus.ts";

const ROOT = join(import.meta.dir, "..");
const DIR = join(ROOT, "content/parts");
const DOC = join(ROOT, "docs/PARTS.md");

/** Every entry, checked; throws with every problem found, one per line. */
export function loadParts(dir = DIR): PartT[] {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const problems: string[] = [];
  const parts: { file: string; p: PartT }[] = [];
  for (const file of files) {
    try {
      const json: unknown = JSON.parse(readFileSync(join(dir, file), "utf8"));
      parts.push({ file, p: Part(json) });
    } catch (e) {
      problems.push(`${file}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const ids = new Set(parts.map((x) => x.p.id));
  const lessons = new Set(LESSON_ORDER);
  for (const { file, p } of parts) problems.push(...partProblems(p, file, ids, lessons));
  if (problems.length) throw new Error(problems.join("\n"));
  return parts.map((x) => x.p);
}

/** docs/PARTS.md, from the entries. */
export function catalogue(parts: readonly PartT[]): string {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const out = [
    "# The parts library: from quantum to sound",
    "",
    "<!-- Written by `bun scripts/parts.ts` from content/parts/*.json. Edit those, not this. -->",
    "",
    "A course in electronic and computer engineering, one entry per component, chip, circuit or idea, from the electron up to",
    "a computer and a speaker. Each entry opens with how you'd explain it to a middle-schooler, then why it belongs in a",
    "course, then the deep dive: how it works, the numbers, the maths, where it sits on the way to a sound, a hands-on lab,",
    "common mistakes, real part numbers and free sources. The shape is in `src/learn/parts/corpus.ts`.",
    "",
    `**${parts.length} of ${PLANNED.size} entries written.**`,
    "",
    "| Unit | Written |",
    "| --- | --- |",
    ...UNITS.map((u) => `| ${UNIT_NAMES[u]} | ${PLAN[u].filter((id) => byId.has(id)).length} of ${PLAN[u].length} |`),
    "",
  ];
  for (const u of UNITS) {
    out.push(`## ${UNIT_NAMES[u]}`, "");
    for (const id of PLAN[u]) {
      const p = byId.get(id);
      if (!p) { out.push(`- *${id}*: planned`); continue; }
      out.push(`- **${p.name}** (\`${p.id}\`, ${p.kind}, ${p.level}): ${p.nephew}`);
    }
    out.push("");
  }
  return out.join("\n");
}

/** Whether the doc says what the entries do. A Windows checkout gives it CRLF line ends, which don't count. */
export const upToDate = (doc: string, parts: readonly PartT[]) => doc.replaceAll("\r\n", "\n") === catalogue(parts);

if (import.meta.main) {
  help(import.meta.path);
  const parts = loadParts();
  if (process.argv.includes("--check")) {
    if (!upToDate(readFileSync(DOC, "utf8"), parts)) { console.error("docs/PARTS.md is out of date: run bun scripts/parts.ts"); process.exit(1); }
    console.log("parts: ok");
  } else {
    writeFileSync(DOC, catalogue(parts));
    console.log(`parts: wrote docs/PARTS.md`);
  }
}
