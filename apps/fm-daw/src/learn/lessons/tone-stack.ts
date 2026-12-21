// How does a tone stack shape the sound? Circuits advanced A (#7358, slice 5). One stop down is the RC filter
// (`capacitors-rc`). The stack is Q Amp's heads' own (packages/gear heads.ts, the tone board circuits/tone.tsx).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, u, up, v } from "../math.ts";

const f = (k: string) => sub(v("f"), up(k));
const X = sub(v("X"), up("C"));

export const lesson: ConceptLesson = {
  id: "tone-stack",
  path: "ee",
  title: "How does a tone stack shape the sound?",
  minutes: 30,
  wonder: { figure: "tone-bend", say: "Q Brit 3's tone stack, from 20 Hz to 20 kHz. Turn its real Bass, Mid and Treble knobs and the curve bends. Watch the dip in the middle: every knob moves it, not only Mid." },
  steps: [
    { say: "A tone control is a filter: it turns some frequencies down more than others. The simplest is one resistor and one capacitor, an RC low-pass: below its corner it passes, above it the treble falls 6 dB for each doubling of frequency.", figure: "rc-filter" },
    { say: "A capacitor's opposition to AC falls as the frequency rises. At low notes it is nearly an open circuit; at high notes it is nearly a short. That one fact is how every tone circuit picks out bass or treble.",
      term: { word: "reactance", means: "a capacitor's opposition to AC, X_C = 1/(2πfC), in ohms. It falls as the frequency rises." } },
    { say: "A one-knob tone control moves the corner. Put a pot in series with the R: turn it up and R grows, so the corner falls and the sound darkens. Q Dist's tone is fixed: R5 (10 kΩ) and C3 (10 nF), a corner near 1.6 kHz. Circuit Lab lets you swap C3, which moves the corner the same way." },
    { say: "An amp's three-knob tone stack is one passive network: a treble cap to the treble pot, and a slope resistor feeding the bass and mid caps to the bass and mid pots. It has no amplifier in it, so it can only lose level.",
      term: { word: "passive", means: "made only of resistors, capacitors and coils, with no amplifier. A passive circuit cannot give out more signal than it gets." } },
    { say: "The parts are shared. The bass and mid caps both hang off the same slope resistor, and the treble and bass paths meet at the same output. So turning one knob changes what the others do: the knobs interact. On Q Brit 3, with Mid and Treble left at 5, Bass alone moves 300 Hz from −14.5 dB (Bass 0) to −7.1 dB (Bass 10): it lifts the low mids too.",
      term: { word: "interacting controls", means: "knobs whose effects depend on each other because they share parts, so no knob owns one band alone." } },
    { say: "The usual shape is a scoop: highs and lows pass more than the mids. At 5, 5, 5, Q Brit 3's stack is about −3.3 dB at 100 Hz, −11.7 dB at its lowest point near 740 Hz, and −5.6 dB at 5 kHz.",
      term: { word: "mid scoop", means: "a dip in the middle of the response, so the mids come out quieter than the lows and highs." } },
    { say: "Even its best band is below 0 dB: at 5, 5, 5 the highest point is about −3.2 dB. That is the insertion loss, the level the stack costs just by being there. With every knob at 10 it is almost nothing (−0.04 dB); at 0, 0, 0 it is nearly silent. The amp's gain stages make it up.",
      term: { word: "insertion loss", means: "the level a circuit loses just by being put in the path, in dB." } },
    { say: "Change the parts and the scoop moves. Q Triple's stack has bigger bass and mid caps (100 nF and 47 nF instead of 22 nF), so its scoop sits lower: near 450 Hz, and at its own knobs (Bass 7, Mid 2, Treble 7) about −20 dB deep. Simplification: we drive the stack from 0 Ω; a real tube stage's few tens of kilohms change the curve a little." },
  ],
  maths: [
    { say: "An RC filter's corner:", formula: math(f("c"), o("="), frac(n(1), row(n(2), v("π"), v("R"), v("C")))) },
    { say: "A capacitor's reactance:", formula: math(X, o("="), frac(n(1), row(n(2), v("π"), v("f"), v("C")))) },
    { say: "Why the treble cap only passes highs and the mid cap passes mids: at 1 kHz, 470 pF is", formula: math(frac(n(1), row(n(2), v("π"), o("×"), n(1000), o("×"), sci("4.7", -10))), o("≈"), n(339), u("kΩ"), o(","), u("and 22 nF is"), frac(n(1), row(n(2), v("π"), o("×"), n(1000), o("×"), sci("2.2", -8))), o("≈"), n("7.23"), u("kΩ")) },
    { say: "The whole stack has no tidy formula: its gain at each frequency is found by nodal analysis (Kirchhoff's current law at every node), which is what our solver does. The level it costs, in dB:", formula: math(sub(v("G"), up("dB")), o("="), n(20), sub(up("log"), n(10)), frac(sub(v("V"), up("out")), sub(v("V"), up("in")))) },
  ],
  worked: {
    ask: "A one-knob tone for Q Dist: put a 50 kΩ linear pot in series with R5 (10 kΩ), with C3 (10 nF) to ground. This is not on our board; it is a change you could make. Where is the corner at each end of the knob?",
    steps: [
      { say: "Knob at zero, R = 10 kΩ:", formula: math(f("c"), o("="), frac(n(1), row(n(2), v("π"), o("×"), sci("1", 4), o("×"), sci("1", -8))), o("="), frac(n(1), sci("6.283", -4)), o("≈"), n(1592), u("Hz")) },
      { say: "Knob at full, R = 10 + 50 = 60 kΩ:", formula: math(f("c"), o("="), frac(n(1), row(n(2), v("π"), o("×"), sci("6", 4), o("×"), sci("1", -8))), o("="), frac(n(1), sci("3.770", -3)), o("≈"), n("265"), u("Hz")) },
      { say: "The ratio of the corners is the ratio of the resistances: 1592 / 265 ≈ 6.0, and 60 / 10 = 6." },
      { say: "Simplification: we took the source as R5 alone. With the diodes not clipping, R4 (1 kΩ) is in series too, and the 500 kΩ Level pot loads the node: 11 kΩ ∥ 500 kΩ ≈ 10.76 kΩ, so the stock corner is 1/(2π × 10 760 × 10⁻⁸) ≈ 1479 Hz. While the diodes clip they hold that node, so R5 alone drives C3, still loaded by the Level pot: 10 kΩ ∥ 500 kΩ ≈ 9.80 kΩ, and 1/(2π × 9 804 × 10⁻⁸) ≈ 1623 Hz." },
    ],
    answer: "From about 1.59 kHz (bright) to about 265 Hz (dark): six times lower, as the resistance is six times bigger. On the stock board, with the Level pot across C3, the corner is near 1.48 kHz while clean and 1.62 kHz while clipping.",
  },
  problems: [
    { ask: "Q Drive's tone is R4 (1 kΩ) and C4 (220 nF). Where is its corner?", answer: "1/(2π × 1000 × 220 × 10⁻⁹) = 1/(1.382 × 10⁻³) ≈ 723 Hz." },
    { ask: "In Circuit Lab, Q Dist's C3 can be swapped up to 4.7 times its value: 47 nF. Where does R5's corner go?", answer: "1/(2π × 10 000 × 47 × 10⁻⁹) = 1/(2.953 × 10⁻³) ≈ 339 Hz." },
    { ask: "What is the 470 pF treble cap's reactance at 100 Hz and at 10 kHz?", answer: "1/(2π × 100 × 4.7 × 10⁻¹⁰) ≈ 3.39 MΩ, and 1/(2π × 10 000 × 4.7 × 10⁻¹⁰) ≈ 33.9 kΩ: a hundred times the frequency, a hundredth the reactance." },
    { ask: "At 5, 5, 5, Q Brit 3's stack is −3.3 dB at 100 Hz and −10.9 dB at 1 kHz. How much louder are the lows than the mids, in dB and as a voltage ratio?", answer: "−3.3 − (−10.9) = 7.6 dB, a ratio of 10^(7.6/20) ≈ 2.40." },
    { ask: "Why can't a passive tone stack boost the mids above what went in?", answer: "It has no amplifier: resistors and capacitors only lose energy or store it for a moment, so no band can come out bigger than it went in. \"Boost\" on a passive stack means \"cut the others less\"." },
  ],
  check: { say: "Open Q Amp with Q Brit 3 and set one screen to Spectrum. Play the riff with Mid at 0, then at 10: the bars in the middle, a few hundred hertz to a couple of kilohertz, come up. Now leave Mid alone and turn Bass from 0 to 10: the low mids move too. The knobs interact.", href: "/amp.html",
    then: { say: "Then see the whole curve: the Analyse button on Q Amp's amp tile plots the head's tone stack at its Bass, Mid and Treble, 20 Hz to 20 kHz. Pick Q Brit 3 and set 5, 5, 5: the quietest point sits near 740 Hz. Turn any of the three knobs with the panel open and the curve is drawn again.", href: "/amp.html?analyse=amp" } },
  why: { say: "Why does a capacitor pass treble and block bass at all, and where does an RC filter's corner come from? That is the capacitor and the RC filter, one stop down.", lesson: "capacitors-rc" },
  gear: { say: "All four of Q Amp's heads have this three-knob stack (the tone board); Q Brit 3 puts it last, after its three tubes. Q Dist and Q Drive end on one-pole RC tones: 10 kΩ with 10 nF, and 1 kΩ with 220 nF.", href: "/amp.html" },
  canNow: "find a one-knob tone's corner at each end, say why a tone stack's knobs interact, and read its scoop and insertion loss",
  readMore: [
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics (filters and frequency response)", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits, Vol. II: Filters", href: "https://www.allaboutcircuits.com/textbook/alternating-current/chpt-8/what-is-a-filter/" },
    { name: "OpenStax University Physics 2: AC sources and reactance", href: "https://openstax.org/books/university-physics-volume-2/pages/15-2-simple-ac-circuits" },
  ],
};
