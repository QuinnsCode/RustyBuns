// What a compressor does: Sound and mixing (#8432). One stop down is the decibel.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, u, up, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "mix-comp",
  path: "mix",
  title: "What a compressor does",
  minutes: 25,
  wonder: { figure: "mix-comp", say: "Play the drums and pull the threshold down slowly. The loud moments shrink and the quiet ones stay. Then turn Make-up up: now the quiet ones are louder than they ever were." },
  steps: [
    { say: "A compressor turns the sound down when it gets loud, and lets go again when it doesn't. Picture a hand on the fader that is faster than yours and never gets tired.",
      term: { word: "compressor", means: "a device that lowers a sound's level while that level is over a set point." } },
    { say: "The threshold is that set point. Under it, nothing happens at all. On the figure's first plot the line runs straight up to the threshold and then bends.",
      term: { word: "threshold", means: "the level where a compressor starts to work, in dBFS." } },
    { say: "The ratio says how hard it holds what goes over. At 4:1, a sound that goes 4 dB over the threshold comes out only 1 dB over it. At 1:1 nothing changes. At 20:1 almost nothing gets past, and people call that a limiter.",
      term: { word: "ratio", means: "how many dB over the threshold go in for each dB that comes out." } },
    { say: "It can't react at once. Attack is how long it takes to turn down, release is how long it takes to let go. Those two decide how a compressor feels, and the next lesson is about them.",
      term: { word: "attack and release", means: "how fast a compressor turns down when the level goes over the threshold, and how fast it comes back after." } },
    { say: "Everything so far makes the part quieter. Make-up is a plain volume knob after it. It brings the whole part back up, and the quiet moments come up with it. That is why a compressor is said to make things louder.",
      term: { word: "make-up", means: "gain after a compressor that gives back the level it took." } },
    { say: "Try this on the figure: with a 10 ms attack, the readout says the peak hardly moves but the average falls. The first click of each drum is over before the compressor has turned down. So the hits stand out more than before, not less." },
    { say: "Not every compressor has these knobs. Ours, the Leveler, has two: Squeeze and Level. It has no threshold, no ratio, no attack and no release to set. A small light and a part that feels the light choose them for you, and the louder you drive it, the more it holds." },
    { say: "Don't use one because you think you should. Ask what is wrong first: does a part jump out and then vanish? Then a compressor can help. If the part already sits still, leave it alone." },
  ],
  maths: [
    { say: "Over the threshold T, a level L comes out at (all in dB, with ratio R):", formula: math(sub(v("L"), up("out")), o("="), v("T"), o("+"), frac(row(v("L"), o("−"), v("T")), v("R"))) },
    { say: "So this much is taken off:", formula: math(up("off"), o("="), o("("), v("L"), o("−"), v("T"), o(")"), o("×"), o("("), n(1), o("−"), frac(n(1), v("R")), o(")")) },
    { say: "Make-up M is added at the end, to loud and quiet alike:", formula: math(up("heard"), o("="), sub(v("L"), up("out")), o("+"), v("M")) },
  ],
  worked: {
    ask: "The threshold is at −20 dBFS and the ratio is 4:1. One hit reaches −8 dBFS and a soft one −26 dBFS. How loud do they come out? How far apart were they, and how far apart are they now?",
    steps: [
      { say: "The loud hit is this far over the threshold:", formula: math(o("−"), n(8), o("−"), o("("), o("−"), n(20), o(")"), o("="), n(12), u("dB")) },
      { say: "At 4:1 that becomes:", formula: math(frac(row(n(12), u("dB")), n(4)), o("="), n(3), u("dB")) },
      { say: "So it comes out at:", formula: math(o("−"), n(20), o("+"), n(3), o("="), o("−"), n(17), u("dBFS")) },
      { say: "The soft one is under the threshold. It is not touched and stays at −26 dBFS. Before, they were this far apart:", formula: math(o("−"), n(8), o("−"), o("("), o("−"), n(26), o(")"), o("="), n(18), u("dB")) },
      { say: "And now:", formula: math(o("−"), n(17), o("−"), o("("), o("−"), n(26), o(")"), o("="), n(9), u("dB")) },
    ],
    answer: "The loud hit comes out at −17 dBFS, 9 dB lower. The soft one doesn't change. They were 18 dB apart and are now 9 dB apart. With 9 dB of make-up the loud hit is back where it was, and the soft one is 9 dB louder.",
  },
  problems: [
    { ask: "A sound sits at −30 dBFS, the threshold is −20 dBFS and the ratio is 20:1. How much is taken off?", answer: "Nothing. It never reaches the threshold, so the ratio doesn't matter." },
    { ask: "The same settings, but the sound is at −10 dBFS. Where does it come out?", answer: "It is 10 dB over. 10 / 20 = 0.5, so it comes out at −19.5 dBFS." },
    { ask: "On the figure, set the ratio to 1:1. What does the readout say is taken off?", answer: "0.0 dB, wherever the threshold is. At 1:1, each dB in is a dB out." },
    { ask: "By the rule, a peak of −5.6 dBFS with the threshold at −20 and 4:1 comes out at −16.4 dBFS. With a 10 ms attack the figure says −5.9. Who is right?", answer: "Both. The rule is for a level that holds still. A drum's first click is shorter than the attack, so most of it gets through before the compressor has turned down." },
    { ask: "You switch a compressor on and the part sounds better. What do you check first?", answer: "That it isn't only louder. Turn the make-up down until on and off are equally loud, then compare again." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play. Click the Snare, open the Stack tab, press +, and pick Leveler under Studio effects. Turn Squeeze to 5: the snare gets quieter. Turn Level up until it is as loud as before, then switch the Leveler off and on. The hit stands out more against its own tail. The Leveler has no threshold, ratio, attack or release to set: Squeeze is how hard you drive it, and Level is the make-up.",
    href: "/desk",
  },
  why: { say: "Why does everything here count in dB? Because a ratio of levels turns into a plain subtraction. That is one stop down.", lesson: "decibels" },
  gear: { say: "Q Amp's floor has a compressor pedal too. Guitar players use it to make a plucked note hang on longer. Press Analyse above it to see its curve.", href: "/amp.html" },
  canNow: "say what threshold, ratio, attack, release and make-up do, and work out how much a compressor takes off",
  readMore: [
    { name: "Miller Puckette, UC San Diego: Envelope following", href: "https://msp.ucsd.edu/techniques/latest/book-html/node153.html" },
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
    { name: "OpenStax College Physics 2e: Sound intensity and sound level", href: "https://openstax.org/books/college-physics-2e/pages/17-3-sound-intensity-and-sound-level" },
  ],
};
