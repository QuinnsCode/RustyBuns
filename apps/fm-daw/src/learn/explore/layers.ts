// Explore, Make a board, 3 (#7423): a board is a stack of layers; current goes round a loop, and a ground plane gives
// it a wide way back. The young twin of `ground-planes`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-layers",
  level: "explore",
  path: "explore-boards",
  title: "A board is a sandwich: its layers",
  minutes: 12,
  toy: { figure: "toy-layers", say: "Show the top copper, the bottom copper or both, light up the ground net, and turn Q Dist over to look at it from below." },
  steps: [
    { say: "A board is a stack of thin sheets. The middle is a stiff sheet of glass fibre set in resin, called FR-4. A thin skin of copper covers each face. The list beside the picture gives each sheet's thickness in µm, thousandths of a millimetre.", figure: "layer-stack",
      term: { word: "layer", means: "one of the thin sheets a board is stacked from." } },
    { say: "Pulled right apart, the outer layers show. Solder mask, the coat that makes most boards green, covers the copper on each face. On top sits silkscreen, the white print that names each part and shows where it goes.", figure: "layer-stack", set: { explode: "1" },
      term: { word: "solder mask", means: "the thin coloured coat over a board's copper, open only at the pads, so solder sticks only there." } },
    { say: "Q Dist has copper on both layers, top and bottom, about as much on each. Its 16 vias, ringed in the picture, join the two. A pad's hole goes right through the board, so each pin reaches both sides.", figure: "toy-layers", set: { side: "both" },
      term: { word: "via", means: "a small hole lined with copper that joins copper on two layers of a board." } },
    { say: "Current always goes round a loop: out along one path, back along another. On a board the way back is the ground net, and a ground plane gives it a wide, short road home. Slide the frequency low and the way back spreads out; slide it high and it hugs the trace.", figure: "return-path",
      term: { word: "frequency", means: "how many times a second a signal swings up and down." } },
    { say: "Cut a slot in the plane with the second slider, and the current must detour past its end. Its loop grows: the picture gives its size in mm², square millimetres. A bigger loop picks up more noise.", figure: "return-path",
      term: { word: "ground plane", means: "a whole layer, or a wide patch, of copper given over to ground." } },
    { say: "Q Dist has no ground plane. Light its ground net: it is ordinary traces on both sides, joining 13 pins. For a 9 V pedal with small, slow signals that works well. Boards with fast chips gain far more from a plane.", figure: "toy-layers", set: { side: "both", ground: "1" } },
  ],
  tryIt: { say: "In Circuit Lab, choose Q Dist, then press Top, then Bottom. Hunt for a wide sheet of copper on either side. You won't find one: Q Dist carries its ground on thin lines.", href: "/builder.html" },
  real: { say: "See why a fast signal's return hugs its trace, and what a slot cut in a plane does to it.", lesson: "ground-planes" },
  canNow: "name a board's layers and say what a ground plane is for",
};
