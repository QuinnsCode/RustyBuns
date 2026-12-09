// Reverse leakage and breakdown: why leakage grows with heat, the Zener effect against avalanche, a Zener as a voltage
// reference, the forward drop's fall with heat, and thermal runaway (#7359). One stop up from the PN junction.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, v } from "../math.ts";

const VBR = sub(v("V"), v("BR")), Vz = sub(v("V"), v("Z")), Iz = sub(v("I"), v("Z")), Vs = sub(v("V"), v("S"));

export const lesson: ConceptLesson = {
  id: "breakdown",
  path: "physics",
  title: "Leakage, breakdown and heat: a diode turned round",
  minutes: 35,
  wonder: { figure: "avalanche", say: "Turn the reverse voltage up on a 12 V Zener. Near the top, one fast carrier knocks loose a new pair: one becomes two, then four, and the current runs away until the resistor holds it." },
  steps: [
    { say: "Under reverse bias the barrier is high, but a small current still flows the wrong way: the leakage. In an ideal diode it is the saturation current Is, made by the few minority carriers that the field sweeps across. A silicon signal diode leaks a few nanoamps.",
      term: { word: "leakage", means: "the small current a diode passes under reverse bias." }, figure: "iv-curve" },
    { say: "Leakage grows fast with heat, because heat makes more electron-hole pairs. A rule of thumb says a silicon diode's leakage doubles for every 10 °C. That fits the part of the leakage made by heat inside the depletion region, which goes as n_i: it grows 2.2 times per 10 °C. The ideal Is goes as n_i², and grows faster, about 4.7 times per 10 °C. In most silicon diodes at room temperature the first part is the larger one." },
    { say: "Now turn the reverse voltage up. At some voltage the current suddenly climbs steeply, and the voltage stays almost the same however much more current flows. This is breakdown, at the breakdown voltage V_BR. It does not harm the diode, as long as something limits the current so the part does not get too hot.",
      term: { word: "breakdown", means: "the sudden steep rise of reverse current at one voltage. The diode then holds that voltage while the current changes." } },
    { say: "There are two ways a junction breaks down. In a very thin, heavily doped junction, the field gets to about a million volts per centimetre. Then electrons in the P side's bonds can go straight through the thin barrier to the N side's conduction band without climbing over it. That is quantum tunnelling, and this kind of breakdown is the Zener effect. It happens below about 5 V.",
      term: { word: "tunnelling", means: "a particle getting through an energy barrier that it does not have the energy to climb, possible only when the barrier is very thin." } },
    { say: "In a wider, more lightly doped junction, a carrier crossing the region gains energy from the field. If it gets enough before it hits an atom, about 1.5 times the band gap, it knocks an electron out of a bond: a new electron and a new hole. Those two are pulled across and can do the same. One carrier becomes two, then four, then eight. This is avalanche breakdown, by impact ionisation. It happens above about 6 V.",
      term: { word: "impact ionisation", means: "a fast carrier hitting an atom hard enough to break a bond, which makes a new free electron and a new hole." } },
    { say: "Heat moves the two kinds opposite ways. Heat makes silicon's gap a little smaller, so tunnelling is easier and a Zener-effect diode breaks down at a lower voltage: a negative temperature coefficient. Heat makes the crystal's atoms shake more, so a carrier hits them more often and has less distance to gain energy: avalanche needs more voltage, a positive coefficient.",
      term: { word: "temperature coefficient", means: "how much a value changes for each degree of heat, such as millivolts per °C. Negative means it falls as it gets hotter." } },
    { say: "Between about 5 and 6 V both effects happen together, and their coefficients nearly cancel. That is why a 5.6 V Zener diode changes very little with heat. Parts made to work in breakdown are all sold as Zener diodes, though most above 6 V work by avalanche." },
    { say: "A Zener holds its voltage, so it can make a steady reference from an unsteady supply. Put it, turned round, in series with a resistor across the supply. The resistor takes the difference between the supply and V_Z, and sets the current. As long as the Zener keeps a few milliamps, its voltage hardly moves.",
      term: { word: "voltage reference", means: "a part or circuit that gives one steady voltage, whatever the supply or the load does within its limits." } },
    { say: "Forward bias changes with heat too. At the same current, a silicon diode's forward drop falls about 2 mV for each °C, because the hotter carriers get over the barrier more easily. A circuit that holds the diode's voltage steady therefore lets more current through as the diode warms." },
    { say: "That can feed on itself. More current makes more heat, more heat makes more current. If the heat cannot get away as fast as it is made, the current keeps climbing until something fails. This is thermal runaway. It is why power transistors have small emitter resistors and heat sinks: the resistors take the voltage back as the current rises.",
      term: { word: "thermal runaway", means: "heat causing more current, which causes more heat, until the part is destroyed or something limits the current." } },
  ],
  maths: [
    { say: "Leakage made in the depletion region goes as n_i, which goes as T^1.5·e^(−Eg/2kT). Its growth for 10 K of warming at 300 K, with Eg = 1.12 eV and k = 8.617 × 10⁻⁵ eV/K:", formula: math(frac(row(v("I"), o("("), n(310), u("K"), o(")")), row(v("I"), o("("), n(300), u("K"), o(")"))), o("≈"), sup(v("e"), row(n(10), o("×"), o("("), frac(n("1.5"), n(300)), o("+"), frac(n("1.12"), row(n(2), v("k"), sup(n(300), n(2)))), o(")"))), o("="), sup(v("e"), n("0.772")), o("≈"), n("2.16")) },
    { say: "The ideal Is goes as n_i², T³·e^(−Eg/kT): the same sum with 3/T and Eg/kT² gives e^1.544 ≈ 4.7 for 10 K.", formula: math(sub(v("I"), v("s")), o("∝"), sup(sub(v("n"), v("i")), n(2)), o("∝"), sup(v("T"), n(3)), sup(v("e"), row(o("−"), frac(sub(v("E"), v("g")), row(v("k"), v("T")))))) },
    { say: "Avalanche multiplication: each carrier that comes in leaves as M carriers. Miller's fit, from measurements, with m from about 3 to 6 for silicon (4 in the figure):", formula: math(v("M"), o("="), frac(n(1), row(n(1), o("−"), sup(row(o("("), frac(v("V"), VBR), o(")")), v("m"))))) },
    { say: "A Zener fed from a supply V_S through R, for a Zener current I_Z with no load, and the power in each part:", formula: math(v("R"), o("="), frac(row(Vs, o("−"), Vz), Iz), o(","), sub(v("P"), v("R")), o("="), row(o("("), Vs, o("−"), Vz, o(")")), Iz, o(","), sub(v("P"), v("Z")), o("="), Vz, Iz) },
    { say: "The forward drop's change with heat at a fixed current, from Shockley's equation and Is's growth (n = 1):", formula: math(frac(row(v("d"), v("V")), row(v("d"), v("T"))), o("≈"), o("−"), frac(row(sub(v("E"), v("g")), o("/"), v("q"), o("−"), v("V"), o("+"), n(3), v("k"), v("T"), o("/"), v("q")), v("T")), o("="), o("−"), frac(row(n("1.12"), o("−"), n("0.6"), o("+"), n("0.078")), n(300)), o("≈"), o("−"), n("2.0"), u("mV/K")) },
    { say: "Simplifications: Eg held at 1.12 eV (it falls about 0.3 mV per K), the two leakage parts kept apart, and Miller's M used only as a fit: it says nothing past V_BR, where the circuit sets the current.", formula: math(sub(v("E"), v("g")), o("="), n("1.12"), u("eV"), o(","), v("T"), o("="), n(300), u("K")) },
  ],
  worked: {
    ask: "Make a steady 5.6 V from a pedal's 9 V battery with a 5.6 V Zener. Pick its current, find the resistor and the power in each part, then see what happens when the battery runs down to 7.5 V with a 2 mA load on the 5.6 V.",
    steps: [
      { say: "Pick 5 mA in the Zener: well into breakdown, and little drain on a battery. The resistor takes the difference:", formula: math(v("R"), o("="), frac(row(n(9), o("−"), n("5.6")), n("0.005")), o("="), frac(n("3.4"), n("0.005")), o("="), n(680), u("Ω")) },
      { say: "680 Ω is a value you can buy (E12). The power in it and in the Zener:", formula: math(sub(v("P"), v("R")), o("="), n("3.4"), o("×"), n("0.005"), o("="), n(17), u("mW"), o(","), sub(v("P"), v("Z")), o("="), n("5.6"), o("×"), n("0.005"), o("="), n(28), u("mW")) },
      { say: "Both are far below a small part's rating (a quarter watt for a resistor, half a watt for a small Zener). Now load it with 2 mA: the resistor's current stays 5 mA, so the Zener keeps 5 − 2 = 3 mA, still in breakdown." },
      { say: "The battery runs down to 7.5 V. The resistor's current falls:", formula: math(v("I"), o("="), frac(row(n("7.5"), o("−"), n("5.6")), n(680)), o("="), frac(n("1.9"), n(680)), o("≈"), n("2.79"), u("mA")) },
      { say: "The load still takes 2 mA, so the Zener has only 2.79 − 2 = 0.79 mA left." },
    ],
    answer: "R = 680 Ω, 17 mW in it and 28 mW in the Zener. With a 2 mA load the Zener keeps 3 mA. When the battery falls to 7.5 V it has only 0.79 mA, near the bottom of its knee, and its voltage starts to sag: pick the resistor for the lowest supply and the largest load you expect, not the best case.",
  },
  problems: [
    { ask: "A silicon diode leaks 5 nA at 25 °C. About how much does it leak at 55 °C?", answer: "30 °C is three steps of 10 °C. With the doubling rule: 5 nA × 2³ = 40 nA. (With 2.16 per step it is 5 × 2.16³ ≈ 50 nA.)" },
    { ask: "You want 5.1 V from 9 V with 10 mA in the Zener. What resistor, and how much power in each part?", answer: "R = (9 − 5.1) / 0.01 = 390 Ω (an E12 value). P_R = 3.9 × 0.01 = 39 mW. P_Z = 5.1 × 0.01 = 51 mW." },
    { ask: "A 3.3 V Zener warms up. Does its voltage go up or down, and why?", answer: "Down. At 3.3 V the breakdown is the Zener effect, tunnelling, and heat makes the band gap a little smaller, which makes tunnelling easier. Its temperature coefficient is negative." },
    { ask: "A silicon diode at 1 mA has 0.58 V across it at 25 °C. What is its drop at 60 °C, at the same current?", answer: "35 °C of warming at about −2 mV per °C: 0.58 − 0.070 = 0.51 V." },
    { ask: "A 12 V avalanche diode with m = 4 has 10.8 V across it. By how much is its leakage multiplied?", answer: "V / V_BR = 0.9, and 0.9⁴ = 0.656. M = 1 / (1 − 0.656) ≈ 2.9. A 1 nA leak becomes about 2.9 nA. At 11.88 V (0.99 of V_BR) M is about 25." },
    { ask: "A circuit holds 0.6 V across an ideal silicon diode (n = 1) as it warms. By how much does the current grow for each °C?", answer: "A 2 mV fall in the drop needed is like 2 mV more forward voltage. Ten times the current takes 59.6 mV, so 2 mV gives 10^(2 / 59.6) ≈ 1.08: about 8% more each °C. It doubles in about ln 2 / ln 1.08 ≈ 9 °C. That is how thermal runaway starts." },
  ],
  check: { say: "Open Q Amp and put Q Germ, the germanium fuzz, on the floor. Its Warm knob sets the room's temperature. Its transistors' leakage doubles every 10 °C in the model, so as you turn Warm up the leak moves the bias: gated and spitty cold, smooth near 4 (25 °C), mushy hot. Play the same riff at each end and hear the leakage of this lesson.", href: "/amp.html" },
  why: { say: "Why is a junction's barrier high under reverse bias, and why is its depletion region wide enough for carriers to gain speed in? That is the PN junction: reverse bias adds to Vbi and widens W as √(Vbi − V). One stop down.", lesson: "pn-junction" },
  gear: { say: "Q Germ's germanium transistors: their collector junctions leak, and the gain multiplies the leak, so the room's heat moves the fuzz's sound. Q Dist's clipping diodes, the other way round, never get near breakdown: one of D1 and D2 is always turned round, but it sees at most about 0.64 V, against a 1N4148's breakdown near 100 V. To hear breakdown, put the Zener swap in D1: each socket takes a pair of 2.7 V Zeners back to back (BZB84-C2V7), so one breaks down while the other conducts forward, and the cut moves out to about 3.2 V, just under the op-amp's own.", href: "/amp.html" },
  canNow: "say how leakage, Zener and avalanche breakdown and heat change a diode, and size a Zener's resistor",
  readMore: [
    { name: "MIT OpenCourseWare 6.012: Microelectronic Devices and Circuits", href: "https://ocw.mit.edu/courses/6-012-microelectronic-devices-and-circuits-fall-2005/" },
    { name: "LibreTexts: Semiconductor Devices, Theory and Application (Zener diodes)", href: "https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Semiconductor_Devices_-_Theory_and_Application_(Fiore)" },
    { name: "OpenStax University Physics 3: quantum tunnelling", href: "https://openstax.org/books/university-physics-volume-3/pages/7-6-the-quantum-tunneling-of-particles-through-potential-barriers" },
    { name: "PVEducation: the effect of temperature", href: "https://www.pveducation.org/pvcdrom/solar-cell-operation/effect-of-temperature" },
  ],
};
