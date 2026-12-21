// What does an op-amp do? Circuits advanced A (#7358, slice 5). One stop down is the transistor (`bjt`): what an
// op-amp is made of. The worked example is Q Dist's own gain stage (circuits/q-dist.tsx).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, u, up, v } from "../math.ts";

const V = (k: string) => sub(v("V"), up(k));
const R = (k: string) => sub(v("R"), up(k));

export const lesson: ConceptLesson = {
  id: "op-amp",
  path: "ee",
  title: "What does an op-amp do?",
  minutes: 30,
  wonder: { figure: "opamp-seesaw", say: "Two inputs on a seesaw, and a lever 200 000 times as long. The feedback resistors hold the − input level with the +, and the output swings as far as it must to keep them there. Change the two resistors and the wave grows, until it hits the rails." },
  steps: [
    { say: "An op-amp is a triangle with two inputs and one output. It amplifies the difference between its two inputs: the + input (non-inverting) and the − input (inverting).",
      term: { word: "differential amplifier", means: "an amplifier whose output follows the difference between two inputs, V₊ − V₋, not either one alone. An op-amp (operational amplifier) is one." } },
    { say: "On its own its gain is huge: about 100 000 (10⁵) for slow changes. Q Amp's solver gives its op-amp 2 × 10⁵. One millivolt between the inputs would ask for 200 V.",
      term: { word: "open-loop gain", means: "the op-amp's gain with nothing connected round it, A. For a TL071 it is about 2 × 10⁵ at low frequencies; above about 15 Hz it falls in proportion to frequency (see the gain-bandwidth product below)." } },
    { say: "No output can go past its supply. On 9 V the output can only swing between about 0 V and 9 V, and a TL071 stops about 1.5 V short of each end. So with nothing round it, an op-amp just slams into one end or the other.",
      term: { word: "rail", means: "a supply line: 9 V and 0 V in a pedal. The output cannot go past a rail; a wave that tries is flattened there." } },
    { say: "Negative feedback tames it. A resistor Rf feeds the output back to the − input, and a resistor Rg goes from the − input to the reference (the steady voltage the signal swings around, the pedal's signal ground; the last step says where it comes from). If the output rises too far, the − input rises with it, the difference shrinks, and the output is pulled back. It settles where the difference is just big enough.",
      term: { word: "negative feedback", means: "part of the output, fed back so it works against the input. It trades the huge open-loop gain for a small gain set by two resistors." } },
    { say: "Two rules then give almost every answer. Rule 1: no current flows into either input. Rule 2: with negative feedback, the output moves until the two inputs are at the same voltage." },
    { say: "Both rules are ideal, and nearly true. A TL071's inputs take picoamps (millionths of a millionth of an ampere). The inputs end up Vout/A apart, because the output needs that much difference to hold itself: 2 V / 200 000 = 10 µV for a slow wave. At 1 kHz A has fallen to about 3000 (see the gain-bandwidth step), so it is about 0.7 mV. Both are tiny next to the signal. Simplification: we use the ideal rules from here on." },
    { say: "Non-inverting stage: the signal goes into the + input. By rule 2 the − input must follow it. The − input sits on a divider of Rf and Rg across the output, so the output must be (Rf + Rg)/Rg times the input: a gain of 1 + Rf/Rg, the right way up." },
    { say: "Inverting stage: the + input goes to the reference, and the signal goes in through Rin to the − input. By rule 2 the − input is held at the reference too, though nothing connects it there.",
      term: { word: "virtual ground", means: "a node held at the reference (signal ground) by the feedback, not by a wire. The inverting stage's − input is one." } },
    { say: "The current Vin/Rin into the − input cannot go into the op-amp (rule 1), so all of it goes on through Rf. The output must sit −Vin·Rf/Rin to pull it: a gain of −Rf/Rin. The minus sign means the wave comes out upside down." },
    { say: "Gain costs bandwidth. The open-loop gain falls with frequency, so the gain times the bandwidth stays about the same: the gain-bandwidth product. A 3 MHz op-amp at a gain of 100 holds that gain up to about 30 kHz.",
      term: { word: "gain-bandwidth product", means: "the closed-loop gain times the frequency where it has fallen 3 dB. For a TL071 (and Q Amp's solver) it is 3 MHz." } },
    { say: "A pedal has one 9 V supply, with no negative side. A guitar wave swings both ways, so the op-amp's inputs and output sit half way up: on a reference of 4.5 V, made by two equal resistors. The wave swings around it, up toward 9 V and down toward 0 V. Without it, the bottom half of every wave would be cut off at 0 V.",
      term: { word: "VREF (the half-supply reference)", means: "half the supply, made by a divider and held steady by a capacitor. It is the signal's ground in a single-supply pedal." } },
    { say: "More supply gives more room. A charge pump chip, such as the ICL7660, can double the 9 V to about 18 V, or make −9 V beside it. The same stage with a gain of 10 then swings about 16 V peak to peak before it flattens, not about 7 V. Turn the input up and watch the 9 V wave flatten first.", figure: "headroom",
      term: { word: "charge pump", means: "a chip that moves charge between capacitors to double a supply or turn it negative. It has some resistance, so its output falls a little as you draw more current." } },
  ],
  maths: [
    { say: "The op-amp itself: the output is the open-loop gain times the difference.", formula: math(V("out"), o("="), v("A"), row(o("("), V("+"), o("−"), V("−"), o(")"))) },
    { say: "Non-inverting, with β the share of the output fed back. Put V₋ = βV_out in and solve for the gain. When Aβ is much more than 1, it is 1/β:", formula: math(frac(V("out"), V("in")), o("="), frac(v("A"), row(n(1), o("+"), v("A"), v("β"))), o("≈"), frac(n(1), v("β")), o("="), n(1), o("+"), frac(R("f"), R("g")), u(", where β = Rg / (Rf + Rg)")) },
    { say: "Inverting: the − input is at 0 V, so the current Vin/Rin all goes through Rf:", formula: math(frac(V("in"), R("in")), o("="), o("−"), frac(V("out"), R("f")), o("⇒"), frac(V("out"), V("in")), o("="), o("−"), frac(R("f"), R("in"))) },
    { say: "Bandwidth from the gain-bandwidth product:", formula: math(sub(v("f"), up("−3 dB")), o("≈"), frac(up("GBW"), v("G"))) },
    { say: "The reference from two equal resistors:", formula: math(V("REF"), o("="), v("V"), frac(sub(v("R"), n(2)), row(sub(v("R"), n(1)), o("+"), sub(v("R"), n(2)))), o("="), frac(v("V"), n(2))) },
  ],
  worked: {
    ask: "Q Dist's gain stage: Rg is R2 (1 kΩ), Rf is R3 (10 kΩ) plus 89 kΩ of its 200 kΩ Drive pot: 99 kΩ. What is its gain, ideal and with A = 2 × 10⁵? A 20 mV peak goes in: what comes out, how far apart are the inputs, and how far up does the gain hold?",
    steps: [
      { say: "The ideal gain:", formula: math(v("G"), o("="), n(1), o("+"), frac(row(n(99), u("kΩ")), row(n(1), u("kΩ"))), o("="), n(100)) },
      { say: "The share fed back, and the loop gain Aβ:", formula: math(v("β"), o("="), frac(n(1), row(n(1), o("+"), n(99))), o("="), n("0.01"), o(","), v("A"), v("β"), o("="), sci("2", 5), o("×"), n("0.01"), o("="), n(2000)) },
      { say: "The real gain:", formula: math(v("G"), o("="), frac(sci("2", 5), row(n(1), o("+"), n(2000))), o("="), frac(n(200000), n(2001)), o("≈"), n("99.95")) },
      { say: "The output: 100 × 20 mV = 2.00 V peak. That fits inside the rails. For a slow wave the inputs are apart by", formula: math(frac(row(n("2.00"), u("V")), sci("2", 5)), o("="), sci("1", -5), u("V"), o("="), n(10), u("µV")) },
      { say: "At 1 kHz the open-loop gain has fallen to 3 MHz / 1 kHz = 3000, so the inputs are 2.00 V / 3000 ≈ 0.67 mV apart. The gain hardly moves: A is now a quarter turn out of step: its output peaks a quarter of a cycle (90°) after the difference that drives it, so Aβ adds to the 1 at right angles, like the two sides of a right triangle, and |1 + Aβ| = √(1 + 30²) ≈ 30.02, and 3000 / 30.02 ≈ 99.94." },
      { say: "The bandwidth:", formula: math(frac(row(n(3), u("MHz")), n(100)), o("="), n(30), u("kHz")) },
    ],
    answer: "An ideal gain of 100, a real one of 99.95 (99.94 at 1 kHz): the ideal rule is very good. 20 mV in gives 2.00 V out, the inputs sit 10 µV apart for a slow wave and 0.67 mV apart at 1 kHz, and the gain holds to about 30 kHz, above what we hear. With Drive all the way up, Rf = 210 kΩ: the gain is 211 and the bandwidth 3 MHz / 211 ≈ 14.2 kHz.",
  },
  problems: [
    { ask: "A non-inverting stage has Rf = 47 kΩ and Rg = 4.7 kΩ. What is its gain, as a ratio and in dB?", answer: "1 + 47/4.7 = 1 + 10 = 11, and 20 log₁₀ 11 ≈ 20.8 dB." },
    { ask: "An inverting stage has Rin = 10 kΩ and Rf = 100 kΩ. A 0.1 V peak goes in. What comes out, and what current flows in Rin?", answer: "The gain is −100 kΩ / 10 kΩ = −10, so 1 V peak, upside down. The current is 0.1 V / 10 kΩ = 10 µA, and all of it goes on through Rf." },
    { ask: "Q Drive's feedback is R3 (51 kΩ) plus its 500 kΩ Drive pot, over R2 (4.7 kΩ). What is its highest gain, and how far up does it hold on a 3 MHz op-amp?", answer: "Rf = 51 + 500 = 551 kΩ, so 1 + 551/4.7 = 1 + 117.2 = 118.2. The bandwidth is 3 MHz / 118.2 ≈ 25.4 kHz." },
    { ask: "An op-amp with A = 2 × 10⁵ puts out a slow 3 V with feedback. How far apart are its inputs? And at 3 kHz, on a 3 MHz part?", answer: "3 V / (2 × 10⁵) = 1.5 × 10⁻⁵ V = 15 µV. At 3 kHz, A ≈ 3 MHz / 3 kHz = 1000, so 3 V / 1000 = 3 mV. Rule 2 says zero; both are close next to a 3 V output." },
    { ask: "Our pedal boxes make VREF from two 10 kΩ resistors across the supply. The 1N5817 in series with the supply drops about 0.22 V first. What is VREF, and why not bias the op-amp at 0 V?", answer: "(9 − 0.22) / 2 = 8.78 / 2 = 4.39 V. At 0 V the output could not go any lower, so the bottom half of every wave would be flattened: the stage needs room both ways." },
  ],
  check: { say: "Open Circuit Lab and pick Q Dist. Click the trace into U1's + pin, then the trace from U1's output, and Play each time: read the swing under the scope. Turn Drive from 0 toward 10: the output swing grows by about 1 + Rf/1 kΩ, then stops growing when it reaches the rails.", href: "/builder.html" },
  why: { say: "What is inside the triangle that can amplify 200 000 times? Transistors: a pair at the inputs that compares them, and more stages after it. How one transistor amplifies is one stop down.", lesson: "bjt" },
  gear: { say: "Q Dist, Q Drive and Q Fuzz are each one TL071 wired non-inverting on a 4.5 V reference; their Drive pot is part of Rf. Q Phase and Q Vibe use TL074s (four op-amps a chip) as buffers and all-pass stages.", href: "/builder.html" },
  canNow: "find an op-amp stage's gain from its two resistors, say why its two inputs end up equal, and say why a 9 V pedal needs a 4.5 V reference",
  readMore: [
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics (operational amplifiers)", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits, Vol. III: Operational amplifiers", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-8/introduction-operational-amplifiers/" },
    { name: "Texas Instruments: Op Amps for Everyone (free book)", href: "https://web.mit.edu/6.101/www/reference/op_amps_everyone.pdf" },
  ],
};
