// What to do next, where you left off, and what your cryptids are for (#7208), all in the Book's words
// (content/next.json, `bun run cms`). `next` is the one objective the trail always shows; `recap` is what the Book says
// when you open a saved journey; `usesOf` and `cryptidLines` are the line-up page's. Worked out from the save alone.
// No three.js and no DOM: main.ts and world/view.ts draw it, the tests play it.
import { BOOK_PAGE, cleared, downed, sections, slots, PARTY_MAX, OWN_MAX, SECTIONS, TRAIL_REGIONS, type Journey } from "./journey.ts";
import { missing, solved } from "./cases.ts";
import { REGIONS } from "./regions.ts";
import { creature, ROSTER, type Creature } from "./roster.ts";
import { GATES, reach, road, travelOf, type Travel } from "./world/world.ts";
import WORDS from "../content/next.json";

export type NextKind = keyof typeof WORDS.next;
/** The objective: what kind it is, the Book's line, and the region (and section) it points at, for the map's ink line. */
export interface Next { kind: NextKind; line: string; n?: number; k?: number }

const say = (text: string, vars: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, k: string) => String(vars[k] ?? all));
const regionName = (n: number) => REGIONS.find((g) => g.n === n)?.name ?? `region ${n}`;
const travels = (ids: readonly string[]) => new Set(ids.flatMap((id) => travelOf(creature(id))));

/** The trail you are on: the first region along the road that is open, crossable with this line-up and not walked to its
 *  end. A region shut by a gate the line-up can't cross is `gate` (the first such), when nothing nearer is left. */
export function frontier(j: Journey): { n?: number; gate?: { n: number; needs: Travel } } {
  const beaten = new Set(TRAIL_REGIONS.filter((g) => cleared(j, g.n) >= SECTIONS).map((g) => g.n)), open = reach(beaten);
  const can = travels(j.party.map((m) => m.id));
  let gate: { n: number; needs: Travel } | undefined;
  for (const n of road()) {
    if (cleared(j, n) >= SECTIONS || !open.has(n)) continue;
    const g = GATES[n];
    if (g && !can.has(g.needs)) { gate ??= { n, needs: g.needs }; continue; }
    return { n };
  }
  return { gate };
}

/** The one thing to do next: wake a flat line-up, the next keeper (or the region's mythic) on your trail, the beast a gate
 *  needs, an empty line-up slot, then every cryptid still loose. */
export function next(j: Journey): Next {
  const w = WORDS.next;
  if (j.party.length && downed(j).size === j.party.length) return { kind: "heal", line: w.heal };
  const f = frontier(j);
  if (f.n !== undefined) {
    const k = cleared(j, f.n), sec = sections(REGIONS.find((g) => g.n === f.n)!)[k]!;
    if (k === SECTIONS - 1 && !solved(j, f.n)) return { kind: "case", line: say(w.case, { missing: missing(j, f.n) }), n: f.n, k };
    const kind = k === SECTIONS - 1 ? "mythic" : "keeper";
    return { kind, line: say(w[kind], { keeper: kind === "mythic" || j.seen.includes(sec.keeper) ? creature(sec.keeper).name : "keeper", section: sec.name }), n: f.n, k };
  }
  if (f.gate) {
    const { n, needs } = f.gate, region = regionName(n), carrier = j.journal.find((m) => travels([m.id]).has(needs));
    if (carrier) return { kind: "carrier", line: say(w.carrier, { name: creature(carrier.id).name, region }), n };
    return { kind: needs, line: say(w[needs], { region }), n };
  }
  if (j.party.length < slots(j) && j.journal.length) return { kind: "call", line: say(w.call, { name: creature(j.journal[0]!.id).name }) };
  if (j.party.length < slots(j) && j.party.length + j.journal.length < OWN_MAX) return { kind: "fill", line: w.fill };
  const held = new Set([...j.party, ...j.journal, ...(j.released ?? [])].map((m) => m.id)), left = ROSTER.filter((c) => !held.has(c.id)).length;
  return left ? { kind: "loose", line: say(w.loose, { left }) } : { kind: "full", line: w.full };
}

/** What happened last: the save's own record, or for a save from before it, the newest bind or release, else the last
 *  page written, else the Book's own five. */
function lastLine(j: Journey): string {
  const r = WORDS.recap, name = (id: string) => creature(id).name;
  const l = j.last;
  if (l?.kind === "bound" && l.id) return say(r.bound, { name: name(l.id), where: l.where || regionName(l.n ?? 1) });
  if (l?.kind === "released" && l.id) return say(r.released, { name: name(l.id) });
  const page = (n: number, k: number) => sections(REGIONS.find((g) => g.n === n)!)[k]?.name;
  if (l?.kind === "keeper" && l.n !== undefined && l.k !== undefined && page(l.n, l.k)) return say(r.keeper, { section: page(l.n, l.k)! });
  const caught = [...j.party, ...j.journal].filter((m) => m.caught && m.caught.where !== BOOK_PAGE).sort((a, b) => b.caught!.at - a.caught!.at)[0];
  const freed = [...(j.released ?? [])].sort((a, b) => b.at - a.at)[0];
  if (freed && (!caught || freed.at > caught.caught!.at)) return say(r.released, { name: name(freed.id) });
  if (caught) return say(r.bound, { name: name(caught.id), where: caught.caught!.where || "the wild" });
  const [n, k] = (j.pages.at(-1) ?? "").split(":").map(Number);
  if (n && k !== undefined && page(n, k)) return say(r.keeper, { section: page(n, k)! });
  return say(r.begun, { name: name(j.starter) });
}

/** The Book's two or three lines when you open a saved journey: where you are on which trail, the last thing that
 *  happened, and what to do now. */
export function recap(j: Journey): string[] {
  const r = WORDS.recap, f = frontier(j);
  let where: string;
  if (f.n !== undefined) {
    const k = cleared(j, f.n), sec = sections(REGIONS.find((g) => g.n === f.n)!)[k]!;
    where = say(k ? r.where : r.start, { region: regionName(f.n), section: sec.name, cleared: k, sections: SECTIONS });
  } else {
    const walked = road().filter((n) => cleared(j, n) >= SECTIONS);
    where = say(r.done, { region: regionName(walked.at(-1) ?? 1), walked: walked.length, trails: TRAIL_REGIONS.length });
  }
  return [where, lastLine(j), say(r.now, { next: next(j).line })];
}

/** A bound cryptid's "use me for…" line, from its kind, and what it carries you over when it swims. */
export function usesOf(c: Creature): string {
  // a cryptid with its own way of fighting says so, rather than its archetype's line (#7823 round 134: the jackalope and
  // the squonk wrote the same note twice on one page)
  const u = WORDS.uses, own: Partial<Record<string, string>> = WORDS.ownUses, line = own[c.id] ?? u[c.archetype];
  return travelOf(c).includes("swimmer") ? `${line} ${u.swimmer}` : line;
}

/** What bound cryptids are for, on the line-up page: fighting, swapping, the next slot, letting one go. */
export function cryptidLines(j: Journey): string[] {
  const c = WORDS.cryptids, n = slots(j);
  return [c.fight, c.swap, n < PARTY_MAX ? say(c.slot, { slots: n, max: PARTY_MAX }) : say(c.slotsFull, { max: PARTY_MAX }), say(c.release, { own: OWN_MAX })];
}
