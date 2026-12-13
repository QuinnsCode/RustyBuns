// An Explore lesson (#7361): the same subjects as Learn's paths, for kids to high school. The young twin of one concept
// lesson (concept.ts): one toy to play with, 3 to 6 short steps each with a picture or the toy, one "Try it" on a real
// tool of ours, and "Want the real version?" to its twin. No maths block, no problem set. One file per lesson in
// ./explore/, listed below in the order they are shown: this list is the order (never an import namespace, which sorts
// by name). The page is the concept lessons' own (page.ts), and each subject's Explore card on the Learn board lists them.
// This list holds every body: only scripts/learn-heads.ts and tests import it. Menus read EXPLORE_HEADS (heads.ts) and the
// page loads one body by its head's `body()` (#7441). After adding a lesson here, run `bun scripts/learn-heads.ts`.
import type { ConceptPath, LessonHead } from "./concept.ts";
import type { FigureId } from "./figures/index.ts";
import { lesson as electricity } from "./explore/electricity.ts";
import { lesson as conductors } from "./explore/conductors.ts";
import { lesson as silicon } from "./explore/silicon.ts";
import { lesson as diode } from "./explore/diode.ts";
import { lesson as squash } from "./explore/squash.ts";
import { lesson as pushFlow } from "./explore/push-flow.ts";
import { lesson as resistor } from "./explore/resistor.ts";
import { lesson as rowSide } from "./explore/row-side.ts";
import { lesson as capacitor } from "./explore/capacitor.ts";
import { lesson as decibels } from "./explore/decibels.ts";
import { lesson as speaker } from "./explore/speaker.ts";
import { lesson as schematic } from "./explore/schematic.ts";
import { lesson as route } from "./explore/route.ts";
import { lesson as layers } from "./explore/layers.ts";
import { lesson as fab } from "./explore/fab.ts";
import { lesson as solder } from "./explore/solder.ts";
import { lesson as boardTest } from "./explore/test.ts";
import { lesson as sound } from "./explore/sound.ts";
import { lesson as mic } from "./explore/mic.ts";
import { lesson as gain } from "./explore/gain.ts";
import { lesson as hum } from "./explore/hum.ts";
import { lesson as filter } from "./explore/filter.ts";

/** One idea, with its picture: a figure (the toy itself, or a real lesson's), started as `set` says (its data presets). */
export interface ExploreStep { say: string; term?: { word: string; means: string }; figure: FigureId; set?: Readonly<Record<string, string>> }

export interface ExploreLesson {
  /** Its address (/learn.html?lesson=<id>) and its done mark. */
  id: string;
  level: "explore";
  /** The subject's Explore card it sits on (paths.ts LEARN_PATHS). */
  path: Extract<ConceptPath, `explore-${string}`>;
  title: string;
  minutes: number;
  /** The one toy the lesson opens on (its own figure file on figure-ui.ts), and one sentence under it. */
  toy: { figure: FigureId; say: string };
  steps: readonly ExploreStep[];
  /** One thing to try on a real tool of ours. */
  tryIt: { say: string; href: string };
  /** "Want the real version?": the concept lesson this one is the young twin of. */
  real: { say: string; lesson: string };
  /** The lesson card's "You can now" line ends with this. */
  canNow: string;
}

/** Every Explore lesson, in the order each subject's card shows them. */
export const EXPLORE_LESSONS: readonly ExploreLesson[] = [
  electricity, conductors, silicon, diode, squash,
  pushFlow, resistor, rowSide, capacitor, decibels, speaker,
  // Make a board (#7423)
  schematic, route, layers, fab, solder, boardTest,
  // Make it loud (#7422)
  sound, mic, gain, hum, filter,
];

export type ExploreHead = LessonHead<ExploreLesson["path"], ExploreLesson>;
