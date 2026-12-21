// How does a transistor amplify? The bipolar junction transistor, one stop above the PN junction (#7381, slice 3).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, up, v } from "../math.ts";

const I = (s: string) => sub(v("I"), up(s));
const V = (s: string) => sub(v("V"), up(s));
const R = (s: string) => sub(v("R"), up(s));

export const lesson: ConceptLesson = {
  id: "bjt",
  path: "physics",
  title: "How does a transistor amplify?",
  minutes: 30,
  wonder: { figure: "bjt-flow", say: "Turn up a few microamps into the base, and a current 200 times bigger pours from the emitter, through a base thinner than a hair, into the collector." },
  steps: [
    { say: "A bipolar junction transistor is three layers of doped silicon. In an NPN transistor, a thin P layer sits between two N layers. So it has two PN junctions, back to back.",
      term: { word: "bipolar junction transistor (BJT)", means: "a part made of three doped layers, N-P-N or P-N-P. A small current into the middle layer controls a large current through all three." } },
    { say: "The three layers have names. The emitter sends electrons out. The base is the thin middle layer. The collector collects the electrons. Each layer has a lead, so a BJT has three legs.",
      term: { word: "emitter, base, collector", means: "the three layers of a BJT and their leads. In an NPN BJT, electrons go from the emitter, across the base, to the collector." } },
    { say: "In normal use, the base-emitter junction is forward biased: the base is about 0.65 V above the emitter. Electrons from the N-type emitter then flood into the P-type base, as in a diode that conducts.", figure: "bjt-flow" },
    { say: "The base-collector junction is reverse biased: the collector is more positive than the base. Its depletion region has a strong electric field. Any electron that gets to the edge of that field is pulled across into the collector.",
      term: { word: "reverse biased", means: "a junction with its N side more positive than its P side. Almost no current flows by itself, but its field sweeps across any electrons that arrive at its edge." } },
    { say: "The base is made very thin (about a micrometre) and only lightly doped, so it has few holes. Most electrons cross it before they meet a hole and recombine. With a typical small transistor, about 199 of every 200 electrons get to the collector.",
      term: { word: "recombine", means: "an electron drops into a hole, so both stop carrying current. In the base, each recombination must be paid for by base current." } },
    { say: "The few electrons that recombine in the base, and the holes the base sends back into the emitter, make the base current. So a small base current goes with a large collector current. Their ratio is the current gain, β (beta).",
      term: { word: "current gain (β)", means: "the collector current divided by the base current, in the active region. About 100 to 300 for a small silicon BJT; we use 200." } },
    { say: "A BJT has three regions. Cutoff: the base-emitter junction is off, so no current flows. Active: base-emitter on, base-collector reverse biased, and the collector current is β times the base current. Saturation: the collector has fallen so low that the base-collector junction is forward biased too. Then the collector current cannot rise any more, and the collector sits about 0.2 V above the emitter.",
      term: { word: "saturation", means: "the region where the transistor is fully on. Extra base current no longer raises the collector current. V_CE is about 0.2 V." } },
    { say: "An amplifier uses the active region. A small swing in the base current makes a swing β times bigger in the collector current. A resistor on the collector turns that current swing into a large voltage swing. If the swing is too big, the transistor goes into saturation at one end and cutoff at the other, and the wave is clipped flat." },
  ],
  maths: [
    { say: "In the active region, the collector current is β times the base current. Simplification: β changes from part to part and with current, so this is a good guide, not an exact law.", formula: math(I("C"), o("="), v("β"), o("·"), I("B")) },
    { say: "The collector current also follows the base-emitter voltage, exponentially. I_S is a very small constant for each transistor (about 10⁻¹⁴ A). V_T is the thermal voltage.", formula: math(I("C"), o("="), I("S"), o("·"), sup(v("e"), frac(V("BE"), V("T")))) },
    { say: "The thermal voltage is Boltzmann's constant k times the temperature T, divided by the electron's charge q. At 300 K:", formula: math(V("T"), o("="), frac(row(v("k"), v("T")), v("q")), o("="), frac(row(sci("1.381", -23), o("×"), n(300)), sci("1.602", -19)), o("≈"), n("25.9"), u("mV")) },
    { say: "So 10 times more collector current needs only V_T × ln 10 more base-emitter voltage. That is why V_BE stays near 0.65 V over a wide range of currents.", formula: math(v("Δ"), V("BE"), o("="), V("T"), o("·"), up("ln"), n(10), o("≈"), n("25.9"), o("×"), n("2.303"), o("≈"), n("59.6"), u("mV")) },
    { say: "A common-emitter stage with an emitter resistor R_E: its voltage gain is set by the two resistors, not by β. (This is exact only when R_E is much larger than V_T / I_C, about 27 Ω at 1 mA.)", formula: math(sub(v("A"), up("v")), o("≈"), o("−"), frac(R("C"), R("E"))) },
  ],
  worked: {
    ask: "A common-emitter stage on a 9 V pedal supply: a divider of 100 kΩ (top) and 22 kΩ (bottom) on the base, R_C = 4.7 kΩ, R_E = 1 kΩ, β = 200. Find the bias point, the gain, and how big an input it takes before the output clips.",
    steps: [
      { say: "The divider sets the base voltage. Simplification: we ignore the base current (about 5 µA, against 74 µA in the divider).", formula: math(V("B"), o("="), n(9), u("V"), o("×"), frac(n(22), row(n(100), o("+"), n(22))), o("≈"), n("1.623"), u("V")) },
      { say: "The emitter is one V_BE lower, and that voltage across R_E sets the emitter current. The collector current is almost the same (the base adds only 1/200).", formula: math(V("E"), o("="), n("1.623"), o("−"), n("0.65"), o("="), n("0.973"), u("V"), o(","), I("C"), o("≈"), frac(row(n("0.973"), u("V")), row(n(1), u("kΩ"))), o("="), n("0.973"), u("mA")) },
      { say: "The current through R_C drops the collector below 9 V:", formula: math(V("C"), o("="), n(9), o("−"), n("0.973"), u("mA"), o("×"), n("4.7"), u("kΩ"), o("="), n(9), o("−"), n("4.573"), o("≈"), n("4.43"), u("V")) },
      { say: "Check the region: V_CE = 4.43 − 0.973 ≈ 3.46 V, far above 0.2 V, so the transistor is in the active region. The gain is:", formula: math(sub(v("A"), up("v")), o("≈"), o("−"), frac(row(n("4.7"), u("kΩ")), row(n(1), u("kΩ"))), o("="), o("−"), n("4.7")) },
      { say: "Upward, the collector can rise only to 9 V (cutoff): 9 − 4.43 = 4.57 V of room. Downward it stops at saturation, where V_C = V_E + 0.2 V. In saturation the same current flows through R_C and R_E, so (9 − 0.2 − V_E) / 4.7 kΩ = V_E / 1 kΩ, which gives V_E = 8.8 / 5.7 ≈ 1.54 V and V_C ≈ 1.74 V. That is 4.43 − 1.74 = 2.69 V of room.", formula: math(sub(v("v"), up("in,max")), o("≈"), frac(row(n("2.69"), u("V")), n("4.7")), o("≈"), n("0.57"), u("V peak")) },
    ],
    answer: "The stage sits at I_C ≈ 0.973 mA and V_C ≈ 4.43 V, with a gain of about −4.7. Its downward room (2.69 V) is smaller than its upward room (4.57 V), so an input above about 0.57 V peak clips the bottom of the output first: the transistor saturates. Simplification: with the base current counted (the divider's Thévenin resistance is 18 kΩ), I_C comes out about 0.89 mA, about 9% lower. Our circuit solver, which counts it, puts the clipped floor at 1.74 V too.",
  },
  problems: [
    { ask: "A BJT with β = 150 has a base current of 20 µA in the active region. What is its collector current?", answer: "I_C = β × I_B = 150 × 20 µA = 3000 µA = 3 mA." },
    { ask: "A BJT carries 1 mA at V_BE = 0.665 V. About what V_BE does it need for 10 mA, at 300 K?", answer: "Ten times the current needs V_T × ln 10 ≈ 59.6 mV more, so V_BE ≈ 0.665 + 0.060 ≈ 0.725 V." },
    { ask: "In the worked stage, R_C is changed to 2.2 kΩ. What are the new gain and collector voltage?", answer: "The gain is −R_C / R_E = −2.2 kΩ / 1 kΩ = −2.2. I_C is still about 0.973 mA (the base side did not change), so V_C = 9 − 0.973 mA × 2.2 kΩ ≈ 9 − 2.14 = 6.86 V." },
    { ask: "A transistor's collector is at 0.2 V above its emitter, and more base current does not change its collector current. Which region is it in, and why?", answer: "Saturation. The collector has fallen below the base, so the base-collector junction is forward biased too. The collector resistor, not the transistor, now sets the current." },
    { ask: "Why must the base be thin? Say what happens to an electron that enters the base.", answer: "An electron that enters the P-type base can meet a hole and recombine. If the base is thin and has few holes, most electrons get across to the collector's field before that happens. A thick base would let many of them recombine, and the current gain would be low." },
  ],
  check: { say: "Open Circuit Lab and pick Q Germ, our two-transistor fuzz. Press Play, then click the trace on Q2's collector (Q2_C). Under the scope, the line says how far the wave swings and how much of the time it sits within 10% of its peak. A clean wave spends little time near its peak; a high number means the tops are flat: the transistor is going into cutoff and saturation, as in the worked example.", href: "/builder.html" },
  why: { say: "Why does a forward-biased junction let electrons flood across, and a reverse-biased one sweep them away? That is the PN junction, one stop down.", lesson: "pn-junction" },
  gear: { say: "Q Germ, on Q Amp's floor and in Circuit Lab: two PNP germanium transistors on a −9 V supply. PNP is the same idea with holes in place of electrons. Germanium leaks, so warmth moves its bias, and that changes how it clips.", href: "/amp.html" },
  canNow: "say how a BJT amplifies, find a common-emitter stage's bias point and gain, and say where it clips",
  readMore: [
    { name: "MIT OpenCourseWare 6.012: Microelectronic Devices and Circuits", href: "https://ocw.mit.edu/courses/6-012-microelectronic-devices-and-circuits-fall-2005/" },
    { name: "LibreTexts: Semiconductor Devices (BJT chapter)", href: "https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Semiconductor_Devices_-_Theory_and_Application_(Fiore)" },
    { name: "All About Circuits, Vol. III: Bipolar Junction Transistors", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-4/bipolar-junction-transistors-bjt/" },
    { name: "OpenStax University Physics 3: Semiconductor devices", href: "https://openstax.org/books/university-physics-volume-3/pages/9-7-semiconductor-devices" },
  ],
};
