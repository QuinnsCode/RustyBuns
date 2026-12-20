// The tube output stage: Circuits advanced B (#7358). One stop down: how a vacuum tube amplifies (tube).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const Z = (s: string) => sub(v("Z"), up(s));
const N = (s: string) => sub(v("N"), up(s));
const V = (s: string) => sub(v("V"), up(s));
const I = (s: string) => sub(v("I"), up(s));

export const lesson: ConceptLesson = {
  id: "tube-output-stage",
  path: "ee",
  title: "The tube output stage and its transformer",
  minutes: 30,
  wonder: { figure: "tube-push-pull", say: "Two power tubes take turns pulling on a transformer. On their side: hundreds of volts and a fraction of an ampere. On the speaker's side: tens of volts and amperes." },
  steps: [
    { say: "Safety first. A tube amp holds hundreds of volts, enough to kill, and its big capacitors can keep that charge long after it is unplugged: minutes when bleeder resistors drain them, hours or even days when there are none or one has failed. This lesson explains how the stage works. It is not a repair guide: never open a tube amp's chassis unless you are trained to." },
    { say: "Power tubes work at high voltage and small current: Q Amp's run from a 450 V supply and idle at about 35 mA each. A speaker wants the opposite: for 100 W into 8 Ω, 28.3 V and 3.54 A. Wired straight to a speaker, a tube could hardly move it." },
    { say: "A transformer is two coils of wire on one iron core. An AC current in the first coil, the primary, makes a changing magnetic field in the core, and that field makes a voltage in the second coil, the secondary.",
      term: { word: "transformer", means: "two or more coils on one magnetic core. It passes AC power from one coil to the other and changes the voltage by the ratio of their turns. It does not pass DC." } },
    { say: "The voltage goes by the turns ratio: with 16 times as many turns on the primary, the secondary has 1/16 of the voltage and, as the power is the same, 16 times the current.",
      term: { word: "turns ratio", means: "the primary's turns divided by the secondary's, n = Np / Ns." } },
    { say: "So a load on the secondary looks bigger from the primary, by the square of the turns ratio: once for the voltage going up, once for the current going down. An 8 Ω speaker through a 16.4 : 1 transformer looks like about 2150 Ω to the tubes.",
      term: { word: "reflected impedance", means: "the impedance a load on the secondary looks like from the primary: the load times n²." } },
    { say: "Most tube power stages are push-pull: two tubes (or two pairs) on the two ends of the primary, with the supply, B+, on its centre tap. One tube pulls current through the top half while the other eases off, then they swap. The core sees the difference, so the two halves add up to one whole wave. The load the two plates see together, across the whole primary from one plate to the other, is the plate-to-plate load.", figure: "tube-push-pull",
      term: { word: "centre tap", means: "a connection to the middle of a coil. In a push-pull stage, B+ goes in at the centre tap and each tube's plate is on one end." } },
    { say: "To take turns, the two tubes' grids need the same signal, one of them upside down. A small tube stage before them, the phase inverter, makes the two copies.",
      term: { word: "phase inverter", means: "a stage that gives two copies of the signal, one inverted, to drive the two sides of a push-pull stage." } },
    { say: "The tubes are biased class AB: each idles at a small current and carries its half of the wave plus a little. The idle currents run in opposite directions through the two halves of the primary, so their DC cancels in the core." },
    { say: "Never run a tube amp with nothing on its speaker jack. With no load, the plates' current has nowhere to put its energy. The primary's inductance tries to keep the current flowing, and its voltage leaps up to thousands of volts. That can arc inside the transformer or a tube and destroy them.",
      term: { word: "inductance", means: "how much a coil opposes a change in its current, in henries (H). Stop a coil's current suddenly and it makes a large voltage, V = L·dI/dt." } },
    { say: "The secondary has taps: connections part way along it, one for each speaker impedance, often 4, 8 and 16 Ω. A mismatched load matters. A 16 Ω cab on the 8 Ω tap doubles the load the plates see, so they swing to their limit sooner and clip. A 4 Ω cab on the 8 Ω tap halves it, so the tubes pass more current and run hotter. That is why the jack has taps: pick the one that matches the cab." },
  ],
  maths: [
    { say: "The voltages and currents of an ideal transformer, with n = Np / Ns:", formula: math(frac(V("p"), V("s")), o("="), v("n"), o(","), frac(I("p"), I("s")), o("="), frac(n(1), v("n"))) },
    { say: "So the impedance goes as the square of the turns ratio:", formula: math(Z("p"), o("="), sup(v("n"), n(2)), Z("s"), o(","), v("n"), o("="), row(o("√"), frac(Z("p"), Z("s")))) },
    { say: "With n the ratio of turns:", formula: math(v("n"), o("="), frac(N("p"), N("s"))) },
    { say: "An ideal transformer loses nothing, so the power in is the power out:", formula: math(V("p"), I("p"), o("="), V("s"), I("s")) },
    { say: "A coil's voltage when its current changes: this is what an open speaker jack does to the primary.", formula: math(v("V"), o("="), v("L"), frac(row(v("d"), v("I")), row(v("d"), v("t")))) },
  ],
  worked: {
    ask: "Q Amp's power stage wants 4300 Ω plate to plate for one pair of tubes on the 8 Ω tap; the heads with two pairs (Q Lead 50 and Q Triple) share that, so they want 4300 / 2 = 2150 Ω. What turns ratio does the 8 Ω tap need, and at 100 W, what are the volts and amps on each side?",
    steps: [
      { say: "The impedance ratio, and its square root:", formula: math(v("n"), o("="), row(o("√"), frac(row(n(2150), u("Ω")), row(n(8), u("Ω")))), o("="), row(o("√"), n("268.75")), o("≈"), n("16.39")) },
      { say: "The speaker side at 100 W into 8 Ω:", formula: math(V("s"), o("="), row(o("√"), row(n(100), o("×"), n(8))), o("≈"), n("28.28"), u("V"), o(","), I("s"), o("="), frac(n("28.28"), n(8)), o("≈"), n("3.536"), u("A")) },
      { say: "The plate side, plate to plate:", formula: math(V("p"), o("="), n("28.28"), o("×"), n("16.39"), o("≈"), n("463.5"), u("V"), o(","), I("p"), o("="), frac(n("3.536"), n("16.39")), o("≈"), n("0.2157"), u("A")) },
      { say: "Check the power on the plate side: 463.5 V × 0.2157 A ≈ 100.0 W, the same as on the speaker side." },
      { say: "Check the load: 463.5 V / 0.2157 A ≈ 2149 Ω, the 2150 Ω the tubes want (the 1 Ω is rounding)." },
    ],
    answer: "A turns ratio of about 16.4 : 1. At 100 W, the plates see about 464 V RMS and 216 mA RMS from one end of the primary to the other; the speaker gets 28.3 V RMS and 3.54 A RMS. Simplification: an ideal transformer with no losses (a real one loses a few per cent in its wire and iron).",
  },
  problems: [
    { ask: "A 100 W head wants a plate-to-plate load of 2000 Ω, a round number many designs use. What turns ratio gives it from an 8 Ω speaker?", answer: "Zp / Zs = 2000 / 8 = 250, so n = √250 ≈ 15.8." },
    { ask: "Q Amp's heads with one pair of power tubes (Q Brit 3 and Q Clean T) want 4300 Ω on the 8 Ω tap. What is that tap's turns ratio?", answer: "4300 / 8 = 537.5, and √537.5 ≈ 23.2." },
    { ask: "A 16 Ω cab goes on the 8 Ω tap of a two-pair head (n ≈ 16.39). What load do the plates see?", answer: "Zp = n² × Zs = 268.75 × 16 = 4300 Ω, twice the 2150 Ω they want. For the same plate current the voltage swing doubles, so the plates reach their limit at a lower power and the amp clips sooner." },
    { ask: "What turns ratio does the head's 16 Ω tap need, to show the same 2150 Ω to the plates?", answer: "n = √(2150 / 16) = √134.4 ≈ 11.6. A transformer with taps has one primary and a secondary with connections at several points: fewer turns for 4 Ω, more for 16 Ω." },
    { ask: "A primary of 20 H carries 0.2 A. The speaker cable is pulled out and the current falls to zero in 1 ms. About what voltage does the coil make?", answer: "V = L·dI/dt = 20 × 0.2 / 0.001 = 4000 V. That is far past what the tubes and the transformer's insulation are built for, which is why an open jack can destroy them. (A real primary's inductance changes with the current, so this is an estimate.)" },
  ],
  check: { say: "Open Q Amp and look at the tubes drawn on the head's panel. Pick Q Brit 3: two power tubes, one push-pull pair, so its plates want 4300 Ω. Pick Q Triple: four, two pairs, so the same 8 Ω cab must look like 2150 Ω, and its transformer has a smaller turns ratio (16.4 instead of 23.2).", href: "/amp.html" },
  why: { say: "Why does a tube need hundreds of volts and pass so little current? Its electrons must cross an empty gap from a hot cathode, pulled by the plate against their own cloud of charge. That is how a vacuum tube amplifies, one stop down.", lesson: "tube" },
  gear: { say: "Every Q Amp head ends in a push-pull pair (or two) of power tubes on an output transformer with an 8 Ω tap, on a 450 V supply. Its simulation knows what a real amp does with no speaker: the plate voltage flies up and the amp is broken until it is rebuilt.", href: "/amp.html" },
  canNow: "explain why a tube amp needs an output transformer, work out its turns ratio, and say why it must never run without a load",
  readMore: [
    { name: "OpenStax University Physics 2: Transformers", href: "https://openstax.org/books/university-physics-volume-2/pages/15-6-transformers" },
    { name: "OpenStax University Physics 2: Self-inductance and inductors", href: "https://openstax.org/books/university-physics-volume-2/pages/14-2-self-inductance-and-inductors" },
    { name: "All About Circuits, Vol. II: Transformers", href: "https://www.allaboutcircuits.com/textbook/alternating-current/chpt-9/mutual-inductance-and-basic-operation/" },
    { name: "All About Circuits, Vol. III: Electron tubes", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-13/introduction-electron-tubes/" },
  ],
};
