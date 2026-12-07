// What is an electron? The bottom of the How it works line (#7381): every lesson above it ends up here.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "electron",
  path: "physics",
  title: "What is an electron?",
  minutes: 20,
  wonder: { figure: "electron-zoom", say: "Go from a pedal down to its electrons: from 10 cm to a tenth of a nanometre, a billion times smaller." },
  steps: [
    { say: "Zoom far enough into any part of a pedal and you find atoms. Each atom has a small, heavy nucleus at its centre, and electrons around it. The electron is the part that moves when a circuit works.",
      term: { word: "electron", means: "a very small particle with a negative charge. Every atom has electrons around its nucleus." } },
    { say: "Every electron has the same charge: −1.602 × 10⁻¹⁹ coulombs. A proton in the nucleus has a charge of the same size, but positive. So an atom with as many electrons as protons has no net charge.",
      term: { word: "charge", means: "a property of a particle that makes it push or pull on other charges. Like charges push apart, opposite charges pull together. We measure it in coulombs (C)." } },
    { say: "An electron's mass is 9.109 × 10⁻³¹ kg. That is about 1/1836 of a proton's mass, so almost all of an atom's mass is in its nucleus." },
    { say: "An electron is not a small ball that goes around the nucleus on a path, like a planet. Quantum physics tells us only where the electron is likely to be found. The picture of that is a cloud: dense where the electron is often found, thin where it is seldom found.",
      term: { word: "electron cloud", means: "a map of where an electron is likely to be found around a nucleus. It is not a path." } },
    { say: "In a metal such as copper, each atom lets one of its outer electrons go. These free electrons move through the whole metal. That is why a copper wire conducts.",
      term: { word: "free electron", means: "an electron that no one atom holds, so it can move through the metal." } },
    { say: "When a voltage pushes the free electrons along a wire, charge flows past each point of it. The charge that flows past a point in one second is the current.", figure: "wire-drift",
      term: { word: "current", means: "the rate of flow of charge, measured in amperes (A). 1 A is 1 coulomb each second." } },
    { say: "The electrons themselves move slowly. Each one moves at random at a high speed (about 10⁶ m/s), but its net movement along the wire is much less than a millimetre each second. The push is different: it goes along the wire at a large part of the speed of light, so the electrons in the whole wire start to move at almost the same time. That is why the amp plays the note at once.",
      term: { word: "drift", means: "the slow net movement of the electrons along a wire, on top of their fast random movement." } },
    { say: "Electrons have a negative charge, so in a circuit they move from the − end of the battery to the + end. People chose the direction of current before anyone knew about electrons: the direction a positive charge would move. So the current arrow on a schematic points opposite to the electron flow.", figure: "wire-drift",
      term: { word: "conventional current", means: "the direction a positive charge would move: from + to −, through the circuit outside the battery. Schematics use it." } },
  ],
  maths: [
    { say: "Current is the charge Q that flows past a point, divided by the time t it takes.", formula: math(v("I"), o("="), frac(v("Q"), v("t"))) },
    { say: "The size of one electron's charge is called e. An electron's charge is −e.", formula: math(v("e"), o("="), sci("1.602", -19), u("C")) },
    { say: "So one ampere is this many electrons each second:", formula: math(v("N"), o("="), frac(row(n(1), u("C/s")), row(sci("1.602", -19), u("C"))), o("≈"), sci("6.24", 18), u("electrons each second")) },
    { say: "The drift speed v: the current I, divided by the number of free electrons in each cubic metre n, the wire's cross-section area A and the size of one electron's charge q (that is e).", formula: math(v("v"), o("="), frac(v("I"), row(v("n"), v("A"), v("q")))) },
  ],
  worked: {
    ask: "A pedal's circuit takes 5 mA through a copper wire 0.5 mm across. How fast do the electrons drift?",
    steps: [
      { say: "Copper has about one free electron for each atom, so:", formula: math(v("n"), o("≈"), sci("8.5", 28), u("per m³")) },
      { say: "The wire's radius is 0.25 mm, so its area is:", formula: math(v("A"), o("="), v("π"), sup(v("r"), n(2)), o("="), v("π"), o("×"), sup(row(o("("), sci("0.25", -3), u("m"), o(")")), n(2)), o("≈"), sci("1.96", -7), u("m²")) },
      { say: "Put the numbers in:", formula: math(v("v"), o("="), frac(sci("5", -3), row(sci("8.5", 28), o("×"), sci("1.96", -7), o("×"), sci("1.602", -19)))) },
      { say: "The bottom comes to about 2.67 × 10³, so:", formula: math(v("v"), o("≈"), sci("1.9", -6), u("m/s")) },
    ],
    answer: "About 1.9 micrometres each second, far below a millimetre per second. To drift 1 m along the wire, an electron takes about 6 days. The note still comes out of the amp at once, because the push goes along the wire at a large part of the speed of light.",
  },
  problems: [
    { ask: "A charge of 0.3 C flows past a point in 1 minute. What is the current?", answer: "I = Q / t = 0.3 C / 60 s = 0.005 A, which is 5 mA." },
    { ask: "How many electrons pass a point each second when the current is 5 mA?", answer: "N = I / e = 5 × 10⁻³ / 1.602 × 10⁻¹⁹ ≈ 3.1 × 10¹⁶ electrons each second." },
    { ask: "The same 5 mA goes through a copper wire half as wide (0.25 mm across). What is the drift speed now?", answer: "The area is πr², so half the width gives a quarter of the area. The drift speed is 4 times larger: about 7.5 × 10⁻⁶ m/s." },
    { ask: "On a schematic, the current arrow in a wire points to the right. Which way do the electrons move?", answer: "To the left. Electrons have a negative charge, so they move opposite to the conventional current." },
  ],
  check: { say: "Open Q Builder and put the probe on the pedal's output while the riff plays. The swing you see is the push that moves that net's electrons back and forth. Each one moves a very small distance, but the wave gets to the amp at once.", href: "/builder.html" },
  why: { say: "Why does an electron have this charge and this mass? As far as every test shows, nothing is inside it: physics treats the electron as a fundamental particle, not made of smaller parts. Its charge and mass are measured, not explained by something below. This is the bottom of the line.", lesson: null },
  gear: { say: "The drive pedal on Q Amp's floor: every sound that goes through it is electrons pushed back and forth in its copper and its parts.", href: "/amp.html" },
  canNow: "say what an electron is, and work out a current and a drift speed",
  readMore: [
    { name: "OpenStax University Physics 2: Electrical current", href: "https://openstax.org/books/university-physics-volume-2/pages/9-1-electrical-current" },
    { name: "OpenStax University Physics 2: Conduction in metals (drift speed)", href: "https://openstax.org/books/university-physics-volume-2/pages/9-2-model-of-conduction-in-metals" },
    { name: "MIT OpenCourseWare 8.02: Electricity and Magnetism", href: "https://ocw.mit.edu/courses/8-02-physics-ii-electricity-and-magnetism-spring-2007/" },
    { name: "CERN: the Standard Model (why the electron is fundamental)", href: "https://home.cern/science/physics/standard-model" },
    { name: "NIST: the measured charge and mass of the electron", href: "https://physics.nist.gov/cuu/Constants/" },
  ],
};
