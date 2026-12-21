// The ? card's levels (help.ts): two rows to start, each opening on a little more, and one search over all of it.
// Keys come from actions.ts, lessons from lessons.ts and gear names from addables.ts. Pure: no DOM.
import { ACTIONS, WHERE, card, type Action } from "./actions.ts";
import { ADDABLES } from "./addables.ts";
import { LESSONS, type LessonId } from "./lessons.ts";
import type { SpotKind } from "./room.ts";

export type Lesson = (typeof LESSONS)[number];
export type Row =
  | { t: "topic"; topic: Topic }
  | { t: "add" }
  | { t: "lesson"; lesson: Lesson }
  | { t: "key"; action: Action };
export interface Topic {
  id: string;
  title: string;
  line: string;
  icon: string;
  /** Other words people type for it. */
  words?: string;
  rows: Row[];
}

/** The row that opens the Add panel. */
export const ADD = { title: "Add to this room", line: "Speakers, instruments, mics and screens", icon: "plus" };

type Shelf = "guitar" | "guitar-more" | "speakers" | "speakers-more" | "synths";
/** Where each lesson sits: the first ones a level up from the "more" ones. A new lesson has to pick. */
const SHELF: Record<LessonId, Shelf> = {
  guitar: "guitar", signal: "guitar", gain: "guitar", safe: "guitar", split: "guitar-more", loop: "guitar-more", sheet: "guitar-more",
  pa: "speakers", plugs: "speakers", rack: "speakers-more", subs: "speakers-more", crossover: "speakers-more",
  voice: "synths", wall: "synths",
};
const lessons = (s: Shelf): Row[] => LESSONS.filter((l) => SHELF[l.id] === s).map((lesson) => ({ t: "lesson", lesson }));
const keys = (actions: Action[]): Row[] => actions.map((action) => ({ t: "key", action }));
const topic = (id: string, title: string, line: string, icon: string, rows: Row[], words?: string): Row => ({ t: "topic", topic: { id, title, line, icon, rows, words } });

/** The keys you need to get about; the rest of the walking keys are a level down. */
const FIRST_KEYS = ["WASD", "Mouse", "E", "Space"];

/** The first level: moving about and placing gear; sat down, the keys under your hands come first. */
export function helpTop(seat: SpotKind | null): Row[] {
  const groups = card(seat), of = (w: Action["where"]) => groups.find((g) => g.where === w)?.actions ?? [];
  const walk = of("walk"), first = (a: Action) => FIRST_KEYS.includes(a.key);
  return [
    ...(seat === null ? [] : [topic("here", "Your keys now", groups[0]!.title, "keyboard", keys(groups[0]!.actions))]),
    topic("move", "Move around", "Walk, look and sit down", "move", [
      ...keys(walk.filter(first)),
      topic("walk-more", "More walking keys", "Run, camera, guitar, mixer", "footprints", keys(walk.filter((a) => !first(a)))),
      topic("seat", WHERE.seat, "Play notes, octaves, bend", "keyboard-music", keys(ACTIONS.filter((a) => a.where === "seat"))),
      topic("desk", WHERE.desk, "Groove, record, mute", "sliders-horizontal", keys(of("desk"))),
    ], "controls keys keyboard mouse gamepad moving"),
    topic("gear", "Place sound equipment", "Add gear, then learn to connect it", "speaker", [
      { t: "add" },
      topic("guitar", "Guitar and amp", "Connect it, then set the sound", "guitar", [
        ...lessons("guitar"),
        topic("guitar-more", "More with pedals", "Two at once, echo, build your own", "circuit-board", lessons("guitar-more")),
      ]),
      topic("speakers", "Speakers", "Set up a PA and its cables", "speaker", [
        ...lessons("speakers"),
        topic("speakers-more", "Bigger speaker rigs", "Amp racks, subs, crossovers", "sliders-horizontal", lessons("speakers-more")),
      ], "pa sound system"),
      topic("synths", "Synth wall", "Patch a voice, then play it", "waves", lessons("synths"), "modular eurorack"),
    ], "gear setup lessons learn"),
  ];
}

/** Every row under these, a row before what it opens on. */
export const allRows = (rows: Row[]): Row[] => rows.flatMap((r) => (r.t === "topic" ? [r, ...allRows(r.topic.rows)] : [r]));

const GEAR = Object.values(ADDABLES).map((a) => a.name).join(" ");
const text = (r: Row): string => {
  if (r.t === "topic") return `${r.topic.title} ${r.topic.words ?? ""}`;
  if (r.t === "add") return `${ADD.title} ${ADD.line} place put ${GEAR}`;
  if (r.t === "lesson") return `${r.lesson.title} ${r.lesson.blurb}`;
  return `${r.action.key} ${r.action.does} ${r.action.short ?? ""}`;
};
const wordsOf = (s: string) => s.toLowerCase().split(/[^a-z0-9?/\[\]]+/).filter(Boolean);
const FILLER = new Set("a an the i to in on my me do how can what where is it of and with".split(" "));

/** What the typed words find: rows with a word starting with each one, or with any of them when none has all. */
export function findHelp(typed: string, seat: SpotKind | null): Row[] {
  const all = wordsOf(typed), kept = all.filter((w) => !FILLER.has(w));
  const want = (kept.length ? kept : all).map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));
  if (!want.length) return [];
  // sat down, "Your keys now" repeats keys from the lists below it: each row once
  const seen = new Set<unknown>();
  const rows = allRows(helpTop(seat)).filter((r) => {
    const what = r.t === "topic" ? r.topic.id : r.t === "add" ? "add" : r.t === "lesson" ? r.lesson : r.action;
    return !seen.has(what) && !!seen.add(what);
  });
  const hits = (r: Row) => { const have = wordsOf(text(r)); return want.filter((w) => have.some((h) => h.startsWith(w))).length; };
  const full = rows.filter((r) => hits(r) === want.length);
  return full.length ? full : rows.filter((r) => hits(r) > 0);
}
