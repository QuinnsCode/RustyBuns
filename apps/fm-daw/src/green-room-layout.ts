// The Green Room as a person arranged it: which apps they starred, the last ten they opened, the order of the column's
// sections, which are folded, whether it stands as icons alone, the places they pinned to Home (an app, a room they
// made in a studio, or something they saved), the tours they've done and the tab they land on. Kept on their account (/layout, through
// the Worker's token check: src/layout-store.ts) so it follows them to any device, and in this browser until that answers.
// One guard for the page and the Worker. Pure: no DOM.
import { arr, bool, check, obj, oneOf, or, str, type Guard, type Of } from "@rustybuns/util/guard";
import type { PathId, SectorId } from "./paths.ts";

/** The column's sections, in the order a new account sees them. */
export const SECTIONS = ["favorites", "recent", "learn", "sandbox", "music", "circuits"] as const;
export type SectionId = (typeof SECTIONS)[number];
/** How many apps Recent keeps. */
export const RECENT_MAX = 10;
/** What each section is called: one 3D world to build, jam and put on shows in; the DAW and the decks; and the circuits. */
export const SECTION_SAY: Record<SectionId, string> = { favorites: "Favorites", recent: "Recent", learn: "Learn", sandbox: "3D Sandbox", music: "Make Music", circuits: "Circuit Sandbox" };
export type GroupId = Exclude<SectionId, "favorites" | "recent">;
/** Each app, its lane on the front door and its section here, in PATHS order (src/paths.ts checks they agree). Kept here, not read off PATHS, so the Worker
 *  checks a layout without bundling paths.ts and every Learn lesson it can load (#7456). */
export const APP_SECTORS: readonly (readonly [PathId, SectorId, GroupId])[] = [
  ["learn", "learn", "learn"], ["planner", "studio", "sandbox"], ["daw", "studio", "music"], ["instruments", "studio", "music"], ["amps", "studio", "circuits"],
  ["builder", "studio", "circuits"], ["eurorack", "studio", "circuits"], ["speakers", "studio", "sandbox"], ["playground", "studio", "sandbox"], ["event", "event", "sandbox"],
];
const APPS = APP_SECTORS.map(([id]) => id);
const apps = (max: number) => or(arr(oneOf(APPS), max, { drop: true }), []);
const sections = or(arr(oneOf(SECTIONS), SECTIONS.length, { drop: true }), []);

/** The Green Room's tabs, along the top: Tours (what to try, ticked as you do it), News (your feed and every app), then one per part of the world. */
export const TABS = ["tours", "news", "learn", "build", "event"] as const;
export type TabId = (typeof TABS)[number];
/** The tab you land on. "home" was News before there were tours, and what everyone kept without choosing: it reads as Tours. "studio" was
 *  a tab of its own until its lane became Build (#8183). */
const Land: Guard<TabId> = (v) => (v === "home" ? "tours" : v === "studio" ? "build" : oneOf(TABS)(v));
/** The things to try on the Tours tab (src/tours.ts), here so the Worker checks a layout without the pages. */
export const TOUR_IDS = ["daw", "decks", "world", "jam", "circuits", "lessons", "event", "festival", "model", "speaker", "board", "rack"] as const;
export type TourId = (typeof TOUR_IDS)[number];
const KeptTours = arr(oneOf([...TOUR_IDS, "upload"] as const), TOUR_IDS.length + 1, { drop: true });
/** The tours ticked. "upload" was one tour, your own circuit and your own model both: a tick kept from it is a tick on each. */
const Tours: Guard<TourId[]> = (v) => {
  const kept = KeptTours(v);
  return kept && [...new Set(kept.flatMap((t): TourId[] => (t === "upload" ? ["board", "model"] : [t])))];
};
/** How many places News keeps pinned. */
export const PLACES_MAX = 12;
/**
 * A place pinned to News: an app (`id` is the app), a room in a studio (`id` the room, `studio` its studio), or a
 * thing you saved (`id` its id, `path` the app that opens it). `name` is what its card says.
 */
export const Place = obj({ kind: oneOf(["app", "room", "saved"] as const), id: str(80, { min: 1, re: /^[\w.-]+$/ }), path: oneOf(APPS), studio: or(str(64, { min: 0, re: /^[a-z0-9-]*$/ }), ""), name: or(str(60, { min: 0 }), "") });
export type Place = Of<typeof Place>;

export const Layout = obj({
  favorites: apps(APPS.length), recent: apps(RECENT_MAX), order: sections, folded: sections, icons: or(bool(), false),
  places: or(arr(Place, PLACES_MAX, { drop: true }), []), land: or(Land, "tours"),
  tours: or(Tours, []),
});
export type Layout = Of<typeof Layout>;
/** The most characters a kept layout may take on the way in. */
export const LAYOUT_MAX = 4096;

export const FRESH: Layout = { favorites: [], recent: [], order: [...SECTIONS], folded: [], icons: false, places: [], land: "tours", tours: [] };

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

const same = (a: Place, b: Place) => a.kind === b.kind && a.id === b.id;
/** Pins `p` to News (last), or takes it off; a full one pins nothing more. */
export const pinned = (l: Layout, p: Place): Layout =>
  l.places.some((x) => same(x, p)) ? { ...l, places: l.places.filter((x) => !same(x, p)) } : l.places.length >= PLACES_MAX ? l : { ...l, places: [...l.places, p] };
export const isPinned = (l: Layout, p: Pick<Place, "kind" | "id">) => l.places.some((x) => x.kind === p.kind && x.id === p.id);

/** The apps a section lists: the starred ones, the recent ones, or a group's own. */
export const appsIn = (l: Layout, s: SectionId): PathId[] =>
  s === "favorites" ? l.favorites : s === "recent" ? l.recent : APP_SECTORS.flatMap(([id, , group]) => (group === s ? [id] : []));
