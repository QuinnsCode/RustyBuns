// From smooth to steps and back (#7360, Boards B): sampling and the rate it needs, aliasing and the filter in front of
// the converter, quantising (N bits, the step, the best signal-to-noise ratio), reading a knob with an ADC, a DAC and
// its smoothing filter, MIDI's 7 bits. Our converters are Q Keys' (firmware/keys/main.c, keys.c): the ATtiny1614's
// 10-bit ADC on the Div knob and the MCP4822 DAC. Numbers from figures/boards-b-maths.ts. One stop down: decibels.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "adc-dac",
  path: "boards",
  title: "From a smooth voltage to numbers and back",
  minutes: 30,
  wonder: { figure: "sample-steps", say: "A smooth tone, measured at even moments and rounded to a few levels. Count the steps. Then push the tone above half the sample rate: the samples now describe a lower tone, the alias." },
  steps: [
    { say: "A computer works with numbers, and sound and knobs are voltages that change smoothly. An ADC (analog-to-digital converter) measures a voltage and gives a number. A DAC (digital-to-analog converter) takes a number and makes a voltage.",
      term: { word: "ADC", means: "analog-to-digital converter: a circuit that measures a voltage and gives it as a whole number, a code." } },
    { say: "An ADC measures at even moments: it samples. The number of samples a second is the sample rate. To keep a tone, you need more than two samples in each of its cycles: the sample rate must be more than twice the highest frequency.",
      term: { word: "sample rate", means: "how many times a second a converter measures (or makes) the voltage, in hertz." } },
    { say: "Half the sample rate is the Nyquist frequency: the highest tone a sample rate can keep. Audio uses 44.1 kHz or 48 kHz, so it keeps everything up to 22.05 or 24 kHz, above the top of human hearing (about 20 kHz).",
      term: { word: "Nyquist frequency", means: "half the sample rate. Tones below it are kept; tones above it fold down as aliases." } },
    { say: "A tone above the Nyquist frequency is not lost quietly. Its samples are the same as the samples of a lower tone, so it comes out as that lower tone: an alias. A 30 kHz tone sampled at 48 kHz comes out at 18 kHz. So a converter has a low-pass filter in front of it, the anti-aliasing filter, to remove what is above the Nyquist frequency before it is sampled.", figure: "sample-steps",
      term: { word: "alias", means: "a false lower frequency that a tone above half the sample rate turns into when it is sampled." } },
    { say: "Each sample is rounded to one of a fixed number of levels: it is quantised. N bits give 2ᴺ levels. The step between levels is the full range divided by 2ᴺ. The rounding adds a small error to each sample, which sounds like a quiet hiss: quantisation noise. Each extra bit halves the step and lowers the noise by about 6 dB.",
      term: { word: "quantisation", means: "rounding each sample to the nearest of 2ᴺ levels. The error it adds is at most half a step." } },
    { say: "A knob is easy to read with an ADC: its wiper is a voltage divider from 0 V to the supply, so the code tells you where the knob is. Q Keys reads its Div knob this way on the ATtiny1614's 10-bit ADC, against its own 5 V, and splits the 1024 codes into thirds: quarter notes, eighths or sixteenths." },
    { say: "A DAC goes the other way: each number becomes a voltage, held until the next one. That gives a staircase. The steps add copies of the tone, called images, round the sample rate and each of its multiples: a tone f has images at f_s − f, f_s + f, 2f_s − f and so on. The lowest is f_s − f, just above half the sample rate. For audio, a smoothing filter (a low-pass, the reconstruction filter) after the DAC keeps what is below half the sample rate and removes the images, which leaves the smooth wave.",
      term: { word: "DAC", means: "digital-to-analog converter: a circuit that turns a code into a voltage. Its output is a staircase that a filter can smooth." } },
    { say: "Q Keys' DAC, an MCP4822, has two 12-bit outputs on a 2.048 V reference with a gain of 2, so 4096 steps of 1 mV each, from 0 to 4.095 V. An op-amp (U5) doubles each one at the jack." },
    { say: "Its outputs are control voltages, not audio: a jump from one note's voltage to the next is what they should do, so they have no smoothing filter." },
    { say: "MIDI sends most values in 7 bits: 2⁷ = 128 steps, 0 to 127. A note number (60 is middle C) and a velocity (how hard the key was hit) are each 7 bits. Q Keys turns a velocity into a 12-bit DAC code, so each of its 128 steps is about 32 DAC steps." },
  ],
  maths: [
    { say: "The sample rate must be more than twice the highest frequency in the signal (Nyquist):", formula: math(sub(v("f"), up("s")), o(">"), n(2), sub(v("f"), up("max"))) },
    { say: "A tone f sampled at f_s comes out at the distance from f to the nearest whole multiple of f_s:", formula: math(sub(v("f"), up("alias")), o("="), o("|"), v("f"), o("−"), v("k"), sub(v("f"), up("s")), o("|"), o(","), v("k"), o("="), up("round"), row(o("("), frac(v("f"), sub(v("f"), up("s"))), o(")"))) },
    { say: "N bits over a range V_ref: the levels and the step:", formula: math(up("levels"), o("="), sup(n(2), v("N")), o(","), up("step"), o("="), frac(sub(v("V"), up("ref")), sup(n(2), v("N")))) },
    { say: "The best signal-to-noise ratio of an ideal N-bit converter, for a sine that fills its range (a simplification: real converters add their own noise and do a little worse):", formula: math(up("SNR"), o("≈"), n("6.02"), v("N"), o("+"), n("1.76"), u("dB")) },
  ],
  worked: {
    ask: "A 12-bit ADC works over 0 to 3.3 V (an example). What is its step, and its best signal-to-noise ratio? Compare 16 bits. Then Q Keys: what step does its 10-bit ADC have over 5 V, and which Div does a knob at the middle (2.5 V) give?",
    steps: [
      { say: "12 bits give 2¹² = 4096 levels. The step:", formula: math(up("step"), o("="), frac(row(n("3.3"), u("V")), n(4096)), o("="), n("0.000806"), u("V"), o("="), n("0.806"), u("mV")) },
      { say: "The best SNR at 12 bits and at 16 bits:", formula: math(n("6.02"), o("×"), n(12), o("+"), n("1.76"), o("="), n("72.24"), o("+"), n("1.76"), o("="), n("74.0"), u("dB"), o(";"), n("6.02"), o("×"), n(16), o("+"), n("1.76"), o("="), n("96.32"), o("+"), n("1.76"), o("="), n("98.1"), u("dB")) },
      { say: "Q Keys' ADC: 10 bits is 1024 codes over 5 V:", formula: math(up("step"), o("="), frac(row(n(5), u("V")), n(1024)), o("="), n("4.88"), u("mV")) },
      { say: "At 2.5 V the code is half of 1024. Q Keys' firmware takes code × 3 / 1024, as a whole number:", formula: math(up("code"), o("="), frac(n("2.5"), n(5)), o("×"), n(1024), o("="), n(512), o(";"), frac(row(n(512), o("×"), n(3)), n(1024)), o("="), n("1.5"), o("→"), n(1)) },
    ],
    answer: "0.806 mV a step and 74.0 dB at 12 bits; 98.1 dB at 16. Q Keys' ADC has 4.88 mV steps, and the middle of the knob gives third number 1: eighth notes (12 MIDI clock ticks). Codes 0 to 341 are quarters, 342 to 682 eighths, 683 to 1023 sixteenths.",
  },
  problems: [
    { ask: "A 25 kHz tone gets past the filter into a converter sampling at 44.1 kHz. What frequency comes out?", answer: "k = round(25 / 44.1) = round(0.567) = 1, so |25 − 44.1| = 19.1 kHz: a tone you can hear, that was never played." },
    { ask: "Q Keys' DAC steps are 1 mV, and U5 doubles them at the jack. At 1 V an octave, how big is one step in semitones?", answer: "At the jack a step is 2 mV. A semitone is 1/12 V = 83.33 mV. 2 / 83.33 = 0.024 of a semitone. A cent is a hundredth of a semitone, so that is 2.4 cents: far smaller than an ear can hear." },
    { ask: "Q Keys' firmware turns note 60 (C4) into DAC code (60 − 36) × 1000 / 24. What code, what DAC voltage, and what voltage at the V/Oct jack?", answer: "(24 × 1000) / 24 = 1000 (the firmware adds 12 before dividing, to round: 24 012 / 24 = 1000.5, kept as 1000). 1000 × 1 mV = 1.000 V; doubled by U5, 2.000 V: two octaves above C2 at 0 V." },
    { ask: "What is the best SNR of a 10-bit converter, like Q Keys' ADC? And of a 7-bit value, like MIDI's?", answer: "6.02 × 10 + 1.76 = 60.2 + 1.76 = 61.96 ≈ 62.0 dB. 6.02 × 7 + 1.76 = 42.14 + 1.76 = 43.9 dB. (MIDI's 7 bits are for settings, not for audio.)" },
    { ask: "Q Keys turns velocity 100 into DAC B's code with (100 × 4095 + 63) / 127. What is the code, and the voltage at the Vel jack?", answer: "409 500 + 63 = 409 563; 409 563 / 127 = 3224.9, kept as 3224 (a whole number). 3224 × 1 mV = 3.224 V; doubled by U5, 6.448 V." },
  ],
  check: { say: "In the gear room, cable Q Keys' Clock into Q Steps' Clock. Turn the Div knob slowly from one end to the other: the steps go from quarters to eighths to sixteenths at about a third and two thirds of its turn. Those are the ADC's codes 342 and 683.", href: "/studio.html" },
  why: { say: "Why does each bit add about 6 dB? Each bit doubles the number of levels and halves the noise's voltage, and a factor of 2 in voltage is 20 × log₁₀(2) ≈ 6.02 dB.", lesson: "decibels" },
  gear: { say: "Q Keys: the ATtiny1614's ADC reads the Div knob, and its MCP4822 DAC makes the pitch and velocity voltages in 1 mV steps. Amps & Pedals and QDAW run on your computer's own converters, at 44.1 or 48 kHz.", href: "/studio.html" },
  canNow: "pick a sample rate, find an alias, and work out a converter's step and its best SNR",
  readMore: [
    { name: "MIT OpenCourseWare 6.003: Signals and Systems", href: "https://ocw.mit.edu/courses/6-003-signals-and-systems-fall-2011/" },
    { name: "The Scientist and Engineer's Guide to Digital Signal Processing (free book), chapter 3: ADC and DAC", href: "https://www.dspguide.com/ch3.htm" },
    { name: "Wikipedia: Nyquist–Shannon sampling theorem", href: "https://en.wikipedia.org/wiki/Nyquist%E2%80%93Shannon_sampling_theorem" },
    { name: "Wikipedia: Quantization (signal processing)", href: "https://en.wikipedia.org/wiki/Quantization_(signal_processing)" },
  ],
};
