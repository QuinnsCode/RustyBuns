// The apps this browser has opened, by whichever door: the shared bar (shell.ts) marks one when its page loads, and the
// Green Room's tours (tours.ts) tick off it. Read through a guard: anything else in the key reads as nothing opened.
import { arr, check, oneOf } from "@rustybuns/util/guard";
import { PATHS, type PathId } from "./paths.ts";

export const VISITS_KEY = "qollab-studio:visits";
/** The board of your own on Amps & Pedals' bench (amp/bench-slot.ts): the tours only ask whether there is one. */
export const BENCH_KEY = "q-amp-bench";

/** The case you planned in the Eurorack Builder (eurorack/main.ts), kept once you change something in it. */
export const RACK_KEY = "qs-eurorack-rack";

const IDS = PATHS.map((p) => p.id);
const Visits = arr(oneOf(IDS), IDS.length, { drop: true });
/** A page's path as the site or the dev server spells it: /decks and /decks.html are one page. */
const bare = (path: string) => path.replace(/[?#].*$/, "").replace(/\.html$/, "");

export function visits(store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): PathId[] {
  try { return check(Visits, JSON.parse(store?.getItem(VISITS_KEY) ?? "[]")) ?? []; } catch { return []; } // no storage, or not JSON
}
/** Marks the app at `path` opened; a page that isn't an app's is left out. */
export function markVisit(path: string, store: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage): void {
  const id = PATHS.find((p) => bare(p.href) === bare(path))?.id, had = visits(store);
  if (!id || had.includes(id)) return;
  try { store?.setItem(VISITS_KEY, JSON.stringify([...had, id])); } catch { /* private window: not marked */ }
}
