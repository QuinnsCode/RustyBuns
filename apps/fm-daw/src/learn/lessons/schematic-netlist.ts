// From a schematic to a netlist (#7360, Boards A): what a net is, what a footprint is, and why one circuit has one
// netlist but many layouts. Runs on Q Dist's real board (circuits/q-dist.tsx and its kit). One stop down: series and
// parallel, which is what joining pins into nets does to the parts.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "schematic-netlist",
  path: "boards",
  title: "From a schematic to a netlist",
  minutes: 25,
  wonder: { figure: "net-morph", say: "Q Dist's circuit three ways: drawn as a schematic, written as a netlist, laid on its real board. Each dot is one pin. Follow the lit net through all three." },
  steps: [
    { say: "A schematic is a drawing of which pins are joined. It shows each part as a symbol and each connection as a line. It does not show where the parts sit on the board, or how big they are.",
      term: { word: "schematic", means: "a drawing of a circuit's connections. The symbols say what each part is; the lines say which pins are joined." } },
    { say: "Each part has a reference designator: a letter for its kind and a number. R is a resistor, C a capacitor, D a diode, U a chip, J a connector, RV a variable resistor (a pot). On Q Dist, U1 is the op-amp and RV1 is the Drive knob.",
      term: { word: "reference designator", means: "a part's name on the board, such as R3 or U1. It is printed on the board next to the part." } },
    { say: "A designator names a place, not a value. Next to it, the parts list gives the value (10 kΩ, 100 nF) and the part number to buy (TL071 for U1). Two parts with the same value still have different designators." },
    { say: "Pins that are joined make one net. On Q Dist, the pins U1.OUT, R3.pin1 and R4.pin1 are one net: the op-amp's output. A net can have a name, such as GND or IN. A net with no name is known by the pins on it.",
      term: { word: "net", means: "one set of pins joined together. Every pin on a net is at the same voltage, if you ignore the small resistance of the copper." } },
    { say: "The netlist is the list of every net and the pins on it. Q Dist's netlist has 19 nets. They join 65 of its 69 pins. The other 4 pins (two offset pins and the empty pin of the op-amp, and one lug of the footswitch) are on no net.", figure: "net-morph",
      term: { word: "netlist", means: "the list of all the nets in a circuit, each with its pins. It holds the connections and nothing else." } },
    { say: "A schematic can join pins without a line. When two pins have the same net label, such as VREF, they are on one net. Ground symbols work the same way: every ground symbol is on the net GND. This keeps the drawing clear." },
    { say: "A footprint is the copper pattern that a part sits on: its pads, and for some parts, its holes. Each part in the netlist has one. The netlist says which pad joins which; the footprint says where the pads are.",
      term: { word: "footprint", means: "the pads (and holes) that one part is soldered to. Its size and shape come from the part's own drawing." } },
    { say: "A through-hole part has legs that go through drilled holes. A surface-mount part sits on pads on the surface. Q Dist is all through-hole, for soldering by hand. The sound wall modules put their small parts in surface mount (0805, SOIC, SOT-23) for a fab to fit, and keep the jacks and pots through-hole.",
      term: { word: "surface mount", means: "parts soldered onto pads on the board's surface, with no holes. They are small and a machine places them." } },
    { say: "Pitch is the distance between the centres of two pins next to each other. A header, or a chip in a DIP package such as U1, has a pitch of 2.54 mm (0.1 in). An 0805 part is 0.08 in by 0.05 in: about 2.0 mm by 1.25 mm.",
      term: { word: "pitch", means: "the distance from the centre of one pin to the centre of the next." } },
    { say: "Pin 1 has a mark, so that the part does not go in the wrong way round. On Q Dist, pin 1 has a square pad: U1's pin 1, the + leg of each electrolytic capacitor and the first leg of each pot. All other pads are round." },
    { say: "Move the parts and route the copper again, and you get a new layout. The netlist does not change. So one circuit has one netlist, but it can have many layouts. The layout must agree with the netlist; a check that compares the two finds a missing or an extra connection." },
  ],
  maths: [
    { say: "A net with n pins needs at least n − 1 connections to join them all: each new connection brings one more pin in.", formula: math(v("connections"), o("≥"), v("n"), o("−"), n(1)) },
    { say: "An inch is 25.4 mm, so a pitch of 0.1 in is:", formula: math(n("0.1"), u("in"), o("×"), n("25.4"), u("mm/in"), o("="), n("2.54"), u("mm")) },
    { say: "Pin k of a row of pins sits this far from pin 1, at a pitch p:", formula: math(v("d"), o("="), row(o("("), v("k"), o("−"), n(1), o(")")), o("×"), v("p")) },
    { say: "An 0805 part's size, from inches to millimetres (the package code rounds it to 2.0 × 1.25 mm):", formula: math(n("0.08"), u("in"), o("×"), n("25.4"), o("≈"), n("2.03"), u("mm"), o(","), n("0.05"), u("in"), o("×"), n("25.4"), o("="), n("1.27"), u("mm")) },
  ],
  worked: {
    ask: "U1 on Q Dist is a TL071 in a DIP-8 footprint: two rows of four pins, the rows 0.3 in apart. Taking the chip's centre as (0, 0), where are the centres of pins 1, 4 and 7?",
    steps: [
      { say: "The rows are 0.3 in apart, which is 7.62 mm. They sit either side of the centre:", formula: math(v("x"), o("="), o("±"), frac(row(n("0.3"), o("×"), n("25.4"), u("mm")), n(2)), o("="), o("±"), n("3.81"), u("mm")) },
      { say: "Pins 1 to 4 go down the left row. From pin 1 to pin 4 is three pitches:", formula: math(v("d"), o("="), n(3), o("×"), n("2.54"), u("mm"), o("="), n("7.62"), u("mm")) },
      { say: "So the row runs from y = +3.81 mm (pin 1) to y = −3.81 mm (pin 4). The pin numbers go on round the chip, so pins 5 to 8 come back up the right row: pin 5 at y = −3.81 mm, pin 6 at −1.27 mm, pin 7 at +1.27 mm.", formula: math(sub(v("y"), n(7)), o("="), o("−"), n("3.81"), o("+"), n(2), o("×"), n("2.54"), o("="), n("1.27"), u("mm")) },
    ],
    answer: "Pin 1 at (−3.81, 3.81) mm, pin 4 at (−3.81, −3.81) mm, pin 7 at (3.81, 1.27) mm. Q Dist's board puts U1's centre at (−1.35, 0) mm, so its pads are the same three places moved 1.35 mm left: the square pin 1 (offset null) at (−5.16, 3.81), pin 4 (V−, on GND) at (−5.16, −3.81) and pin 7 (V+, on the 9 V net) at (2.46, 1.27).",
  },
  problems: [
    { ask: "Q Dist's VREF net has 6 pins. How few connections can join them?", answer: "n − 1 = 6 − 1 = 5 connections. More are allowed, but they add nothing to the netlist." },
    { ask: "What kind of part is RV2? J3? D3?", answer: "RV2 is a variable resistor (Q Dist's Level pot), J3 a connector (the 9 V power input), D3 a diode (the 1N5817 that blocks a battery put in the wrong way)." },
    { ask: "A row of 10 pins at a pitch of 2.54 mm. How far is it from the centre of pin 1 to the centre of pin 10?", answer: "d = (10 − 1) × 2.54 mm = 22.86 mm." },
    { ask: "You move R5 to the other side of Q Dist's board and route its two nets again. What changes in the netlist?", answer: "Nothing. R5's two pins are still on the same two nets. Only the layout (where the copper runs) changes." },
    { ask: "A part is 3.2 mm by 1.6 mm. What is its size in inches, and what is its imperial package code?", answer: "3.2 / 25.4 ≈ 0.126 in and 1.6 / 25.4 ≈ 0.063 in: about 0.12 in by 0.06 in, which is the 1206 package." },
  ],
  check: { say: "Open Circuit Lab and pick Q Dist. The net list names each net: by its name (OUT, TONE) or by the parts on it. Click a trace on the board: the scope goes onto that net, and its line in the list lights up. Find the net that joins U1's output to R3 and R4.", href: "/builder.html" },
  why: { say: "Why does joining pins into nets set what the circuit does? Two parts whose pins share both of their nets are in parallel; two parts that share one net, with nothing else on it, are in series. The netlist is a list of series and parallel joins, and those set every current and voltage.", lesson: "series-parallel" },
  gear: { say: "Q Dist's board is written as a netlist first (circuits/q-dist.tsx). The simulator plays that netlist, and the same netlist was laid out and routed into the board you can order.", href: "/builder.html" },
  canNow: "read a netlist, name a part from its designator, and find a pin from its footprint's pitch",
  readMore: [
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "KiCad documentation: Getting started (schematic to board)", href: "https://docs.kicad.org/" },
    { name: "tscircuit documentation: boards written as code", href: "https://docs.tscircuit.com/" },
    { name: "Wikipedia: Netlist", href: "https://en.wikipedia.org/wiki/Netlist" },
    { name: "Wikipedia: Surface-mount technology (package sizes)", href: "https://en.wikipedia.org/wiki/Surface-mount_technology" },
  ],
};
