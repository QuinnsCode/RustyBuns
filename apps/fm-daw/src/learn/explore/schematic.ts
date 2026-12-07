// Explore, Make a board, 1 (#7423): a schematic shows which pins are joined, and each set of joined pins is a net. The
// young twin of `schematic-netlist`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-schematic",
  level: "explore",
  path: "explore-boards",
  title: "Draw a circuit: the schematic and its nets",
  minutes: 10,
  toy: { figure: "toy-nets", say: "Pick a net and see which pins on Q Dist's real board it joins. Then show the copper and see the way it really runs." },
  steps: [
    { say: "Before a board is made, someone draws the circuit. Each part is a small symbol, and lines join its pins, the metal ends that connect it. This drawing says what connects to what. It does not say where the parts sit, or how big they are.", figure: "net-morph",
      term: { word: "schematic", means: "a drawing of a circuit: a symbol for each part, and lines for the connections." } },
    { say: "Each part gets a short name: R for a resistor, C for a capacitor, D for a diode, U for a chip and J for a socket. A number tells parts of one kind apart, so Q Dist has R1 to R9.", figure: "toy-nets", set: { net: "OUT" } },
    { say: "Pins that are joined make a net. The net named IN joins three pins: one on the footswitch, one on capacitor C1 and one on resistor R8. Whatever voltage one of them has, all three share it.", figure: "toy-nets", set: { net: "IN" },
      term: { word: "net", means: "a set of pins that are all joined, so they are all at one voltage." } },
    { say: "Some nets are big. Ground, the 0 volts every other voltage is measured from, joins 13 pins on Q Dist. Write every net down with its pins and you have a netlist. Q Dist's has 19 nets.", figure: "toy-nets", set: { net: "GND" },
      term: { word: "netlist", means: "a list of every net in a circuit and the pins on it." } },
    { say: "On the board, each pin is soldered to a pad. The toy's straight lines only say which pads are joined. Show the copper and you see the real path: it bends round the other parts to get there.", figure: "toy-nets", set: { net: "V9", copper: "1" },
      term: { word: "pad", means: "a small patch of copper on a board where one pin is soldered." } },
  ],
  tryIt: { say: "Open Q Builder, pick Q Dist and click a trace on its board. The scope moves to that trace's net and shows the signal every pin on it shares.", href: "/builder.html" },
  real: { say: "Read Q Dist's whole netlist, learn what each part's footprint is, and see how a check finds a missing wire.", lesson: "schematic-netlist" },
  canNow: "say what a schematic, a net and a netlist are",
};
