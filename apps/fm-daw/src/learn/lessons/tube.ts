// How does a vacuum tube amplify? The triode, one stop above the electron (#7381, slice 3).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const V = (s: string) => sub(v("V"), up(s));
const R = (s: string) => sub(v("R"), up(s));
const r = (s: string) => sub(v("r"), up(s));
const g = (s: string) => sub(v("g"), up(s));

export const lesson: ConceptLesson = {
  id: "tube",
  path: "physics",
  title: "How does a vacuum tube amplify?",
  minutes: 30,
  wonder: { figure: "tube-emission", say: "Heat a metal enough and electrons boil off it. In a vacuum, a wire grid a fraction of a millimetre from them decides how many get to the plate." },
  steps: [
    { say: "A vacuum tube is a glass bulb with the air pumped out. Inside are metal parts called electrodes. In a triode there are three: the cathode, the grid and the plate.",
      term: { word: "triode", means: "a tube with three electrodes: a cathode that gives off electrons, a plate that collects them, and a grid between them that controls how many arrive." } },
    { say: "Electrons in a metal are held in by a small energy step at its surface. To leave, an electron needs at least that much energy. At room temperature almost none has it.",
      term: { word: "work function", means: "the least energy an electron needs to leave the surface of a metal, in electronvolts (eV). About 4.5 eV for tungsten, and about 1 eV for the oxide coating on a tube's cathode." } },
    { say: "A heater (a fine wire, like a bulb's filament) warms the cathode to about 1000 K, a dull red. At that heat, some electrons have enough energy to leave the surface. This is thermionic emission.", figure: "tube-emission",
      term: { word: "thermionic emission", means: "electrons leaving a hot surface because heat gives some of them more energy than the work function." } },
    { say: "The heater only makes heat. It is insulated from the cathode, and its electrons are not the ones that flow. Cut the heater, the cathode cools, and the flow stops." },
    { say: "The plate is held hundreds of volts above the cathode. It pulls the electrons across the vacuum. No air is in the way, so nothing stops them on the trip.",
      term: { word: "plate (anode)", means: "the metal electrode that collects the electrons. It is held positive, often 100 to 300 V above the cathode in a preamp." } },
    { say: "The electrons that have just left the cathode make a cloud of negative charge in front of it. That cloud pushes new electrons back. Normally the cathode could give far more electrons than flow: the cloud, not the heat, sets the current.",
      term: { word: "space charge", means: "the cloud of electrons near the cathode. Its negative charge limits the current, so the current depends on the voltages, not on exactly how hot the cathode is." } },
    { say: "The grid is a fine wire coil close around the cathode. Make it a few volts negative and it pushes electrons back into the cloud. Make it less negative and more get through. Because it is so close to the cathode, one volt on the grid does as much as about 100 volts on the far plate.",
      term: { word: "grid", means: "a wire coil between the cathode and the plate. Its voltage, a little below the cathode's, controls the current. While it stays negative, it takes almost no current itself." } },
    { say: "So a small voltage swing on the grid makes a large swing in the plate current. A resistor between the plate and the supply turns that current swing into a large voltage swing. The tube amplifies." },
    { say: "A plot of the plate current against the plate voltage, one curve for each grid voltage, is the tube's set of plate curves. Each curve bends upward at first, then runs nearly straight. Designers read the gain and the bias point from these curves.",
      term: { word: "plate curves", means: "a graph of plate current against plate voltage, one curve for each grid voltage. It shows how the tube acts at every bias point." } },
  ],
  maths: [
    { say: "Thermionic emission (the Richardson–Dushman law): the current a hot surface can give rises very fast with its temperature T. A is a constant of the material, W the work function and k Boltzmann's constant.", formula: math(v("J"), o("="), v("A"), sup(v("T"), n(2)), sup(v("e"), row(o("−"), frac(v("W"), row(v("k"), v("T")))))) },
    { say: "Space-charge-limited flow (the Child–Langmuir law) between a flat cathode and a plate a distance d apart: the current density grows as the plate voltage to the power 3/2. Simplification: a real tube's electrodes are cylinders, and our amp's tube model fits the power as 1.4.", formula: math(v("J"), o("="), frac(row(n(4), sub(v("ε"), n(0))), n(9)), sup(row(o("("), frac(row(n(2), v("e")), v("m")), o(")")), frac(n(1), n(2))), frac(sup(v("V"), frac(n(3), n(2))), sup(v("d"), n(2)))) },
    { say: "With a grid, the plate and grid voltages act together. μ (mu) is how many volts on the plate one volt on the grid is worth:", formula: math(v("I"), o("∝"), sup(row(o("("), V("G"), o("+"), frac(V("P"), v("μ")), o(")")), frac(n(3), n(2)))) },
    { say: "Three small-signal numbers describe a triode at its bias point. μ is the amplification factor. g_m (transconductance) is the change in plate current for one volt on the grid. r_p (plate resistance) is the change in plate voltage for one milliamp of plate current. They are tied together:", formula: math(v("μ"), o("="), g("m"), o("·"), r("p")) },
    { say: "A common-cathode stage with plate load R_L and the cathode resistor bypassed by a capacitor has a voltage gain of:", formula: math(v("A"), o("="), frac(row(v("μ"), R("L")), row(r("p"), o("+"), R("L")))) },
  ],
  worked: {
    ask: "A small preamp triode (one half of a 12AX7) has μ ≈ 100 and r_p ≈ 62 kΩ. Its plate load is 100 kΩ and its cathode resistor is bypassed. Find g_m and the stage's gain.",
    steps: [
      { say: "From μ = g_m · r_p:", formula: math(g("m"), o("="), frac(v("μ"), r("p")), o("="), frac(n(100), row(n(62), u("kΩ"))), o("≈"), n("1.6"), u("mA/V")) },
      { say: "Check the other way: 1.6 mA/V × 62 kΩ = 99.2, about 100." },
      { say: "The gain:", formula: math(v("A"), o("="), frac(row(n(100), o("×"), n(100), u("kΩ")), row(n(62), u("kΩ"), o("+"), n(100), u("kΩ"))), o("="), frac(n(10000), n(162)), o("≈"), n("61.7")) },
      { say: "So 0.1 V on the grid gives about 6.2 V at the plate (and upside down: the plate falls when the grid rises)." },
    ],
    answer: "g_m ≈ 1.6 mA/V and the gain is about 62. Simplifications: we left out the next stage's input (its 1 MΩ grid resistor in parallel with R_L gives 90.9 kΩ, and a gain of about 59.5), and μ, g_m and r_p change with the bias point. Our amp's circuit solver, which uses the full tube curves, gives about 52 for this stage, because at its real bias r_p is larger.",
  },
  problems: [
    { ask: "In a space-charge-limited diode, the plate voltage goes from 100 V to 200 V. By what factor does the current change?", answer: "I ∝ V^(3/2), so the factor is 2^(3/2) = 2 × √2 ≈ 2.83." },
    { ask: "For a work function of 1 eV, how many times bigger is the factor e^(−W/kT) at 1000 K than at 300 K? (k = 8.617 × 10⁻⁵ eV/K)", answer: "At 1000 K, W/kT = 1 / 0.08617 ≈ 11.6, so the factor is e^(−11.6) ≈ 9.1 × 10⁻⁶. At 300 K, W/kT ≈ 38.7, so it is about 1.6 × 10⁻¹⁷. The ratio is about 5.7 × 10¹¹: heat makes the difference between no current and plenty." },
    { ask: "The same triode (μ = 100, r_p = 62 kΩ) has a plate load of 220 kΩ. What is the gain?", answer: "A = 100 × 220 / (62 + 220) = 22000 / 282 ≈ 78." },
    { ask: "If the cathode resistor (1.5 kΩ) is not bypassed, the gain becomes μR_L / (r_p + R_L + (μ + 1)R_K). With R_L = 100 kΩ, what is it?", answer: "A = 100 × 100 kΩ / (62 kΩ + 100 kΩ + 101 × 1.5 kΩ) = 10000 / (62 + 100 + 151.5) = 10000 / 313.5 ≈ 31.9. About half: the unbypassed resistor is negative feedback." },
    { ask: "Why does a tube need a heater and a high voltage, and a transistor does not?", answer: "A tube's electrons must leave a metal and cross an empty gap. Heat gives them the energy to leave, and a large voltage pulls them across against the space charge. In a transistor, the carriers are already free inside the silicon, and a junction's 0.65 V is enough to move them." },
  ],
  check: { say: "Open Q Amp and pick a head. Set one screen to Scope and play the riff with Gain at 2, then at 9. At 9 the trace's tops and bottoms go round and flat: the 12AX7 stages are swinging their grids past the bias point, into cutoff on one side and grid current on the other.", href: "/amp.html" },
  why: { say: "Why does an electron leave a hot metal and fly to the plate? It is a charged particle with a very small mass, so heat can give it enough energy to escape, and a field can move it fast. That is the electron, one stop down.", lesson: "electron" },
  gear: { say: "Every head on Q Amp has a chain of 12AX7 preamp stages (two to four), each a triode with a 100 kΩ plate load on a 300 V supply. Its power stage is one or two push-pull pairs of power tubes.", href: "/amp.html" },
  canNow: "say how a triode amplifies, use μ = gm·rp, and work out a triode stage's gain",
  readMore: [
    { name: "OpenStax University Physics 3: The photoelectric effect (work function)", href: "https://openstax.org/books/university-physics-volume-3/pages/6-2-photoelectric-effect" },
    { name: "MIT OpenCourseWare 8.02: Electricity and Magnetism", href: "https://ocw.mit.edu/courses/8-02-physics-ii-electricity-and-magnetism-spring-2007/" },
    { name: "All About Circuits, Vol. III: Electron tubes", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-13/introduction-electron-tubes/" },
    { name: "Wikibooks: Electronics / Vacuum tubes", href: "https://en.wikibooks.org/wiki/Electronics/Vacuum_Tubes" },
  ],
};
