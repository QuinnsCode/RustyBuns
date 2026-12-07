// Why silicon? Its four bonds, the diamond lattice, electron-hole pairs, and silicon next to germanium (#7359).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "silicon",
  path: "physics",
  title: "Silicon: the crystal in every chip",
  minutes: 25,
  wonder: { figure: "silicon-lattice", say: "Turn a block of silicon in your hand: every atom holds four neighbours. Warm it, and a few bonds break into a free electron and a hole." },
  steps: [
    { say: "A silicon atom has 4 valence electrons. Each one pairs with one electron from a neighbour atom, and the pair is shared between the two. So each silicon atom makes 4 bonds to 4 neighbours, and with them it has 8 outer electrons to share, a full outer shell.",
      term: { word: "covalent bond", means: "a bond in which two atoms share a pair of electrons, one from each." } },
    { say: "The four bonds point to the corners of a tetrahedron, as far from each other as they can be: every angle between two bonds is 109.5°. Each bond is 0.235 nm long." },
    { say: "Repeat that pattern in every direction and you get the diamond cubic lattice, the same one diamond has. Its cube, the unit cell, is a = 0.543 nm on a side and holds 8 atoms.",
      term: { word: "unit cell", means: "the smallest block that, repeated in every direction, makes the whole crystal. Its side is the lattice constant a." } },
    { say: "In a perfect crystal at 0 K, every valence electron is in a bond, so none is free to move: the valence band is full. That is the bands lesson's picture, seen from the bonds." },
    { say: "Heat jiggles the lattice. Now and then the jiggle gives one bond electron the 1.12 eV it needs to break free. It is then a free electron in the conduction band, and it can move through the crystal." },
    { say: "The bond it left is one electron short. That gap has a positive charge next to it (the atom's nucleus is no longer balanced), and an electron from a neighbouring bond can hop into it. Then the gap is in the neighbour's bond. So the gap moves, and it acts like a positive particle: a hole.",
      term: { word: "hole", means: "a bond that is missing one electron. It moves when a neighbour's electron hops in, and it acts as a positive charge." } },
    { say: "So heat makes electrons and holes in pairs, one of each. Light does the same if each photon has at least 1.12 eV: that is how a solar cell and a camera sensor work. Now and then a free electron falls back into a hole, and both are gone.",
      term: { word: "electron-hole pair", means: "a free electron and the hole it left, made together when a bond breaks." } },
    { say: "Why silicon and not germanium for most parts? First, silicon's bigger gap (1.12 eV against 0.66 eV) gives far fewer pairs from heat, so a hot silicon part leaks much less current where it should block. Silicon parts are usually rated to about 150 °C, germanium ones to about 75 to 100 °C." },
    { say: "Second, heat silicon in oxygen and it grows its own skin of silicon dioxide, an excellent insulator. Chips use it to protect the surface and as the thin layer under each transistor's gate. Germanium's oxide dissolves in water, so it is no use for that. Third, silicon is cheap: sand is mostly silicon dioxide, and silicon is the second most common element in the Earth's crust." },
    { say: "So why does a germanium fuzz still sound different? Its junctions open at about 0.3 V, not about 0.6 V, so it clips sooner and with a softer knee. It leaks more, which moves the transistors' bias. And it drifts with heat: the same pedal is spitty when cold and mushy when hot. Many players like that, and the same three facts come from its smaller gap." },
  ],
  maths: [
    { say: "The bond length is a quarter of the cube's body diagonal:", formula: math(v("d"), o("="), frac(row(v("a"), sup(n(3), frac(n(1), n(2)))), n(4)), o("="), frac(row(n("0.5431"), u("nm"), o("×"), n("1.732")), n(4)), o("≈"), n("0.235"), u("nm")) },
    { say: "The angle between two bonds of a tetrahedron:", formula: math(v("θ"), o("="), sup(v("cos"), n("−1")), row(o("("), o("−"), frac(n(1), n(3)), o(")")), o("≈"), n("109.47"), u("°")) },
    { say: "Atoms in the unit cell: 8 corners shared by 8 cubes each, 6 faces shared by 2 each, and 4 atoms inside:", formula: math(n(8), o("×"), frac(n(1), n(8)), o("+"), n(6), o("×"), frac(n(1), n(2)), o("+"), n(4), o("="), n(8)) },
    { say: "The longest wavelength of light that can make an electron-hole pair in silicon:", formula: math(sub(v("λ"), u("max")), o("="), frac(row(n(1240), u("eV·nm")), row(n("1.12"), u("eV"))), o("≈"), n(1107), u("nm")) },
  ],
  worked: {
    ask: "From a = 0.5431 nm, how many silicon atoms are in one cubic centimetre, and what does a cubic centimetre weigh?",
    steps: [
      { say: "The unit cell's volume, with 1 nm = 10⁻⁷ cm:", formula: math(sup(v("a"), n(3)), o("="), sup(row(o("("), sci("5.431", -8), u("cm"), o(")")), n(3)), o("≈"), sci("1.602", -22), u("cm³")) },
      { say: "8 atoms in each cell:", formula: math(v("N"), o("="), frac(n(8), row(sci("1.602", -22), u("cm³"))), o("≈"), sci("4.99", 22), u("atoms per cm³")) },
      { say: "One mole (6.022 × 10²³ atoms) of silicon is 28.09 g, so the mass of 1 cm³ is:", formula: math(v("ρ"), o("="), frac(row(sci("4.99", 22), o("×"), n("28.09"), u("g")), sci("6.022", 23)), o("≈"), n("2.33"), u("g/cm³")) },
    ],
    answer: "About 5.0 × 10²² atoms per cm³ (the number the bands lesson uses), and 2.33 g/cm³, the density measured for real silicon. Working the density out from the lattice and getting the measured value is a check that the diamond lattice picture is right.",
  },
  problems: [
    { ask: "Germanium has the same lattice with a = 0.5658 nm. What is its bond length?", answer: "d = a√3 / 4 = 0.5658 × 1.732 / 4 ≈ 0.245 nm." },
    { ask: "How many germanium atoms are in one cubic centimetre?", answer: "a³ = (5.658 × 10⁻⁸ cm)³ ≈ 1.811 × 10⁻²² cm³. N = 8 / 1.811 × 10⁻²² ≈ 4.42 × 10²² per cm³." },
    { ask: "Can red light of 650 nm make electron-hole pairs in silicon? Can infrared of 1300 nm?", answer: "Red: E = 1240 / 650 ≈ 1.91 eV, more than 1.12 eV, so yes. Infrared at 1300 nm: E ≈ 0.95 eV, less than the gap, so no: silicon is clear to it. (Germanium, with 0.66 eV, does take it in: λ_max ≈ 1880 nm.)" },
    { ask: "A diode's leakage current grows about as n_i². Germanium's n_i is about 2.4 × 10¹³ per cm³, silicon's 1 × 10¹⁰. About how many times more does a germanium junction leak?", answer: "(2.4 × 10¹³ / 1 × 10¹⁰)² = 2400² ≈ 5.8 × 10⁶: millions of times more, as a rough guide. (Real parts differ in size and make, so this is the size of the effect, not a part's datasheet value.)" },
    { ask: "Why does each silicon atom make four bonds, not three or five?", answer: "It has four valence electrons. Each bond shares one of them with one from a neighbour, so four bonds use all four and give the atom 8 shared outer electrons, a full outer shell." },
  ],
  check: { say: "Open Q Amp and put the Q Germ fuzz on. Its two transistors are germanium. Turn the Warm knob from cold to hot while it plays: cold is spitty, room temperature is at 4, hot is mush. That change is germanium's small gap letting more and more pairs form as it warms. The silicon drive pedal has no such knob: its bigger gap keeps it much steadier as a room warms.", href: "/amp.html" },
  why: { say: "Why does it take 1.12 eV to free a bond electron, and why only now and then? That is the band gap and thermal energy: one stop down.", lesson: "bands" },
  gear: { say: "Q Germ is our germanium fuzz; every other pedal and the amp in Q Amp is silicon. Its board view shows the two germanium transistors that make it drift with the room.", href: "/amp.html" },
  canNow: "say how silicon's atoms bond and why most parts are silicon, and work out its lattice numbers",
  readMore: [
    { name: "OpenStax University Physics 3: semiconductors and doping", href: "https://openstax.org/books/university-physics-volume-3/pages/9-7-semiconductors-and-doping" },
    { name: "OpenStax Chemistry 2e: the structure of solids (unit cells)", href: "https://openstax.org/books/chemistry-2e/pages/10-6-lattice-structures-in-crystalline-solids" },
    { name: "MIT OpenCourseWare 6.012: Microelectronic Devices and Circuits", href: "https://ocw.mit.edu/courses/6-012-microelectronic-devices-and-circuits-fall-2005/" },
    { name: "Ioffe Institute: silicon's basic data", href: "https://www.ioffe.ru/SVA/NSM/Semicond/Si/basic.html" },
    { name: "Ioffe Institute: germanium's basic data", href: "https://www.ioffe.ru/SVA/NSM/Semicond/Ge/basic.html" },
  ],
};
