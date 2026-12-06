// The Green Room's app column as a person arranged it: which apps they starred, the last ten they opened, the order of
// the column's sections, which are folded, and whether it stands as icons alone. Kept on their account (/layout, through
// the Worker's token check: src/layout-store.ts) so it follows them to any device, and in this browser until that answers.
// One guard for the page and the Worker. Pure: no DOM.
import { arr, bool, check, obj, oneOf, or, type Of } from "@rustybuns/util/guard";
import { PATHS, type PathId, type SectorId } from "./paths.ts";

/** The column's sections, in the order a new account sees them. */
export const SECTIONS = ["favorites", "recent", "learn", "studio", "event"] as const;
export type SectionId = (typeof SECTIONS)[number];
/** How many apps Recent keeps. */
export const RECENT_MAX = 10;
const APPS = PATHS.map((p) => p.id);
const apps = (max: number) => or(arr(oneOf(APPS), max, { drop: true }), []);
const sections = or(arr(oneOf(SECTIONS), SECTIONS.length, { drop: true }), []);

export const Layout = obj({ favorites: apps(APPS.length), recent: apps(RECENT_MAX), order: sections, folded: sections, icons: or(bool(), false) });
export type Layout = Of<typeof Layout>;
/** The most characters a kept layout may take on the way in. */
export const LAYOUT_MAX = 4096;

export const FRESH: Layout = { favorites: [], recent: [], order: [...SECTIONS], folded: [], icons: false };

/** A layout read from anywhere (the account, this browser), made whole: every section once, in its order, new ones at the end. */
export function layoutOf(v: unknown): Layout {
  const l = check(Layout, v) ?? FRESH;
  const order = [...new Set(l.order)];
  return { ...l, favorites: [...new Set(l.favorites)], recent: [...new Set(l.recent)], order: [...order, ...SECTIONS.filter((s) => !order.includes(s))] };
}

/** Stars `id`, or takes its star off. */
export const starred = (l: Layout, id: PathId): Layout =>
  ({ ...l, favorites: l.favorites.includes(id) ? l.favorites.filter((f) => f !== id) : [...l.favorites, id] });
/** `id` was opened: first in Recent, which keeps RECENT_MAX. */
export const opened = (l: Layout, id: PathId): Layout => ({ ...l, recent: [id, ...l.recent.filter((r) => r !== id)].slice(0, RECENT_MAX) });
/** Moves section `s` by `by` places (up is -1), or to just before `before` when dragged there. */
export function moved(l: Layout, s: SectionId, by: number | { before: SectionId | null }): Layout {
  const rest = l.order.filter((o) => o !== s);
  const at = typeof by === "number" ? Math.max(0, Math.min(rest.length, l.order.indexOf(s) + by)) : by.before === null ? rest.length : rest.indexOf(by.before);
  return { ...l, order: [...rest.slice(0, at), s, ...rest.slice(at)] };
}
/** Folds section `s` shut, or opens it. */
export const folded = (l: Layout, s: SectionId): Layout => ({ ...l, folded: l.folded.includes(s) ? l.folded.filter((f) => f !== s) : [...l.folded, s] });

/** The apps a section lists: the starred ones, the recent ones, or a lane's own. */
export const appsIn = (l: Layout, s: SectionId): PathId[] =>
  s === "favorites" ? l.favorites : s === "recent" ? l.recent : PATHS.filter((p) => p.sector === (s satisfies SectorId)).map((p) => p.id);
