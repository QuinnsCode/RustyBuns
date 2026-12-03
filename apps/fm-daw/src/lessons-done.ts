// The lessons this browser has finished, kept locally (no account): the lesson card (studio/lesson-card.ts) marks one
// when its last step goes green, on whichever page it ran, and the door's Learn card (front.ts) ticks it. Read through
// a guard: anything else in the key reads as nothing finished.
import { arr, check, oneOf } from "@rustybuns/util/guard";
import { LESSONS } from "./paths.ts";

export const LESSONS_DONE_KEY = "qollab-studio:lessons-done";
const IDS = LESSONS.map((l) => l.id);
/** The finished list as stored: course ids only, an unknown one dropped. */
export const DoneList = arr(oneOf(IDS), IDS.length, { drop: true });

/** The course's lessons finished here, in course order. */
export function lessonsDone(store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): string[] {
  let saved: unknown = [];
  try { saved = JSON.parse(store?.getItem(LESSONS_DONE_KEY) ?? "[]"); } catch { /* not JSON: nothing finished */ }
  const got = new Set(check(DoneList, saved) ?? []);
  return IDS.filter((id) => got.has(id));
}

/** Mark a course lesson finished (an id that isn't one of the course's, the crossover say, is left out). */
export function markLessonDone(id: string, store: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage): void {
  if (!store || !IDS.includes(id)) return;
  const done = lessonsDone(store);
  if (done.includes(id)) return;
  try { store.setItem(LESSONS_DONE_KEY, JSON.stringify([...done, id])); } catch { /* storage full or off: the mark is lost, the lesson still done */ }
}
