// A concept lesson (#7381): Learn's "How it works" line, from the electron to the circuit board. A lesson is data, one
// file per lesson in ./lessons/, listed by one line in ./lessons/index.ts. One page (/learn.html?lesson=<id>, page.ts)
// draws any of them: the wonder (one big moving picture), the steps in plain words, the maths, a worked example, a
// problem set with folded answers, one check on a real tool of ours, then "Why does that happen?" (one stop down) and
// "Where is it in our gear?". Pure: no DOM here. Menus read a lesson's head (heads.ts, generated from the bodies by
// scripts/learn-heads.ts); only the lesson page loads a body, one at a time (#7441).
import type { FigureId } from "./figures/index.ts";
import type { Formula } from "./math.ts";

/** The Learn paths a concept lesson can sit in (paths.ts LEARN_PATHS ids). */
export type ConceptPath = "ee" | "physics" | "boards" | "mix" | "explore-setup" | "explore-ee" | "explore-physics" | "explore-boards";

/** One idea. `term` is a new word, explained the first time the line uses it. `figure` is a live figure or 3D scene. */
export interface ConceptStep { say: string; term?: { word: string; means: string }; figure?: FigureId }
/** A link out, or into one of our tools. */
export interface Link { name: string; href: string }

/** What a menu, the Learn board and the door show of a lesson (heads.ts, one line each), and `body`, which loads the
 *  whole lesson from its own file: only /learn.html calls it. `does` is its opening line, `terms` its first three new words. */
export interface LessonHead<P extends ConceptPath, L> {
  id: string; path: P; title: string; minutes: number; does: string; canNow: string; terms: readonly string[]; body: () => Promise<L>;
}
export type ConceptHead = LessonHead<ConceptPath, ConceptLesson>;

export interface ConceptLesson {
  /** Its address (/learn.html?lesson=<id>) and its done mark. The full ladder of ids is on #7382. */
  id: string;
  path: ConceptPath;
  title: string;
  minutes: number;
  /** The one big moving picture the lesson opens on, and one sentence under it. */
  wonder: { figure: FigureId; say: string };
  steps: readonly ConceptStep[];
  /** After the plain words: the same ideas as equations. */
  maths: readonly { say: string; formula: Formula }[];
  worked: { ask: string; steps: readonly { say: string; formula?: Formula }[]; answer: string };
  /** A short problem set; each answer is folded until asked for. */
  problems: readonly { ask: string; answer: string }[];
  /** One check done on a real tool of ours (Circuit Lab, Q Amp, the bench), not a quiz; `then`, a second one after it. */
  check: { say: string; href: string; then?: { say: string; href: string } };
  /** "Why does that happen?": the lesson one stop down, or null at the bottom of the line. A lesson not built yet is
   *  "coming soon" and turns into a link once its file is in ./lessons/. */
  why: { say: string; lesson: string | null };
  /** "Where is it in our gear?": the real pedal, amp or board in Qollab Studio. */
  gear: { say: string; href: string };
  /** The lesson card's "You can now" line ends with this (paths.ts `Lesson.canNow`). */
  canNow: string;
  /** Open courseware and free textbooks. Links only: never their words or figures. */
  readMore: readonly Link[];
}

/**
 * The order a path shows its lessons: the ladder on #7382, one path after another (ee keeps `decibels` before
 * `capacitors-rc`, a call logged there). An `import * as` namespace sorts its keys alphabetically, so the index file's
 * line order can't be the order; this list is. Ids of lessons still in flight may sit here before their file lands, and
 * test/concept-order.test.ts fails when a lesson in ./lessons/index.ts is missing from it.
 */
export const LESSON_ORDER: readonly string[] = [
  "electron", "atoms", "bands", "silicon", "doping", "pn-junction", "diode-drop", "breakdown", "bjt", "fet", "tube", "soft-hard-clipping",
  "voltage-current", "ohms-law", "series-parallel", "decibels", "capacitors-rc", "inductors-impedance", "ground-hum",
  "op-amp", "buffers-gain", "tone-stack", "clipping", "pedal-floor",
  "power-amp-classes", "rails-heat", "tube-output-stage", "speaker-load", "wire-a-stack",
  "schematic-netlist", "layout-routing", "ground-planes", "fab-files", "soldering", "board-test", "microcontroller", "adc-dac", "firmware", "midi",
  "mix-what", "mix-headroom", "mix-pan", "mix-ear", "mix-cut", "mix-shape", "mix-comp", "mix-comp-two", "mix-room", "mix-delay", "mix-bus", "mix-small",
];
/** A concept lesson's page. */
export const conceptHref = (id: string) => `/learn.html?lesson=${encodeURIComponent(id)}`;
