// The PN junction: diffusion, the bare ions, the depletion region and its field, drift against diffusion, the built-in
// voltage, and what bias does to the barrier and the width (#7359). One stop up from doping.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

const Vbi = sub(v("V"), v("bi")), NA = sub(v("N"), v("A")), ND = sub(v("N"), v("D")), ni2 = sup(sub(v("n"), v("i")), n(2));

export const lesson: ConceptLesson = {
  id: "pn-junction",
  path: "physics",
  title: "The PN junction: where N meets P",
  minutes: 35,
  wonder: { figure: "junction-form", say: "Slide a block of N-type silicon against a block of P type. Electrons and holes rush across and cancel, and the fixed ions they leave behind build a wall that stops the rush." },
  steps: [
    { say: "Put N-type silicon against P-type silicon in one crystal. That is a PN junction. Every diode, and every transistor, is made of junctions like this one.",
      term: { word: "PN junction", means: "the boundary inside one crystal where N-type silicon changes to P-type silicon." } },
    { say: "The N side has many free electrons, and the P side has very few. The free electrons move at random, so more of them wander from N into P than from P into N. The holes on the P side spread into the N side in the same way. This spreading out is diffusion. No force pushes the carriers: there are simply more of them on one side.",
      term: { word: "diffusion", means: "the net movement of particles from where there are many to where there are few, caused only by their random motion." } },
    { say: "An electron that crosses into the P side soon meets a hole. The electron fills the hole's empty bond, and both free carriers are gone. This is recombination. A hole that crosses into the N side meets an electron the same way." ,
      term: { word: "recombination", means: "a free electron dropping into a hole: both carriers stop being free." } },
    { say: "The dopant atoms cannot move: they are part of the crystal. Near the boundary, the N side's donors have lost their electrons, so each one is now a bare positive ion. The P side's acceptors are bare negative ions. A thin layer on each side is left with fixed charge and almost no free carriers.",
      term: { word: "depletion region", means: "the layer on both sides of a junction that has lost its free carriers. Only the fixed ions are left in it, + on the N side and − on the P side." }, figure: "junction-bias" },
    { say: "Positive charge on one side and negative charge on the other make an electric field across the depletion region. It points from the N side to the P side. It pushes electrons back towards N and holes back towards P: against the diffusion. Carriers moved by a field are said to drift.",
      term: { word: "drift", means: "carrier movement caused by an electric field, as opposed to diffusion, which is caused by a difference in number." } },
    { say: "The more carriers cross, the more bare ions there are, and the stronger the field becomes. Soon the drift back is as large as the diffusion across, and the depletion region stops growing. This takes far less than a microsecond. After that, carriers still cross both ways all the time, but the two flows are equal, so there is no net current.",
      term: { word: "equilibrium", means: "the state in which every flow is balanced by an equal flow the other way, so nothing changes on average." } },
    { say: "Across the depletion region there is now a voltage: the built-in voltage, Vbi. For an electron on the N side it is a hill of energy q·Vbi to climb before it can get to the P side. Only the few electrons with that much energy from heat can get over it.",
      term: { word: "built-in voltage", means: "the voltage across a junction's depletion region with nothing connected, about 0.7 V in a silicon diode." }, figure: "band-diagram" },
    { say: "You cannot measure Vbi with a voltmeter. Where the meter's leads touch the silicon, there are two more junctions, metal to silicon, and their voltages cancel Vbi exactly. This must be so: if a bare diode on a bench gave a voltage, it could push a current for ever with no energy put in." },
    { say: "Now connect a battery. Put + on the P side and − on the N side: this is forward bias. It works against the built-in voltage, so the hill falls to q(Vbi − V). Many more carriers have the energy to get over it, the depletion region becomes narrower, and a current flows.",
      term: { word: "forward bias", means: "a voltage with + on the P side: it lowers the barrier and lets current flow." } },
    { say: "Turn the battery round: + on the N side. This is reverse bias. It adds to the built-in voltage, so the hill is higher, more ions are bared and the depletion region becomes wider. Almost no current flows. A junction lets current through one way and not the other: that is what a diode does.",
      term: { word: "reverse bias", means: "a voltage with + on the N side: it raises the barrier and widens the depletion region, so almost no current flows." } },
  ],
  maths: [
    { say: "The built-in voltage, from the doping on each side (per cm³), pure silicon's carriers n_i and the thermal voltage kT/q (25.9 mV at 300 K):", formula: math(Vbi, o("="), frac(row(v("k"), v("T")), v("q")), v("ln"), row(o("("), frac(row(NA, ND), ni2), o(")"))) },
    { say: "The width of the depletion region at a bias V (V is negative for reverse bias), with ε the permittivity of silicon (11.7 × 8.854 × 10⁻¹⁴ F/cm = 1.036 × 10⁻¹² F/cm):", formula: math(v("W"), o("="), sup(row(o("("), frac(row(n(2), v("ε"), o("("), Vbi, o("−"), v("V"), o(")")), v("q")), row(o("("), frac(n(1), NA), o("+"), frac(n(1), ND), o(")")), o(")")), n("½"))) },
    { say: "So W grows as the square root of the voltage across the region. Each side of the region holds as much charge as the other, so a lightly doped side takes the larger part of W:", formula: math(v("W"), o("∝"), sup(row(o("("), Vbi, o("−"), v("V"), o(")")), n("½")), o(","), sub(v("x"), v("n")), sub(v("N"), v("D")), o("="), sub(v("x"), v("p")), sub(v("N"), v("A"))) },
    { say: "The field is largest at the boundary. It falls in a straight line to zero at each edge of the region, so the voltage is the area of a triangle, and:", formula: math(sub(v("E"), v("max")), o("="), frac(row(n(2), o("("), Vbi, o("−"), v("V"), o(")")), v("W"))) },
    { say: "Simplifications: an abrupt junction (the doping changes in one step), every dopant ionised, and no free carriers at all inside the depletion region. Real diffused junctions change more gradually; the numbers come out close, not exact.", formula: math(v("T"), o("="), n(300), u("K"), o(","), sub(v("n"), v("i")), o("="), sci("1", 10), u("per cm³")) },
  ],
  worked: {
    ask: "A silicon junction has N_A = N_D = 10¹⁶ per cm³ at 300 K. Find its built-in voltage and the width of its depletion region with no bias, then with 9 V of reverse bias (a pedal's battery).",
    steps: [
      { say: "The fraction inside the logarithm:", formula: math(frac(row(NA, ND), ni2), o("="), frac(row(sci("1", 16), o("×"), sci("1", 16)), sup(row(o("("), sci("1", 10), o(")")), n(2))), o("="), frac(sci("1", 32), sci("1", 20)), o("="), sci("1", 12)) },
      { say: "ln(10¹²) = 12 × ln 10 = 12 × 2.303 = 27.63, so:", formula: math(Vbi, o("="), n("0.0259"), u("V"), o("×"), n("27.63"), o("≈"), n("0.716"), u("V")) },
      { say: "Now the width. First 2ε/q:", formula: math(frac(row(n(2), o("×"), sci("1.036", -12)), sci("1.602", -19)), o("≈"), sci("1.293", 7), u("per V·cm")) },
      { say: "Times Vbi and times (1/N_A + 1/N_D) = 2 × 10⁻¹⁶ cm³:", formula: math(sci("1.293", 7), o("×"), n("0.716"), o("×"), sci("2", -16), o("≈"), sci("1.85", -9), u("cm²")) },
      { say: "The square root:", formula: math(v("W"), o("="), sup(row(o("("), sci("1.85", -9), o(")")), n("½")), o("≈"), sci("4.30", -5), u("cm"), o("="), n("0.43"), u("µm")) },
      { say: "With 9 V reverse, V = −9 V, so Vbi − V = 9.716 V. W grows as the square root of that:", formula: math(v("W"), o("="), n("0.43"), u("µm"), o("×"), sup(row(o("("), frac(n("9.716"), n("0.716")), o(")")), n("½")), o("="), n("0.43"), o("×"), n("3.68"), o("≈"), n("1.59"), u("µm")) },
    ],
    answer: "Vbi ≈ 0.72 V and W ≈ 0.43 µm with no bias. With 9 V reverse, W ≈ 1.59 µm: 13 times the voltage, but only 3.7 times the width, because W goes as the square root. For scale, a hair is about 70 µm across.",
  },
  problems: [
    { ask: "A junction has N_A = 10¹⁸ and N_D = 10¹⁶ per cm³. What is its built-in voltage at 300 K?", answer: "N_A·N_D / n_i² = 10³⁴ / 10²⁰ = 10¹⁴. ln(10¹⁴) = 14 × 2.303 = 32.24. Vbi = 0.0259 × 32.24 ≈ 0.835 V." },
    { ask: "Both sides of the worked junction are doped twice as heavily. By how much does Vbi change?", answer: "The fraction is 2 × 2 = 4 times larger, so Vbi grows by 0.0259 × ln 4 = 0.0259 × 1.386 ≈ 0.036 V: from 0.716 V to about 0.752 V. Doping changes Vbi only slowly, through the logarithm." },
    { ask: "What is the worked junction's depletion width with 4 V of reverse bias?", answer: "Vbi − V = 0.716 + 4 = 4.716 V. W = 0.43 µm × √(4.716 / 0.716) = 0.43 × √6.59 = 0.43 × 2.57 ≈ 1.10 µm." },
    { ask: "What is the largest field in the worked junction with no bias?", answer: "E_max = 2·Vbi / W = 2 × 0.716 V / (0.43 × 10⁻⁴ cm) ≈ 3.3 × 10⁴ V/cm. That is 3.3 million volts per metre, from less than one volt, because the region is so thin." },
    { ask: "How many holes per cm³ are on the N side of the worked junction, far from the depletion region?", answer: "The law of mass action: p = n_i² / N_D = 10²⁰ / 10¹⁶ = 10⁴ per cm³. These few minority holes are the ones that cross the other way and make the small current a reverse-biased junction leaks." },
    { ask: "A friend says: \"A diode has 0.7 V across it inside, so a voltmeter across a bare diode should read 0.7 V.\" What is wrong?", answer: "The meter's leads make two metal-to-silicon contacts, and the voltages at those contacts cancel Vbi exactly. With nothing to give energy, a bare diode cannot drive a current through the meter, so it cannot show a voltage." },
  ],
  check: { say: "Open Circuit Lab and put the distortion pedal (Q Dist) on the bench. Put the probe on the net between R4 and the diodes D1 and D2 while the riff plays. The tops of the wave are cut near ±0.6 V: each diode's barrier is low enough there for current to flow. Now swap D1 and D2 to None and look again: with no junction there, the wave is not cut at that level.", href: "/builder.html" },
  why: { say: "Why does the N side have so many free electrons, and the P side so many holes? That is doping: phosphorus and boron atoms put into the crystal on purpose. One stop down.", lesson: "doping" },
  gear: { say: "The clipper in Q Dist, Q Amp's distortion pedal: D1 and D2 (1N4148 silicon diodes) sit back to back from the signal to ground, after R4. Each is one PN junction, and its barrier sets where the wave is cut.", href: "/amp.html" },
  canNow: "say how a PN junction makes its depletion region and work out its built-in voltage and width",
  readMore: [
    { name: "MIT OpenCourseWare 6.012: Microelectronic Devices and Circuits (the PN junction)", href: "https://ocw.mit.edu/courses/6-012-microelectronic-devices-and-circuits-fall-2005/" },
    { name: "OpenStax University Physics 3: semiconductor devices", href: "https://openstax.org/books/university-physics-volume-3/pages/9-7-semiconductor-devices" },
    { name: "PVEducation: formation of a PN junction", href: "https://www.pveducation.org/pvcdrom/pn-junctions/formation-of-a-pn-junction" },
    { name: "LibreTexts: the PN junction (semiconductor devices)", href: "https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Semiconductor_Devices_-_Theory_and_Application_(Fiore)" },
  ],
};
