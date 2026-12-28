// The finished lessons (lessons-done.ts) on your eqosys account, at `/lessons` (layout-store.ts). Lessons are only ever
// added: the account puts what it is sent with what it has, and this browser does the same with the answer, so a send
// that fails, or a page closed half way, loses nothing and the next page sends it again. A browser two people sign in
// on keeps a list for each. What was finished here before anyone signed in goes to the first who does.
import { getJson } from "@rustybuns/util/http";
import { peek } from "@rustybuns/util/token";
import { LessonIds } from "./lesson-ids.ts";
import { addLessonsDone, learnDone, LESSONS_DONE_KEY, onLessonsDone, withDone } from "./lessons-done.ts";

/** Whose list this browser shows: an account's id; none until someone signs in. */
export const LESSONS_OWNER_KEY = "qollab-studio:lessons-owner";
const asideKey = (uid: string) => `${LESSONS_DONE_KEY}:${uid}`;

type Store = Pick<Storage, "getItem" | "setItem">;
/** Make the list here `uid`'s. Someone else's is put aside under their id and `uid`'s own brought back, before anything
 *  is sent. False when the browser couldn't keep it: nothing has changed then, and nothing may be sent. */
export function claimLessons(uid: string, store: Store = localStorage): boolean {
  try {
    const owner = store.getItem(LESSONS_OWNER_KEY);
    if (owner === uid) return true;
    if (owner) {
      const at = (key: string) => learnDone({ getItem: () => store.getItem(key) });
      store.setItem(asideKey(owner), JSON.stringify(withDone(at(asideKey(owner)), at(LESSONS_DONE_KEY))));
      store.setItem(LESSONS_DONE_KEY, store.getItem(asideKey(uid)) ?? "[]");
    }
    store.setItem(LESSONS_OWNER_KEY, uid);
    return true;
  } catch { return false; }
}

let token: (() => string | null) | null = null;
/** What the account last said it has, and whose it is. */
let kept: { uid: string; ids: readonly string[] } | null = null;

/** The account's list and this browser's made the same. False: signed out, or the account didn't take it (yet). */
async function sync(): Promise<boolean> {
  const t = token?.(), uid = t ? peek(t)?.sub : undefined;
  if (!t || !uid || !claimLessons(uid)) return false;
  const ask = async (init?: RequestInit) => {
    const ids = await getJson(`${location.origin}/lessons?token=${encodeURIComponent(t)}`, LessonIds, init);
    // someone else may have signed in, in another tab, while the account answered
    if (!ids || localStorage.getItem(LESSONS_OWNER_KEY) !== uid) return false;
    kept = { uid, ids };
    addLessonsDone(ids);
    return true;
  };
  if (kept?.uid !== uid && !await ask()) return false;
  const mine = learnDone();
  if (mine.every((id) => kept?.ids.includes(id))) return true;
  // keepalive: the last step's "Next lesson" may leave the page at once
  return ask({ method: "PUT", body: JSON.stringify(mine), keepalive: true });
}

let settled: Promise<boolean> | null = null;
/** Keep the finished lessons on the account from now on. `tok` is the token now (null signed out), `ready` settles once
 *  it can say. Once a page: answers true when the account has everything this browser has. */
export function lessonsOnAccount(tok: () => string | null, ready?: Promise<unknown>): Promise<boolean> {
  if (settled) return settled;
  token = tok;
  onLessonsDone(() => void sync());
  return (settled = (async () => { await ready; return sync(); })().catch(() => false));
}
