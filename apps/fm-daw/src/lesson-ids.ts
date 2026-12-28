// The finished lessons as the account keeps them (`/lessons`, layout-store.ts): a bounded list of ids, not checked
// against the lessons there are. The Worker reads this, so it must never load Learn (src/paths.ts, #7456); the page
// knows the lessons and leaves out an id that isn't one (lessons-done.ts).
import { arr, str } from "@rustybuns/util/guard";

/** The most ids an account keeps, and the longest one: several times what Learn has. The list only grows, so both hold after a merge too. */
export const IDS_MAX = 500, ID_MAX = 40;
export const LessonIds = arr(str(ID_MAX, { re: /^[a-z0-9-]+$/ }), IDS_MAX, { drop: true });
/** The most characters the list takes as JSON text. */
export const LESSONS_MAX = IDS_MAX * (ID_MAX + 3) + 2;
/** Both lists as one, each id once, what was there first: a full list keeps what it has. */
export const mergeIds = (had: readonly string[], sent: readonly string[]): string[] => [...new Set([...had, ...sent])].slice(0, IDS_MAX);
