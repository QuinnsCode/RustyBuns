// Why do pedals have buffers, and how does gain add up? Circuits advanced A (#7358, slice 5). One stop down is the
// op-amp: a buffer is one with all of its output fed back. The pickup is the circuit-basics lessons' 7 kΩ, plus its coil.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, u, up, v } from "../math.ts";

const R = (k: string) => sub(v("R"), up(k));
const V = (k: string) => sub(v("V"), up(k));
const log = (x: ReturnType<typeof v>) => row(n(20), sub(up("log"), n(10)), x);

export const lesson: ConceptLesson = {
  id: "buffers-gain",
  path: "ee",
  title: "Why do pedals have buffers, and how does gain add up?",
  minutes: 30,
  wonder: { figure: "buffer-load", say: "A pickup is a weak source. Hang a heavy load and a long cable on it and the wave sags and goes dull. Put a buffer between them and the wave stands back up." },
  steps: [
    { say: "A pickup makes a small voltage, tens to hundreds of millivolts, from behind a large impedance: its coil's 7 kΩ of wire and its inductance. Whatever it drives takes current through that impedance, and the voltage sags.",
      term: { word: "output impedance", means: "the impedance a source has inside it, in series with its voltage. The more it has, the more its voltage sags when it must drive a current." } },
    { say: "What it drives is the next input: a pedal, an amp. Its input impedance and the pickup's output impedance make a voltage divider. A 1 MΩ input takes almost all of the voltage; a 10 kΩ one takes much less.",
      term: { word: "input impedance", means: "the impedance an input shows to whatever drives it. High is gentle on the source; low is a heavy load." } },
    { say: "A buffer is an op-amp with its output wired straight to its − input: Rf = 0, so the gain is 1 + 0 = 1. It copies its input voltage. Its input takes almost no current, and with all that feedback its own output impedance is well under 1 Ω. It isolates the weak source from the load.",
      term: { word: "voltage follower (buffer)", means: "a gain-of-1 stage with a high input impedance and a low output impedance. Its output follows its input." } },
    { say: "Cable has capacitance between its core and its screen, about 100 pF a metre for a guitar cable. A source impedance into a capacitance is an RC low-pass filter: treble goes first. The more cable, the lower the corner.", figure: "rc-filter" },
    { say: "A pickup is not only a resistance: its coil (about 2.5 H in a typical single-coil) with the cable's capacitance makes a resonance, a bright peak just before the treble falls away. More cable moves that peak down, and the guitar sounds darker.",
      term: { word: "resonance", means: "the frequency where an inductance and a capacitance trade energy back and forth most easily: f₀ = 1/(2π√(LC)). Here it is the pickup's bright peak." } },
    { say: "With a buffer in the first pedal, the pickup drives only its short cable and the buffer's 1 MΩ. The buffer's low output impedance drives the rest. Its RC corner with even 10 m of cable is above 1 MHz." },
    { say: "Gain is the output over the input. In decibels it is 20 log₁₀ of that voltage ratio (the decibels lesson says why 20). A gain of 10 is 20 dB; 100 is 40 dB; 1 is 0 dB." },
    { say: "Stages in a row multiply their gains, and so they add their decibels. That is why sound people think in dB: ×10 then ×5 is ×50, and 20 dB + 14 dB = 34 dB." },
    { say: "Headroom is how much bigger the wave can get before something clips. On 9 V a TL071's output can swing about ±3 V around the 4.5 V reference. A 0.1 V peak at a gain of 10 is 1 V: there is room. At a gain of 100 it asks for 10 V, and it clips.",
      term: { word: "headroom", means: "the room between the biggest wave you have and the biggest a stage can pass, often given in dB." } },
  ],
  maths: [
    { say: "The divider of the source and the load (at low notes, where the cable does nothing):", formula: math(frac(V("L"), V("s")), o("="), frac(R("L"), row(R("s"), o("+"), R("L")))) },
    { say: "A resistive source and a cable: the low-pass corner. The capacitor sees both resistances in parallel:", formula: math(sub(v("f"), up("c")), o("="), frac(n(1), row(n(2), v("π"), row(o("("), R("s"), o("∥"), R("L"), o(")")), v("C")))) },
    { say: "The pickup's coil and the cable: the resonance.", formula: math(sub(v("f"), n(0)), o("="), frac(n(1), row(n(2), v("π"), row(o("√"), o("("), v("L"), v("C"), o(")"))))) },
    { say: "Gain in decibels, and stages in a row:", formula: math(sub(v("G"), up("dB")), o("="), log(row(o("("), frac(V("out"), V("in")), o(")"))), o(","), v("G"), o("="), sub(v("G"), n(1)), sub(v("G"), n(2)), o("⇒"), sub(v("G"), up("dB")), o("="), sub(v("G"), up("1,dB")), o("+"), sub(v("G"), up("2,dB"))) },
  ],
  worked: {
    ask: "A pickup (7 kΩ, 2.5 H) has 3 m of cable to the first pedal and 6 m more after it, into a 10 kΩ input. With no buffer, it drives 9 m (900 pF) and 10 kΩ. With a buffer in the first pedal (1 MΩ in, 100 Ω out), it drives 3 m (300 pF) and 1 MΩ, and the buffer drives 6 m (600 pF) and 10 kΩ. Find the level and the treble each way.",
    steps: [
      { say: "The guitar's own volume and tone pots (250 kΩ each, typical) sit across the pickup too: 125 kΩ together, in parallel with whatever it drives. No buffer, the load is 10 kΩ ∥ 125 kΩ = 9.26 kΩ, and the level:", formula: math(frac(n("9.26"), row(n(7), o("+"), n("9.26"))), o("="), n("0.5695"), o(","), n(20), sub(up("log"), n(10)), n("0.5695"), o("="), o("−"), n("4.89"), u("dB")) },
      { say: "No buffer, the pickup's resonance with 900 pF:", formula: math(sub(v("f"), n(0)), o("="), frac(n(1), row(n(2), v("π"), o("√"), o("("), n("2.5"), o("×"), sci("9", -10), o(")"))), o("="), frac(n(1), row(n(2), v("π"), o("×"), sci("4.743", -5))), o("≈"), n(3355), u("Hz")) },
      { say: "Buffer, the pickup into 1 MΩ ∥ 125 kΩ = 111.1 kΩ: 111.1/118.1 = 0.9407, which is −0.53 dB (that part is the guitar's own pots, there either way). Its resonance with 300 pF:", formula: math(sub(v("f"), n(0)), o("="), frac(n(1), row(n(2), v("π"), o("√"), o("("), n("2.5"), o("×"), sci("3", -10), o(")"))), o("="), frac(n(1), row(n(2), v("π"), o("×"), sci("2.739", -5))), o("≈"), n(5811), u("Hz")) },
      { say: "Buffer, its 100 Ω into 10 kΩ: 10 000/10 100 = 0.990, which is −0.086 dB. Its corner with 600 pF, where 100 Ω ∥ 10 kΩ = 99.0 Ω:", formula: math(sub(v("f"), up("c")), o("="), frac(n(1), row(n(2), v("π"), o("×"), n("99.0"), o("×"), sci("6", -10))), o("≈"), n("2.68"), u("MHz")) },
      { say: "With the buffer the losses add in dB: −0.53 + (−0.086) ≈ −0.62 dB." },
    ],
    answer: "No buffer: the level drops 4.9 dB and the pickup's resonance falls to about 3.36 kHz. With the buffer: the level drops 0.62 dB (0.53 dB of it the guitar's own pots), the resonance stays at 5.81 kHz, and the second cable's corner is at 2.68 MHz, far above hearing. Simplification: the pots and the load damp the resonance, so the bright peak you hear is a few dB high and sits a little below f₀.",
  },
  problems: [
    { ask: "A ×10 stage drives a ×5 stage. What is the total gain, as a ratio and in dB? Do the dB add up?", answer: "10 × 5 = 50. 20 log₁₀ 10 = 20 dB and 20 log₁₀ 5 ≈ 13.98 dB; 20 + 13.98 = 33.98 dB, and 20 log₁₀ 50 ≈ 33.98 dB. They do." },
    { ask: "A +20 dB stage is followed by a Level pot set to −6 dB. What is the total, in dB and as a ratio?", answer: "20 − 6 = 14 dB, which is 10^(14/20) ≈ 5.01: about ×5." },
    { ask: "A 0.1 V peak goes into Q Dist at Drive 0 (a gain of 1 + 10 kΩ/1 kΩ = 11). Does it fit in ±3 V of headroom, and by how many dB?", answer: "0.1 × 11 = 1.1 V, which fits. The room left is 20 log₁₀ (3 / 1.1) = 20 log₁₀ 2.727 ≈ 8.7 dB." },
    { ask: "With no buffer anywhere, the pickup drives 23 m of cable (2.3 nF). Where is its peak now?", answer: "f₀ = 1/(2π√(2.5 × 2.3 × 10⁻⁹)) = 1/(2π × 7.583 × 10⁻⁵) ≈ 2099 Hz: about 2.1 kHz, well down into the guitar's own range." },
    { ask: "Why is a follower's gain exactly 1? Use rule 2.", answer: "Its output is wired to its − input. Rule 2 makes the − input equal the + input, so the output equals the input. With the non-inverting formula, Rf = 0 gives 1 + 0/Rg = 1." },
  ],
  check: { say: "Open Q Builder and pick Q Dist with Drive at 0. Put the scope on the IN trace and Play, then on U1's output and Play: the swing grows by about 11 (1 + 10 kΩ/1 kΩ), about 20.8 dB. Turn Drive up and the gain grows until the swing stops at the rails: there is no headroom left.", href: "/builder.html" },
  why: { say: "Why does a follower copy its input so well, and why is its output so strong? Because it is an op-amp with all of its output fed back: one stop down.", lesson: "op-amp" },
  gear: { say: "Every op-amp pedal on Q Amp's floor has a high input impedance: Q Dist's input is its op-amp's + pin with R1, 1 MΩ, to the reference, and Q Drive's R1 is 510 kΩ. Our pedal boards switch true bypass (a 3PDT footswitch), so when every pedal is off the pickup drives all the cable.", href: "/amp.html" },
  canNow: "say why a buffer keeps the treble on a long cable, find the level a source keeps into a load, and add the gains of stages in a row in dB",
  readMore: [
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics (dependent sources and amplifiers)", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits, Vol. III: Voltage followers", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-8/single-ended-feedback/" },
    { name: "OpenStax University Physics 2: RLC series circuits and resonance", href: "https://openstax.org/books/university-physics-volume-2/pages/15-4-rlc-series-circuits-with-ac" },
  ],
};
