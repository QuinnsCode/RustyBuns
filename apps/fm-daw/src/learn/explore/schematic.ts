// Explore, Make a board, 1 (#7423): a schematic shows which pins are joined, and each set of joined pins is a net. The
// young twin of `schematic-netlist`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-schematic",
  level: "explore",
  path: "explore-boards",
  title: "Draw a circuit: the schematic and its nets",
  minutes: 10,
  toy: { figure: "toy-nets", say: "Pick a net, a set of pins joined together, and see which pins on Q Dist's real board it joins. Then show the copper to see the path it really takes." },
  steps: [
    { say: "Before a board is made, someone draws the circuit: a symbol for each part, and lines joining their pins, the metal ends that connect each part. The drawing tells you what connects to what, never where a part goes. Slide this picture: the drawing turns into a list, then into Q Dist's real board.", figure: "net-morph",
      term: { word: "schematic", means: "a drawing of a circuit: a symbol for each part, and lines for the connections." } },
    { say: "Pins joined together make a net. The net named IN joins three pins, each named in the picture: one on the footswitch, one on capacitor C1 and one on resistor R8. A signal on any one of them is on all three.", figure: "toy-nets", set: { net: "IN" },
      term: { word: "net", means: "a set of pins all joined by metal, so a signal on one is on them all." } },
    { say: "Each part has a short name: a letter that says what kind it is, then a number. R stands for resistor, C for capacitor, D for diode, U for chip, RV for knob, and J for connector: a socket or the footswitch. The net OUT joins RV2, the Level knob, to the footswitch.", figure: "toy-nets", set: { net: "OUT" } },
    { say: "Ground is the net that counts as zero for voltage, the electric push that drives current round a circuit. On Q Dist it joins 13 pins. Write down every net with its pins and you have a netlist: Q Dist's lists 19 nets, as the toy's count shows.", figure: "toy-nets", set: { net: "GND" },
      term: { word: "netlist", means: "a list of every net in a circuit, with the pins each one joins." } },
    { say: "On the board, each pin is soldered to a pad. The straight lines only tell you which pads are joined. Show the copper and the real path appears: here the 9 V supply net bends round other parts on its way.", figure: "toy-nets", set: { net: "V9", copper: "1" },
      term: { word: "pad", means: "a small patch of copper on a board where one pin is soldered." } },
  ],
  tryIt: { say: "In Circuit Lab, choose Q Dist, then click one of the copper lines (traces) on its board. The scope moves to that line's net and shows the signal all its pins share.", href: "/builder.html" },
  real: { say: "Read Q Dist's whole netlist, learn what each part's footprint is, and see how a check finds a missing wire.", lesson: "schematic-netlist" },
  canNow: "say what a schematic, a net and a netlist are",
};
