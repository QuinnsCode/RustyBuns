// The lessons finished, as this browser has them (signed in, src/lessons-keep.ts keeps the same list on the account): the lesson card (studio/lesson-card.ts) marks one
// when its last step goes green, on whichever page it ran, and the door's Learn card (front.ts) ticks it. Read through
// a guard: anything else in the key reads as nothing finished.
import { arr, check, oneOf } from "@rustybuns/util/guard";
import { LEARN_PATHS, LESSONS } from "./paths.ts";

export const LESSONS_DONE_KEY = "qollab-studio:lessons-done";
// every Learn path's lessons: the course's, then each path's concept lessons (src/learn/concept.ts)
const IDS = [...new Set(LEARN_PATHS.flatMap((p) => p.groups.flatMap((g) => g.lessons.map((l) => l.id))))];
const COURSE = new Set(LESSONS.map((l) => l.id));
/** The finished list as stored: lesson ids only, an unknown one dropped. */
export const DoneList = arr(oneOf(IDS), IDS.length, { drop: true });
/** The finished list with `more` in it: nothing finished is ever taken out. */
export const withDone = (had: readonly string[], more: readonly string[]): string[] => IDS.filter((id) => had.includes(id) || more.includes(id));
/** The most characters the list takes as JSON text, on its way to the account. */
export const LESSONS_MAX = JSON.stringify(IDS).length + 1024;

const told = new Set<() => void>();
/** `f` whenever the finished lessons change: one finished here or in another tab, or more come from your account. */
export function onLessonsDone(f: () => void): void { told.add(f); }
const tell = () => { for (const f of told) f(); };
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === LESSONS_DONE_KEY || e.key === null) tell(); });

/** Every Learn lesson finished here: the course's in course order, then the paths' concept lessons. */
export function learnDone(store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): string[] {
  let saved: unknown = [];
  try { saved = JSON.parse(store?.getItem(LESSONS_DONE_KEY) ?? "[]"); } catch { /* not JSON: nothing finished */ }
  const got = new Set(check(DoneList, saved) ?? []);
  return IDS.filter((id) => got.has(id));
}

/** The course's lessons finished here, in course order (its "N of 18 done"): a concept lesson isn't one of them. */
export const lessonsDone = (store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): string[] => learnDone(store).filter((id) => COURSE.has(id));

/** Mark a lesson finished (an id that isn't a Learn lesson, the crossover say, is left out). */
export function markLessonDone(id: string, store: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage): void {
  addLessonsDone([id], store);
}
/** Put these with the finished ones. */
export function addLessonsDone(ids: readonly string[], store: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage): void {
  const had = learnDone(store), all = withDone(had, ids);
  if (!store || all.length === had.length) return;
  try { store.setItem(LESSONS_DONE_KEY, JSON.stringify(all)); } catch { return; /* storage full or off: the mark is lost, the lesson still done */ }
  tell();
}
