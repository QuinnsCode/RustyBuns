// The Green Room's tours: the owner's list of things to try in Qollab Studio, each ticked from what you have really done
// (an app opened, a thing saved, a lesson finished, a party taken live), never from a press. Pure: green-room.ts gathers
// the facts and draws the cards. A tick stays: the ids done are kept in your layout (green-room-layout.ts).
import type { TourId } from "./green-room-layout.ts";
import { pathOf, STUDIO_START, type PathId } from "./paths.ts";

export interface Facts {
  /** Apps opened, by any door. */
  apps: readonly PathId[];
  /** What you've saved, by the app that made it. */
  saved: readonly PathId[];
  /** Whether you've been in a jam room. */
  jammed: boolean;
  /** The course's lessons finished, how many it has, and the next one's link; without a role that opens them, the free looks taken of the free looks there are (src/lesson-lock.ts). */
  lessons: { done: number; of: number; next: string };
  /** Whether a board of your own is on the bench, and a 3D model of your own in something you built. */
  board: boolean; model: boolean;
  /** Whether a party of yours is live, or its night has passed. */
  hosted: boolean;
}
export interface Tour {
  id: TourId; ask: string; does: string; opens: PathId; pic: string;
  /** Where it goes, by what's left to do. */
  href: (f: Facts) => string;
  /** How far along: done when `at` reaches `of`. */
  at: (f: Facts) => { at: number; of: number };
  /** Not open yet: no link, and it doesn't count. */
  soon?: true;
}
const once = (yes: boolean) => ({ at: yes ? 1 : 0, of: 1 });
const any = (list: readonly PathId[], ...ids: PathId[]) => ids.some((id) => list.includes(id));

export const TOURS: readonly Tour[] = [
  { id: "daw", ask: "Have you built a track in QDAW?", does: "Use MIDI and audio clips, like in any DAW.", opens: "daw", pic: "tool-daw", href: () => pathOf("daw").href, at: (f) => once(any(f.apps, "daw")) },
  { id: "decks", ask: "Have you been to Q2Decks, the DJ app?", does: "Mix one track into the next.", opens: "instruments", pic: "tool-decks", href: () => pathOf("instruments").href, at: (f) => once(any(f.apps, "instruments") || any(f.saved, "instruments")) },
  { id: "world", ask: "Have you made a 3D environment?", does: "Draw a room or a field and put a stage in it.", opens: "planner", pic: "tool-planner", href: () => pathOf("planner").href, at: (f) => once(any(f.saved, "planner")) },
  { id: "jam", ask: "Have you played music in a 3D environment?", does: "Walk into your studio and sit at the keys.", opens: "playground", pic: "desert-gathering", href: () => STUDIO_START, at: (f) => once(f.jammed) },
  { id: "circuits", ask: "Have you messed with circuits and sounds?", does: "Swap a part in a pedal and hear what changes.", opens: "builder", pic: "tool-amps", href: () => pathOf("builder").href, at: (f) => once(any(f.apps, "amps", "builder") || any(f.saved, "amps")) },
  { id: "lessons", ask: "Have you learned from the lessons and passed the checks?", does: "Each lesson checks your work on the gear as you go.", opens: "learn", pic: "console-room", href: (f) => f.lessons.next, at: (f) => ({ at: f.lessons.done, of: f.lessons.of }) },
  { id: "upload", ask: "Have you uploaded your own circuit and event models?", does: "Put your own board on the amp's bench, and your own 3D model on a stage.", opens: "planner", pic: "tool-speakers", href: (f) => pathOf(f.board ? "planner" : "amps").href, at: (f) => ({ at: Number(f.board) + Number(f.model), of: 2 }) },
  { id: "event", ask: "Have you run your own event?", does: "Take a party live and send the link.", opens: "event", pic: "sound-stage", href: () => pathOf("event").href, at: (f) => once(f.hosted) },
  { id: "festival", ask: "Have you run a festival?", does: "Put events together into one big weekend.", opens: "event", pic: "desk-concert", href: () => pathOf("event").href, at: () => once(false), soon: true },
];
/** The tours done: the ones kept as done, and the ones these facts finish. In TOURS order. */
export const toursDone = (f: Facts, kept: readonly TourId[]): TourId[] =>
  TOURS.flatMap((t) => { const p = t.at(f); return !t.soon && (kept.includes(t.id) || p.at >= p.of) ? [t.id] : []; });
