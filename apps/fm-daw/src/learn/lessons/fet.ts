// How does a field switch a current? The field-effect transistor, one stop above doping (#7381, slice 3).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const I = (s: string) => sub(v("I"), up(s));
const V = (s: string) => sub(v("V"), up(s));

export const lesson: ConceptLesson = {
  id: "fet",
  path: "physics",
  title: "How does a field switch a current?",
  minutes: 30,
  wonder: { figure: "fet-channel", say: "No current goes into the gate at all. Its voltage alone pulls electrons up under the oxide, and a channel opens from source to drain." },
  steps: [
    { say: "A field-effect transistor controls a current with a voltage, not with a current. The voltage makes an electric field, and the field decides how many charge carriers are in a path called the channel.",
      term: { word: "field-effect transistor (FET)", means: "a transistor in which the voltage on one terminal (the gate) controls the current between two others (the source and the drain)." } },
    { say: "In an N-channel MOSFET, two N-type wells, the source and the drain, sit in a P-type body. Between them, on the surface, is a very thin layer of glass (silicon dioxide), and on that, the gate.",
      term: { word: "MOSFET", means: "metal-oxide-semiconductor FET: a FET whose gate is insulated from the silicon by a thin oxide layer." } },
    { say: "The oxide is an insulator. So no steady current flows into the gate: the gate and the silicon are like the two plates of a very small capacitor.",
      term: { word: "oxide", means: "here, silicon dioxide (glass), a few nanometres thick, that insulates the gate from the silicon under it." } },
    { say: "With the gate at the source's voltage, the source and the drain are two N regions with P between them: two junctions back to back. Almost no current can flow. The transistor is off." },
    { say: "Make the gate positive. Its field pushes the holes in the P body away from the surface and pulls electrons in. When the gate voltage passes the threshold, there are more electrons than holes at the surface: a thin N-type layer forms under the oxide, from source to drain. That layer is the channel.", figure: "fet-channel",
      term: { word: "threshold voltage (V_t)", means: "the gate-to-source voltage at which the channel forms. About 1 to 3 V for a small MOSFET; we use 2 V." } },
    { say: "With the channel there, a voltage from drain to source drives electrons along it. At a small drain voltage, the channel acts as a resistor, and a higher gate voltage gives a lower resistance. This is the triode region (also called the linear or ohmic region).",
      term: { word: "triode region", means: "the region where V_DS is small (below V_GS − V_t): the channel is a resistor that the gate sets." } },
    { say: "Raise the drain voltage far enough and the channel pinches off at the drain end. Then the current stops rising with the drain voltage; it is set by the gate voltage alone. This is the saturation region, where a FET amplifies. (Note: a FET's saturation is not a BJT's saturation. The names are a known trap.)",
      term: { word: "saturation (in a FET)", means: "the region where V_DS is at least V_GS − V_t: the drain current depends on the gate voltage, and only a little on the drain voltage." } },
    { say: "A JFET makes the same kind of channel in a different way. Its channel is there already, and a reverse-biased gate junction widens its depletion region into the channel and squeezes it shut. So a JFET is on at zero gate voltage, and a negative gate voltage turns an N-channel JFET off.",
      term: { word: "JFET", means: "junction FET: the gate is a reverse-biased PN junction beside the channel, not an insulated plate. Its gate leaks only a very small current (picoamps to nanoamps)." } },
    { say: "Because almost no current goes into the gate, a FET's input resistance is very high: megohms set by the bias resistor, and 10¹² Ω or more at the gate itself. A guitar pickup can drive it without losing its signal or its treble." },
  ],
  maths: [
    { say: "Below threshold, the channel is not there. Simplification: a small leakage current still flows below threshold; we take it as zero.", formula: math(I("D"), o("≈"), n(0), u("for"), V("GS"), o("<"), sub(v("V"), up("t"))) },
    { say: "In the triode region (V_DS below V_GS − V_t), k is a constant of the transistor, in A/V²:", formula: math(I("D"), o("="), v("k"), row(o("["), row(o("("), V("GS"), o("−"), sub(v("V"), up("t")), o(")")), V("DS"), o("−"), frac(sup(V("DS"), n(2)), n(2)), o("]"))) },
    { say: "In saturation (V_DS at least V_GS − V_t), the square law. Simplification: we leave out channel-length modulation, which makes I_D rise a little with V_DS.", formula: math(I("D"), o("="), frac(n(1), n(2)), v("k"), sup(row(o("("), V("GS"), o("−"), sub(v("V"), up("t")), o(")")), n(2))) },
    { say: "A JFET's saturation law, with I_DSS its current at V_GS = 0 and V_P its pinch-off voltage (negative for an N-channel JFET):", formula: math(I("D"), o("="), I("DSS"), sup(row(o("("), n(1), o("−"), frac(V("GS"), V("P")), o(")")), n(2))) },
  ],
  worked: {
    ask: "An N-channel MOSFET has V_t = 2 V and k = 2 mA/V². Its drain is at 5 V. Find the drain current at V_GS = 3 V and at V_GS = 4 V.",
    steps: [
      { say: "First check the region at V_GS = 4 V: V_GS − V_t = 2 V, and V_DS = 5 V is more than that, so it is in saturation. At 3 V, V_GS − V_t = 1 V, so it is in saturation too." },
      { say: "At V_GS = 3 V:", formula: math(I("D"), o("="), frac(n(1), n(2)), o("×"), n(2), u("mA/V²"), o("×"), sup(row(o("("), n(3), o("−"), n(2), o(")")), n(2)), u("V²"), o("="), n(1), u("mA")) },
      { say: "At V_GS = 4 V:", formula: math(I("D"), o("="), frac(n(1), n(2)), o("×"), n(2), u("mA/V²"), o("×"), sup(row(o("("), n(4), o("−"), n(2), o(")")), n(2)), u("V²"), o("="), n(4), u("mA")) },
      { say: "Twice as far above threshold gives four times the current: the square law. The gate current in both cases is about zero, because the gate is insulated.", formula: math(sub(v("I"), up("G")), o("≈"), n(0)) },
    ],
    answer: "1 mA at 3 V and 4 mA at 4 V, with no current into the gate. Simplification: we used the ideal square law; a real part's k and V_t vary from one part to the next, so a circuit is designed not to depend on their exact values.",
  },
  problems: [
    { ask: "The same MOSFET (V_t = 2 V, k = 2 mA/V²) has V_GS = 3.5 V and V_DS = 5 V. What is I_D?", answer: "V_GS − V_t = 1.5 V, and V_DS = 5 V is more than that, so it is in saturation. I_D = ½ × 2 mA/V² × (1.5 V)² = 1 mA/V² × 2.25 V² = 2.25 mA." },
    { ask: "With V_GS = 1.5 V, what is I_D?", answer: "About zero: V_GS is below the 2 V threshold, so there is no channel." },
    { ask: "Our circuit model's JFET has I_DSS = 3 mA and V_P = −2 V. What is I_D at V_GS = −1 V?", answer: "I_D = 3 mA × (1 − (−1)/(−2))² = 3 mA × (1 − 0.5)² = 3 mA × 0.25 = 0.75 mA." },
    { ask: "A pickup acts as a 10 kΩ source. It drives an input of 10 kΩ, then an input of 1 MΩ. What share of its voltage reaches each input?", answer: "A voltage divider: 10 kΩ / (10 kΩ + 10 kΩ) = 0.5 (half the voltage is lost), and 1 MΩ / (1 MΩ + 10 kΩ) ≈ 0.99. Simplification: a real pickup is also an inductance, so the low input loses even more of the treble." },
    { ask: "A FET is in saturation and a BJT is in saturation. Are they doing the same thing?", answer: "No. A FET in saturation is the amplifier region: its current is set by the gate. A BJT in saturation is fully on: its current is set by the circuit, and more base current changes nothing." },
  ],
  check: { say: "Open Circuit Lab and pick Q Phase. Its four JFETs are resistors that a slow wave on their gates changes. Press Play and click the trace for the gate control (GATE): the scope shows the voltage on the gates move up and down while the sweep moves. That voltage alone, with no current into the gates, moves the sound.", href: "/builder.html" },
  why: { say: "Why does a gate voltage turn P-type silicon into an N-type channel? Because of what doping did to the silicon: which carriers it has and how many. That is doping, one stop down.", lesson: "doping" },
  gear: { say: "Q Phase uses four JFETs as voltage-controlled resistors. And every op-amp pedal on Q Amp's floor uses a TL072-style op-amp, which has JFETs at its inputs: that is why the pedals barely load your pickup.", href: "/amp.html" },
  canNow: "say how a gate voltage makes a channel, find a MOSFET's drain current, and say why a FET input barely loads a pickup",
  readMore: [
    { name: "MIT OpenCourseWare 6.012: Microelectronic Devices and Circuits", href: "https://ocw.mit.edu/courses/6-012-microelectronic-devices-and-circuits-fall-2005/" },
    { name: "All About Circuits, Vol. III: Insulated-gate field-effect transistors", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-6/insulated-gate-field-effect-transistors-igfet/" },
    { name: "All About Circuits, Vol. III: Junction field-effect transistors", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-5/junction-field-effect-transistors-jfet/" },
    { name: "LibreTexts: Semiconductor Devices (FET chapters)", href: "https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Semiconductor_Devices_-_Theory_and_Application_(Fiore)" },
  ],
};
