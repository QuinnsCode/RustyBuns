// Layout and routing (#7360, Boards A): placing parts by signal flow, routing copper, trace width for current with
// IPC-2221's rule of thumb, clearance, vias, keeping a high-impedance input short, and decoupling caps at the chip.
// Runs on Q Dist's real board. One stop down: the netlist the layout has to agree with.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "layout-routing",
  path: "boards",
  title: "Placing the parts and routing the copper",
  minutes: 30,
  wonder: { figure: "route-flow", say: "The guitar's signal goes through Q Dist's real copper, net by net, from the input jack to the output. Set a current and see how wide a trace must be to carry it." },
  steps: [
    { say: "Layout is where each part goes on the board. Routing is drawing the copper that joins the pins of each net. Both must agree with the netlist: every net joined, and no two nets touching.",
      term: { word: "layout", means: "the places of the parts on the board, and the copper between them." } },
    { say: "Place parts in the order the signal goes through them: input, then each stage, then output. Then each net is short, and the input and the output stay apart. On Q Dist the input jack is on the right edge, the output jack on the left, the knobs along the top edge and the footswitch at the bottom, where the box needs them." },
    { say: "A trace is a strip of copper on the board that carries one net from pin to pin. Q Dist has two copper layers, top and bottom. Its traces are all 0.15 mm wide, and the copper is 35 µm thick.",
      term: { word: "trace", means: "a strip of copper on a board's surface that joins pins of one net." } },
    { say: "When a trace must cross another trace, it goes to the other layer through a via: a small hole plated with copper inside. Q Dist has 16 vias.",
      term: { word: "via", means: "a plated hole that joins a trace on one copper layer to a trace on another." } },
    { say: "A trace has resistance, so a current heats it. The more current, the wider the trace must be to stay cool. IPC-2221, a board design standard, gives a fit to old measured charts for this. It is a rule of thumb, not a guarantee: a plane nearby, other hot traces and the air all change it.",
      term: { word: "temperature rise", means: "how much hotter the trace gets than the board around it, from the current in it." } },
    { say: "Clearance is the gap between copper of two different nets. It stops a short when the board is made, and it stops a spark when the voltage is high. At 9 V, the fab's smallest gap is enough. Mains voltage needs much more.",
      term: { word: "clearance", means: "the smallest gap allowed between two pieces of copper on different nets." } },
    { say: "A guitar's pickup has a high impedance: it can drive only a very small current. So any noise that couples into the input net makes a large voltage there. Keep that net short, and keep it away from nets that change fast: an LFO, a clock, a switching power supply. On Q Dist, the net from C1 to U1's input is 11.1 mm of copper.",
      term: { word: "high impedance", means: "a node that a large resistance drives, so a small stray current makes a large voltage on it." } },
    { say: "A chip takes its supply current in fast pulses. The supply trace from far away is a long loop, and a loop is an inductor: it fights a fast change of current. So the voltage at the chip's pin dips at each pulse. A decoupling capacitor at the pin gives that current from close by, round a small loop.", figure: "return-path",
      term: { word: "decoupling capacitor", means: "a capacitor (often 100 nF) from a chip's supply pin to ground, as close to the pin as it can be." } },
    { say: "So put the decoupling capacitor right next to the supply pin, with short traces to the pin and to ground. On Q Dist, the 100 nF capacitor C7 stands beside U1: its 9 V pin is 2.8 mm from U1's supply pin (pin 7). Our first layout let the packer put it at the board's edge, 28.3 mm away. At audio, with a TL071, that worked, but it went against this rule." },
  ],
  maths: [
    { say: "IPC-2221's fit for a trace on an outer layer: the current I (amperes) for a temperature rise ΔT (°C) and a cross-section A (square mils). The constant k is 0.048 for an outer layer and 0.024 for an inner one.", formula: math(v("I"), o("="), v("k"), sup(row(v("Δ"), v("T")), n("0.44")), sup(v("A"), n("0.725"))) },
    { say: "Turn it round to get the area for a current, then divide by the copper's thickness t to get the width:", formula: math(v("A"), o("="), sup(row(o("("), frac(v("I"), row(v("k"), sup(row(v("Δ"), v("T")), n("0.44")))), o(")")), frac(n(1), n("0.725"))), o(","), v("w"), o("="), frac(v("A"), v("t"))) },
    { say: "A mil is a thousandth of an inch, 0.0254 mm. Copper 35 µm thick (often called 1 oz copper) is:", formula: math(v("t"), o("="), frac(row(n("0.035"), u("mm")), row(n("0.0254"), u("mm/mil"))), o("≈"), n("1.378"), u("mil")) },
    { say: "The voltage across an inductance L when the current changes by Δi in a time Δt:", formula: math(v("V"), o("="), v("L"), frac(row(v("Δ"), v("i")), row(v("Δ"), v("t")))) },
  ],
  worked: {
    ask: "How wide must an outer-layer trace in 35 µm copper be to carry 1 A with a temperature rise of 10 °C?",
    steps: [
      { say: "The temperature term:", formula: math(sup(n(10), n("0.44")), o("≈"), n("2.754"), o(","), v("k"), sup(row(v("Δ"), v("T")), n("0.44")), o("="), n("0.048"), o("×"), n("2.754"), o("≈"), n("0.1322")) },
      { say: "Divide the current by it:", formula: math(frac(row(n(1), u("A")), n("0.1322")), o("≈"), n("7.564")) },
      { say: "Raise that to the power 1/0.725 (about 1.379) to get the area:", formula: math(v("A"), o("="), sup(n("7.564"), n("1.379")), o("≈"), n("16.30"), u("mil²")) },
      { say: "Divide by the thickness, 1.378 mil:", formula: math(v("w"), o("="), frac(n("16.30"), n("1.378")), o("≈"), n("11.83"), u("mil"), o("="), n("11.83"), o("×"), n("0.0254"), o("≈"), n("0.30"), u("mm")) },
    ],
    answer: "About 0.30 mm (11.8 mil). That is a rule of thumb for an outer layer in still air, not a guarantee. Q Dist's traces are 0.15 mm, half as wide, and that is fine for it: Q Dist takes a few milliamperes.",
  },
  problems: [
    { ask: "How much current can one of Q Dist's 0.15 mm traces carry at a rise of 10 °C, by the same rule?", answer: "0.15 mm = 5.906 mil, so A = 5.906 × 1.378 ≈ 8.14 mil². I = 0.1322 × 8.14^0.725 ≈ 0.1322 × 4.573 ≈ 0.60 A. Far more than the pedal needs." },
    { ask: "How wide for 2 A at a rise of 10 °C, in 35 µm copper on an outer layer?", answer: "2 / 0.1322 ≈ 15.13; 15.13^1.379 ≈ 42.4 mil²; 42.4 / 1.378 ≈ 30.8 mil ≈ 0.78 mm. Twice the current needs about 2.6 times the width, not 2 times." },
    { ask: "How wide for 1 A if you allow a rise of 20 °C?", answer: "20^0.44 ≈ 3.737, so k ΔT^0.44 ≈ 0.1794. 1 / 0.1794 ≈ 5.575; 5.575^1.379 ≈ 10.7 mil²; 10.7 / 1.378 ≈ 7.8 mil ≈ 0.20 mm." },
    { ask: "A supply loop has an inductance of 30 nH. The chip's current goes up by 20 mA in 100 ns. How much does the voltage at its pin dip?", answer: "V = L Δi / Δt = 30 × 10⁻⁹ H × 0.02 A / 100 × 10⁻⁹ s = 6 × 10⁻³ V, which is 6 mV. A decoupling capacitor at the pin makes the loop, and so the dip, much smaller." },
    { ask: "In Circuit Lab, the board line says 85 holes and 69 pads. How many vias does Q Dist have?", answer: "Every pad has a hole, so the other holes are the vias: 85 − 69 = 16." },
  ],
  check: { say: "Open Circuit Lab, pick Q Dist and go to Build it. Switch between Top and Bottom: where a trace stops on one side and goes on from the same place on the other, there is a via. Then read the line under the board: it gives the size, the layers, the holes and the pads.", href: "/builder.html" },
  why: { say: "Why does the layout have to look like this, and not some other way? It does not have to: many layouts are right. The one thing every layout must do is join exactly the pins that the netlist joins. Everything in this lesson is how to choose well among the layouts that do.", lesson: "schematic-netlist" },
  gear: { say: "Every Q pedal board was placed and routed this way by tscircuit's autorouter (scripts/pcb.ts), then checked for clearance: jacks and knobs at the box's edges, the parts between them in signal order.", href: "/builder.html" },
  canNow: "place a board by signal flow, size a trace for its current, and say where a decoupling capacitor goes",
  readMore: [
    { name: "MIT OpenCourseWare 6.101: Introductory Analog Electronics Laboratory", href: "https://ocw.mit.edu/courses/6-101-introductory-analog-electronics-laboratory-spring-2007/" },
    { name: "Analog Devices MT-101: Decoupling techniques", href: "https://www.analog.com/media/en/training-seminars/tutorials/MT-101.pdf" },
    { name: "IPC: the standards body behind IPC-2221", href: "https://www.ipc.org/" },
    { name: "KiCad documentation: the board editor", href: "https://docs.kicad.org/" },
    { name: "Wikipedia: Printed circuit board", href: "https://en.wikipedia.org/wiki/Printed_circuit_board" },
  ],
};
