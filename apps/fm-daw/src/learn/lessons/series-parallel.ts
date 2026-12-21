// Series, parallel and the voltage divider: Circuit basics (#7358). One stop down is Ohm's law.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, u, v } from "../math.ts";

const R = (i: number | string) => sub(v("R"), n(i));

export const lesson: ConceptLesson = {
  id: "series-parallel",
  path: "ee",
  title: "Series, parallel and the voltage divider",
  minutes: 30,
  wonder: { figure: "divider-pot", say: "A volume knob is two resistors split by the wiper. Turn it and the wave shrinks. Plug it into a low input and it shrinks more: that is loading." },
  steps: [
    { say: "Two rules hold in every circuit at audio frequencies. The first is about the points where wires meet: all the current that goes into a point comes out of it again. Charge does not pile up in a wire.",
      term: { word: "Kirchhoff's current law", means: "at any node, the currents in add up to the currents out." } },
    { say: "The second is about loops. Go round any closed loop and add up the voltage rises and drops: they come to zero. Each charge gets back to where it started with the energy it started with.",
      term: { word: "Kirchhoff's voltage law", means: "round any closed loop, the voltages add up to zero." } },
    { say: "These two laws treat each part as if it were at one point, with wires that take no time to cross. That is a simplification. It is very good for audio, because even a 20 kHz wave is about 10 km long in a cable, far longer than any pedal or amp." },
    { say: "Parts in a row, one after the other, are in series. The same current goes through all of them, so their voltages add, and so do their resistances.",
      term: { word: "series", means: "parts joined end to end in one path, so the same current goes through each." } },
    { say: "Parts side by side, across the same two points, are in parallel. They all have the same voltage, and their currents add. Each new path lets more current through, so the total resistance is less than the smallest one.",
      term: { word: "parallel", means: "parts joined across the same two points, so each has the same voltage." } },
    { say: "Two resistors in series across a voltage split it in proportion to their resistance. Take the output from the point between them and you have a voltage divider. A pot is a divider whose split you can turn: that is a volume knob.",
      term: { word: "voltage divider", means: "two resistors in series; the voltage at the point between them is a fixed part of the voltage across both." } },
    { say: "Whatever you plug into a divider's output is a resistance too, in parallel with the bottom resistor. It lowers that resistor's value and pulls the output down. That is called loading.",
      term: { word: "loading", means: "the drop in a source's voltage when the next stage takes current from it." } },
    { say: "A guitar pickup acts like a source with about 7 kΩ in series with it. The amp's input resistance is the bottom of a divider. A 1 MΩ input barely loads it. A 10 kΩ input takes nearly half the signal. That is why a buffer, which has a very high input resistance and a low output resistance, goes between a pickup and a long cable or a low input.",
      term: { word: "input and output resistance", means: "the resistance a stage's input shows to what drives it, and the resistance in series with its output. High in and low out loads least." } },
    { say: "Speaker cabinets follow the same sums. Two 8 Ω cabs in parallel are 4 Ω; in series they are 16 Ω. An amp's output must be set to match the load it sees." },
  ],
  maths: [
    { say: "Resistors in series add:", formula: math(sub(v("R"), u("total")), o("="), R(1), o("+"), R(2), o("+"), o("…")) },
    { say: "Resistors in parallel add as their inverses. For two, that is the product over the sum:", formula: math(frac(n(1), sub(v("R"), u("total"))), o("="), frac(n(1), R(1)), o("+"), frac(n(1), R(2)), o(","), sub(v("R"), u("total")), o("="), frac(row(R(1), R(2)), row(R(1), o("+"), R(2)))) },
    { say: "The voltage divider, with R1 at the top and R2 at the bottom, and nothing on its output:", formula: math(sub(v("V"), u("out")), o("="), sub(v("V"), u("in")), o("·"), frac(R(2), row(R(1), o("+"), R(2)))) },
    { say: "A load R_L on the output is in parallel with R2, so put R2 ∥ R_L in place of R2:", formula: math(sub(v("R"), u("2∥L")), o("="), frac(row(R(2), sub(v("R"), v("L"))), row(R(2), o("+"), sub(v("R"), v("L"))))) },
  ],
  worked: {
    ask: "A pickup acts like a source with 7 kΩ in series. How much of its signal gets into a 1 MΩ amp input, and how much into a 10 kΩ input?",
    steps: [
      { say: "We take the pickup as a pure 7 kΩ resistance. That is a simplification: a real pickup is also a large inductance, so at high frequencies it loses even more, and the tone gets duller." },
      { say: "The 7 kΩ is R1 and the input is R2 of a divider. Into 1 MΩ:", formula: math(frac(sub(v("V"), u("in")), sub(v("V"), u("pickup"))), o("="), frac(row(n(1000), u("kΩ")), row(n(7), u("kΩ"), o("+"), n(1000), u("kΩ"))), o("≈"), n("0.993")) },
      { say: "In decibels (the decibels lesson shows why it is 20 × log):", formula: math(n(20), u("log₁₀"), o("("), n("0.993"), o(")"), o("≈"), o("−"), n("0.06"), u("dB")) },
      { say: "Into 10 kΩ:", formula: math(frac(row(n(10), u("kΩ")), row(n(7), u("kΩ"), o("+"), n(10), u("kΩ"))), o("≈"), n("0.588"), o(","), n(20), u("log₁₀"), o("("), n("0.588"), o(")"), o("≈"), o("−"), n("4.6"), u("dB")) },
    ],
    answer: "Into 1 MΩ, 99.3 % of the signal gets in: a loss of only 0.06 dB. Into 10 kΩ, only 58.8 % gets in: a loss of 4.6 dB. A buffer with a high input resistance keeps the first case whatever comes after it.",
  },
  problems: [
    { ask: "Two 8 Ω cabinets are wired in parallel. What load does the head see? And in series?", answer: "Parallel: 8 × 8 / (8 + 8) = 64 / 16 = 4 Ω. Series: 8 + 8 = 16 Ω." },
    { ask: "A 4×12 cab has four 16 Ω speakers: two pairs in series, and the two pairs in parallel. What is its load?", answer: "Each pair in series: 16 + 16 = 32 Ω. The two pairs in parallel: 32 × 32 / 64 = 16 Ω." },
    { ask: "A pedal makes its 4.5 V bias from the 9 V supply with two 100 kΩ resistors. What is the bias voltage, and what current flows through them?", answer: "V = 9 V × 100k / (100k + 100k) = 4.5 V. I = 9 V / 200 kΩ = 45 µA." },
    { ask: "That bias point feeds a stage with a 1 MΩ input. What does the bias drop to?", answer: "R2 ∥ R_L = 100k × 1M / 1.1M ≈ 90.9 kΩ. V = 9 V × 90.9 / (100 + 90.9) ≈ 4.29 V. (Real pedals add a big capacitor and a resistor so the bias holds.)" },
    { ask: "A 500 kΩ volume pot is turned so the bottom part is 50 kΩ. What part of the signal comes out with nothing plugged in? And into a 1 MΩ amp input?", answer: "Unloaded: 50 / 500 = 0.100, which is −20 dB. Loaded: 50k ∥ 1M ≈ 47.6 kΩ, so 47.6 / (450 + 47.6) ≈ 0.0957, about −20.4 dB." },
    { ask: "3 mA flows into a node. One wire takes 1 mA out of it. How much flows out through the only other wire?", answer: "By the current law, 3 mA in = 1 mA + I out, so I = 2 mA." },
  ],
  check: { say: "Open Circuit Lab and put the scope on the net at the pedal's input, then on the next net after a series resistor, while the riff plays. The two swings differ: the resistor and what is after it make a divider. Then swap that resistor a size up and look at the second net again: the split has moved. Put the stock part back with the reset button.", href: "/builder.html" },
  why: { say: "Why does a divider split its voltage this way? The same current goes through both resistors, and by Ohm's law the voltage across each is that current times its resistance. So the bigger resistor gets the bigger share.", lesson: "ohms-law" },
  gear: { say: "Q Amp's floor: a pedal's level knob is a pot used as a divider, and many pedals make their 4.5 V bias from 9 V with a divider. On a real head, the impedance switch must match the cab's load: 4, 8 or 16 Ω.", href: "/amp.html" },
  canNow: "add resistors in series and in parallel, work out a divider, and say when a load pulls a signal down",
  readMore: [
    { name: "OpenStax University Physics 2: Resistors in series and parallel", href: "https://openstax.org/books/university-physics-volume-2/pages/10-2-resistors-in-series-and-parallel" },
    { name: "OpenStax University Physics 2: Kirchhoff's rules", href: "https://openstax.org/books/university-physics-volume-2/pages/10-3-kirchhoffs-rules" },
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits: Direct current (free textbook)", href: "https://www.allaboutcircuits.com/textbook/direct-current/" },
  ],
};
