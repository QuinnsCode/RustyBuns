// EQ to shape: Sound and mixing (#8185). One stop down is the amp's tone stack.
import type { ConceptLesson } from "../concept.ts";
import { math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "mix-shape",
  path: "mix",
  title: "EQ to shape",
  minutes: 25,
  wonder: { figure: "mix-shape", say: "Turn all three knobs up and switch the EQ off and on. It sounds better on, doesn't it? Now match the level and try again: most of \"better\" was only \"louder\"." },
  steps: [
    { say: "Cutting mends a fault. Shaping is taste: a warmer bass, a brighter hat, a voice that steps forward. The tools are the same, but the moves are wide and small." },
    { say: "A shelf turns up or down everything past a corner and stays there. A low shelf does the bottom, a high shelf the top. The Bass and Treble knobs on a stereo are shelves.",
      term: { word: "shelf", means: "an EQ band that lifts or lowers everything below (low shelf) or above (high shelf) a corner by the same amount." } },
    { say: "Between them sits a wide bell for the middle. On every strip of the desk these are the Low, Mid and High knobs: a low shelf at 120 Hz, a bell at 1 kHz and a high shelf at 8 kHz." },
    { say: "Louder sounds better, nearly always, even when nothing else has changed. A boost makes a part louder, so your ear votes for it whether the tone is right or not.",
      term: { word: "level match", means: "setting two versions to the same loudness before you compare them, so that you judge the tone and not the volume." } },
    { say: "So match before you judge. After a boost, turn the part's fader down until on and off sound as loud as each other. Then ask which one is better. The figure's \"Match the level\" does that for you." },
    { say: "A boost can only lift what is there. Turn the High knob up on the bass: the curve moves, the bass has almost nothing at 8 kHz, and you get no brightness. For that you need a different sound." },
    { say: "Every boost also has a cut that does nearly the same. To make a part brighter, turn its lows and mids down and bring the fader up. You get the same shape, and you think about what to remove first." },
    { say: "Shape in the mix, not alone. A piano that sounds thin by itself can be right beside a bass, because the bass gives it the bottom. If two parts need to share a region, dip one a little where you lift the other." },
  ],
  maths: [
    { say: "Bands in a row add in dB, at every frequency:", formula: math(v("L"), o("("), v("f"), o(")"), o("="), sub(v("L"), up("low")), o("("), v("f"), o(")"), o("+"), sub(v("L"), up("mid")), o("("), v("f"), o(")"), o("+"), sub(v("L"), up("high")), o("("), v("f"), o(")")) },
    { say: "How much louder an EQ makes a part depends on where its power P is. Add up its bands before and after, each with its EQ gain G:", formula: math(v("ΔL"), o("="), n(10), log(row(o("Σ"), v("P"), o("×"), sup(n(10), row(v("G"), o("/"), n(10)))), o("/"), row(o("Σ"), v("P")))) },
    { say: "To match the level, the fader takes that away again:", formula: math(up("fader"), o("="), o("−"), v("ΔL")) },
  ],
  worked: {
    ask: "A part has 80% of its loudness in the mids, 15% in the lows and 5% in the highs. You turn the High knob up 6 dB. How much louder does the part get? And with the Mid knob up 6 dB instead?",
    steps: [
      { say: "+6 dB is this many times the power:", formula: math(sup(n(10), row(n(6), o("/"), n(10))), o("≈"), n("3.98")) },
      { say: "High up: only the last 5% grows:", formula: math(n("0.80"), o("+"), n("0.15"), o("+"), n("0.05"), o("×"), n("3.98"), o("≈"), n("1.15")) },
      { say: "In decibels:", formula: math(n(10), log(n("1.15")), o("≈"), n("0.6"), u("dB")) },
      { say: "Mid up: the 80% grows:", formula: math(n("0.80"), o("×"), n("3.98"), o("+"), n("0.15"), o("+"), n("0.05"), o("≈"), n("3.38")) },
      { say: "In decibels:", formula: math(n(10), log(n("3.38")), o("≈"), n("5.3"), u("dB")) },
    ],
    answer: "The High knob makes it only 0.6 dB louder, and the Mid knob 5.3 dB. The same turn of a knob can be a change of tone or mostly a change of volume. So the mids are where a level match matters most.",
  },
  problems: [
    { ask: "On the figure, choose Drums and set all three knobs to +6 dB. How much louder does the readout say it is? How would you match it?", answer: "About 3.2 dB louder to the ear. Turn the fader down by 3.2 dB. It is less than 6 because much of the drums' loudness lies between the three knobs' regions." },
    { ask: "Choose Bass and turn High up to +6 dB. The readout says 0.0 dB. Is the EQ broken?", answer: "No. The bass has almost no power above 8 kHz, so there is nothing to lift." },
    { ask: "You want a brighter guitar without boosting. What do you do?", answer: "Turn its lows and mids down a few dB and its fader up by about as much. The highs now stand above the rest, as with a boost." },
    { ask: "You add +3 dB at 1 kHz with the Mid knob and another +3 dB at 1 kHz in the master's Shape. What does a 1 kHz tone get?", answer: "The bands are in a row, so their dB add: +6 dB." },
    { ask: "A friend says their new EQ makes everything better. What is the first thing you test?", answer: "The same song with it on and off, at the same loudness. If the difference is gone, it only turned things up." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and open the Mixer tab under the notes. On the Snare's strip, turn High up to +6 dB, then bring its fader down until the snare is as loud as before, and compare. Do the same with Low on the Bass. The small curve beside each name shows the shape you made, and a double click puts a knob back to 0.",
    href: "/desk",
  },
  why: { say: "The Bass, Mid and Treble on a guitar amp do this with four or five parts and no chip, and they can only take away. See how, one stop down.", lesson: "tone-stack" },
  gear: { say: "Q2Decks: each deck has a low, a mid and a high knob. DJs shape with them live, and turn one track's low down before they bring in the other's.", href: "/decks.html" },
  canNow: "shape a part with shelves and a wide bell, and match its level so you judge the tone and not the volume",
  readMore: [
    { name: "Julius O. Smith, Stanford CCRMA: Low and high shelving filters", href: "https://ccrma.stanford.edu/~jos/filters/Low_High_Shelving_Filters.html" },
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
    { name: "OpenStax College Physics 2e: Hearing", href: "https://openstax.org/books/college-physics-2e/pages/17-6-hearing" },
  ],
};
