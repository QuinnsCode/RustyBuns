// The lessons this browser has finished, kept locally (no account): the lesson card (studio/lesson-card.ts) marks one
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

/** Every Learn lesson finished here: the course's in course order, then the paths' concept lessons. */
export function learnDone(store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): string[] {
  let saved: unknown = [];
  try { saved = JSON.parse(store?.getItem(LESSONS_DONE_KEY) ?? "[]"); } catch { /* not JSON: nothing finished */ }
  const got = new Set(check(DoneList, saved) ?? []);
  return IDS.filter((id) => got.has(id));
}

/** The course's lessons finished here, in course order (its "N of 13 done"): a concept lesson isn't one of them. */
export const lessonsDone = (store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): string[] => learnDone(store).filter((id) => COURSE.has(id));

/** Mark a lesson finished (an id that isn't a Learn lesson, the crossover say, is left out). */
export function markLessonDone(id: string, store: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage): void {
  if (!store || !IDS.includes(id)) return;
  const done = learnDone(store);
  if (done.includes(id)) return;
  try { store.setItem(LESSONS_DONE_KEY, JSON.stringify([...done, id])); } catch { /* storage full or off: the mark is lost, the lesson still done */ }
}
