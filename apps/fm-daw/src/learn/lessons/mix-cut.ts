// EQ to cut: Sound and mixing (#8185). One stop down is the RC filter.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "mix-cut",
  path: "mix",
  title: "EQ to cut",
  minutes: 25,
  wonder: { figure: "mix-cut", say: "Something rings in these keys. Turn the bell up to +9 dB, sweep it along until the ring jumps out at you, then turn it down right there." },
  steps: [
    { say: "An equaliser turns some frequencies up or down and leaves the rest alone. It is a fader for part of the sound.",
      term: { word: "EQ", means: "equaliser: a set of filters that change the level of chosen frequencies." } },
    { say: "The bell is the one you will use most. It has three settings: where it works, how much it turns up or down, and how wide it is.",
      term: { word: "bell", means: "an EQ band that lifts or dips one region, shaped like a bell on the curve." } },
    { say: "Width is called Q. A high Q is narrow and touches a few notes. A low Q is wide and changes the whole character. For taking out a fault use a high Q, for taste a low one.",
      term: { word: "Q", means: "a band's middle frequency divided by its width. Q 5 at 1 kHz is about 200 Hz wide." } },
    { say: "Rooms, cheap mics and bodies of instruments ring: one frequency hangs on louder than the rest. You notice that something is unpleasant, but not where it is." },
    { say: "To find it, boost and sweep. Turn a narrow bell up, drag it slowly along, and the ring shouts when you cross it. Then turn that same bell down until the ring sits level with the rest. Keep your volume low while you sweep." },
    { say: "Almost anything sounds bad with a big narrow boost on it. So you only look for a ring you heard before you started. If nothing bothered you, cut nothing." },
    { say: "The second tool is the low cut. A voice or a piano mic also picks up rumble, footsteps and stand noise far below any note. Remove it: you don't hear it go, but the bass and the kick get their room back.",
      term: { word: "low cut", means: "a filter that removes everything under a corner frequency. Also called a high-pass filter, since the highs pass." } },
    { say: "Set a low cut by ear in the mix, not alone. Raise the corner until the part gets thin, then go back a little. Then switch the EQ off and on again. If off is as good, leave it off." },
  ],
  maths: [
    { say: "Q is the middle frequency over the width between the band's edges:", formula: math(v("Q"), o("="), frac(sub(v("f"), n(0)), row(sub(v("f"), n(2)), o("−"), sub(v("f"), n(1))))) },
    { say: "A bell's gain G in dB, as a factor on the wave's height at its middle:", formula: math(v("g"), o("="), sup(n(10), row(v("G"), o("/"), n(20)))) },
    { say: "Filters in a row multiply, so their curves in dB add. A cut of the same place, width and size takes a boost away exactly:", formula: math(o("+"), n(12), u("dB"), o("−"), n(12), u("dB"), o("="), n(0), u("dB")) },
    { say: "A 12 dB per octave low cut with its corner at f₀ (a Butterworth filter) lets through this much at f:", formula: math(v("L"), o("="), o("−"), n(10), log(n(1), o("+"), sup(row(o("("), frac(sub(v("f"), n(0)), v("f")), o(")")), n(4)))) },
  ],
  worked: {
    ask: "The ring in the figure is a +12 dB bump at 640 Hz with a Q of 5. How wide is it, and what cut takes it out? You also set a low cut at 120 Hz. How much is left of a 60 Hz hum and a 30 Hz rumble?",
    steps: [
      { say: "The width:", formula: math(frac(row(n(640), u("Hz")), n(5)), o("="), n(128), u("Hz")) },
      { say: "So it runs from about 580 to 710 Hz: three or four piano keys. The bump makes the wave this much taller there:", formula: math(sup(n(10), row(n(12), o("/"), n(20))), o("≈"), n("3.98")) },
      { say: "The cut that takes it out is −12 dB at 640 Hz with a Q of 5:", formula: math(n("3.98"), o("×"), n("0.251"), o("≈"), n("1.00")) },
      { say: "The hum at 60 Hz, one octave under the corner:", formula: math(o("−"), n(10), log(n(1), o("+"), sup(n(2), n(4))), o("="), o("−"), n(10), log(n(17)), o("≈"), o("−"), n("12.3"), u("dB")) },
      { say: "The rumble at 30 Hz, two octaves under:", formula: math(o("−"), n(10), log(n(1), o("+"), sup(n(4), n(4))), o("="), o("−"), n(10), log(n(257)), o("≈"), o("−"), n("24.1"), u("dB")) },
    ],
    answer: "The ring is about 128 Hz wide, and a bell at 640 Hz, −12 dB, Q 5 takes it out exactly. The hum falls by 12.3 dB and the rumble by 24.1 dB: about 12 dB for each octave below the corner.",
  },
  problems: [
    { ask: "A bell sits at 250 Hz with a Q of 1. About how wide is it?", answer: "250 / 1 = 250 Hz: roughly from 155 to 405 Hz, well over an octave. That is a change of character, not a repair." },
    { ask: "On the figure, cut −12 dB at 640 Hz with a Q of 1. The ring goes down, but what else does the readout say?", answer: "The hole gets deep. The wide bell takes out the keys around the ring too: you cut more than the ring." },
    { ask: "A low cut has its corner at 80 Hz. What does it do to a tone at exactly 80 Hz?", answer: "−10 log₁₀(1 + 1) ≈ −3 dB. The corner is where 3 dB is gone, not where the filter starts." },
    { ask: "The bass and the keys are both strong around 200 Hz and it sounds muddy. Which one do you cut?", answer: "The one that needs that region less. The keys have their notes higher up, so a wide cut of 3 or 4 dB around 200 Hz on the keys gives it to the bass." },
    { ask: "You make eight narrow cuts on one part. What does that tell you?", answer: "That the fault is probably not in the EQ. Move the mic, change the sound or record it again: each cut also takes a piece of the part with it." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and open the Mixer tab under the notes. Click the small curve beside the word Keys to open its Shape. Double-click the line in the middle to add a bell, drag it up, roll the wheel to make it narrow, and sweep it from side to side. Then drag it below the line for a cut. Double-click at the far left to add a low cut. Alt-click a dot to hear the part without it, and double-click a dot to take it out.",
    href: "/desk",
  },
  why: { say: "How can a circuit tell a low note from a high one? A capacitor takes time to fill, so it treats slow waves and fast waves differently. That is the first filter, one stop down.", lesson: "capacitors-rc" },
  gear: { say: "The pedals on Q Amp's floor cut too: a drive pedal takes lows out before its clipping, so that the notes stay clear. Press Analyse above a pedal to see its curve.", href: "/amp.html" },
  canNow: "find a ring with a boost and a sweep, cut it with a narrow bell, and clear the lows with a low cut",
  readMore: [
    { name: "Julius O. Smith, Stanford CCRMA: Peaking equalizers", href: "https://ccrma.stanford.edu/~jos/filters/Peaking_Equalizers.html" },
    { name: "Julius O. Smith, Stanford CCRMA: Introduction to Digital Filters", href: "https://ccrma.stanford.edu/~jos/filters/" },
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
    { name: "MIT OpenCourseWare 6.003: Signals and Systems", href: "https://ocw.mit.edu/courses/6-003-signals-and-systems-fall-2011/" },
  ],
};
