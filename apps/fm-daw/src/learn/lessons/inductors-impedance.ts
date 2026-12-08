// Inductors and impedance: Circuit basics, second half (#7358). One stop down is capacitors and RC.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

const sqrt = (...inside: Parameters<typeof row>) => row(o("√"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "inductors-impedance",
  path: "ee",
  title: "Inductors, reactance and impedance",
  minutes: 30,
  wonder: { figure: "coil-resonance", say: "A coil's field grows and collapses, and the coil pushes back against each change. Then a guitar pickup and its cable: lengthen the cable and the peak slides down, and the tone gets darker." },
  steps: [
    { say: "A current in a wire makes a magnetic field around it. Wind the wire into a coil and the fields of all the turns add up, so a coil makes a much stronger field for the same current.",
      term: { word: "magnetic field", means: "the region around a current or a magnet where another current or magnet feels a force. It holds energy." } },
    { say: "To change the current, you must change the field, and a changing field through the turns makes a voltage in them. That voltage always pushes against the change. Start a current and the coil pushes back against it; stop it and the coil pushes to keep it going.",
      term: { word: "inductance", means: "how much voltage a coil makes for each ampere per second of change in its current, measured in henries (H). It also sets the energy the field holds: ½·L·I² for a current I." } },
    { say: "So a coil is the mirror of a capacitor. A capacitor passes change and blocks a steady voltage. A coil passes a steady current (apart from the small resistance of its wire) and fights change." },
    { say: "Switch a voltage on across a coil and a resistor. At the first instant the coil pushes back with all of the voltage, so the current starts at zero and climbs. As it climbs, it changes less and less, so the push back gets smaller. The time constant is L/R. Cut the current off with no path for it and the coil's push back can be hundreds of volts or more: that is the spark at a switch, and why a relay's coil has a diode across it." },
    { say: "With a sine wave, the voltage always changes, so a coil always pushes back. The faster the change, the more it pushes. Its opposition to the current is its reactance, 2πfL, and it grows with frequency. A capacitor's reactance is 1/(2πfC), and it falls with frequency. Both are in ohms.",
      term: { word: "reactance", means: "the opposition of a coil or a capacitor to an alternating current, in ohms (Ω). It changes with frequency, and the part stores energy instead of turning it into heat." } },
    { say: "A resistor's current is in step with its voltage. In a coil, the current lags: it reaches its peak a quarter of a cycle after the voltage does. In a capacitor, the current leads: it peaks a quarter of a cycle before the voltage.",
      term: { word: "phase", means: "where a wave is in its cycle. A quarter of a cycle is 90°." } },
    { say: "Most real parts have both resistance and reactance. Together they are the impedance. Because the reactance's part of the voltage peaks a quarter of a cycle away from the resistance's part, the two do not simply add: the size of the impedance is the square root of R² + X².",
      term: { word: "impedance", means: "the total opposition to an alternating current, resistance and reactance together, in ohms. Its size is √(R² + X²), and it changes with frequency." } },
    { say: "A coil and a capacitor together pass energy back and forth: from the coil's field to the capacitor's charge and back, like a swing. At one frequency their two reactances are the same size and cancel. There the circuit rings most easily. That frequency is 1/(2π√(LC)).",
      term: { word: "resonance", means: "the frequency where a coil's reactance and a capacitor's reactance are equal, so energy swings between them most easily." } },
    { say: "A guitar pickup is a coil: thousands of turns of very thin wire round a magnet. A typical single coil has about 2.5 H, with about 7 kΩ of wire resistance. Its cable adds capacitance: the core and the shield are two conductors with an insulator between, about 100 pF for each metre. The pickup and the cable resonate: there is a peak in the treble, and above it the highs fall away fast.", figure: "coil-resonance" },
    { say: "A longer cable has more capacitance, so the peak moves down and the tone gets darker. That is why a guitar sounds duller through 10 m of cable than through 3 m, and why a buffer pedal near the guitar helps. A buffer is a stage with a high input impedance and a low output impedance: it takes almost nothing from the pickup and drives the long cable for it." },
    { say: "The pickup is a source with a high impedance: at 3 kHz its coil alone is about 47 kΩ. Into an amp's 1 MΩ input it loses almost nothing. Into a 10 kΩ input it loses most of its highs, because the input is the small bottom part of a divider whose top grows with frequency.",
      term: { word: "source and load", means: "the source drives a signal, the load takes it. A load much higher in impedance than the source takes almost all of the signal." } },
  ],
  maths: [
    { say: "A coil's voltage v is its inductance L times the rate of change of its current:", formula: math(v("v"), o("="), v("L"), frac(row(v("d"), v("i")), row(v("d"), v("t")))) },
    { say: "The energy its field holds, and the time constant with a resistor R:", formula: math(v("E"), o("="), frac(n(1), n(2)), v("L"), sup(v("I"), n(2)), o(","), v("τ"), o("="), frac(v("L"), v("R"))) },
    { say: "The reactances of a coil and of a capacitor at the frequency f:", formula: math(sub(v("X"), v("L")), o("="), n(2), v("π"), v("f"), v("L"), o(","), sub(v("X"), v("C")), o("="), frac(n(1), row(n(2), v("π"), v("f"), v("C")))) },
    { say: "The size of an impedance with resistance R and reactance X (in series, X is X_L − X_C):", formula: math(o("|"), v("Z"), o("|"), o("="), sqrt(sup(v("R"), n(2)), o("+"), sup(v("X"), n(2)))) },
    { say: "Resonance: where X_L = X_C, so 2πfL = 1/(2πfC):", formula: math(sub(v("f"), n(0)), o("="), frac(n(1), row(n(2), v("π"), sqrt(v("L"), v("C"))))) },
    { say: "A source impedance Z_s into a load resistance R_load is a divider. The share that gets to the load:", formula: math(frac(sub(v("V"), u("load")), sub(v("V"), u("source"))), o("="), frac(sub(v("R"), u("load")), row(o("|"), sub(v("Z"), v("s")), o("+"), sub(v("R"), u("load")), o("|")))) },
  ],
  worked: {
    ask: "A 2.5 H pickup drives 500 pF of cable. Where is the resonance, and where does it go with 1000 pF? Then: at 3 kHz, how much of the pickup's voltage reaches a 1 MΩ amp input, and how much reaches a 10 kΩ input?",
    steps: [
      { say: "First, √(LC). 500 pF is 5 × 10⁻¹⁰ F:", formula: math(sqrt(v("L"), v("C")), o("="), sqrt(n("2.5"), u("H"), o("×"), sci("5", -10), u("F")), o("="), sqrt(sci("1.25", -9)), o("≈"), sci("3.536", -5), u("s")) },
      { say: "So the resonance is:", formula: math(sub(v("f"), n(0)), o("="), frac(n(1), row(n(2), v("π"), o("×"), sci("3.536", -5), u("s"))), o("="), frac(n(1), row(sci("2.221", -4), u("s"))), o("≈"), n("4.50"), u("kHz")) },
      { say: "Check it: at 4.50 kHz both reactances are the same, about 70.7 kΩ:", formula: math(sub(v("X"), v("L")), o("="), n(2), v("π"), o("×"), n(4500), o("×"), n("2.5"), o("≈"), n("70.7"), u("kΩ"), o(","), sub(v("X"), v("C")), o("="), frac(n(1), row(n(2), v("π"), o("×"), n(4500), o("×"), sci("5", -10))), o("≈"), n("70.7"), u("kΩ")) },
      { say: "Twice the capacitance, 1000 pF, divides f₀ by √2 ≈ 1.414: 4.50 kHz / 1.414 ≈ 3.18 kHz. The peak goes down and the tone gets darker." },
      { say: "Now the load. We leave the cable out here and take the pickup as its 2.5 H in series with its 7 kΩ of wire. At 3 kHz:", formula: math(sub(v("X"), v("L")), o("="), n(2), v("π"), o("×"), n(3000), u("Hz"), o("×"), n("2.5"), u("H"), o("≈"), n("47.1"), u("kΩ")) },
      { say: "Into 1 MΩ. The resistances add (7 + 1000 kΩ) and the reactance stays a quarter of a cycle away:", formula: math(frac(n(1000), sqrt(sup(n(1007), n(2)), o("+"), sup(n("47.1"), n(2)))), o("="), frac(n(1000), n("1008.1")), o("≈"), n("0.992")) },
      { say: "Into 10 kΩ:", formula: math(frac(n(10), sqrt(sup(n(17), n(2)), o("+"), sup(n("47.1"), n(2)))), o("="), frac(n(10), n("50.1")), o("≈"), n("0.200")) },
      { say: "The same 10 kΩ input at 100 Hz, where X_L is only 1.57 kΩ: 10 / √(17² + 1.57²) = 10 / 17.07 ≈ 0.586." },
    ],
    answer: "The resonance is near 4.5 kHz with 500 pF, and near 3.2 kHz with 1000 pF. At 3 kHz a 1 MΩ input gets 0.992 of the pickup's voltage (−0.07 dB), but a 10 kΩ input gets only 0.200 (−14 dB), while it still gets 0.586 at 100 Hz (−4.6 dB). The highs are lost far more than the lows, so a low input impedance makes the guitar sound dull, not just quieter.",
  },
  problems: [
    { ask: "What is the reactance of a 2.5 H pickup at 1 kHz?", answer: "X_L = 2πfL = 2π × 1000 Hz × 2.5 H ≈ 15 700 Ω, which is 15.7 kΩ." },
    { ask: "What is the reactance of 500 pF at 1 kHz? Is it larger or smaller than at 4.5 kHz?", answer: "X_C = 1/(2πfC) = 1 / (2π × 1000 × 5 × 10⁻¹⁰) = 1 / (3.14 × 10⁻⁶) ≈ 318 kΩ. Larger: a capacitor's reactance falls as the frequency rises, and at 4.5 kHz it is 70.7 kΩ." },
    { ask: "A short cable and the pickup's own winding make 250 pF. Where is the resonance with a 2.5 H pickup?", answer: "f₀ = 1 / (2π√(2.5 × 2.5 × 10⁻¹⁰)) = 1 / (2π × 2.5 × 10⁻⁵) = 1 / (1.571 × 10⁻⁴ s) ≈ 6.37 kHz. Half the 500 pF, so √2 times higher than 4.50 kHz." },
    { ask: "A 1 kΩ resistor is in series with a 2.5 H coil. What is the size of the impedance at 100 Hz?", answer: "X_L = 2π × 100 × 2.5 ≈ 1571 Ω. |Z| = √(1000² + 1571²) = √(1.000 × 10⁶ + 2.467 × 10⁶) = √(3.467 × 10⁶) ≈ 1862 Ω." },
    { ask: "The current in a 2.5 H coil rises by 1 mA in 1 ms. What voltage does the coil make?", answer: "v = L·di/dt = 2.5 H × (1 × 10⁻³ A / 1 × 10⁻³ s) = 2.5 H × 1 A/s = 2.5 V." },
    { ask: "Q Amp's board takes the guitar's own cable as 3 m: 150 pF + 3 × 100 pF. Where is the pickup's peak?", answer: "C = 150 + 300 = 450 pF. f₀ = 1 / (2π√(2.5 × 4.5 × 10⁻¹⁰)) = 1 / (2π × 3.354 × 10⁻⁵) ≈ 4.75 kHz. Q Amp's Tone line shows it as 4.7 kHz." },
  ],
  check: { say: "Open Q Amp and its Board. Put Q Fuzz, Q Dist and Q Phase on it and leave them switched off. Read the Tone line: each true-bypass pedal (one whose switch, when off, wires its input straight to its output) adds 30 cm of cable that the pickup must drive, and the run to the amp adds 3 m, so the metres go up and the kHz go down, by f₀ = 1/(2π√(LC)). From 3 m and 4.7 kHz, it goes to 6.9 m and 3.5 kHz, and the line warns you. Now switch Q Fuzz on: it drives the rest of the cable, and the Tone line jumps back to 3 m. A pedal with a buffer in it, such as Q Drive or Q Squeeze, drives the cable even when it is off, so it does not add any metres.", href: "/amp.html" },
  why: { say: "Why does a cable have capacitance, and why does a capacitor's reactance fall as the frequency rises? A cable's core and shield are a long, thin capacitor, and a capacitor's current is C·dv/dt. The capacitors lesson, one stop down, shows both.", lesson: "capacitors-rc" },
  gear: { say: "Q Amp's board plan works out this resonance for the cable before the first buffer (2.5 H, 100 pF a metre and 150 pF for the pickup and jack) and warns you when the highs fall below 3.5 kHz.", href: "/amp.html" },
  canNow: "work out a coil's and a capacitor's reactance, the size of an impedance and a resonance, and say why a long cable makes a guitar darker",
  readMore: [
    { name: "OpenStax University Physics 2: Inductance (self-inductance and inductors)", href: "https://openstax.org/books/university-physics-volume-2/pages/14-2-self-inductance-and-inductors" },
    { name: "OpenStax University Physics 2: Simple AC circuits (reactance)", href: "https://openstax.org/books/university-physics-volume-2/pages/15-2-simple-ac-circuits" },
    { name: "OpenStax University Physics 2: RLC series circuits with AC (impedance, resonance)", href: "https://openstax.org/books/university-physics-volume-2/pages/15-3-rlc-series-circuits-with-ac" },
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits: Reactance and impedance, inductive (free textbook)", href: "https://www.allaboutcircuits.com/textbook/alternating-current/chpt-3/ac-inductor-circuits/" },
  ],
};
