// Why does the order of pedals matter? Circuits advanced A (#7358, slice 5). One stop down is clipping: the one block
// that is not linear, which is why order matters. The supply sums are worked from our pedal box (circuits/q-box.tsx)
// in pedal-maths.ts (`pedalDraw`).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, u, up, v } from "../math.ts";

const I = (k: string) => sub(v("I"), up(k));

export const lesson: ConceptLesson = {
  id: "pedal-floor",
  path: "ee",
  title: "Why does the order of pedals matter?",
  minutes: 30,
  wonder: { figure: "pedal-flow", say: "Q Dist, one of the pedals on Q Amp's floor, as the blocks the signal meets: input, gain, clip, tone, level. Follow the glowing line and watch the wave change after each block." },
  steps: [
    { say: "Every pedal is a few blocks in a row. Q Dist is five: its input (the op-amp's + pin, with 1 MΩ to the reference), its gain (×11 to ×211), its clip (two diodes), its tone (10 kΩ and 10 nF) and its level (a 500 kΩ pot). A board of pedals is just more blocks in a longer row." },
    { say: "Gain, filters and level controls are linear: double what goes in and what comes out doubles, and no new frequencies appear. Linear blocks can swap places and give the same result, as long as they do not load each other (each one drives the next from a low output impedance into a high input impedance, as the buffers lesson showed): ×10 then a filter is the same as the filter then ×10.",
      term: { word: "linear", means: "a block whose output is in proportion to its input, so it adds no new frequencies. Two linear blocks give the same result in either order." } },
    { say: "Clipping is not linear. What it does depends on how big the wave is when it gets there. So the blocks before a clipper decide what it clips, and the blocks after it shape what it made. That is why order matters." },
    { say: "A boost before a drive pushes the drive harder: more clipping. The same boost after the drive just makes the clipped sound louder." },
    { say: "A filter before a drive changes which notes get clipped; after it, it shapes the harmonics the drive made. A wah into a fuzz sweeps the fuzz's input; a fuzz into a wah sweeps a filter over the fuzz's buzz." },
    { say: "Some pedals want to see the pickup itself. A transistor fuzz with a low input impedance is voiced for the pickup's own impedance driving it. Put a buffer in front and it is fed from 100 Ω instead: it often sounds thinner and harsher. So such a fuzz usually goes first." },
    { say: "True bypass: with the pedal off, its footswitch (a 3PDT: three poles, double throw, so one press flips three separate switches at once, here the input, the output and the LED) wires the input jack straight to the output jack, so the pedal's circuit is out of the path. But then nothing buffers the pickup: with every pedal off it drives all the cable on the floor.",
      term: { word: "true bypass", means: "a footswitch that, when the pedal is off, joins the input jack to the output jack with a wire, leaving the circuit out." } },
    { say: "Buffered bypass: with the pedal off the signal still goes through a buffer. The pickup then drives only the cable to that pedal; the buffer drives the rest. One good buffer near the start of a long board keeps the treble.",
      term: { word: "buffered bypass", means: "a pedal whose signal passes through a buffer (gain 1, high input impedance, low output impedance) even when it is off." } },
    { say: "Every pedal draws current from the 9 V supply. Add the milliamperes of every pedal, and pick a supply rated well above the sum: its current budget. Simplification: we use the op-amp's typical current; a real one varies from chip to chip.",
      term: { word: "current budget", means: "the sum of the currents every pedal draws, against what the supply can give." } },
  ],
  maths: [
    { say: "Linear blocks that do not load each other commute: a gain and a filter H(f), either order:", formula: math(v("G"), o("·"), v("H"), row(o("("), v("f"), o(")")), v("x"), o("="), v("H"), row(o("("), v("f"), o(")")), o("·"), v("G"), v("x")) },
    { say: "A clipper c does not: boost first or boost after give different results.", formula: math(v("c"), row(o("("), v("G"), v("x"), o(")")), o("≠"), v("G"), o("·"), v("c"), row(o("("), v("x"), o(")"))) },
    { say: "One of our pedals: the op-amp, the LED through its resistor, and the reference divider, all from what is left after the reverse-polarity diode:", formula: math(I("pedal"), o("="), I("op-amp"), o("+"), frac(row(sub(v("V"), up("rail")), o("−"), sub(v("V"), up("LED"))), sub(v("R"), up("LED"))), o("+"), frac(sub(v("V"), up("rail")), row(sub(v("R"), n(1)), o("+"), sub(v("R"), n(2))))) },
    { say: "A board's budget is the sum:", formula: math(I("total"), o("="), sub(v("I"), n(1)), o("+"), sub(v("I"), n(2)), o("+"), o("…")) },
  ],
  worked: {
    ask: "Q Drive, Q Fuzz and Q Dist on one 9 V supply, all three on. Each is one TL071 in our pedal box: a 1N5817 in series with the supply, a red LED through 4.7 kΩ, and a 10 kΩ + 10 kΩ reference divider. How much current do they draw?",
    steps: [
      { say: "The 1N5817 drops about 0.22 V at this current (our nearest Schottky model, the B5819W), so the rail is 9 − 0.22 = 8.78 V." },
      { say: "The LED: at about 1.5 mA a red LED in Q Amp's model drops 1.81 V.", formula: math(I("LED"), o("="), frac(row(n("8.78"), o("−"), n("1.81")), row(n(4700), u("Ω"))), o("="), frac(row(n("6.97"), u("V")), row(n(4700), u("Ω"))), o("="), n("1.48"), u("mA")) },
      { say: "The reference divider:", formula: math(I("bias"), o("="), frac(row(n("8.78"), u("V")), row(n(20000), u("Ω"))), o("="), n("0.44"), u("mA")) },
      { say: "The op-amp: a TL071's typical supply current is 1.40 mA (the datasheet gives it on ±15 V; on 9 V it is a little less)." },
      { say: "One pedal:", formula: math(n("1.40"), o("+"), n("1.48"), o("+"), n("0.44"), o("="), n("3.32"), u("mA")) },
      { say: "Three pedals:", formula: math(n(3), o("×"), n("3.32"), u("mA"), o("="), n("9.96"), u("mA")) },
    ],
    answer: "About 10 mA (9.96 mA) for all three. A 100 mA supply has ten times that to spare: these pedals are light. Most of each pedal's draw is the LED and the op-amp, about equal shares.",
  },
  problems: [
    { ask: "With a pedal off, its true-bypass switch stops grounding the LED, but the op-amp and the divider stay powered. What does one pedal draw then?", answer: "1.40 + 0.44 = 1.84 mA: the LED's 1.48 mA is gone (3.32 − 1.48 = 1.84 mA)." },
    { ask: "A clean ×4 boost and Q Dist at Drive 0 (×11), with a 20 mV peak. Boost first or boost after: what does each ask the diodes for?", answer: "Boost first: 20 mV × 4 × 11 = 0.88 V at the diodes, above their 0.6 V knee: it clips. Boost after: Q Dist asks for 20 mV × 11 = 0.22 V, well under the knee, so it stays clean, and the boost makes that 0.88 V, clean but louder." },
    { ask: "A ×10 clean gain and a filter that passes half the voltage at 5 kHz. What comes out at 5 kHz, gain first and filter first?", answer: "×5 both ways: 10 × 0.5 = 0.5 × 10. Both blocks are linear, so their order doesn't matter." },
    { ask: "Every pedal is off (true bypass). The pickup has 3 m to the board and 6 m from the board to the amp. Where is its bright peak (2.5 H, 100 pF a metre plus 150 pF in the pickup and jack, into the amp's 1 MΩ)?", answer: "9 m is 900 pF, plus 150 pF is 1050 pF, so f₀ = 1/(2π√(2.5 × 1.05 × 10⁻⁹)) = 1/(2π × 5.123 × 10⁻⁵) ≈ 3106 Hz. One buffered pedal at the start leaves the pickup 3 m (450 pF) and keeps it near 4.75 kHz." },
    { ask: "Q Amp's Auto route puts chorus, echo and reverb after the amp, in its effects loop (a send and a return jack between the amp's preamp, where it distorts, and its power stage, so pedals there come after the amp's own drive). Why put the echo after the drive?", answer: "So each repeat is a copy of the clipped sound. An echo before a drive sends the repeats into the clipper with the new notes, and they are clipped together into one thick blur." },
  ],
  check: { say: "Open Q Amp and turn on Q Wah and Q Dist. Play the riff and rock the treadle (Q Wah's knob): the wah sweeps what Q Dist clips. Drag Q Dist's grip in front of Q Wah and play again: now the wah sweeps a filter over Q Dist's buzz. Same pedals, a different sound.", href: "/amp.html" },
  why: { say: "Why can a gain and a filter swap places but a clipper can't? Because clipping is the one block that is not linear: one stop down.", lesson: "clipping" },
  gear: { say: "Q Amp's floor runs left to right into the amp, and the tiles after the amp sit in its effects loop. Our pedal boards are true bypass (a 3PDT), each on 9 V with a 1N5817 against a wrong adapter.", href: "/amp.html" },
  canNow: "draw a pedal as blocks, say why a clipper makes order matter, choose true or buffered bypass, and add up a board's current",
  readMore: [
    { name: "MIT OpenCourseWare 6.003: Signals and Systems (linear, time-invariant systems)", href: "https://ocw.mit.edu/courses/6-003-signals-and-systems-fall-2011/" },
    { name: "All About Circuits, Vol. III: Operational amplifiers (buffers and gain)", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-8/introduction-operational-amplifiers/" },
    { name: "OpenStax University Physics 2: Electrical energy and power", href: "https://openstax.org/books/university-physics-volume-2/pages/9-5-electrical-energy-and-power" },
  ],
};
