// The lore corpus (src/lore/corpus.ts, docs/UNDERGROUND.md): checks every content/lore/<id>.json and writes docs/LORE.md,
// the climb's scorecard, from them.
//
//   bun scripts/lore.ts                     check, write docs/LORE.md, print the score
//   bun scripts/lore.ts --check             check only; exits 1 on a problem or when LORE.md is stale (the test checks only the problems, so PRs that add papers never fight over LORE.md)
//   bun scripts/lore.ts --photos [id...]    fill each picture's page, artist and licence from Commons (refuses a non-free one)
//   bun scripts/lore.ts --fetch <dir> [id]  save the pictures into <dir>/<id>/ to look at; never commit them
//   bun scripts/lore.ts --find "<words>"    free Commons pictures matching the words, to pick from
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Lore, ORGS, score, type Lore as LoreT } from "../src/lore/corpus.ts";
import { REGIONS } from "../src/regions.ts";
import { ROSTER } from "../src/roster.ts";
import { fetchFile, freeLicense, searchFiles } from "./commons.ts";

const APP = join(import.meta.dir, "..");
const DIR = join(APP, "content/lore");
const OUT = join(APP, "docs/LORE.md");

export interface Read { id: string; lore: LoreT | null; problems: string[] }

/** Every lore file, read and checked against the roster and each other. */
export function readCorpus(dir = DIR): Read[] {
  const roster = new Map(ROSTER.map((c) => [c.id, c]));
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : [];
  return files.map((f) => {
    const id = f.replace(/\.json$/, ""), problems: string[] = [];
    let lore: LoreT | null = null;
    try { lore = Lore(JSON.parse(readFileSync(join(dir, f), "utf8"))); } catch (e) { problems.push((e instanceof Error ? e.message : String(e))); }
    if (!roster.has(id)) problems.push(`${id} is not in the roster`);
    if (lore) {
      if (lore.id !== id) problems.push(`the file says id "${lore.id}"`);
      if (lore.cave && !REGIONS.some((g) => g.id === lore.cave?.region)) problems.push(`cave: no region "${lore.cave.region}"`);
      const seen = new Set<string>();
      for (const d of lore.docs) { if (seen.has(d.id)) problems.push(`paper ${d.id} is there twice`); seen.add(d.id); }
      for (const d of lore.docs) if (d.kind === "tale" && d.from !== "folk") problems.push(`paper ${d.id}: a tale is the folk's own`);
      for (const p of lore.photos) if (p.license && !freeLicense(p.license)) problems.push(`picture ${p.file}: ${p.license} is not a licence we may show`);
      const pics = new Set<string>();
      for (const p of lore.photos) { if (pics.has(p.file)) problems.push(`picture ${p.file} is there twice`); pics.add(p.file); }
    }
    return { id, lore, problems: problems.map((p) => `content/lore/${f}: ${p}`) };
  });
}

/** The corpus's score out of 10: the mean of every roster cryptid's own (a cryptid with no file scores 0). */
export function corpusScore(read: Read[]): number {
  const by = new Map(read.map((r) => [r.id, r.lore]));
  const sum = ROSTER.reduce((s, c) => { const l = by.get(c.id); return s + (l ? score(l).total : 0); }, 0);
  return Math.round((sum / ROSTER.length) * 100) / 100;
}

const tick = (b: boolean) => (b ? "yes" : "");

export function loreMarkdown(read: Read[]): string {
  const by = new Map(read.map((r) => [r.id, r.lore]));
  const done = read.filter((r) => r.lore);
  const papers = done.reduce((n, r) => n + (r.lore?.docs.length ?? 0), 0);
  const photos = done.reduce((n, r) => n + (r.lore?.photos.filter((p) => p.license).length ?? 0), 0);
  const per = new Map<string, number>(ORGS.map((o) => [o, 0]));
  for (const r of done) for (const d of r.lore?.docs ?? []) per.set(d.from, (per.get(d.from) ?? 0) + 1);
  const L: string[] = [
    "# The lore corpus", "",
    "<!-- Written by `bun scripts/lore.ts` from content/lore/*.json. Edit those, not this. -->", "",
    "The papers the world has written about each cryptid: case files, field notes, radio logs, Underkin songs, Deepcut memos,",
    "letters, clippings and the real tale, with pictures from Wikimedia Commons. Who the Underkin and the Deepcut Company are:",
    "[UNDERGROUND.md](UNDERGROUND.md). The shape: `src/lore/corpus.ts`.", "",
    `**Score: ${corpusScore(read).toFixed(2)}/10** over ${ROSTER.length} cryptids (target 8). ${done.length} have papers: ${papers} papers, ${photos} credited pictures.`, "",
    "Each cryptid gets two points for each of: 3 papers or more, 3 different groups writing, a real tale with its sources,",
    "a tie to the Underkin or Deepcut, 2 credited pictures.", "",
    "| Group | Papers |", "| --- | --- |",
    ...[...per].filter(([, n]) => n > 0).map(([o, n]) => `| ${o} | ${n} |`), "",
    "| Cryptid | Fate | Papers | Groups | Tale | Under | Pictures | Score |", "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const c of ROSTER) {
    const l = by.get(c.id);
    if (!l) { L.push(`| ${c.name} | | | | | | | 0 |`); continue; }
    const s = score(l);
    L.push(`| [${c.name}](#${c.id}) | ${l.fate} | ${l.docs.length} | ${new Set(l.docs.map((d) => d.from)).size} | ${tick(s.folk)} | ${tick(s.under)} | ${l.photos.filter((p) => p.license).length} | ${s.total} |`);
  }
  for (const c of ROSTER) {
    const l = by.get(c.id);
    if (!l) continue;
    L.push("", `## ${c.name}`, "", `<a id="${c.id}"></a>Fate: **${l.fate}**.${l.cave ? ` Under the ground: ${l.cave.how}` : ""}`, "");
    for (const t of l.ties) L.push(`- **${t.org}**: ${t.how}`);
    for (const d of l.docs) {
      L.push("", `### ${d.title}`, "", `*${d.kind}, ${d.by} (${d.from}), ${d.when}*`, "", d.text);
      if (d.sources?.length) L.push("", `Sources: ${d.sources.join("; ")}.`);
    }
    if (l.photos.length) {
      L.push("", "Pictures:", "");
      for (const p of l.photos) L.push(`- ${p.what} (${p.kind}). ${p.page ? `[${p.file}](${p.page})` : p.file}${p.artist ? `: ${p.artist}, ${p.license}` : ", credit not filled in"}`);
    }
  }
  return `${L.join("\n")}\n`;
}

async function photos(ids: string[]) {
  for (const r of readCorpus()) {
    if (!r.lore || (ids.length && !ids.includes(r.id))) continue;
    const kept: LoreT["photos"] = [];
    for (const p of r.lore.photos) {
      if (p.page) { kept.push(p); continue; }
      try {
        const c = await fetchFile(p.file.replace(/^File:/, ""), join(APP, ".cache", "lore-probe.jpg"), { width: 320 });
        if (!freeLicense(c.license)) { console.log(`${r.id}: dropped ${p.file} (${c.license})`); continue; }
        kept.push({ ...p, page: c.page, artist: c.artist, license: c.license });
        console.log(`${r.id}: ${p.file}: ${c.artist}, ${c.license}`);
      } catch (e) { console.log(`${r.id}: dropped ${p.file} (${(e instanceof Error ? e.message : String(e))})`); }
    }
    writeFileSync(join(DIR, `${r.id}.json`), `${JSON.stringify({ ...r.lore, photos: kept }, null, 2)}\n`);
  }
}

async function fetchAll(dir: string, ids: string[]) {
  for (const r of readCorpus()) {
    if (!r.lore || (ids.length && !ids.includes(r.id))) continue;
    mkdirSync(join(dir, r.id), { recursive: true });
    for (const [i, p] of r.lore.photos.entries()) {
      if (!p.license) continue;
      await fetchFile(p.file.replace(/^File:/, ""), join(dir, r.id, `${i + 1}.jpg`), { width: 900 });
    }
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  mkdirSync(join(APP, ".cache"), { recursive: true });
  if (args[0] === "--photos") await photos(args.slice(1));
  else if (args[0] === "--fetch" && args[1]) await fetchAll(args[1], args.slice(2));
  else if (args[0] === "--find" && args[1]) {
    for (const h of await searchFiles(args.slice(1).join(" "), { limit: 40 })) console.log(`File:${h.title} | ${h.artist} | ${h.license}`);
  } else {
    const read = readCorpus(), problems = read.flatMap((r) => r.problems);
    for (const p of problems) console.log(p);
    const md = loreMarkdown(read);
    const stale = !existsSync(OUT) || readFileSync(OUT, "utf8") !== md;
    if (args[0] === "--check") {
      if (stale) console.log("docs/LORE.md is stale: run bun scripts/lore.ts");
      if (problems.length || stale) process.exit(1);
    } else writeFileSync(OUT, md);
    console.log(`Score: ${corpusScore(read).toFixed(2)}/10 (target 8), ${read.filter((r) => r.lore).length} of ${ROSTER.length} cryptids have papers`);
  }
}
