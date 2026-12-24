// The Book's first pages: what you owe (your quests, the one to do now on top) and the Journal of Happenstance (what has
// happened to you, newest first). Read from the save; no DOM here, main.ts draws it.
import { creature } from "./roster.ts";
import { lead, missing, solved } from "./cases.ts";
import { ledgerOf } from "./factions/ledger.ts";
import { BOOK_PAGE, cleared, SECTIONS, sections, TRAIL_REGIONS, type Journey } from "./journey.ts";
import { next } from "./next.ts";
import { REGIONS } from "./regions.ts";

export interface Quest { kind: "now" | "case" | "faction"; title: string; line: string }
/** What is open: the road's next step, the case of the region you are in the middle of, and each faction's next errand. */
export function quests(j: Journey): Quest[] {
  const now = next(j), out: Quest[] = [{ kind: "now", title: "The road", line: now.line }];
  const g = TRAIL_REGIONS.find((r) => cleared(j, r.n) < SECTIONS && (cleared(j, r.n) > 0 || (j.cases?.[r.n]?.length ?? 0) > 0));
  if (g && now.kind !== "case" && !solved(j, g.n) && missing(j, g.n) > 0) out.push({ kind: "case", title: `The case in ${g.name}`, line: lead(j, g.n).line });
  for (const l of ledgerOf(j)) if (l.next) out.push({ kind: "faction", title: l.name, line: `${l.next.title}, at ${l.next.where}.` });
  return out;
}

export interface Happening { at: number | null; kind: "bound" | "released" | "keeper" | "lost" | "begun"; line: string }
/** What happened, newest first. A page written before the Book kept dates has none, and stands after those that do. */
export function happenings(j: Journey, max = 24): Happening[] {
  const name = (id: string) => creature(id).name, region = (n: number) => REGIONS.find((g) => g.n === n), out: Happening[] = [];
  for (const m of [...j.party, ...j.journal]) if (m.caught && m.caught.where !== BOOK_PAGE) out.push({ at: m.caught.at, kind: "bound", line: `${name(m.id)} bound at level ${m.caught.level}${m.caught.where ? `, ${m.caught.where}` : ""}.` });
  for (const r of j.released ?? []) out.push({ at: r.at, kind: "released", line: `${name(r.id)} let go${region(r.n) ? ` in ${region(r.n)!.name}` : ""}.` });
  const page = (n: number, k: number) => { const g = region(n), s = g && sections(g)[k]; return s ? `The stone at ${s.name} is lit.` : null; };
  const dated = new Set<string>();
  for (const e of j.log ?? []) {
    if (e.kind === "keeper" && e.k !== undefined) { const line = page(e.n, e.k); if (line) { dated.add(`${e.n}:${e.k}`); out.push({ at: e.at, kind: "keeper", line }); } }
    if (e.kind === "lost") out.push({ at: e.at, kind: "lost", line: `${e.id ? name(e.id) : "Something"} put the whole line-up down${region(e.n) ? ` in ${region(e.n)!.name}` : ""}.` });
  }
  out.sort((a, b) => b.at! - a.at!);
  for (const p of [...j.pages].reverse()) { if (dated.has(p)) continue; const [n, k] = p.split(":").map(Number), line = page(n!, k!); if (line) out.push({ at: null, kind: "keeper", line }); }
  const began = [...j.party, ...j.journal].find((m) => m.caught?.where === BOOK_PAGE)?.caught?.at ?? null;
  return [...out.slice(0, max - 1), { at: began, kind: "begun", line: `You opened me. The ${name(j.starter)} came out first.` }];
}
