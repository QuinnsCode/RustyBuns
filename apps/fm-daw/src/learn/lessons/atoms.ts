// What is inside an atom? Shells, the Pauli principle and valence electrons, one stop above the electron (#7359).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "atoms",
  path: "physics",
  title: "Atoms: shells and valence electrons",
  minutes: 25,
  wonder: { figure: "atom-shells", say: "Pick an element and grow its electrons from the nucleus out, one shell at a time. The outer shell, in teal, is the one that decides how the element behaves." },
  steps: [
    { say: "An atom is a nucleus with electrons around it. The nucleus has protons (positive) and neutrons (no charge). A neutral atom has as many electrons as protons. That number is the atomic number, Z: hydrogen has 1, silicon has 14.",
      term: { word: "atomic number (Z)", means: "the number of protons in the nucleus. It tells you which element the atom is." } },
    { say: "An electron in an atom cannot have any energy it likes. It can have only some values, the energy levels. Between them there is nothing: the electron is in one level or in another.",
      term: { word: "energy level", means: "one of the energies that an electron in an atom is allowed to have." } },
    { say: "To change level, the electron must take in or give out the difference in energy all at once, often as one particle of light. A larger drop gives a photon with more energy, so its wavelength is shorter: blue light has more energy than red.", figure: "hydrogen-levels",
      term: { word: "photon", means: "one particle of light. Its energy is fixed by its wavelength: shorter wavelength, more energy." } },
    { say: "Atom energies are small, so we measure them in electronvolts. Hydrogen's electron is held with 13.6 eV: give it that much and it leaves the atom.",
      term: { word: "electronvolt (eV)", means: "the energy one electron gets when it moves through 1 volt: 1.602 × 10⁻¹⁹ joules." } },
    { say: "The levels come in groups called shells, numbered n = 1, 2, 3 from the nucleus out. Electrons in a higher shell are, on average, farther from the nucleus and held less tightly.",
      term: { word: "shell", means: "a group of levels with the same number n. Shell 1 is nearest the nucleus." } },
    { say: "Each shell has subshells, named s, p, d. A subshell has orbitals: s has 1, p has 3, d has 5. Shell n has n subshells: shell 1 has only s, shell 2 has s and p, shell 3 has s, p and d.",
      term: { word: "orbital", means: "one cloud shape that an electron can have around the nucleus. The cloud is where the electron is likely to be found, not a path." } },
    { say: "The Pauli principle: no two electrons in an atom can be in the same state. So one orbital holds at most two electrons, and those two spin in opposite ways. This is why electrons don't all fall into the lowest shell: it fills, and the next ones must go higher.",
      term: { word: "Pauli principle", means: "no two electrons in one atom can have the same state. One orbital holds at most 2 electrons, of opposite spin." } },
    { say: "So shell 1 holds 2 electrons (one s orbital × 2). Shell 2 holds 8 (one s and three p orbitals, 4 × 2). Silicon's 14 electrons go 2 in shell 1, 8 in shell 2, and 4 in shell 3: 2, 8, 4. Simplification: from potassium (Z = 19) on, the order of filling is not simply shell by shell, because 4s fills before 3d." },
    { say: "The electrons in the outer shell are the valence electrons. They are the farthest out and the least tightly held, so they are the ones that meet other atoms: they make bonds and decide how the element behaves. The inner electrons stay with the nucleus.",
      term: { word: "valence electrons", means: "the electrons in an atom's outer shell. They take part in bonds." } },
    { say: "Elements with the same number of valence electrons behave alike. Carbon (2, 4), silicon (2, 8, 4) and germanium (2, 8, 18, 4) all have 4, and all three make crystals in which each atom bonds to four others. Boron has 3, phosphorus has 5: that one-electron difference is what doping uses." },
  ],
  maths: [
    { say: "The energy of hydrogen's level n. Simplification: this exact form holds only for an atom with one electron. In other atoms the electrons screen each other and the levels move.", formula: math(sub(v("E"), v("n")), o("="), o("−"), frac(row(n("13.6"), u("eV")), sup(v("n"), n(2)))) },
    { say: "An electron that drops from level n₂ to level n₁ gives out a photon with the difference in energy:", formula: math(sub(v("E"), u("photon")), o("="), sub(v("E"), sub(v("n"), n(2))), o("−"), sub(v("E"), sub(v("n"), n(1)))) },
    { say: "The photon's wavelength λ, from Planck's constant h and the speed of light c. hc is 1240 eV·nm:", formula: math(v("λ"), o("="), frac(row(v("h"), v("c")), v("E")), o("="), frac(row(n(1240), u("eV·nm")), v("E"))) },
    { say: "Shell n has n² orbitals, and each holds 2 electrons, so the shell holds at most:", formula: math(sub(v("N"), u("max")), o("="), n(2), sup(v("n"), n(2))) },
  ],
  worked: {
    ask: "Hydrogen's electron drops from n = 3 to n = 2. What is the photon's energy and wavelength, and what colour is it?",
    steps: [
      { say: "The level energies:", formula: math(sub(v("E"), n(3)), o("="), o("−"), frac(n("13.6"), n(9)), o("="), o("−"), n("1.511"), u("eV"), o(","), sub(v("E"), n(2)), o("="), o("−"), frac(n("13.6"), n(4)), o("="), o("−"), n("3.400"), u("eV")) },
      { say: "The difference is the photon's energy:", formula: math(sub(v("E"), u("photon")), o("="), o("−"), n("1.511"), o("−"), row(o("("), o("−"), n("3.400"), o(")")), o("="), n("1.889"), u("eV")) },
      { say: "Its wavelength:", formula: math(v("λ"), o("="), frac(row(n(1240), u("eV·nm")), row(n("1.889"), u("eV"))), o("≈"), n(656), u("nm")) },
    ],
    answer: "1.89 eV and 656 nm: red light. This is the red line in hydrogen's spectrum, the colour that glowing hydrogen gas gives out.",
  },
  problems: [
    { ask: "How much energy does it take to free hydrogen's electron from level n = 2?", answer: "It must go from E₂ = −3.40 eV to 0 eV (free), so it takes 3.40 eV." },
    { ask: "An electron drops from n = 2 to n = 1 in hydrogen. Can you see the photon?", answer: "E = −3.40 − (−13.6) = 10.2 eV. λ = 1240 / 10.2 ≈ 122 nm. That is ultraviolet, shorter than the 380 nm eyes can see, so no." },
    { ask: "How many electrons can shell 3 hold, and how many does silicon put there?", answer: "2n² = 2 × 9 = 18. Silicon puts only 4 there (two in 3s, two in 3p), because it has only 14 electrons and the first two shells take 2 + 8 = 10." },
    { ask: "Phosphorus has Z = 15. Write its electrons by shell. How many valence electrons does it have?", answer: "2, 8, 5. Five valence electrons, one more than silicon." },
    { ask: "Why do carbon, silicon and germanium act alike in a crystal, though germanium has 32 electrons and carbon has 6?", answer: "Each has 4 valence electrons. The outer shell makes the bonds; the inner shells stay with the nucleus. So all three bond to four neighbours." },
  ],
  check: { say: "Open Q Amp, put the drive pedal on and open its board. Click D1 and swap the silicon diodes for LEDs. An LED gives out light when an electron drops across its junction: a red LED's photon has about 1.9 eV, and it opens at about 1.7 V, so each electron that goes through gives up about that much energy. Hear the clip move later.", href: "/amp.html" },
  why: { say: "Why does an atom have electrons at all, and why do they stay near the nucleus? The electrons have negative charge and the nucleus positive: the next lesson down says what an electron is.", lesson: "electron" },
  gear: { say: "The clipping diodes on Q Amp's drive pedal are silicon, the element with 4 valence electrons. The fuzz pedal Q Germ uses germanium, which has the same 4 in its outer shell.", href: "/amp.html" },
  canNow: "say how electrons fill an atom's shells and work out the photon of a jump in hydrogen",
  readMore: [
    { name: "OpenStax Chemistry 2e: the Bohr model", href: "https://openstax.org/books/chemistry-2e/pages/6-2-the-bohr-model" },
    { name: "OpenStax Chemistry 2e: electron configurations", href: "https://openstax.org/books/chemistry-2e/pages/6-4-electronic-structure-of-atoms-electron-configurations" },
    { name: "OpenStax University Physics 3: atomic structure", href: "https://openstax.org/books/university-physics-volume-3/pages/8-introduction" },
    { name: "MIT OpenCourseWare 3.091: Introduction to Solid-State Chemistry", href: "https://ocw.mit.edu/courses/3-091-introduction-to-solid-state-chemistry-fall-2018/" },
    { name: "NIST Atomic Spectra Database (hydrogen's lines)", href: "https://physics.nist.gov/PhysRefData/ASD/lines_form.html" },
  ],
};
