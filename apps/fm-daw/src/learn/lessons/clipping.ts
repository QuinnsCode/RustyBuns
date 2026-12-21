// Where does a pedal clip, and why does it sound the way it does? Circuits advanced A (#7358, slice 5). One stop
// down is the diode's forward drop (`diode-drop`). soft-hard-clipping (the physics path) has the harmonics at the
// device level; this lesson is the circuit: where the diodes sit and what the op-amp does. Values: circuits/q-dist.tsx
// and q-drive.tsx; the diode models are Q Amp's own (figure-maths.ts, DIODES).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, u, up, v } from "../math.ts";

const V = (k: string) => sub(v("V"), up(k));
const R = (k: string) => sub(v("R"), up(k));
const ln = (x: ReturnType<typeof row>) => row(up("ln"), o("("), x, o(")"));

export const lesson: ConceptLesson = {
  id: "clipping",
  path: "ee",
  title: "Where does a pedal clip, and why does it sound the way it does?",
  minutes: 35,
  wonder: { figure: "clip-hard-soft", say: "One sine rising into two diodes, two ways. In Q Dist they sit after the gain, to the reference, and chop the wave flat. In Q Drive they sit in the op-amp's feedback, and round it off. The harmonics grow as bars beside each." },
  steps: [
    { say: "A stage clips when it cannot follow the wave any further: the top of the wave is flattened. The flat part is new: the wave is no longer a sine, so it carries harmonics, sines at whole-number times the note." },
    { say: "The first place a pedal clips is its op-amp's rails. Asked for more than about ±3 V around the 4.5 V reference (on 9 V), the output just stops. That is rail clipping: hard, and the same whatever the parts.",
      term: { word: "rail clipping", means: "an amplifier's output reaching its supply and going no further: the wave is cut flat at the rail." } },
    { say: "A diode passes almost nothing until the voltage across it nears its knee, then its current climbs about ten times for each 0.1 V more (silicon, about 0.6 V). So a diode across a signal holds that signal near its knee: it clamps it. Two diodes, one each way, clamp both halves.", figure: "iv-curve",
      term: { word: "clamp", means: "to hold a voltage from going past a limit. A diode clamps at its forward drop, Vf." } },
    { say: "Hard clipping: Q Dist's op-amp makes the wave big, then R4 (1 kΩ) feeds it to two 1N4148 diodes to the reference. Above about ±0.6 V the diodes take all the extra current through R4, and the wave is chopped flat with a sharp corner.",
      term: { word: "hard clipping", means: "a wave cut off sharply at a limit: here, diodes to the reference after the gain stage." } },
    { say: "Soft clipping: Q Drive puts the two diodes across its feedback resistor. While the output is small, the diodes are off and the gain is 1 + Rf/Rg. As the output nears their knee they start to conduct, and their resistance, falling as the current grows, sits across Rf: the gain falls bit by bit. The corner is round.",
      term: { word: "soft clipping", means: "the gain falling gradually as the wave grows, so the top is rounded, not cut. Here: diodes in the op-amp's feedback." } },
    { say: "Two matched diodes clip both halves alike (symmetric), so only odd harmonics come out: 3rd, 5th, 7th. Make the halves differ (two diodes one way and one the other, or a silicon diode against an LED) and even harmonics come in too: the 2nd is an octave up and sounds full." },
    { say: "The hardest clip is a square wave. Its harmonics are all odd and fall only as 1/n: the 3rd is a third of the first, the 5th a fifth. That slow fall is the buzz of hard clipping; a soft clip's harmonics fall away faster." },
    { say: "Swap the diodes and the clip moves. Germanium (1N34A) clamps near 0.3 V: quieter, and it starts clipping sooner. A red LED clamps near 1.8 V: louder and more open, and it needs more gain before it clips at all. Silicon sits between. Circuit Lab lets you swap them in the same socket." },
  ],
  maths: [
    { say: "What the gain stage asks for:", formula: math(V("asked"), o("="), v("G"), V("in")) },
    { say: "The current into the diodes through the series resistor, at the peak:", formula: math(v("I"), o("="), frac(row(V("op"), o("−"), sub(v("V"), up("f"))), sub(v("R"), n(4)))) },
    { say: "The diode's voltage at that current (Shockley turned round, with Is and n from Q Amp's models). Is is the diode's saturation current, the tiny leak it carries backwards; n, its ideality factor, says how far it is from the perfect diode (1 for perfect, nearer 2 for most); and V_T = kT/q, 25.85 mV at room temperature, is the thermal voltage. The diode-drop lesson (under “Why does that happen?” below) builds this equation:", formula: math(sub(v("V"), up("f")), o("="), v("n"), sub(v("V"), up("T")), ln(row(frac(v("I"), sub(v("I"), up("s")))))) },
    { say: "Soft clipping as a slope gain, the gain for a small change on top of the wave at that moment (not the whole wave's gain): a diode's slope resistance r_d = nV_T / I sits across Rf, so", formula: math(v("G"), o("="), n(1), o("+"), frac(row(R("f"), o("∥"), sub(v("r"), up("d"))), R("g")), o(","), sub(v("r"), up("d")), o("="), frac(row(v("n"), sub(v("V"), up("T"))), v("I"))) },
    { say: "A square wave of peak A: odd harmonics only, falling as 1/n:", formula: math(sub(v("b"), v("n")), o("="), frac(row(n(4), v("A")), row(v("n"), v("π"))), u(", n = 1, 3, 5, …")) },
  ],
  worked: {
    ask: "A guitar's 50 mV peak goes into Q Dist with Drive set for a gain of 100 (Rf = 99 kΩ over R2 = 1 kΩ), silicon diodes. What does the gain stage ask for, and what comes out at the diodes?",
    steps: [
      { say: "The gain stage asks for", formula: math(n(100), o("×"), n("0.05"), u("V"), o("="), n(5), u("V")) },
      { say: "It cannot give 5 V: the solver's op-amp stops at its ±4 V rail (a TL071 on 9 V stops near ±3 V). So the op-amp itself is clipping first." },
      { say: "The current into the diodes at the peak, guessing Vf ≈ 0.64 V:", formula: math(v("I"), o("="), frac(row(n(4), o("−"), n("0.64")), n(1000)), o("="), n("3.36"), u("mA")) },
      { say: "A 1N4148 in Q Amp's model has Is = 2.52 nA and n = 1.752, so nV_T = 1.752 × 25.85 mV = 45.3 mV:", formula: math(sub(v("V"), up("f")), o("="), n("0.0453"), o("×"), ln(row(frac(sci("3.36", -3), sci("2.52", -9)))), o("="), n("0.0453"), o("×"), n("14.10"), o("="), n("0.639"), u("V")) },
      { say: "That matches the guess. Our solver, running Q Dist's whole circuit (the board Q Amp plays), gives 0.640 V. Against what was asked:", formula: math(n(20), sub(up("log"), n(10)), frac(n("0.640"), n(5)), o("≈"), o("−"), n("17.9"), u("dB")) },
    ],
    answer: "It asks for 5 V and gets about 0.64 V: 17.9 dB less. Past the knee, the diodes, not the gain, set the level, and the wave is close to a square. More Drive makes it squarer and buzzier, hardly louder.",
  },
  problems: [
    { ask: "Swap the 1N4148s for germanium 1N34As (Is = 140 nA, n = 1.3). The op-amp still sits at 4 V. About what level comes out?", answer: "Guess 0.34 V: I = (4 − 0.34)/1000 = 3.66 mA. nV_T = 1.3 × 25.85 mV = 33.6 mV, and V = 0.0336 × ln(3.66 × 10⁻³ / 1.4 × 10⁻⁷) = 0.0336 × 10.17 ≈ 0.342 V. The solver gives 0.343 V: about half the silicon level." },
    { ask: "Now red LEDs (Q Amp's model: Is = 1 × 10⁻¹⁸ A, n = 2). What level, and how many dB louder than silicon?", answer: "Guess 1.83 V: I = (4 − 1.83)/1000 = 2.17 mA, and V = 2 × 0.02585 × ln(2.17 × 10⁻³ / 1 × 10⁻¹⁸) = 0.0517 × 35.31 ≈ 1.826 V. The solver gives 1.826 V, which is 20 log₁₀(1.826 / 0.639) ≈ 9.1 dB louder than silicon." },
    { ask: "Take Q Dist's output as a square wave of ±0.64 V. How big are its 1st and 3rd harmonics?", answer: "4 × 0.64/π ≈ 0.815 V and 4 × 0.64/(3π) ≈ 0.272 V: the 3rd is a third of the 1st, −9.5 dB." },
    { ask: "One silicon diode one way and one LED the other way. What does the wave look like, and which harmonics come out?", answer: "One half is clamped near 0.64 V, the other near 1.83 V: the halves differ, so even harmonics (2nd, 4th) join the odd ones." },
    { ask: "On our solver, Q Drive at Drive 5 puts out 0.27 V for 10 mV in, 0.41 V for 50 mV and 0.62 V for 200 mV. The input grew 20 times. How much did the output grow, and what does that say?", answer: "0.62 / 0.27 ≈ 2.3 times, about 7.2 dB for a 26 dB rise in. The gain falls as the wave grows: soft clipping. A hard clipper's output would barely move at all once clipping." },
  ],
  check: { say: "Open Circuit Lab and pick Q Dist. Click the trace at the diodes (D1 and D2) to put the scope there, and Play: the swing stops near ±0.6 V. Click the diodes and swap them to Germanium, then LED, and Play each time: about half the swing, then about three times it.", href: "/builder.html",
    then: { say: "Then open Q Dist's Analyse panel on Q Amp. The transfer curve goes flat near ±0.6 V, the harmonics are mostly odd ones, and the last plot shows the input level where the distortion passes 1%. Turn its Drive with the panel open and the plots are drawn again.", href: "/amp.html?analyse=dist" } },
  why: { say: "Why does a diode clamp where it does: about 0.6 V for silicon, 0.3 V for germanium, 1.8 V for a red LED? That is the diode's forward drop, one stop down.", lesson: "diode-drop" },
  gear: { say: "Q Dist clips hard (diodes to the reference after its op-amp), Q Drive soft (diodes in its feedback), and Q Fuzz does both: a ×2000 op-amp into soft diodes, then hard ones. Q Amp's heads clip in their 12AX7 stages instead.", href: "/amp.html" },
  canNow: "say where the diodes sit in a hard and a soft clipper, work out the level a diode clipper puts out, and say what germanium or an LED changes",
  readMore: [
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics (nonlinear circuits and diodes)", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits, Vol. III: Clipper circuits", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-3/clipper-circuits/" },
    { name: "Julius O. Smith, Physical Audio Signal Processing: soft clipping", href: "https://ccrma.stanford.edu/~jos/pasp/Soft_Clipping.html" },
  ],
};
