// Ground and hum: Circuit basics, second half (#7358). One stop down is voltage and current. The ground-planes lesson
// links down to this one ("where the hum comes from, and how a lifted ground or a transformer breaks the loop").
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "ground-hum",
  path: "ee",
  title: "Ground, ground loops and hum",
  minutes: 30,
  wonder: { figure: "ground-loop", say: "An amp and a desk, joined twice: by the cable's shield and by the mains earth. The loop lights up, a mains current runs round it, and its hum sits on the guitar. Break the loop the safe way and the hum drops." },
  steps: [
    { say: "A voltage is always between two points. In a circuit we choose one point and call it 0 V. Every other voltage is measured from it. That point is the ground.",
      term: { word: "signal ground", means: "the 0 V point of a circuit, which every signal voltage is measured from. In most pedals it is the battery's − end and the sleeve of each jack." } },
    { say: "Mains gear has a second ground with a different job. The earth pin of the mains plug ties the metal case to the earth wire of the building. If a live wire comes loose inside and touches the case, a large current flows down the earth wire at once and the fuse or breaker cuts the power. Without it, the case stays live, and the next person to touch it gets the shock.",
      term: { word: "mains safety earth", means: "the earth wire in a mains plug that ties the metal case to the building's earth. It is there to save lives." } },
    { say: "Safety first, and said plainly: never cut, tape over or lift the mains safety earth of an amp or of any mains gear, and never use a plug adapter that leaves it off. Not to stop a hum, not for a minute. Every safe fix for hum in this lesson is on the signal side." },
    { say: "In most mains gear the signal ground is tied to the case, so it is tied to the safety earth too. Now join an amp and a desk with a shielded cable. The shield ties their two grounds together, and the mains earth ties them together a second way, through the building's wiring. Two paths between the same two boxes make a closed loop.",
      term: { word: "ground loop", means: "a closed loop made when two pieces of gear are joined by more than one ground path, for example a cable's shield and the mains earth." } },
    { say: "Something drives a current round that loop. The earths of two wall sockets are not at exactly the same voltage: small currents in the building's wiring make a few millivolts to a fraction of a volt between them. And the mains wires make changing magnetic fields; a changing field through a loop makes a voltage round it, the same way it does in a coil." },
    { say: "The loop current flows along the cable's shield. The shield has a small resistance, so the current makes a small voltage along it, by Ohm's law. That voltage sits between the amp's ground and the desk's ground, so the desk sees it added to the signal. The desk's gain makes it big, together with the guitar.", figure: "ground-loop" },
    { say: "Mains power swings at 50 Hz in most of the world and at 60 Hz in most of the Americas, so the hum is a low, smooth tone at 50 or 60 Hz. A buzz is harsher. A rectifier (the part of a power supply that turns AC into DC) draws its current in short pulses near the peaks of the mains, and a light dimmer chops each half of the wave. Both make currents at whole multiples of the mains frequency, and those harmonics are what you hear as buzz.",
      term: { word: "harmonics", means: "frequencies at whole multiples of a base frequency: for 50 Hz mains, 100 Hz, 150 Hz, 200 Hz and on." } },
    { say: "A single-coil pickup is a coil, so it is also an antenna for mains fields: a changing field from a transformer or a dimmer makes a hum voltage in its turns. A humbucker has two coils, wound in opposite directions, with their magnets the other way round. The hum makes equal and opposite voltages in the two coils, so they cancel. The string's signal is flipped twice, by the winding and by the magnet, so the two coils' signals add.",
      term: { word: "humbucker", means: "a pickup of two coils whose hum voltages cancel and whose string signals add." } },
    { say: "A balanced line uses the same idea. It carries the signal on two wires, one a copy of the other turned upside down. Noise that gets in reaches both wires nearly equally. The receiver takes the difference of the two wires: the signal doubles, and the noise both wires share cancels.",
      term: { word: "common mode", means: "a voltage that is the same on both wires of a pair. A balanced receiver throws it away." } },
    { say: "A shield is a conductor round the signal wire, tied to ground. It catches electric fields, such as from a light dimmer's wires, and takes them to ground. It does little against a low-frequency magnetic field, so for mains hum, keep loops small and twist the pairs." },
    { say: "To stop a ground loop, break it on the signal side. A DI box (a small box that turns a guitar's signal into a balanced line for the desk) has a ground-lift switch: it opens the shield at one end, so the loop has no copper path round it. An isolating transformer passes the signal as a magnetic field, with no wire between its two sides. Or plug everything into one outlet strip, so both earths meet at one point and there is almost nothing to drive the loop. Each fix keeps the mains safety earth on every box." },
  ],
  maths: [
    { say: "The hum is the loop current I through the shield's resistance R, by Ohm's law:", formula: math(sub(v("V"), u("hum")), o("="), v("I"), sub(v("R"), u("shield"))) },
    { say: "How far the hum is below the signal, in decibels:", formula: math(v("L"), o("="), n(20), u("log₁₀"), o("("), frac(sub(v("V"), u("hum")), sub(v("V"), u("signal"))), o(")")) },
    { say: "A balanced line: the signal s goes on one wire and −s on the other, and both pick up the same noise n. The receiver takes the difference:", formula: math(o("("), v("s"), o("+"), v("n"), o(")"), o("−"), o("("), o("−"), v("s"), o("+"), v("n"), o(")"), o("="), n(2), v("s")) },
    { say: "A humbucker: each coil gives the string's signal s, and hum h of opposite sign. In series:", formula: math(o("("), v("s"), o("+"), v("h"), o(")"), o("+"), o("("), v("s"), o("−"), v("h"), o(")"), o("="), n(2), v("s")) },
    { say: "Buzz is made of harmonics of the mains frequency f, at whole multiples k of it:", formula: math(sub(v("f"), v("k")), o("="), v("k"), v("f"), o(","), v("k"), o("="), n(1), o(","), n(2), o(","), n(3), o(","), o("…")) },
  ],
  worked: {
    ask: "A ground loop drives 10 mA round the shield of a guitar cable, and the shield has 0.1 Ω of resistance. The guitar gives 100 mV. How big is the hum, and how far below the guitar is it? Then the DI box's ground lift is pressed. What is the hum now?",
    steps: [
      { say: "The hum, by Ohm's law. 10 mA is 0.010 A:", formula: math(sub(v("V"), u("hum")), o("="), n("0.010"), u("A"), o("×"), n("0.1"), u("Ω"), o("="), n("0.001"), u("V"), o("="), n(1), u("mV")) },
      { say: "Against the guitar: 1 mV / 100 mV = 0.01, so the hum is 1 % of the signal. In decibels:", formula: math(n(20), u("log₁₀"), o("("), n("0.01"), o(")"), o("="), n(20), o("×"), o("("), o("−"), n(2), o(")"), o("="), o("−"), n(40), u("dB")) },
      { say: "The amp's gain makes both bigger by the same amount, so the hum stays 40 dB down. In a loud part you will not hear it. In a quiet part, or between songs, you will." },
      { say: "Why the lift works. With the lift pressed, the shield is open at the DI box's end. The voltage between the two grounds is still there (10 mA × 1 Ω = 10 mV, if we take the closed loop as about 1 Ω). But with the loop open it drives almost no current through the shield. What is left reaches the desk as common mode: the DI box's transformer, or its balanced output, puts it on both wires of the balanced line equally, and the desk's receiver takes the difference, so it throws it away." },
      { say: "How much smaller? Take, as an example value and not a law, the lifted loop as 1 kΩ instead of about 1 Ω. A real loop's impedance also has inductance. Then the current is about 1000 times smaller, 10 µA:", formula: math(sub(v("V"), u("hum")), o("="), row(n("0.000010"), u("A")), o("×"), n("0.1"), u("Ω"), o("="), n(1), u("µV"), o(","), n(20), u("log₁₀"), o("("), frac(row(n(1), u("µV")), row(n(100), u("mV"))), o(")"), o("="), o("−"), n(100), u("dB")) },
    ],
    answer: "The hum is 1 mV, 1 % of the guitar, which is 40 dB down: you hear it when the band is quiet. With the ground lift pressed, the loop is open and what is left is common mode, which the balanced line rejects: with our example 1 kΩ the hum falls to about 1 µV, 100 dB down, below anything you can hear, and every box still has its mains safety earth.",
  },
  problems: [
    { ask: "A worse loop drives 50 mA through the same 0.1 Ω shield. How big is the hum, and how far below a 100 mV guitar is it?", answer: "V = IR = 0.050 A × 0.1 Ω = 0.005 V, which is 5 mV. 20 log₁₀(5 / 100) = 20 log₁₀(0.05) ≈ 20 × (−1.301) ≈ −26 dB." },
    { ask: "In a room on 60 Hz mains, at what frequencies are the first three harmonics above the hum itself?", answer: "f_k = k × 60 Hz: 2 × 60 = 120 Hz, 3 × 60 = 180 Hz and 4 × 60 = 240 Hz. A full-wave rectifier's pulses come twice in each cycle, at 120 Hz, which is why buzz is often strong there." },
    { ask: "A balanced line carries +50 mV on one wire and −50 mV on the other, and both wires pick up 20 mV of hum. What comes out of the receiver?", answer: "(50 + 20) − (−50 + 20) = 70 − (−30) = 100 mV of signal, and 20 − 20 = 0 mV of hum." },
    { ask: "Each coil of a humbucker gives 100 mV of string signal and 2 mV of hum, but one coil has 10 % fewer turns. How much hum is left?", answer: "The weaker coil makes 2 mV × 0.9 = 1.8 mV of hum. The two cancel down to 2 − 1.8 = 0.2 mV. The signal is about 100 + 90 = 190 mV, so the hum is 20 log₁₀(0.2 / 190) ≈ −60 dB, against 20 log₁₀(2 / 100) ≈ −34 dB for one coil." },
    { ask: "An amp hums when it is plugged into the desk. Which of these are safe: cut the earth pin off the amp's plug; press the ground lift on the DI box; plug the amp and the desk into one outlet strip?", answer: "The ground lift and the one strip are safe: both break the loop on the signal side, or take away what drives it. Cutting the earth pin is never safe: if a fault makes the amp's case live, nothing then cuts the power, and the next person to touch the case or the strings gets the shock." },
  ],
  check: { say: "Open Q Amp and its Board. Put Q Germ and one other pedal on it. Pick the 9 V brick, 5 outs (its outlets share one ground), then the Isolated, 8 outs supply (each outlet on its own). On the brick, every pedal's ground is joined twice, through its patch cables and through the supply, so a real board is full of small loops. The Power line also shows a warning, with the pedals on or off: Q Germ is positive ground, so on a shared ground it shorts the others. On the isolated supply, the warning goes away, and so do the loops.", href: "/amp.html" },
  why: { say: "Why is a voltage always between two points, so that a circuit needs a ground to measure from? A voltage is the energy each coulomb gets or gives between two points. The voltage and current lesson, one stop down, starts there.", lesson: "voltage-current" },
  gear: { say: "Q Amp's board supplies: a 9 V brick whose outlets share one ground, and two isolated supplies whose outlets are each on their own. And Qollab Studio's model of a stage line has a DI box: the amp's earth and the desk's are two sockets apart, with 0.3 V at 60 Hz between them, and the DI's ground lift breaks the loop.", href: "/amp.html" },
  canNow: "say what ground and the mains safety earth are, work out a ground loop's hum in dB, and break a loop the safe way",
  readMore: [
    { name: "OpenStax University Physics 2: Household wiring and electrical safety", href: "https://openstax.org/books/university-physics-volume-2/pages/10-6-household-wiring-and-electrical-safety" },
    { name: "OpenStax University Physics 2: Faraday's law (a changing field makes a voltage)", href: "https://openstax.org/books/university-physics-volume-2/pages/13-1-faradays-law" },
    { name: "MIT OpenCourseWare 8.02: Electricity and Magnetism", href: "https://ocw.mit.edu/courses/8-02-physics-ii-electricity-and-magnetism-spring-2007/" },
    { name: "All About Circuits: Electrical safety (free textbook)", href: "https://www.allaboutcircuits.com/textbook/direct-current/chpt-3/safe-circuit-design/" },
    { name: "Analog Devices MT-031: Grounding data converters", href: "https://www.analog.com/media/en/training-seminars/tutorials/MT-031.pdf" },
  ],
};
