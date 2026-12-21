// Ground planes and return current (#7360, Boards A): current always comes back, the way it comes back changes with
// frequency, a slot in a plane, star ground against a plane in a pedal, ground loops between boxes and their hum, and
// a copper sheet's resistance. Runs on Q Dist's real ground net. One stop down: ground hum, the sound of a ground loop.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "ground-planes",
  path: "boards",
  title: "Ground planes and the way current comes back",
  minutes: 30,
  wonder: { figure: "return-path", say: "A trace carries current out, and the plane under it carries the same current back. Turn the frequency up and watch the return gather under the trace. Then cut a slot and watch it go the long way round." },
  steps: [
    { say: "Current goes round a loop. All the current that goes out along a trace comes back to where it started, by some other path. On a board, that path is the ground: a net, or a whole layer of copper.",
      term: { word: "return current", means: "the current that comes back to the source, through ground, after it has gone through the load." } },
    { say: "A ground plane is a layer, or a large area, of copper that is all on the ground net. Every part's ground pin goes straight down to it, so the return current has a wide, short path.", figure: "layer-stack",
      term: { word: "ground plane", means: "a large area of copper, often a whole layer, on the ground net." } },
    { say: "At low frequency, such as most audio, the return current takes the path of least resistance. In a plane, it spreads out and takes the short, wide way back, even if the trace went a long way round." },
    { say: "At high frequency, the return current takes the path of least inductance. That is the path that makes the smallest loop with the trace: right under it. So at high frequency, the return follows the trace.",
      term: { word: "inductance", means: "how much a loop of current fights a change in that current. A bigger loop has more inductance." } },
    { say: "Under a thin trace at a height h above the plane, the return current is densest right under the trace and falls off to each side. Half of it is within h of the line under the trace, and 80 % within 3h. On a 1.6 mm two-layer board, h is about 1.5 mm. This simple model treats the trace as a thin wire over a wide plane." },
    { say: "A slot is a cut in the plane: a gap in the copper. If a slot crosses under a trace, the return current cannot stay under the trace. It has to go round the end of the slot. The loop gets bigger, so its inductance goes up, and it sends out and picks up more noise. In the figure, a 30 mm slot takes the loop from 126 mm² to 353 mm²: nearly 3 times as big.", figure: "return-path",
      term: { word: "slot", means: "a long gap in a ground plane, from a cut, a row of holes or a trace that goes through the plane." } },
    { say: "Star ground is the other way to do it: each stage's ground goes on its own trace to one point. Then no stage's return current flows through another stage's ground. This works well at audio and is common in hand-wired pedals and amps.",
      term: { word: "star ground", means: "every ground connection runs on its own wire or trace to one shared point." } },
    { say: "Q Dist has no plane. Its ground net joins 13 pins with 181.1 mm of 0.15 mm trace. For a 9 V audio pedal with small currents this works. A board with fast logic, a clock or a microcontroller gains much more from a plane." },
    { say: "Copper has a resistance per square: any square of the same copper, of any size, has the same resistance from one edge to the opposite edge. That is because a bigger square is longer, but also wider by the same amount.",
      term: { word: "sheet resistance", means: "the resistance of one square of a thin layer, edge to edge, in ohms per square. It is the resistivity divided by the thickness." } },
    { say: "Ground loops happen between boxes. A pedal, an amp and a mixer each have a ground. When two boxes are joined by more than one ground path (the signal cable's shield and the mains earth, for example), those paths make a loop. A changing magnetic field from mains wiring and transformers, or a small difference between the two boxes' earth voltages, drives a current round that loop. That current goes through the shield, and its voltage drop adds to the signal.",
      term: { word: "ground loop", means: "two or more ground paths between the same boxes, which together make a loop that a current can go round." } },
    { say: "That current comes from the mains, so it is at the mains frequency: 50 Hz in most of the world, 60 Hz in North America and some other places. Power supplies that charge capacitors in short pulses add harmonics: 100 Hz or 120 Hz, and higher. That is the hum and the buzz.",
      term: { word: "harmonic", means: "a frequency that is a whole number times another: 100 Hz and 150 Hz are harmonics of 50 Hz." } },
  ],
  maths: [
    { say: "A sheet's resistance per square is its resistivity ρ divided by its thickness t:", formula: math(sub(v("R"), o("□")), o("="), frac(v("ρ"), v("t"))) },
    { say: "A trace of length L and width w is L/w squares long, so its resistance is:", formula: math(v("R"), o("="), sub(v("R"), o("□")), o("×"), frac(v("L"), v("w"))) },
    { say: "At high frequency, the share of the return current within a distance x either side of the line under the trace, for a trace at a height h:", formula: math(v("share"), o("="), frac(n(2), v("π")), v("arctan"), row(o("("), frac(v("x"), v("h")), o(")"))) },
    { say: "Where the return current changes from the wide path to the path under the trace: about where the loop's inductance L stops being small next to its resistance R. For a rough path of 3 mΩ and 30 nH:", formula: math(v("f"), o("≈"), frac(v("R"), row(n(2), v("π"), v("L"))), o("="), frac(row(sci("3", -3), u("Ω")), row(n(2), v("π"), o("×"), sci("30", -9), u("H"))), o("≈"), n(16), u("kHz")) },
  ],
  worked: {
    ask: "What is the resistance of one square of 35 µm copper? Then: 20 mA of return current goes along 30 mm of ground. How much voltage does it drop on a 0.15 mm trace, and on a 10 mm wide strip of plane?",
    steps: [
      { say: "Copper's resistivity is 1.68 × 10⁻⁸ Ω·m (pure copper at 20 °C). Divide by the thickness:", formula: math(sub(v("R"), o("□")), o("="), frac(row(sci("1.68", -8), u("Ω·m")), row(sci("35", -6), u("m"))), o("="), sci("4.8", -4), u("Ω"), o("="), n("0.48"), u("mΩ")) },
      { say: "The trace is 30 / 0.15 = 200 squares long:", formula: math(v("R"), o("="), n(200), o("×"), n("0.48"), u("mΩ"), o("="), n("96"), u("mΩ"), o(","), v("V"), o("="), n("0.02"), u("A"), o("×"), n("0.096"), u("Ω"), o("="), n("1.92"), u("mV")) },
      { say: "The strip of plane is 30 / 10 = 3 squares long:", formula: math(v("R"), o("="), n(3), o("×"), n("0.48"), u("mΩ"), o("="), n("1.44"), u("mΩ"), o(","), v("V"), o("="), n("0.02"), u("A"), o("×"), n("0.00144"), u("Ω"), o("≈"), n("29"), u("µV")) },
    ],
    answer: "About 0.48 mΩ per square. The 0.15 mm trace drops about 1.92 mV, and the 10 mm strip of plane about 29 µV: about 67 times less, for the same current. Any stage whose ground is on that trace sees its ground move by that much.",
  },
  problems: [
    { ask: "What is the sheet resistance of 70 µm (2 oz) copper?", answer: "1.68 × 10⁻⁸ / 70 × 10⁻⁶ = 2.4 × 10⁻⁴ Ω, about 0.24 mΩ per square: half that of 35 µm copper." },
    { ask: "At high frequency, what share of the return current is within h of the line under the trace? Within 3h?", answer: "(2/π) arctan(1) = (2/π)(π/4) = 0.5, so 50 %. (2/π) arctan(3) ≈ (2/π)(1.249) ≈ 0.795, so about 80 %." },
    { ask: "On a 1.6 mm two-layer board, h ≈ 1.5 mm. How wide a strip of plane carries about 80 % of a fast return current?", answer: "±3h = ±4.5 mm, so a strip about 9 mm wide, centred under the trace. Keep that strip free of slots." },
    { ask: "A ground loop hums in a room in Europe. At what frequency is the hum, and at what frequency is its second harmonic? And in the United States?", answer: "Europe: 50 Hz, second harmonic 2 × 50 = 100 Hz. United States: 60 Hz and 2 × 60 = 120 Hz." },
    { ask: "In the figure, how many times bigger does a 30 mm slot make the loop, from 126 mm² to 353 mm²?", answer: "353 / 126 ≈ 2.8 times. Inductance goes up with the loop's area, so the noise it sends and picks up goes up too." },
  ],
  check: { say: "Open Circuit Lab, pick Q Dist, go to Build it and switch to Bottom. Look for a large area of copper: there is none. Q Dist's ground is a net of 13 pins joined by traces, not a plane. Then click a ground trace: Circuit Lab does not put the scope on ground, because ground is the 0 V that every other net is measured from.", href: "/builder.html" },
  why: { say: "Why does a ground loop turn into a sound you hear? The loop's current makes a small voltage along a cable's shield. That voltage is added to the signal, and the amp makes it big along with the guitar. The next lesson down is the hum itself: where it comes from, and how a lifted ground or a transformer breaks the loop.", lesson: "ground-hum" },
  gear: { say: "Q Dist's ground net, and the sound wall's modules: each gets its ground on the ribbon's ground pins, with a 10 µF and a 100 nF on each supply rail.", href: "/builder.html" },
  canNow: "say where a return current goes at low and high frequency, work out a copper sheet's resistance, and say why ground loops hum",
  readMore: [
    { name: "MIT OpenCourseWare 8.02: Electricity and Magnetism (inductance)", href: "https://ocw.mit.edu/courses/8-02-physics-ii-electricity-and-magnetism-spring-2007/" },
    { name: "Analog Devices MT-031: Grounding data converters", href: "https://www.analog.com/media/en/training-seminars/tutorials/MT-031.pdf" },
    { name: "Rane: Sound system interconnection (ground loops)", href: "https://www.ranecommercial.com/legacy/note110.html" },
    { name: "Wikipedia: Ground loop (electricity)", href: "https://en.wikipedia.org/wiki/Ground_loop_(electricity)" },
    { name: "Wikipedia: Sheet resistance", href: "https://en.wikipedia.org/wiki/Sheet_resistance" },
  ],
};
