// Explore, Circuits, 3 (#7421): parts in a row or side by side. The young twin of `series-parallel`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-row-side",
  level: "explore",
  path: "explore-ee",
  title: "Lamps in a row or side by side",
  minutes: 7,
  toy: { figure: "toy-lamps", say: "Light one lamp, then two in a row, then two side by side. Which way are they brightest?" },
  steps: [
    { say: "One lamp on a 3 V battery gets the whole push. 300 mA flows through it, and it glows at full brightness.", figure: "toy-lamps", set: { way: "one" } },
    { say: "Put two lamps in a row and there is only one path. The current must go through both, so they share the push: 1.5 V each. Half the push drives half the current, so each lamp gets a quarter of the power and is much dimmer.", figure: "toy-lamps", set: { way: "row" },
      term: { word: "in series", means: "one after another on one path, so a single current runs through them all." } },
    { say: "Put them side by side and each lamp has its own path from one end of the battery to the other. Each gets the full 3 V, so each glows as brightly as one lamp alone.", figure: "toy-lamps", set: { way: "side" },
      term: { word: "in parallel", means: "side by side, each part joined across the same pair of points, so each feels the same push." } },
    { say: "Side by side, the battery feeds both paths at once: 600 mA, twice as much as for one lamp. It hands out its energy twice as fast, so it lasts about half as long.", figure: "toy-lamps", set: { way: "side" } },
    { say: "The lights in a house are wired side by side. Each gets the full push, and one can be off while the rest stay on. In a row, one broken lamp opens the only path, and every lamp goes out.", figure: "toy-lamps", set: { way: "row" } },
  ],
  tryIt: { say: "Open Circuit Lab and follow the tracks on the pedal's board. Two parts joined end to end, with nothing else joined where they meet, are in series. Parts whose two ends join the same two tracks are in parallel.", href: "/builder.html" },
  real: { say: "See how two resistors in a row split a push: the voltage divider inside every volume knob.", lesson: "series-parallel" },
  canNow: "tell parts in series from parts in parallel, and say what each does to the current",
};
