// Doping: N type and P type, holes, majority and minority carriers, n·p = n_i², and conductivity (#7359).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "doping",
  path: "physics",
  title: "Doping: N type, P type and holes",
  minutes: 30,
  wonder: { figure: "doped-crystal", say: "Put one phosphorus atom in silicon and its spare electron wanders off. Put in boron instead and a hole hops from bond to bond. Cool the crystal and watch the carrier stay home." },
  steps: [
    { say: "Pure silicon has very few free carriers: about 1 × 10¹⁰ electrons and as many holes in each cubic centimetre at 300 K. To make useful parts, we add a very small amount of another element on purpose. That is doping.",
      term: { word: "doping", means: "putting a small, measured amount of another element into a pure crystal to change how it conducts." } },
    { say: "Phosphorus has 5 valence electrons. Put a phosphorus atom where a silicon atom was, and 4 of its electrons make the 4 bonds. The fifth has no bond to go into. It is held only loosely, by about 0.045 eV, so at room temperature heat frees it almost at once.",
      term: { word: "donor", means: "a dopant atom that gives a free electron to the crystal, such as phosphorus in silicon. It is left as a fixed positive ion." } },
    { say: "Silicon with donors has many more free electrons than holes. Its carriers are mostly negative, so it is called N type. The phosphorus atom that gave its electron stays in place as a positive ion: the crystal as a whole is still neutral.",
      term: { word: "N type", means: "silicon doped with donors, so that most of its free carriers are electrons." } },
    { say: "Boron has 3 valence electrons. In place of a silicon atom, it can fill only 3 of the 4 bonds. The fourth bond is one electron short: a hole. A neighbouring bond electron needs only about 0.045 eV to hop into it, and then the hole is in that neighbour's bond.",
      term: { word: "acceptor", means: "a dopant atom that takes an electron from the bonds and so makes a hole, such as boron in silicon. It is left as a fixed negative ion." } },
    { say: "So a hole moves, though no positive particle moves: each time, a bond electron hops one step the other way. Silicon with acceptors has many more holes than free electrons, so it is called P type.",
      term: { word: "P type", means: "silicon doped with acceptors, so that most of its free carriers are holes." } },
    { say: "The carrier there is most of in a piece of silicon is its majority carrier: electrons in N type, holes in P type. The other kind, still there but very few, is the minority carrier.",
      term: { word: "majority and minority carriers", means: "the free carriers there are most of in a doped piece (electrons in N type), and the ones there are few of (holes in N type)." } },
    { say: "The electrons and holes still make and meet each other all the time. When there are many free electrons, a hole meets one sooner and is gone. So adding donors makes the holes fewer: the product of the two numbers stays the same, n_i², at a given temperature. This is the law of mass action." },
    { say: "A very small amount does a lot. One phosphorus atom in a million silicon atoms gives about 5 × 10¹⁶ free electrons per cm³, five million times more than pure silicon has. The conductivity goes up by about the same factor, a few million times." },
    { say: "Doping works only while the dopants can let go. Very cold (below about 50 K), most donors hold their spare electron again and the silicon conducts much less. Very hot, the pairs made by heat outnumber the dopants' carriers, and the piece acts like pure silicon. Between those, which takes in every pedal's working range, the carriers are set by the doping." },
  ],
  maths: [
    { say: "In N type with N_D donors per cm³, nearly every donor lets its electron go, so:", formula: math(v("n"), o("≈"), sub(v("N"), v("D"))) },
    { say: "The law of mass action, true in pure and doped silicon at one temperature:", formula: math(v("n"), o("·"), v("p"), o("="), sup(sub(v("n"), v("i")), n(2))) },
    { say: "Conductivity σ (siemens per cm), from the charge q, the carrier numbers n and p, and their mobilities μ (how fast each kind drifts for each volt per cm):", formula: math(v("σ"), o("="), v("q"), row(o("("), v("n"), sub(v("μ"), v("n")), o("+"), v("p"), sub(v("μ"), v("p")), o(")"))) },
    { say: "Silicon's mobilities at 300 K. Simplification: these are pure silicon's; above about 10¹⁷ dopants per cm³ the dopant ions slow the carriers and the values fall.", formula: math(sub(v("μ"), v("n")), o("≈"), n(1350), o(","), sub(v("μ"), v("p")), o("≈"), n(480), u("cm²/V·s")) },
  ],
  worked: {
    ask: "Silicon at 300 K is doped with N_D = 1 × 10¹⁶ phosphorus atoms per cm³. Find n and p, then the conductivity and the resistivity.",
    steps: [
      { say: "Nearly every donor gives its electron:", formula: math(v("n"), o("≈"), sub(v("N"), v("D")), o("="), sci("1", 16), u("per cm³")) },
      { say: "Mass action gives the holes:", formula: math(v("p"), o("="), frac(sup(sub(v("n"), v("i")), n(2)), v("n")), o("="), frac(sup(row(o("("), sci("1", 10), o(")")), n(2)), sci("1", 16)), o("="), sci("1", 4), u("per cm³")) },
      { say: "The electrons' part of the conductivity:", formula: math(v("q"), v("n"), sub(v("μ"), v("n")), o("="), sci("1.602", -19), o("×"), sci("1", 16), o("×"), n(1350), o("≈"), n("2.16"), u("S/cm")) },
      { say: "The holes' part is far too small to matter:", formula: math(v("q"), v("p"), sub(v("μ"), v("p")), o("="), sci("1.602", -19), o("×"), sci("1", 4), o("×"), n(480), o("≈"), sci("7.7", -13), u("S/cm")) },
      { say: "So σ ≈ 2.16 S/cm, and the resistivity is one over that:", formula: math(v("ρ"), o("="), frac(n(1), v("σ")), o("≈"), n("0.46"), u("Ω·cm")) },
    ],
    answer: "n = 10¹⁶ and p = 10⁴ per cm³: there are 10¹² electrons for each hole. σ ≈ 2.16 S/cm and ρ ≈ 0.46 Ω·cm. Pure silicon's σ is q·n_i·(μn + μp) = 1.602 × 10⁻¹⁹ × 10¹⁰ × 1830 ≈ 2.9 × 10⁻⁶ S/cm, so this doping, one phosphorus atom in about 5 million silicon atoms, made it about 740 000 times more conductive.",
  },
  problems: [
    { ask: "Silicon is doped with N_A = 1 × 10¹⁵ boron atoms per cm³. What are p and n at 300 K?", answer: "p ≈ N_A = 10¹⁵ per cm³. n = n_i² / p = 10²⁰ / 10¹⁵ = 10⁵ per cm³. Holes are the majority carrier: it is P type." },
    { ask: "One dopant in a million: silicon has 5 × 10²² atoms per cm³. How many phosphorus atoms per cm³ is that, and what is σ?", answer: "N_D = 5 × 10²² / 10⁶ = 5 × 10¹⁶ per cm³. σ ≈ qN_Dμn = 1.602 × 10⁻¹⁹ × 5 × 10¹⁶ × 1350 ≈ 10.8 S/cm. Against pure silicon's 2.9 × 10⁻⁶ S/cm that is about 3.7 × 10⁶ times more: a millionfold and more. (At this doping the real μn is a little lower, about 1000, so σ is nearer 8 S/cm.)" },
    { ask: "What is the conductivity of the P-type silicon in the first problem?", answer: "σ ≈ qpμp = 1.602 × 10⁻¹⁹ × 10¹⁵ × 480 ≈ 0.077 S/cm, so ρ ≈ 13 Ω·cm. Holes are slower than electrons, so the same doping gives less conductivity in P type." },
    { ask: "Why is a hole's mobility lower than an electron's?", answer: "A free electron moves in the conduction band. A hole moves by bond electrons hopping, one after another, in the full valence band, and that is a harder way to move. The measured result in silicon is about 480 against 1350 cm²/V·s." },
    { ask: "N-type silicon has many free electrons. Why is it not negatively charged?", answer: "Each free electron came from a phosphorus atom, which stays behind as a fixed positive ion. For every free electron there is one positive ion, so the piece is neutral overall." },
  ],
  check: { say: "Open Circuit Lab, put the drive pedal on the bench and put the probe on the clipper's net while the riff plays. The wave's tops go flat near ±0.6 V. Each of those diodes is one silicon chip, doped N type on one side and P type on the other: the flat top is where the N side's electrons and the P side's holes start to cross. That meeting is the next lesson, the PN junction.", href: "/builder.html" },
  why: { say: "Why does phosphorus have a spare electron and boron a missing one, and why is the bond they fit into four-fold? That is silicon's crystal and its four bonds: one stop down.", lesson: "silicon" },
  gear: { say: "Every diode, transistor and op-amp in Q Amp's pedals is doped silicon: N and P regions side by side. The clipping diodes D1 and D2 on the drive pedal's board are the simplest: one N region and one P region.", href: "/amp.html" },
  canNow: "say how donors and acceptors make N and P type silicon and work out its carriers and conductivity",
  readMore: [
    { name: "OpenStax University Physics 3: semiconductors and doping", href: "https://openstax.org/books/university-physics-volume-3/pages/9-6-semiconductors-and-doping" },
    { name: "MIT OpenCourseWare 6.012: Microelectronic Devices and Circuits", href: "https://ocw.mit.edu/courses/6-012-microelectronic-devices-and-circuits-fall-2005/" },
    { name: "PVEducation: doping", href: "https://www.pveducation.org/pvcdrom/pn-junctions/doping" },
    { name: "Ioffe Institute: silicon's electrical properties (mobility)", href: "https://www.ioffe.ru/SVA/NSM/Semicond/Si/electric.html" },
  ],
};
