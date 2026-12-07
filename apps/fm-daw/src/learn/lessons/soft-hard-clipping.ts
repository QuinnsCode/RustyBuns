// Why do tubes and transistors distort differently? Soft and hard clipping, one stop above the diode's drop (#7381,
// slice 3). The wonder runs one sine through a 12AX7 stage and a BJT stage on our circuit solver (packages/gear).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const b = (k: string) => sub(v("b"), up(k));

export const lesson: ConceptLesson = {
  id: "soft-hard-clipping",
  path: "physics",
  title: "Why do tubes and transistors distort differently?",
  minutes: 30,
  wonder: { figure: "clip-compare", say: "One sine, two stages, pushed equally hard: the tube rounds it off and adds a few low harmonics; the transistor chops it flat and sprays harmonics far up the spectrum." },
  steps: [
    { say: "Every stage has a transfer curve: the output voltage for each input voltage. A perfect amplifier's curve is a straight line, so the wave comes out the same shape, only bigger.",
      term: { word: "transfer curve", means: "a graph of a stage's output against its input. Its slope is the gain; a bend in it changes the wave's shape." } },
    { say: "Where the curve bends, the wave bends with it. Push a sine into a bend and the top of the wave is squashed. The output is still a repeating wave at the same pitch, but its shape is no longer a sine.", figure: "clip-compare",
      term: { word: "clipping", means: "a stage cannot swing its output any further, so the top (or bottom) of the wave is flattened." } },
    { say: "Any repeating wave is a sum of sines: one at the note's own frequency, and others at whole-number times it. These are the harmonics. A pure sine has only the first. A squashed sine has more.",
      term: { word: "harmonic", means: "a sine at a whole-number multiple of the note's frequency. The 1st is the note itself (the fundamental); at 1 kHz, the 3rd is 3 kHz." } },
    { say: "If the curve bends the same way at the top and the bottom (symmetric), the wave's two halves stay mirror images. Then only the odd harmonics come out: the 3rd, 5th, 7th and so on.",
      term: { word: "odd and even harmonics", means: "odd: 3rd, 5th, 7th. Even: 2nd, 4th, 6th. A wave whose bottom half is the top half turned over has only odd ones." } },
    { say: "If the curve bends differently at the top and the bottom (asymmetric), the halves are not mirror images, and even harmonics come in too. The 2nd harmonic is an octave above the note, so it blends in and sounds full rather than harsh." },
    { say: "Hard clipping has a sharp corner: the wave runs straight up to a limit and stops dead. A sharp corner needs many high harmonics to draw, and they fall off slowly. They sound bright and buzzy.",
      term: { word: "hard clipping", means: "a transfer curve that is straight up to a limit and then flat, with a sharp corner between." } },
    { say: "Soft clipping has a gradual bend: the gain falls bit by bit as the wave gets bigger. A gentle curve needs only a few harmonics, and they fall off fast. It sounds warm and smooth.",
      term: { word: "soft clipping", means: "a transfer curve that bends gradually, with no sharp corner." } },
    { say: "Negative feedback makes the corner sharp. An op-amp stage feeds part of its output back to its input, which keeps its gain set by two resistors and very straight right up to the supply rail. At the rail the feedback can do no more, and the output stops dead: hard clipping." ,
      term: { word: "negative feedback", means: "part of a stage's output, turned upside down, added back to its input. It makes the gain lower, steadier and straighter." } },
    { say: "A triode stage in a guitar amp usually has little or no feedback round it. Its own curves bend gradually, and nothing straightens them. So it starts to bend early and gently: soft clipping. It is asymmetric too (grid current on one side, cutoff on the other), so it adds even harmonics. Simplification: a triode pushed very hard also goes flat at cutoff, so it clips harder when driven far enough." },
  ],
  maths: [
    { say: "A bend in the transfer curve as a series: a₁ is the gain, a₂ bends it one way only (asymmetric), a₃ bends both ends alike (symmetric).", formula: math(v("y"), o("="), sub(v("a"), n(1)), v("x"), o("+"), sub(v("a"), n(2)), sup(v("x"), n(2)), o("+"), sub(v("a"), n(3)), sup(v("x"), n(3)), o("+"), o("…")) },
    { say: "Put in x = A sin ωt. The square term gives a 2nd harmonic (and a DC shift):", formula: math(sup(row(up("sin"), v("ω"), v("t")), n(2)), o("="), frac(row(n(1), o("−"), up("cos"), n(2), v("ω"), v("t")), n(2))) },
    { say: "The cube term gives a 3rd harmonic:", formula: math(sup(row(up("sin"), v("ω"), v("t")), n(3)), o("="), frac(row(n(3), up("sin"), v("ω"), v("t"), o("−"), up("sin"), n(3), v("ω"), v("t")), n(4))) },
    { say: "The harshest symmetric clip is a square wave, swinging between +1 and −1. Its Fourier series has only odd harmonics, each 1/n as big as the fundamental:", formula: math(v("x"), row(o("("), v("t"), o(")")), o("="), frac(n(4), v("π")), row(o("("), up("sin"), v("ω"), v("t"), o("+"), frac(n(1), n(3)), up("sin"), n(3), v("ω"), v("t"), o("+"), frac(n(1), n(5)), up("sin"), n(5), v("ω"), v("t"), o("+"), o("…"), o(")"))) },
  ],
  worked: {
    ask: "A square wave swings ±1 V at 1 kHz. How big are its first, third and fifth harmonics, in volts and in dB below the first? Is there a second harmonic?",
    steps: [
      { say: "The nth harmonic of the series has an amplitude of 4/(nπ) volts. The first:", formula: math(b("1"), o("="), frac(n(4), v("π")), o("≈"), n("1.273"), u("V")) },
      { say: "The third, at 3 kHz:", formula: math(b("3"), o("="), frac(n(4), row(n(3), v("π"))), o("≈"), n("0.424"), u("V")) },
      { say: "In decibels, the third against the first:", formula: math(n(20), sub(up("log"), n(10)), frac(n(1), n(3)), o("≈"), o("−"), n("9.5"), u("dB")) },
      { say: "The fifth, at 5 kHz: 4/(5π) ≈ 0.255 V, which is 20 log₁₀(1/5) ≈ −14.0 dB." },
      { say: "The square wave's bottom half is its top half turned over (it is symmetric), so every even term is zero: there is no 2nd harmonic." },
    ],
    answer: "1.273 V, 0.424 V (−9.5 dB) and 0.255 V (−14.0 dB), and no even harmonics at all. The harmonics fall only as 1/n, about 6 dB for each doubling of n: that slow fall is the sound of a hard corner.",
  },
  problems: [
    { ask: "What is the 7th harmonic of the ±1 V square wave, in volts and in dB below the first?", answer: "4/(7π) ≈ 0.182 V, and 20 log₁₀(1/7) ≈ −16.9 dB." },
    { ask: "A stage's curve is y = x − 0.1x³ (volts). The input is a 1 V sine. How big is the 3rd harmonic?", answer: "sin³ωt = (3 sin ωt − sin 3ωt)/4, so −0.1 sin³ωt gives a 3rd harmonic of 0.1/4 = 0.025 V. (The fundamental also drops by 0.1 × 3/4 = 0.075 V, to 0.925 V.)" },
    { ask: "A stage's curve is y = x + 0.2x². With a 1 V sine in, what new harmonic comes out, how big, and what else changes?", answer: "sin²ωt = (1 − cos 2ωt)/2, so 0.2 sin² ωt gives a 2nd harmonic of 0.1 V and a DC shift of +0.1 V. An x² term is asymmetric, so it makes even harmonics." },
    { ask: "Two clippers turn the same sine into waves whose 9th harmonics are −20 dB and −90 dB below the first. Which one has the sharper corner?", answer: "The one at −20 dB. A sharp corner needs strong high harmonics; a gentle bend makes them fall off fast." },
    { ask: "Why does an op-amp gain stage with feedback clip harder than a triode stage with none?", answer: "The feedback keeps the op-amp's output straight (gain = the resistors' ratio) until it reaches the rail, then it can do nothing more, so the curve has a sharp corner. The triode's curve bends by itself, a little more with each volt, and no feedback straightens it." },
  ],
  check: { say: "Open Q Amp and set one screen to Spectrum. Play the riff with Gain at 1: the bars fall away fast above the notes. Turn Gain up to 10: the bars stay high far up the screen, into the kilohertz. That is the triode stages clipping and making harmonics.", href: "/amp.html" },
  why: { say: "Why do clipping diodes bend the wave where they do: at about 0.65 V for silicon, 0.3 V for germanium? That is the diode's forward drop, one stop down.", lesson: "diode-drop" },
  gear: { say: "Q Dist puts two silicon diodes to ground after an op-amp: they flatten the tops, a hard clip. Q Drive puts the diodes in the op-amp's feedback, so they round the wave off: softer. Q Amp's heads clip in their 12AX7 stages: soft and asymmetric.", href: "/builder.html" },
  canNow: "say why symmetric clipping makes odd harmonics and asymmetric adds even ones, and why a hard clip sounds brighter than a soft one",
  readMore: [
    { name: "MIT OpenCourseWare 18.03: Fourier series", href: "https://ocw.mit.edu/courses/18-03sc-differential-equations-fall-2011/pages/unit-iii-fourier-series-and-laplace-transform/" },
    { name: "OpenStax University Physics 1: Normal modes and harmonics", href: "https://openstax.org/books/university-physics-volume-1/pages/16-6-normal-modes-of-a-standing-sound-wave" },
    { name: "All About Circuits, Vol. II: Square wave signals (Fourier)", href: "https://www.allaboutcircuits.com/textbook/alternating-current/chpt-7/square-wave-signals/" },
    { name: "Julius O. Smith, Physical Audio Signal Processing: soft clipping", href: "https://ccrma.stanford.edu/~jos/pasp/Soft_Clipping.html" },
  ],
};
