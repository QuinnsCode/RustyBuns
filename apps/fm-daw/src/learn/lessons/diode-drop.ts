// The diode's forward drop: Shockley's equation, sixty millivolts a decade, why the "0.6 V drop" is a rule of thumb,
// germanium, LEDs and Schottkys, the slope resistance, and what each swap does to a pedal's clipping (#7359).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

const Is = sub(v("I"), v("s")), Vt = sub(v("V"), v("t")), nVt = row(v("n"), Vt);

export const lesson: ConceptLesson = {
  id: "diode-drop",
  path: "physics",
  title: "Why a diode drops 0.6 V, and why that is only a rule of thumb",
  minutes: 30,
  wonder: { figure: "diode-clip", say: "Zoom into the clipping diode on our distortion pedal while a wave pushes on it. Nothing flows until about 0.6 V, then the top of the wave is cut. Swap the part, and the cut moves." },
  steps: [
    { say: "Forward bias lowers the junction's barrier from q·Vbi to q(Vbi − V). The electrons on the N side have energies spread out by heat, and only the ones above the barrier can cross. As the barrier falls, the number with enough energy grows very fast: it grows exponentially.",
      term: { word: "exponential", means: "growing by the same factor for each equal step: here, by the same factor for each extra few millivolts." } },
    { say: "Shockley's equation says how fast. The current is a very small current Is times (e to the power V/(n·Vt), minus one). Vt is the thermal voltage kT/q, 25.9 mV at 300 K. Is is the saturation current: the small current that leaks backwards under reverse bias.",
      term: { word: "saturation current", means: "Is: the small reverse current of a diode, and the scale of its forward current. Silicon signal diodes have an Is near a nanoamp or less." }, figure: "iv-curve" },
    { say: "n is the ideality factor, between 1 and 2. It is 1 when every carrier that crosses gets all the way through the junction. It is nearer 2 when many of them recombine inside the depletion region.",
      term: { word: "ideality factor", means: "n: a number from 1 to 2 that says how fast a real diode's current grows with voltage, against the ideal diode's (n = 1)." } },
    { say: "For an ideal diode (n = 1), the current grows ten times for each 59.6 mV more voltage. So from 1 µA to 1 mA, a thousand times more current, takes only 3 × 59.6 ≈ 179 mV more. That is why a diode looks as if it opens at one voltage: on a scale of volts, its knee is very sharp." },
    { say: "But there is no wall. A diode passes some current at every forward voltage, a little more for each millivolt. \"0.6 V\" is only the voltage where a silicon signal diode passes a current of about a milliamp, which is about what a pedal's parts give it. At 0.1 mA it is nearer 0.48 V, and at 10 mA about 0.69 V.",
      term: { word: "forward drop", means: "the voltage across a diode when it carries a usual working current. It is set by that current: it is not a fixed property." } },
    { say: "Germanium has a smaller band gap than silicon: 0.66 eV against 1.12 eV. Its pure crystal has far more carriers made by heat, so its Is is much bigger, and the same current flows at a lower voltage: about 0.3 V at 1 mA." },
    { say: "An LED is a junction of a material with a bigger gap, such as the aluminium gallium indium phosphide in a red one. Its Is is very small, so it needs about 1.8 V to pass 1 mA. Each electron that drops across the gap gives out its energy as one photon, so the colour shows the gap: a gap of 1.9 eV gives red light near 650 nm.",
      term: { word: "photon", means: "one small packet of light. Its energy sets its colour: more energy is bluer, less is redder." } },
    { say: "A Schottky diode has no P region: a metal sits straight on N-type silicon, and the barrier is at that contact. The barrier is lower, so it passes 1 mA at about 0.2 V. Only electrons carry its current, and they do not have to wait to recombine on the far side, so it turns off very fast.",
      term: { word: "Schottky diode", means: "a diode made of a metal on a semiconductor, with no PN junction: a low forward drop, and fast because no minority carriers are stored in it." } },
    { say: "A small change of voltage on top of the working point gives a small change of current. Their ratio is the diode's slope resistance, n·Vt/I: 25.9 Ω at 1 mA for an ideal diode, and half that at 2 mA. The more current, the lower it is, so a conducting diode holds its voltage almost still.",
      term: { word: "slope resistance", means: "the small-signal resistance of a diode at its working point: a small change of voltage divided by the change of current it causes. Also called dynamic resistance." } },
    { say: "In a pedal, two diodes back to back across the signal cut the wave at their forward drop, on the top and the bottom. Germanium cuts low (a quieter, softer sound), silicon near 0.6 V, LEDs high (louder and more open). A Schottky cuts lower still: Q Dist and Q Drive take one in their clipper socket. How soft the cut sounds depends on how wide the knee is next to the clipping level." },
  ],
  maths: [
    { say: "Shockley's diode equation, with Vt = kT/q:", formula: math(v("I"), o("="), Is, row(o("("), sup(v("e"), frac(v("V"), nVt)), o("−"), n(1), o(")"))) },
    { say: "Above a few Vt, the −1 is too small to matter. Turned round, it gives the voltage for a current:", formula: math(v("V"), o("≈"), nVt, v("ln"), frac(v("I"), Is)) },
    { say: "The voltage for ten times the current: ln 10 = 2.303, so for n = 1 at 300 K:", formula: math(o("Δ"), v("V"), o("="), nVt, v("ln"), n(10), o("="), n("2.303"), o("×"), n("25.9"), u("mV"), o("="), n("59.6"), u("mV per decade")) },
    { say: "The slope resistance at a current I (well above Is):", formula: math(sub(v("r"), v("d")), o("="), frac(row(v("d"), v("V")), row(v("d"), v("I"))), o("="), frac(nVt, v("I"))) },
    { say: "A photon's wavelength from its energy, with hc = 1239.84 eV·nm:", formula: math(v("λ"), o("="), frac(row(v("h"), v("c")), v("E")), o("="), frac(row(n("1239.84"), u("eV·nm")), n("1.9")), o("≈"), n(653), u("nm")) },
    { say: "Simplifications: one exponential for the whole curve (real diodes add series resistance at high current, which straightens the top), and the temperature held at 300 K. The numbers for our parts are the Is and n Q Amp's circuit solver uses.", formula: math(sub(v("I"), v("s,1N4148")), o("="), sci("2.52", -9), u("A"), o(","), v("n"), o("="), n("1.752")) },
  ],
  worked: {
    ask: "In Q Dist, the op-amp's output swings to 4 V peak and goes through R4 (1 kΩ) into D1 and D2, a pair of 1N4148 silicon diodes back to back to ground. Where is the top of the wave cut?",
    steps: [
      { say: "For this diode, n·Vt = 1.752 × 25.85 mV (the solver's Vt, which we round to 25.9 mV elsewhere):", formula: math(nVt, o("="), n("1.752"), o("×"), n("25.85"), u("mV"), o("≈"), n("45.3"), u("mV")) },
      { say: "Guess the diode takes 0.6 V. Then R4 has the rest across it, and the current is:", formula: math(v("I"), o("="), frac(row(n(4), o("−"), n("0.6")), n(1000)), o("="), n("3.4"), u("mA")) },
      { say: "The voltage that current needs:", formula: math(v("V"), o("="), n("45.3"), u("mV"), o("×"), v("ln"), frac(sci("3.4", -3), sci("2.52", -9)), o("="), n("45.3"), u("mV"), o("×"), n("14.12"), o("≈"), n("0.639"), u("V")) },
      { say: "Put that back in: I = (4 − 0.639) / 1000 = 3.36 mA, and the voltage moves by less than a millivolt:", formula: math(v("V"), o("="), n("45.3"), u("mV"), o("×"), v("ln"), frac(sci("3.36", -3), sci("2.52", -9)), o("≈"), n("0.639"), u("V")) },
    ],
    answer: "The top is cut at about 0.64 V, and the bottom at −0.64 V. Q Amp's solver gives 0.639 V for the same circuit, and 0.224 V with the Schottky swapped into D1. With 3.4 mA in the diode, the cut sits above the \"0.6 V\" rule of thumb. Swapped for germanium the same sum gives about 0.34 V, for red LEDs 1.83 V (the same red LED as Q Amp's LED swap), and for Schottkys 0.22 V.",
  },
  problems: [
    { ask: "An ideal diode (n = 1) passes 1 mA at 0.600 V. About how much does it pass at 0.660 V?", answer: "60 mV is just over one decade (59.6 mV), so about ten times more: 10^(60 / 59.6) ≈ 10.2 mA." },
    { ask: "Our 1N4148 model passes 1 mA at 0.584 V. Its n is 1.752. What voltage gives 0.1 mA?", answer: "One decade for this diode is n·Vt·ln 10 = 45.3 mV × 2.303 ≈ 104 mV. Ten times less current is 104 mV lower: 0.584 − 0.104 ≈ 0.480 V." },
    { ask: "What is that 1N4148's slope resistance at 2 mA?", answer: "r_d = n·Vt / I = 45.3 mV / 2 mA ≈ 22.6 Ω. An ideal diode (n = 1) would be 25.9 mV / 2 mA ≈ 13 Ω." },
    { ask: "A green LED's gap is about 2.3 eV. What wavelength does it give, and does it need more or less voltage than a red one?", answer: "λ = 1239.84 / 2.3 ≈ 539 nm: green. A bigger gap means a smaller Is, so it needs more voltage to pass the same current: about 2 V or more, against a red LED's 1.8 V." },
    { ask: "In Q Dist, LEDs cut the wave at 1.83 V and silicon at 0.64 V. How much louder, in decibels, are the LED's clipped peaks?", answer: "The ratio is 1.83 / 0.64 ≈ 2.86. In decibels: 20 × log₁₀ 2.86 ≈ 20 × 0.456 ≈ 9.1 dB louder." },
    { ask: "Why does germanium clipping sound softer than an LED's, even though both have an exponential knee?", answer: "Compare the width of each knee to the clipping level. Germanium (n = 1.3) needs 1.3 × 59.6 ≈ 77 mV for ten times the current, which is about a quarter of its 0.34 V level. A red LED (n = 2) needs about 119 mV, but that is only about a fifteenth of its 1.83 V level. So, next to the wave's size, germanium's turn into clipping is far more gradual." },
  ],
  check: { say: "Open Q Amp and switch on Q Drive, then open its board. Click D1 (the pair drawn pointing both ways) and swap it from silicon to Schottky, then germanium, then LED, and play the riff each time. The card reads out each peak: the Schottky lowest, then germanium, silicon, and LEDs highest and most open. Those are the forward drops of this lesson.", href: "/amp.html" },
  why: { say: "Why does the current grow exponentially as the barrier falls? That is the PN junction: the barrier is q(Vbi − V), and only the carriers with enough energy from heat get over it. One stop down.", lesson: "pn-junction" },
  gear: { say: "Q Dist's clipper: D1 and D2 after R4 cut the wave at their forward drop. In Q Amp's clipper sockets the swaps are silicon (1N4148), germanium (1N34A), Schottky (B5819W), red LED, MOSFET and a Zener pair (that one cuts at its breakdown, not its forward drop). Put the Schottky in D1 and the cut drops to about 0.22 V, the lowest of them all.", href: "/amp.html" },
  canNow: "use Shockley's equation to find a diode's drop, its slope resistance and where a clipper cuts the wave",
  readMore: [
    { name: "MIT OpenCourseWare 6.012: Microelectronic Devices and Circuits (the diode's I-V)", href: "https://ocw.mit.edu/courses/6-012-microelectronic-devices-and-circuits-fall-2005/" },
    { name: "OpenStax University Physics 3: semiconductor devices", href: "https://openstax.org/books/university-physics-volume-3/pages/9-8-semiconductor-devices" },
    { name: "PVEducation: the diode equation", href: "https://www.pveducation.org/pvcdrom/pn-junctions/diode-equation" },
    { name: "LibreTexts: Semiconductor Devices, Theory and Application (diodes)", href: "https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Semiconductor_Devices_-_Theory_and_Application_(Fiore)" },
  ],
};
