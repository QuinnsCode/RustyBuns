// Pan and width: Sound and mixing (#8185). One stop down is Ohm's law (power goes as the voltage squared, so the middle sits 3 dB down).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "mix-pan",
  path: "mix",
  title: "Pan and width",
  minutes: 25,
  wonder: { figure: "mix-pan", say: "Two speakers, yet the bass seems to come from between them, where there is nothing at all. Move the parts around, then make the pad wide and listen on one speaker." },
  steps: [
    { say: "Play the same sound from two speakers at the same level and you hear it in the middle. Your brain compares your two ears, and when they agree it puts the sound straight ahead.",
      term: { word: "phantom centre", means: "a sound that seems to come from between two speakers because both play it the same." } },
    { say: "Pan turns one side up and the other down, and the sound moves towards the louder side.",
      term: { word: "pan", means: "short for panorama: how much of a track goes left and how much right." } },
    { say: "In the middle, each side has to be a bit quieter than a side playing alone, or a sound would get louder as it crosses the centre. The desk takes 3 dB off each side there, so the total power stays the same all the way across.",
      term: { word: "pan law", means: "the rule for the two sides' levels as you pan. Constant power means −3 dB each in the middle." } },
    { say: "Keep the low and the important in the middle: kick, bass, the voice. Both speakers then share the hardest work, and nobody in the room loses the beat. Put the parts that answer each other on opposite sides." },
    { say: "Two parts that hide each other in the middle can come apart when you pan them. It is one of the cheapest ways to make a mix clear. On the figure, try the keys to one side and the pad to the other." },
    { say: "Width is something else: the two sides play different versions of a part. An easy trick plays one side a few thousandths of a second late. Each ear gets its own copy, and the sound spreads out.",
      term: { word: "width", means: "how different the left and right sides are. The same on both is narrow, unrelated is wide." } },
    { say: "The trick has a price. Many phones, clubs and kitchen radios add the two sides into one speaker. A late copy added to the first one cancels some pitches and doubles others, so the part turns thin and hollow.",
      term: { word: "comb filter", means: "a row of evenly spaced holes in a sound, made by adding it to a late copy of itself." } },
    { say: "Pan is safe there: a panned part on one speaker only comes out up to 3 dB quieter. So listen to every mix on one speaker once. If a part goes missing, make it less wide." },
  ],
  maths: [
    { say: "The desk's pan law. The knob p goes from −1 (left) to 1 (right), and turns an angle from 0° to 90°:", formula: math(v("θ"), o("="), frac(row(v("p"), o("+"), n(1)), n(2)), o("×"), n("90°"), o(","), sub(v("g"), up("L")), o("="), u("cos"), v("θ"), o(","), sub(v("g"), up("R")), o("="), u("sin"), v("θ")) },
    { say: "The two powers always add up to 1, wherever the knob is:", formula: math(sup(u("cos"), n(2)), v("θ"), o("+"), sup(u("sin"), n(2)), v("θ"), o("="), n(1)) },
    { say: "In the middle, each side has:", formula: math(n(20), log(u("cos"), n("45°")), o("="), n(20), log(n("0.707")), o("≈"), o("−"), n("3.0"), u("dB")) },
    { say: "One side late by d seconds, both added on one speaker. A tone at frequency f comes out at this share of its level:", formula: math(o("|"), u("cos"), o("("), v("π"), v("f"), v("d"), o(")"), o("|")) },
    { say: "So the first hole is where the late copy is half a wave behind, and the next ones are at 3, 5, 7 times that:", formula: math(sub(v("f"), n(1)), o("="), frac(n(1), row(n(2), v("d")))) },
  ],
  worked: {
    ask: "You pan the keys halfway left (L50 on the desk). How loud is each side? Then you make a pad wide by playing its right side 5 ms late. Which pitches go missing on one speaker?",
    steps: [
      { say: "Halfway left is p = −0.5:", formula: math(v("θ"), o("="), frac(n("0.5"), n(2)), o("×"), n("90°"), o("="), n("22.5°")) },
      { say: "The left side:", formula: math(n(20), log(u("cos"), n("22.5°")), o("="), n(20), log(n("0.924")), o("≈"), o("−"), n("0.7"), u("dB")) },
      { say: "The right side:", formula: math(n(20), log(u("sin"), n("22.5°")), o("="), n(20), log(n("0.383")), o("≈"), o("−"), n("8.3"), u("dB")) },
      { say: "The pad's first hole:", formula: math(sub(v("f"), n(1)), o("="), frac(n(1), row(n(2), o("×"), n("0.005"), u("s"))), o("="), n(100), u("Hz")) },
      { say: "The next ones are at 300 Hz, 500 Hz, 700 Hz and so on: every 200 Hz, right through the pad's own notes." },
    ],
    answer: "The keys are at −0.7 dB on the left and −8.3 dB on the right: 7.6 dB apart, clearly to the left but not gone from the right. The pad loses 100, 300, 500 Hz and so on. On the figure it falls about 5 dB on one speaker.",
  },
  problems: [
    { ask: "A part is panned hard right. What are the two sides' levels?", answer: "θ = 90°, so the left is cos 90° = 0 (off) and the right is sin 90° = 1 (0 dB)." },
    { ask: "That hard-panned part is played on one speaker that averages the two sides. How much quieter is it than the same part panned to the middle?", answer: "In the middle both sides are 0.707, and their average is 0.707. Hard right they are 0 and 1, and the average is 0.5. 20 log₁₀(0.5 / 0.707) ≈ −3 dB." },
    { ask: "One side of a guitar is 1 ms late. Where is the first hole on one speaker?", answer: "f = 1 / (2 × 0.001 s) = 500 Hz, right in the guitar's body. Then 1500 Hz, 2500 Hz and so on." },
    { ask: "Two real takes of the same guitar part, one panned left and one right, are wide too. Why do they not turn hollow on one speaker?", answer: "A person never plays the same part twice with the same timing. There is no fixed delay between them, so there are no fixed holes: they add like two different parts." },
    { ask: "Why do most mixes keep the bass in the middle?", answer: "Low notes need the most power, and in the middle both speakers share the work. Your ears also place low notes poorly, so panning them wins little. And on one speaker nothing is lost." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and open the Mixer tab under the notes. The song already has the Hat at R25, the Tom at L30, the Keys at R20 and the Pad at L20. Turn the Keys' Pan knob to L50 and listen to it cross the room, then double-click the knob to put it back in the middle. Do the same with the Kick and hear why it lives in the middle.",
    href: "/desk",
  },
  why: { say: "Why is it 3 dB in the middle and not 6? Because it is the power that has to stay the same, and power goes as the voltage squared. That comes from Ohm's law, one stop down.", lesson: "ohms-law" },
  gear: { say: "Stage Builder: at a real show the two speakers are two stacks far apart. Place them and see who stands in the middle, and who hears only one side.", href: "/rooms.html" },
  canNow: "place parts between two speakers, make one wide, and check that it survives on one speaker",
  readMore: [
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
    { name: "Julius O. Smith, Stanford CCRMA: Feedforward comb filters", href: "https://ccrma.stanford.edu/~jos/pasp/Feedforward_Comb_Filters.html" },
    { name: "OpenStax University Physics 1: Interference of waves", href: "https://openstax.org/books/university-physics-volume-1/pages/16-5-interference-of-waves" },
  ],
};
