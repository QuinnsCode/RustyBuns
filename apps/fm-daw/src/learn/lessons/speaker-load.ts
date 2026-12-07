// The speaker as a load: Circuits advanced B (#7358). One stop down: a coil's impedance (inductors-impedance).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const Z = (s: string) => sub(v("Z"), up(s));
const R = (s: string) => sub(v("R"), up(s));
const Q = (s: string) => sub(v("Q"), up(s));
const L = (s: string) => sub(v("L"), up(s));

export const lesson: ConceptLesson = {
  id: "speaker-load",
  path: "ee",
  title: "The speaker as a load",
  minutes: 30,
  wonder: { figure: "speaker-impedance", say: "An \"8 Ω\" speaker is 8 Ω at almost no frequency. Sweep from 20 Hz to 20 kHz and watch the load the amp really sees." },
  steps: [
    { say: "So far we have drawn the speaker as an 8 Ω resistor. It is a good first picture, but a speaker is a coil of wire in a magnet, fixed to a cone on springs. Its opposition to AC changes with the frequency.",
      term: { word: "impedance", means: "a part's opposition to AC current at a given frequency, in ohms (Ω): the AC voltage across it divided by the AC current through it. For a resistor it is its resistance at every frequency." } },
    { say: "The voice coil is a length of copper wire. Its DC resistance, Re, is the lowest the impedance gets. For an \"8 Ω\" speaker it is usually about 6 to 7 Ω.",
      term: { word: "voice coil", means: "the coil of wire on the back of the cone, sitting in the magnet's gap. The amp's current through it makes the force that moves the cone." } },
    { say: "The cone on its springs has a frequency where it moves most easily: its resonance, Fs. There, a small current makes a large motion. A coil moving in a magnet makes a voltage back against the amp, so near Fs the speaker takes little current: its impedance rises to a peak, often many times Re.",
      term: { word: "resonance (Fs)", means: "the frequency at which the cone, its suspension and the air it carries move most freely. Below Fs the speaker gives little sound." } },
    { say: "Above the peak the impedance falls back to a floor a little above Re. Then, at high frequencies, it rises again: the voice coil is a coil, and a coil's impedance grows with the frequency.", figure: "speaker-impedance",
      term: { word: "inductance", means: "a coil's opposition to a change in current. Its impedance is 2πfL: twice the frequency, twice the impedance." } },
    { say: "So \"8 Ω\" is a nominal number: about where the floor above the resonance sits. A maker picks it so an amp can treat the speaker as about 8 Ω over most of the music.",
      term: { word: "nominal impedance", means: "the round number a speaker is rated at (4, 8 or 16 Ω), near its lowest impedance above resonance. Not its value at every frequency." } },
    { say: "Speakers in series add: two 8 Ω speakers in series are 16 Ω. Speakers in parallel share the current, and their reciprocals add: two 8 Ω speakers in parallel are 4 Ω." },
    { say: "A four-speaker cab can wire two series pairs in parallel. Four 16 Ω speakers: each pair is 32 Ω, and two 32 Ω in parallel are 16 Ω. The cab shows the same impedance as one speaker, and each speaker gets a quarter of the power.",
      term: { word: "series-parallel", means: "groups of speakers in series, and the groups in parallel. With equal speakers in a square (2 × 2, 4 × 4), the total equals one speaker's impedance." } },
    { say: "An amp's output transformer has taps for 4, 8 and 16 Ω. Put the cab, or the cabs together, on the tap that matches the total. A transistor amp has no taps but a lowest load it is rated for, often 4 Ω or 2 Ω: below it, too much current flows." },
    { say: "Players who want a loud amp's sound at low volume use a load box: it stands in for the speaker and turns the amp's power into heat. A plain resistor load is 8 Ω at every frequency. A reactive load adds coils and capacitors so the amp sees a speaker's curve, peak and rise, and so its tone stays the same.",
      term: { word: "load box", means: "a box that takes the place of a speaker on an amp's output and turns its power into heat. Resistive: a big resistor. Reactive: a network shaped like a speaker's impedance." } },
    { say: "All of that power is heat. At 100 W into 8 Ω, the load box takes 28.3 V and 3.54 A, the same as a speaker, and must get rid of 100 W, the heat of a bright old light bulb, steadily. That needs resistors rated well over 100 W on a heatsink, often with a fan." },
  ],
  maths: [
    { say: "Speakers in series, and in parallel:", formula: math(Z("series"), o("="), sub(v("Z"), n(1)), o("+"), sub(v("Z"), n(2)), o(","), frac(n(1), Z("parallel")), o("="), frac(n(1), sub(v("Z"), n(1))), o("+"), frac(n(1), sub(v("Z"), n(2)))) },
    { say: "A coil's impedance grows with the frequency:", formula: math(sub(v("Z"), up("L")), o("="), n(2), v("π"), v("f"), v("L")) },
    { say: "Well above the resonance, the voice coil's resistance and inductance together (they are at right angles, so they add like the sides of a right triangle):", formula: math(row(o("|"), v("Z"), o("|")), o("≈"), row(o("√"), row(sup(R("e"), n(2)), o("+"), sup(row(o("("), n(2), v("π"), v("f"), L("e"), o(")")), n(2))))) },
    { say: "The peak at Fs, from the speaker's electrical and mechanical Q (how sharp the resonance is, from the coil and from the suspension), with 1/Qts = 1/Qes + 1/Qms:", formula: math(Z("max"), o("="), R("e"), row(o("("), n(1), o("+"), frac(Q("ms"), Q("es")), o(")"))) },
  ],
  worked: {
    ask: "The 8\" full-range driver in our speaker plans (packages/gear/src/plans.ts) has Re = 6.8 Ω, Fs = 42 Hz and Qts = 0.27. Its sheet in our plans gives no Qms or coil inductance, so take Qms = 5 and Le = 0.5 mH, typical values. How high is its peak at 42 Hz, and what is its impedance at 10 kHz?",
    steps: [
      { say: "First Qes, from 1/Qts = 1/Qes + 1/Qms:", formula: math(frac(n(1), Q("es")), o("="), frac(n(1), n("0.27")), o("−"), frac(n(1), n(5)), o("="), n("3.704"), o("−"), n("0.200"), o("="), n("3.504"), o(","), Q("es"), o("≈"), n("0.2854")) },
      { say: "The peak at Fs:", formula: math(Z("max"), o("="), n("6.8"), o("×"), row(o("("), n(1), o("+"), frac(n(5), n("0.2854")), o(")")), o("="), n("6.8"), o("×"), n("18.52"), o("≈"), n("125.9"), u("Ω")) },
      { say: "The coil at 10 kHz:", formula: math(n(2), v("π"), o("×"), n(10000), u("Hz"), o("×"), n("0.0005"), u("H"), o("≈"), n("31.42"), u("Ω")) },
      { say: "Together with Re, at right angles:", formula: math(row(o("|"), v("Z"), o("|")), o("≈"), row(o("√"), row(sup(n("6.8"), n(2)), o("+"), sup(n("31.42"), n(2)))), o("="), row(o("√"), row(n("46.24"), o("+"), n("987.2"))), o("="), row(o("√"), n("1033.4")), o("≈"), n("32.1"), u("Ω")) },
      { say: "The figure's full model, with the cone's motion in too, gives 32.0 Ω at 10 kHz and a floor of 6.83 Ω near 580 Hz." },
    ],
    answer: "About 126 Ω at 42 Hz, about 32 Ω at 10 kHz, and close to 6.8 Ω in between: an \"8 Ω\" speaker spans 6.8 to 126 Ω, more than 18 to 1. Simplifications: a speaker in free air (a cabinet moves and changes the peak), an assumed Qms and Le, and a coil drawn as a perfect inductor (a real voice coil's rise is gentler, as the iron around it loses energy).",
  },
  problems: [
    { ask: "Two of our 8 Ω guitar cabs go on one head. What load does the head see with them in parallel? And in series?", answer: "Parallel: 1 / (1/8 + 1/8) = 1 / 0.25 = 4 Ω. Series: 8 + 8 = 16 Ω. Our gear list rates the head at 100 W into 8 Ω or 4 Ω, so parallel goes on the 4 Ω tap." },
    { ask: "Four 16 Ω speakers in a 4x12 cab are wired series-parallel. What is the cab's impedance, and what power does each speaker get when the cab takes 100 W?", answer: "Each series pair is 16 + 16 = 32 Ω; two 32 Ω in parallel are 1 / (1/32 + 1/32) = 16 Ω. The four are equal, so each gets 100 / 4 = 25 W." },
    { ask: "Our skeletal mid-high horns are 16 Ω each (packages/gear/src/catalog.ts). Two on one amp channel in parallel: what does the channel see?", answer: "1 / (1/16 + 1/16) = 16 / 2 = 8 Ω." },
    { ask: "Two 8 Ω cabs in parallel (4 Ω) go on the 8 Ω tap of a 100 W tube head whose plates want 2150 Ω on that tap (turns ratio² = 268.75). What do the plates see?", answer: "268.75 × 4 = 1075 Ω, half what they want. The tubes pass more current for the same voltage and run hotter. Move the cabs to the 4 Ω tap." },
    { ask: "A resistive load box takes 100 W from a head into 8 Ω. What are the voltage and current, and what is the least power rating you would give its resistor?", answer: "V = √(100 × 8) ≈ 28.3 V RMS, I = 28.3 / 8 ≈ 3.54 A RMS. Good practice is to stay at half the rating or less, so 200 W or more, on a heatsink." },
    { ask: "At what frequency does a 0.5 mH voice coil's inductance alone reach 6.8 Ω, the coil's resistance?", answer: "2πfL = 6.8, so f = 6.8 / (2π × 0.0005) = 6.8 / 0.003142 ≈ 2164 Hz, about 2.2 kHz. Above that the inductance is the bigger part, and the impedance climbs." },
  ],
  check: { say: "Open Q Amp and find the patch under the amp. The head's speaker jack goes to the cab by a speaker cable: that cable carries the 28.3 V and 3.54 A of a full 100 W. Drag its plug out of the head and play: the page goes silent, because nothing now reaches a speaker. (Q Amp's power stage, packages/gear/src/circuit/power.ts, models what a real tube amp would do with that open jack: the plate voltage flies up.) Plug it back in.", href: "/amp.html" },
  why: { say: "Why does a coil's impedance rise with the frequency, and why is it at right angles to its resistance? That is how capacitors and inductors oppose AC, one stop down.", lesson: "inductors-impedance" },
  gear: { say: "In our gear list, the guitar cab is an 8 Ω 4x12 rated 240 W and the head gives 100 W into 8 or 4 Ω; the PA's skeletal horns are 16 Ω and most of its passive boxes 8 Ω. Q Amp's power stage reads the ohms on its speaker jack: a mismatch changes how soon it clips (power.ts).", href: "/amp.html" },
  canNow: "read a speaker's impedance curve, work cabs in series and parallel, match a tap and size a load box",
  readMore: [
    { name: "OpenStax University Physics 2: AC circuits (reactance and impedance)", href: "https://openstax.org/books/university-physics-volume-2/pages/15-2-simple-ac-circuits" },
    { name: "OpenStax University Physics 2: Resonance in an AC circuit", href: "https://openstax.org/books/university-physics-volume-2/pages/15-5-resonance-in-an-ac-circuit" },
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits, Vol. II: Reactance and impedance", href: "https://www.allaboutcircuits.com/textbook/alternating-current/chpt-3/ac-inductor-circuits/" },
  ],
};
