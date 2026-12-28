// What we are doing, at play (src/quests.ts): the Book's page of it, following one, the signs of what you track, and the
// one line on what a finish opened. main.ts gives it the journey, where you stand and the Book's voice.
import { esc } from "@rustybuns/util";
import type { CaseHooks } from "./case-desk.ts";
import { icon } from "./icons.ts";
import { sections, type Journey } from "./journey.ts";
import { byKind, fill, follow, followed, KINDS, markOf, openedSince, quests, readAt, WORDS, type Kind, type Mark, type Quest, type When } from "./quests.ts";
import { REGIONS } from "./regions.ts";
import { creature } from "./roster.ts";
import { wordsOf } from "./world/ground-of.ts";
import { found, SIGN_R, SIGNS, trackedTo, trackOf, type Track } from "./world/tracks.ts";

export const KIND_ICON: Record<Kind, string> = { story: "book-open", rivals: "swords", side: "message-circle", hunt: "binoculars", catch: "paw-print" };
/** Lines a kind prints before it says how many more there are. */
const SHOWN = 2;
/** Seconds on your feet before the Book says what a finish opened: the fight's own notes come first. */
const SETTLE = 4;

export interface QuestDesk {
  journey(): Journey | null;
  pose(): { x: number; z: number; region: number };
  when(): When;
  saved(): void;
  /** The Book says it, on the trail and in its Journal. */
  say(line: string): void;
}
const metres = (d: number) => (d < 50 ? "here" : d < 1000 ? `${Math.round(d / 50) * 50} m` : `${(d / 1000).toFixed(1)} km`);

export function questDesk(d: QuestDesk) {
  const hunting = new Set<string>(); // the hunts under way, to say when one is done
  let mark: Mark | null = null, of: Journey | null = null, stood = 0, looked = -1e9;
  let goal: { at: number; id?: string; q?: Quest } = { at: -1e9 };
  /** What you asked it to point at. The world asks every frame, so the answer keeps for a moment. */
  function goalNow(): Quest | undefined {
    const j = d.journey(), now = performance.now();
    if (!j?.follow) return undefined;
    if (now - goal.at > 250 || goal.id !== j.follow) goal = { at: now, id: j.follow, q: followed(j, d.when()) };
    return goal.q;
  }
  const again = () => { goal.at = -1e9; };
  /** The hunts under way in region n. Any of them can be read on the way past, followed or not. */
  const tracks = (j: Journey, n: number): Track[] => Object.entries(j.tracks ?? {}).flatMap(([id, t]) => (t.n === n ? trackOf(j, id) ?? [] : []));
  /** One more sign, kept: what the Book says of the ring. */
  function more(j: Journey, id: string): string {
    const s = found(j, id);
    d.saved(); again();
    return s === 1 ? WORDS.ringed : s < SIGNS ? WORDS.closer : WORDS.found;
  }
  return {
    goal: goalNow,
    /** The region cases' hooks (case-desk.ts), with the signs you are tracking beside theirs: the ground shows both, and
     *  somebody with nothing on the case may have seen your cryptid. */
    hooks: (cases: CaseHooks): CaseHooks => ({
      ...cases,
      ask(place, dark, as) {
        const told = cases.ask(place, dark, as), j = d.journey(), n = Number(/^\w+:(\d+)/.exec(place)?.[1]);
        if (told || !j || place.startsWith("cave:")) return told;
        const t = tracks(j, n).filter((q) => q.s === 0).sort((a) => (j.follow === `catch:${a.id}` ? -1 : 0))[0];
        if (!t) return null;
        return `${fill(WORDS.asked, { name: creature(t.id).name, section: sections(REGIONS[n - 1]!)[t.den.k]!.name, clue: wordsOf(t.id).clue })} ${more(j, t.id)}`;
      },
      signs(n, dark) { const j = d.journey(); return [...cases.signs(n, dark), ...(j ? tracks(j, n).flatMap((t) => t.sign ?? []) : [])]; },
      marks(n) { const j = d.journey(); return j ? tracks(j, n).flatMap((t) => t.marks) : []; },
      at(n, x, z, dark) {
        const told = cases.at(n, x, z, dark), j = d.journey(), t = !told && j ? tracks(j, n).find((q) => q.sign && Math.hypot(q.sign.x - x, q.sign.z - z) < SIGN_R) : undefined;
        if (!j || !t) return told;
        // the first sign says what to look for; the next ones only bring the ring in
        return t.s === t.s0 ? `${wordsOf(t.id).clue} ${more(j, t.id)}` : more(j, t.id);
      },
    }),
    /** A tap on the page: point at it, or stop. */
    follow(id: string): boolean {
      const j = d.journey();
      if (!j) return false;
      const on = follow(j, id, d.pose(), d.when());
      d.saved(); again();
      return on;
    },
    /** You walked into one inside the ring you tracked it to. */
    tracked: (id: string) => { const j = d.journey(); return !!j && trackedTo(j, id, d.pose()); },
    /** Out on the trail, a few times a second: once something is finished and you are back on your feet, what it opened. */
    step(now: number, free: boolean) {
      const j = d.journey();
      if (of !== j) hunting.clear();
      for (const id in j?.tracks) hunting.add(id);
      if (!free || !j) { stood = 0; return; }
      if (now - looked < 500) return;
      stood = stood && now - looked < 1500 ? stood : now;
      looked = now;
      if (of !== j || !mark) { of = j; mark = markOf(j, d.when()); return; }
      if (now - stood < SETTLE * 1000) return;
      const over = [...hunting].filter((id) => !j.tracks?.[id]), line = [...over.map((id) => fill(WORDS.huntDone, { name: creature(id).name })), openedSince(mark, j, d.when()) ?? ""].filter(Boolean).join(" ");
      for (const id of over) hunting.delete(id);
      mark = markOf(j, d.when());
      if (line) d.say(line);
    },
    /** The page: five kinds, the nearest of each first, a tap to follow. `scrawl` is the Book's hand. */
    page(j: Journey, line: string, scrawl: (s: string) => string): string {
      const me = d.pose(), by = byKind(readAt(quests(j, d.when()), j, me, me.region), me), on = goalNow()?.id, here = `, ${REGIONS[me.region - 1]?.name}`; // the region you stand in goes without saying
      const row = (q: Quest) => `<li><button type="button" data-follow="${esc(q.id)}" aria-pressed="${q.id === on}"><b>${esc(q.title)}</b>${q.id === on ? icon("navigation") : ""}<span>${esc(q.line)}</span><small>${esc(q.where.replace(here, ""))}${q.at ? ` · ${metres(Math.hypot(q.at.x - me.x, q.at.z - me.z))}` : ""}. ${esc(fill(WORDS.get, { get: q.get }))}</small></button></li>`;
      const kind = (k: Kind) => {
        const all = by[k], w = WORDS.kinds[k], top = [...all.filter((q) => q.id === on), ...all.filter((q) => q.id !== on)].slice(0, SHOWN);
        return `<section class="k-${k}"><h3>${icon(KIND_ICON[k])}${esc(w.name)}</h3>${top.length ? `<ol>${top.map(row).join("")}</ol>` : `<p class="dim">${esc(k === "catch" && by.hunt.some((q) => q.id.startsWith("catch:")) ? WORDS.chasing : w.none)}</p>`}${all.length > top.length ? `<p class="dim">${esc(fill(WORDS.more, { n: all.length - top.length }))}</p>` : ""}</section>`;
      };
      return `<div class="owed"><p class="now">${scrawl(line)}</p></div><p class="dim">${esc(on ? WORDS.leave : WORDS.follow)}</p><div class="doing">${KINDS.map(kind).join("")}</div>`;
    },
    /** For an agent: everything open, what is followed, each hunt (its den, its sign, its ring). `read(id)` finds a hunt's next sign. */
    state: () => { const j = d.journey(); return j && { open: quests(j, d.when()), follow: goalNow() ?? null, tracks: Object.keys(j.tracks ?? {}).flatMap((id) => trackOf(j, id) ?? []) }; },
    read(id: string) { const j = d.journey(); if (j) more(j, id); },
  };
}
