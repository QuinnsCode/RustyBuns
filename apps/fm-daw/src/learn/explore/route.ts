// Explore, Make a board, 2 (#7423): placing the parts, then laying copper so every net is joined and no two touch. The
// young twin of `layout-routing`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-route",
  level: "explore",
  path: "explore-boards",
  title: "Lay the copper: from parts to a board",
  minutes: 10,
  toy: { figure: "toy-route", say: "Slide the copper, or press Play, to lay Q Dist's own copper one net at a time. A net's dashed lines go once its copper joins all its pins." },
  steps: [
    { say: "First each part gets its spot on the board. Q Dist's parts sit roughly in the order the guitar's signal goes through them, so the copper between them stays short and the input stays away from the output.", figure: "toy-route", set: { drawn: "0" },
      term: { word: "layout", means: "choosing where each part sits on a board." } },
    { say: "Then copper joins the pins of each net. On a board the wires are flat strips of copper stuck to its surface. Q Dist's are 0.15 mm wide: about two hairs side by side.", figure: "toy-route", set: { drawn: "0.5" },
      term: { word: "trace", means: "a flat strip of copper on a board that joins the pins of one net." } },
    { say: "Two different nets must never touch, or current takes a path it should not. So traces keep a gap between them. When there is no way past, a trace goes on along the other side of the board.", figure: "toy-route", set: { drawn: "1", side: "bottom" },
      term: { word: "short circuit", means: "two nets touching by mistake, so current takes a path it should not." } },
    { say: "A trace gets to the other side through a via: a tiny hole with copper on its inside wall, joining a trace on top to one underneath. Q Dist has 16 of them, ringed in this picture.", figure: "toy-layers", set: { side: "both" },
      term: { word: "via", means: "a small hole lined with copper that joins traces on two layers of a board." } },
  ],
  tryIt: { say: "Open Q Builder, pick Q Dist, and press Top, then Bottom, above its board. Find a spot where copper stops on one side and starts again on the other: you have found a via.", href: "/builder.html" },
  real: { say: "Size a trace for the current it carries, keep nets apart, and place parts so noise stays out.", lesson: "layout-routing" },
  canNow: "say what placing parts and laying copper mean, and what a via is",
};
