// Mervin against Mergiraf, file by file, on merges people settled by hand (#7097)
//
//   bun scripts/mervin-vs-mergiraf.ts <repo> --at <commit> [--limit 300] [--max-lines 3000] [--json]
//
// The walk is scripts/mervin-corpus.ts's: every two-parent merge back from `--at` (pin it, and the sample is the
// same every run), the first `--limit` that git's merge-tree conflicts on, each conflicted text file replayed.
// Mervin is the line-id merge a branch merge runs (shadow's lineMerge, then lint, which parses Rust and Python
// since #7098). Mergiraf is src/mergiraf.ts's command on the same three texts: git's merge-file first, then
// `mergiraf merge`, so it runs on PATH here (`cargo install mergiraf --locked`). Both are scored against what the
// person committed:
//
//   right  settled clean to the committed text (or to it bar indentation and blank lines)
//   wrong  settled clean to other text: a silent bad merge
//   card   left the conflict for a person
//
// A person's merge often edits past the conflict (a call site fixed for a rename on the other side), so "wrong"
// is an upper bound on bad merges for both engines alike. Nothing is written to the repo.

import { run } from "./mervin-corpus.ts";
import { mergiraf } from "../src/mergiraf.ts";
import { localSandbox } from "../src/agent-run.ts";
import { help } from "../../../scripts/help.ts";

export type Score = "right" | "wrong" | "card";
export type Lang = "Rust" | "TS" | "Python" | "other";
const LANG: Record<string, Lang> = { rs: "Rust", ts: "TS", tsx: "TS", mts: "TS", cts: "TS", py: "Python", pyi: "Python" };
export const langOf = (path: string): Lang => LANG[path.match(/\.(\w+)$/)?.[1] ?? ""] ?? "other";

/** One engine's answer against what landed: null is a card. Indentation and blank lines don't count (#7151). */
export function judge(merged: string | null, landed: string): Score {
  if (merged === null) return "card";
  const norm = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
  return norm(merged) === norm(landed) ? "right" : "wrong";
}

export interface Pair { merge: string; path: string; lang: Lang; mervin: Score; mergiraf: Score | "not run" }
export type Table = Record<Score, number> & { files: number };

/** Each engine's right / wrong / card counts for one language's files. */
export function tally(pairs: Pair[], engine: "mervin" | "mergiraf"): Table {
  const t: Table = { files: 0, right: 0, wrong: 0, card: 0 };
  for (const p of pairs) {
    const s = p[engine];
    if (s === "not run") continue;
    t.files++; t[s]++;
  }
  return t;
}

const MERVIN_CARD = new Set(["cards", "guard", "lock"]);
/** The buckets where git's own per-file merge conflicted: the files there is something to settle. */
const FOUGHT = new Set(["solved", "close", "wrong", "cards", "guard", "lock"]);

export async function compare(repo: string, at: string, limit: number, maxLines: number, withMergiraf: boolean) {
  const jobs: { pair: Pair; texts: { base: string; main: string; branch: string; landed: string } }[] = [];
  const walk = run(repo, limit, maxLines, {
    at,
    each: (row, t) => {
      if (!FOUGHT.has(row.bucket)) return;
      const mervin: Score = MERVIN_CARD.has(row.bucket) ? "card" : judge(t.ours, t.landed);
      jobs.push({ pair: { merge: row.merge, path: row.path, lang: langOf(row.path), mervin, mergiraf: "not run" }, texts: t });
    },
  });
  if (withMergiraf) {
    const box = localSandbox();
    const chomp = (s: string) => s.replace(/\n$/, ""); // mergiraf() adds the file's last newline back
    for (const { pair, texts: t } of jobs) {
      const out = await mergiraf(box, pair.path, chomp(t.base), chomp(t.main), chomp(t.branch)).catch(() => null);
      pair.mergiraf = judge(out, t.landed);
    }
  }
  return { ...walk, pairs: jobs.map((j) => j.pair) };
}

if (import.meta.main) {
  help(import.meta.path);
  const args = process.argv.slice(2);
  const opt = (n: string) => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1]; };
  const repo = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
  const at = opt("--at");
  if (!repo || !at) { console.error("usage: bun scripts/mervin-vs-mergiraf.ts <repo> --at <commit> [--limit 300] [--max-lines 3000] [--json]"); process.exit(2); }
  const withMergiraf = Bun.which("mergiraf") !== null;
  const r = await compare(repo, at, Number(opt("--limit")) || 300, Number(opt("--max-lines")) || 3000, withMergiraf);
  const langs: Lang[] = ["Rust", "TS", "Python", "other"];
  const tables = Object.fromEntries(langs.map((l) => {
    const ps = r.pairs.filter((p) => p.lang === l);
    return [l, { mervin: tally(ps, "mervin"), mergiraf: withMergiraf ? tally(ps, "mergiraf") : "not run", onlyMervin: ps.filter((p) => p.mervin === "right" && p.mergiraf !== "right").length, onlyMergiraf: ps.filter((p) => p.mergiraf === "right" && p.mervin !== "right").length }];
  }));
  if (args.includes("--json")) { console.log(JSON.stringify({ repo, at, merges: r.merges, conflictedMerges: r.fought, skipped: r.skipped, tables, pairs: r.pairs }, null, 2)); process.exit(0); }
  console.log(`${repo} @ ${at.slice(0, 12)}: ${r.merges} merges scanned, ${r.fought} conflicted, ${r.pairs.length} conflicted files scored (${r.skipped} skipped)${withMergiraf ? "" : "; mergiraf not on PATH: not run"}`);
  for (const l of langs) {
    const t = tables[l]!;
    if (!t.mervin.files) continue;
    console.log(`\n${l} (${t.mervin.files} files)        right  wrong   card`);
    const line = (name: string, x: Table | string) => typeof x === "string" ? `  ${name.padEnd(10)} ${x}` : `  ${name.padEnd(10)} ${[x.right, x.wrong, x.card].map((n) => String(n).padStart(6)).join(" ")}`;
    console.log(line("Mervin", t.mervin));
    console.log(line("Mergiraf", t.mergiraf));
    if (withMergiraf) console.log(`  right for one engine only: Mervin ${t.onlyMervin}, Mergiraf ${t.onlyMergiraf}`);
  }
}
