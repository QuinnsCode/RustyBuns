// The Tour (#7509): marketing pages, one per thing Qollab Studio offers, for someone who has never seen it. A page is
// data, one file per page in ./pages/<id>.ts exporting `page`, found here by itself (import.meta.glob), so a new page
// adds only its own file and two open Tour PRs never touch the same line. One page script (page.ts) draws them all at
// /tour.html?page=<id>; /tour.html alone is the index. Live demos are Learn's figures (src/learn/figures), loaded when
// on screen: a page names them, it never copies them.
import type { FigureId } from "../learn/figures/index.ts";
import { TOUR_PAGE } from "../paths.ts";

/** A live figure: one of Learn's, with its presets (its data attributes, as the top of each figure file lists). */
export interface TourFigure { figure: FigureId; set?: Readonly<Record<string, string>> }
/** A way on, into the real room, lesson or tool. */
export interface TourLink { name: string; href: string }

/** One cut of a trailer: a video and its poster under public/, and the label on its button. */
export interface TourCut { id: string; title: string; file: string; poster: string }

/** One stop down the page: a live figure, a few short lines on what you see, and why it matters. */
export interface TourSection extends TourFigure {
  id: string;
  /** A word or two over the heading: where on the chain this is. */
  kicker: string;
  title: string;
  /** What you see and what to do with it, a short line each. */
  say: readonly string[];
  /** Why it matters, one line. */
  why: string;
  /** Go deeper: the lesson or tool this came from. */
  more?: TourLink;
}

export interface TourPage {
  /** Its address (/tour.html?page=<id>) and the name of its file. */
  id: string;
  /** Where it sits on the index, low first. */
  order: number;
  title: string;
  /** The promise in one line, under the title. */
  promise: string;
  /** The share card's and the index card's line, about 150 letters. */
  description: string;
  /** The live demo in the hero, and one line under it. */
  hero: TourFigure & { say: string };
  /** A trailer under the hero: its cuts as buttons over one video, which loads and plays, with sound, only after a tap. */
  trailer?: { title: string; say: string; cuts: readonly TourCut[] };
  /** Four to six stops. */
  sections: readonly TourSection[];
  /** Who it's for, a short line each. */
  forWho: readonly string[];
  /** The call to action at the bottom. */
  tryIt: TourLink & { say: string };
}

// Our own files, each typed by its `export const page: TourPage`, so the glob names that shape: nothing from outside.
const FILES = import.meta.glob<TourPage>("./pages/*.ts", { eager: true, import: "page" });
/** Every Tour page, in index order. */
export const TOUR: readonly TourPage[] = Object.values(FILES).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

export const TOUR_INDEX = TOUR_PAGE;
/** A Tour page's address. */
export const tourHref = (id: string) => `${TOUR_INDEX}?page=${encodeURIComponent(id)}`;
