// Decibels: Circuit basics (#7358). One stop down is Ohm's law (why the 20 in 20 log).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "decibels",
  path: "ee",
  title: "Decibels",
  minutes: 30,
  wonder: { figure: "db-ladder", say: "Climb from a whisper to a PA stack. Each rung is ten times the power, yet each one sounds only about twice as loud: that is why we count in decibels." },
  steps: [
    { say: "Your ears work in ratios. Go from 1 W to 2 W and you hear a step. Go from 100 W to 101 W and you hear nothing. To sound one step louder, the power has to go up by the same ratio each time, not by the same amount." },
    { say: "So we count levels with a logarithm, which turns each ratio into a step of the same size. Each ×10 becomes one step, each ×100 two steps, and so on.",
      term: { word: "logarithm", means: "log₁₀(x) is the power you must raise 10 to, to get x. log₁₀(100) = 2, log₁₀(1000) = 3, log₁₀(2) ≈ 0.301." } },
    { say: "A bel is one ×10 step of power. It is too big for daily use, so we use a tenth of it: the decibel. A ratio of powers in decibels is 10 times its log.",
      term: { word: "decibel", means: "a tenth of a bel, written dB. It gives a ratio, not an amount: 10 dB is ten times the power." } },
    { say: "Voltage needs a 20, not a 10. Across the same resistance, power goes as the voltage squared (P = V²/R). Squaring a ratio doubles its log, so a voltage ratio in decibels is 20 times its log. This only holds when both voltages are across the same resistance." },
    { say: "Some numbers to know: +3 dB is twice the power. +6 dB is twice the voltage. +10 dB is ten times the power, and most listeners hear it as about twice as loud. That last one is a rule of thumb about hearing, not physics." },
    { say: "A decibel is a ratio, so a level in dB needs a reference: what it is compared to. The letters after dB say which one.",
      term: { word: "reference level", means: "the amount that 0 dB stands for on a given scale." } },
    { say: "dBu compares a voltage to 0.775 V RMS. That is the voltage that puts 1 mW into 600 Ω, the old telephone line standard. Pro line level is +4 dBu. Many mixing desk meters show dBu.",
      term: { word: "dBu", means: "voltage level against 0.775 V RMS. +4 dBu is 1.228 V RMS." } },
    { say: "dBV compares a voltage to 1 V RMS. Home audio gear runs at −10 dBV, which is 0.316 V RMS.",
      term: { word: "dBV", means: "voltage level against 1 V RMS." } },
    { say: "dBFS is for digital audio. 0 dBFS is the biggest number the converter can hold, so digital levels are always 0 dBFS or below. A DAW's meters show dBFS. What 0 dBFS is in volts depends on the converter.",
      term: { word: "dBFS", means: "decibels against digital full scale. It never goes above 0." } },
    { say: "dB SPL is for sound in the air. It compares the sound pressure to 20 µPa, about the quietest sound a young ear can hear at 1 kHz. A sound level meter shows dB SPL.",
      term: { word: "dB SPL", means: "sound pressure level against 20 µPa. Pressure is like voltage here, so it uses 20 × log." } },
    { say: "Gains in a chain multiply, so in decibels they add. A pedal that gives +6 dB, then a preamp that gives +20 dB, give +26 dB in all. A sound crew plans a whole signal path this way: gain staging.",
      term: { word: "gain staging", means: "setting each stage's gain so the signal is well above the noise and well below clipping all the way along." } },
  ],
  maths: [
    { say: "A ratio of powers, in decibels:", formula: math(v("L"), o("="), n(10), log(frac(sub(v("P"), n(1)), sub(v("P"), n(2)))), u("dB")) },
    { say: "A ratio of voltages across the same resistance, in decibels. The 20 comes from P = V²/R:", formula: math(n(10), log(frac(sup(sub(v("V"), n(1)), n(2)), sup(sub(v("V"), n(2)), n(2)))), o("="), n(20), log(frac(sub(v("V"), n(1)), sub(v("V"), n(2))))) },
    { say: "Twice the power, and twice the voltage:", formula: math(n(10), log(n(2)), o("≈"), n("3.01"), u("dB"), o(","), n(20), log(n(2)), o("≈"), n("6.02"), u("dB")) },
    { say: "The references:", formula: math(n(0), u("dBu"), o("="), n("0.775"), u("V"), o(","), n(0), u("dBV"), o("="), n(1), u("V"), o(","), n(0), u("dB SPL"), o("="), row(n(20), u("µPa")), o("="), sci("2", -5), u("Pa")) },
    { say: "From a level back to a voltage (dBu here):", formula: math(v("V"), o("="), n("0.775"), u("V"), o("×"), sup(n(10), row(v("L"), o("/"), n(20)))) },
  ],
  worked: {
    ask: "First: a 100 W head against a 50 W head, both into the same cab. How much louder is it? Second: a pickup gives 100 mV RMS, then a boost pedal adds 6 dB and a desk's preamp adds 15.8 dB. What level comes out?",
    steps: [
      { say: "The power ratio is 100 / 50 = 2:", formula: math(n(10), log(n(2)), o("="), n(10), o("×"), n("0.301"), o("≈"), n("3.0"), u("dB")) },
      { say: "That is only a little louder: +10 dB would sound about twice as loud, and that takes ten times the power: a 500 W head against the 50 W one." },
      { say: "Now the chain. The pickup's level in dBu:", formula: math(n(20), log(frac(row(n("0.100"), u("V")), row(n("0.775"), u("V")))), o("="), n(20), log(n("0.129")), o("≈"), o("−"), n("17.8"), u("dBu")) },
      { say: "The gains add:", formula: math(o("−"), n("17.8"), o("+"), n(6), o("+"), n("15.8"), o("="), o("+"), n("4.0"), u("dBu")) },
      { say: "Back to volts:", formula: math(v("V"), o("="), n("0.775"), o("×"), sup(n(10), row(n(4), o("/"), n(20))), o("="), n("0.775"), o("×"), n("1.585"), o("≈"), n("1.23"), u("V")) },
      { say: "Check it as one ratio: 6 + 15.8 = 21.8 dB of gain is 10^(21.8/20) ≈ 12.3 times the voltage, and 0.100 V × 12.3 = 1.23 V." },
    ],
    answer: "The 100 W head is 3 dB up on the 50 W head: a small step, far from twice as loud. The chain ends at +4 dBu, which is 1.23 V RMS: pro line level.",
  },
  problems: [
    { ask: "Ten 100 W heads (1000 W) against one. How many dB more?", answer: "10 log₁₀(1000 / 100) = 10 × 1 = 10 dB: about twice as loud, for ten times the power." },
    { ask: "A boost pedal doubles the signal's voltage. What is its gain in dB?", answer: "20 log₁₀(2) = 20 × 0.301 ≈ 6.0 dB." },
    { ask: "Home gear runs at −10 dBV. What is that in volts RMS, and in dBu?", answer: "V = 1 V × 10^(−10/20) = 10^(−0.5) ≈ 0.316 V. In dBu: 20 log₁₀(0.316 / 0.775) = 20 log₁₀(0.408) ≈ −7.8 dBu." },
    { ask: "A mic signal comes in at −18 dBu. The preamp adds 24 dB, the fader takes away 6 dB and the EQ adds 2 dB. What level comes out, in dBu and in volts?", answer: "−18 + 24 − 6 + 2 = +2 dBu. V = 0.775 × 10^(2/20) = 0.775 × 1.259 ≈ 0.976 V RMS." },
    { ask: "A DAW's meter peaks at −6 dBFS. What part of full scale is that?", answer: "10^(−6/20) = 10^(−0.3) ≈ 0.50: half of full scale." },
    { ask: "In front of a PA stack, a meter reads 120 dB SPL. What is the sound pressure?", answer: "p = 20 µPa × 10^(120/20) = 20 × 10⁻⁶ × 10⁶ = 20 Pa." },
  ],
  check: { say: "Open Circuit Lab and put the scope on the pedal's input net while the riff plays, and read its biggest swing. Then put it on the output net and read that one. The gain is 20 × log₁₀(out / in) dB. Turn the pedal's knob up and do it again: the gain in dB goes up.", href: "/builder.html" },
  why: { say: "Why is it 20 for voltage and 10 for power? Because across a resistance R the power is V²/R: that comes from Ohm's law, one stop down.", lesson: "ohms-law" },
  gear: { say: "Q Amp: the head's Gain and Master knobs are two stages of gain staging, one early in the chain and one late. And a 100 W head is only 3 dB louder than a 50 W one.", href: "/amp.html" },
  canNow: "turn power and voltage ratios into dB, read dBu, dBV, dBFS and dB SPL, and add up the gains along a signal chain",
  readMore: [
    { name: "OpenStax University Physics 1: Sound intensity (decibels)", href: "https://openstax.org/books/university-physics-volume-1/pages/17-3-sound-intensity" },
    { name: "HyperPhysics: Sound intensity and the decibel", href: "http://hyperphysics.phy-astr.gsu.edu/hbase/Sound/intens.html" },
    { name: "MIT OpenCourseWare 6.003: Signals and Systems", href: "https://ocw.mit.edu/courses/6-003-signals-and-systems-fall-2011/" },
    { name: "All About Circuits: Alternating current (free textbook)", href: "https://www.allaboutcircuits.com/textbook/alternating-current/" },
  ],
};
