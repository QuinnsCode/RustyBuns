// Why do some solids conduct and others not? Energy bands and the gap, one stop above the atom (#7359).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "bands",
  path: "physics",
  title: "Energy bands: metals, insulators and semiconductors",
  minutes: 30,
  wonder: { figure: "level-splitting", say: "Bring atoms together and watch each energy level split. With many atoms the levels smear into bands, and a gap stays open between them: that gap is what makes silicon a semiconductor." },
  steps: [
    { say: "One silicon atom alone has its energy levels, sharp and fixed. A second silicon atom far away has the same levels. While they are far apart, the two atoms do not affect each other." },
    { say: "Bring the two atoms close, and their outer electron clouds overlap. Now the electrons belong to both atoms at once, and the Pauli principle applies to the pair: two electrons of the same spin cannot share one state. So one level becomes two, one a little lower and one a little higher." },
    { say: "With N atoms close together, each level becomes N levels. One cubic centimetre of silicon has about 5 × 10²² atoms. Its levels are so close together that they act as one smooth range of energies: a band.",
      term: { word: "band", means: "a range of energies so full of closely spaced levels that an electron can have any energy in it." } },
    { say: "Between the bands there can be energies that no level has. An electron in the crystal cannot have an energy in such a range.",
      term: { word: "band gap (Eg)", means: "the range of energies between two bands where there are no levels. It is measured in eV." } },
    { say: "The valence band is the highest band that the valence electrons fill when the crystal is very cold (near 0 K). The conduction band is the next band up. In silicon it is empty when the crystal is that cold.",
      term: { word: "valence band and conduction band", means: "the highest band that is full at 0 K, and the empty band just above it." } },
    { say: "To carry a current, an electron must speed up a little in the direction of the push. That needs an empty level just above its own. In a full band every level is taken, so the electrons cannot move as a group, and a full band carries no current." },
    { say: "Now the three kinds of solid. In a metal, the highest band with electrons is only partly full (or two bands overlap), so there are empty levels just above the electrons, and it conducts. In an insulator the valence band is full and the gap is large: diamond's is about 5.5 eV. In a semiconductor the valence band is full at 0 K too, but the gap is small: silicon's is 1.12 eV and germanium's 0.66 eV, at 300 K.", figure: "band-diagram",
      term: { word: "semiconductor", means: "a solid with a full valence band and a small band gap, so that heat or light can lift a few electrons across it." } },
    { say: "Heat gives every atom in the crystal a random jiggle. The typical energy of that jiggle is kT, where k is Boltzmann's constant and T the temperature in kelvin. At 300 K (27 °C), kT is about 25.9 meV, about 40 times less than silicon's gap.",
      term: { word: "thermal energy (kT)", means: "the typical energy of the random motion that heat gives each particle, at temperature T. At 300 K it is 0.0259 eV." } },
    { say: "The energy is not shared out evenly: now and then, a few electrons get far more than kT, enough to jump the whole gap. The chance falls very fast as the gap grows, as exp(−Eg / 2kT). For silicon at 300 K that is about 4 × 10⁻¹⁰: small, but not zero." },
    { say: "So pure silicon at 300 K has about 1 × 10¹⁰ electrons in the conduction band in each cubic centimetre, next to 5 × 10²² atoms: one free electron for each 5 × 10¹² atoms. That is rare, but it is not zero, so pure silicon conducts a little. Warm it and many more electrons jump: that is why a semiconductor's leakage grows with heat." },
  ],
  maths: [
    { say: "Thermal energy at temperature T, with Boltzmann's constant k = 8.617 × 10⁻⁵ eV/K:", formula: math(v("k"), v("T"), o("="), row(sci("8.617", -5), u("eV/K")), o("×"), row(n(300), u("K")), o("≈"), n("0.0259"), u("eV")) },
    { say: "The number of electrons in the conduction band of a pure semiconductor, n_i, falls with the gap like this. Why 2kT and not kT: in a pure crystal the energy that sets the odds of a level being full (the Fermi level) sits near the middle of the gap, so the bottom of the conduction band is only half the gap above it.", formula: math(sub(v("n"), v("i")), o("∝"), sup(v("T"), frac(n(3), n(2))), v("exp"), row(o("("), o("−"), frac(sub(v("E"), v("g")), row(n(2), v("k"), v("T"))), o(")"))) },
    { say: "Pure silicon at 300 K, beside the number of atoms in each cubic centimetre:", formula: math(sub(v("n"), v("i")), o("≈"), sci("1", 10), u("per cm³"), o(","), sub(v("N"), u("Si")), o("≈"), sci("5", 22), u("per cm³")) },
  ],
  worked: {
    ask: "At 300 K, work out the factor exp(−Eg / 2kT) for silicon, germanium and diamond. How many times more free electrons does germanium have than silicon?",
    steps: [
      { say: "Twice the thermal energy:", formula: math(n(2), v("k"), v("T"), o("="), n(2), o("×"), n("0.02585"), u("eV"), o("="), n("0.0517"), u("eV")) },
      { say: "Silicon, Eg = 1.12 eV:", formula: math(frac(n("1.12"), n("0.0517")), o("="), n("21.66"), o(","), v("exp"), row(o("("), o("−"), n("21.66"), o(")")), o("≈"), sci("3.9", -10)) },
      { say: "Germanium, Eg = 0.66 eV:", formula: math(frac(n("0.66"), n("0.0517")), o("="), n("12.76"), o(","), v("exp"), row(o("("), o("−"), n("12.76"), o(")")), o("≈"), sci("2.9", -6)) },
      { say: "Diamond, Eg ≈ 5.5 eV:", formula: math(frac(n("5.5"), n("0.0517")), o("="), n("106.4"), o(","), v("exp"), row(o("("), o("−"), n("106.4"), o(")")), o("≈"), sci("6", -47)) },
      { say: "Germanium over silicon:", formula: math(frac(sci("2.9", -6), sci("3.9", -10)), o("≈"), sci("7.3", 3)) },
    ],
    answer: "Germanium's factor is about 7300 times silicon's, and diamond's is so small that pure diamond at room temperature has, for any real crystal, no free electrons at all. The measured n_i are about 2.4 × 10¹³ per cm³ for germanium and 1 × 10¹⁰ for silicon, a ratio of about 2400, not 7300. The difference is in the factor in front of the exponential: how many levels there are near each band edge, which is not the same in the two crystals. The exponential is still the part that makes the gap matter.",
  },
  problems: [
    { ask: "What is kT at 77 K, the temperature of liquid nitrogen?", answer: "kT = 8.617 × 10⁻⁵ eV/K × 77 K ≈ 6.64 × 10⁻³ eV, which is 6.64 meV." },
    { ask: "In pure silicon at 300 K, how many atoms are there for each free electron?", answer: "5 × 10²² / 1 × 10¹⁰ = 5 × 10¹² atoms for each free electron." },
    { ask: "Pure silicon warms from 300 K to 350 K. By how many times does exp(−Eg / 2kT) grow? (Hold the gap at 1.12 eV.)", answer: "At 350 K, 2kT = 0.0603 eV and Eg / 2kT = 18.57. At 300 K it is 21.66. The factor grows by exp(21.66 − 18.57) = exp(3.09) ≈ 22. With the T^(3/2) term, (350 / 300)^1.5 ≈ 1.26, n_i grows about 28 times, to about 2.8 × 10¹¹ per cm³." },
    { ask: "A solid has a full valence band and a gap of 3.4 eV. Does it conduct at room temperature?", answer: "Hardly at all: exp(−3.4 / 0.0517) ≈ 3 × 10⁻²⁹, so almost no electrons cross. Such a solid (gallium nitride has 3.4 eV) is a wide-gap semiconductor: it acts like an insulator until it is doped. Gallium nitride makes blue LEDs, because a 3.4 eV jump gives light near 365 nm, and mixes of it with indium give blue near 450 nm." },
    { ask: "Why does a full band carry no current, though it is full of electrons?", answer: "To move with the push, an electron must go into a level a little higher in energy. In a full band every level is taken, and the Pauli principle stops two electrons from sharing one, so the group cannot change: no net flow." },
  ],
  check: { say: "Open Q Amp, put the drive pedal on and open its board. Click D1 and swap the silicon diodes for germanium. The wave now clips at about 0.3 V instead of about 0.6 V. Germanium's smaller gap gives it far more free carriers, so its junction opens at a lower voltage.", href: "/amp.html" },
  why: { say: "Why do atoms have sharp levels to split in the first place, and why only two electrons to each? That is the atom's shells and the Pauli principle: one stop down.", lesson: "atoms" },
  gear: { say: "Every diode and transistor in Q Amp's pedals works because of silicon's 1.12 eV gap. The Q Germ fuzz uses germanium, whose 0.66 eV gap lets far more carriers through as it warms: turn its Warm knob and hear the bias move.", href: "/amp.html" },
  canNow: "say why a solid is a metal, an insulator or a semiconductor and work out how rare silicon's free electrons are",
  readMore: [
    { name: "OpenStax University Physics 3: band theory of solids", href: "https://openstax.org/books/university-physics-volume-3/pages/9-6-band-theory-of-solids" },
    { name: "MIT OpenCourseWare 3.091: Introduction to Solid-State Chemistry", href: "https://ocw.mit.edu/courses/3-091-introduction-to-solid-state-chemistry-fall-2018/" },
    { name: "PVEducation: intrinsic carrier concentration", href: "https://www.pveducation.org/pvcdrom/pn-junctions/intrinsic-carrier-concentration" },
    { name: "Ioffe Institute: silicon's band structure and data", href: "https://www.ioffe.ru/SVA/NSM/Semicond/Si/bandstr.html" },
  ],
};
