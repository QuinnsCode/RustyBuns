// Explore, Make a board, 3 (#7423): a board is a stack of layers; current goes round a loop, and a ground plane gives
// it a wide way back. The young twin of `ground-planes`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-layers",
  level: "explore",
  path: "explore-boards",
  title: "A board is a sandwich: its layers",
  minutes: 10,
  toy: { figure: "toy-layers", say: "Show the top copper, the bottom copper or both, and turn Q Dist over to look at it from below." },
  steps: [
    { say: "A board is a stack of thin sheets. In the middle is a stiff sheet of glass fibre set in resin. A thin skin of copper is stuck on each face. Pull the layers apart in this piece of a board to see them.", figure: "layer-stack",
      term: { word: "layer", means: "one of the thin sheets a board is stacked from." } },
    { say: "Over the copper goes a thin coat, most often green, that keeps solder off everywhere but the pads. On top of that, white print shows each part's name and place.", figure: "layer-stack",
      term: { word: "solder mask", means: "the thin coloured coat over a board's copper, open only at the pads." } },
    { say: "Q Dist has copper on two layers, top and bottom, with about as much on each, and its 16 vias join the two. A pad's hole goes right through, so a pin reaches both sides.", figure: "toy-layers", set: { side: "top" } },
    { say: "Current always goes round a loop: out along a trace and back by another path. That way back is the ground net. A whole layer of ground copper gives it a wide, short way home. Slide the frequency: slow signals spread out; fast ones come back right under their trace.", figure: "return-path",
      term: { word: "ground plane", means: "a whole layer, or a big area, of copper that is all ground." } },
    { say: "Q Dist has no ground plane. Turn it over: its ground is ordinary traces joining 13 pins. For a 9 V pedal with small, slow signals that works. Boards with fast chips gain much more from a plane.", figure: "toy-layers", set: { side: "bottom", from: "below" } },
  ],
  tryIt: { say: "Open Q Builder, pick Q Dist and press Bottom above its board. Look for one big area of copper. There is none: Q Dist's ground is a net of traces.", href: "/builder.html" },
  real: { say: "See why a fast signal's return hugs its trace, and what a slot cut in a plane does to it.", lesson: "ground-planes" },
  canNow: "name a board's layers and say what a ground plane is for",
};
