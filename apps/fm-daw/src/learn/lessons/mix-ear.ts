// The ear and frequency: Sound and mixing (#8185).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "mix-ear",
  path: "mix",
  title: "The ear and frequency",
  minutes: 25,
  wonder: { figure: "mix-ear", say: "Every hill is one part of the song, spread out by pitch. Choose \"Only the window\", slide it from left to right, and hear what lives where." },
  steps: [
    { say: "A pitch is a wave that repeats. How many times a second it does is its frequency. A young ear hears from about 20 Hz to 20,000 Hz. With age the top comes down.",
      term: { word: "frequency", means: "how many times a second a wave repeats, in hertz (Hz). 1000 Hz is 1 kHz." } },
    { say: "Your ear hears ratios here too. From 100 to 200 Hz is one octave, and from 1000 to 2000 Hz is one octave, though the second is ten times as many hertz. That is why an EQ spreads 100, 1000 and 10,000 evenly across its picture.",
      term: { word: "octave", means: "twice the frequency. From 20 Hz to 20 kHz is about ten octaves." } },
    { say: "One note is many frequencies at once: the note itself and a row of quieter ones above it, at 2, 3, 4 times its frequency. Those decide if it sounds like a bass or a piano.",
      term: { word: "harmonics", means: "the whole-number multiples of a note's frequency that sound along with it." } },
    { say: "Engineers name the regions. Below 60 Hz you feel it more than you hear it. Up to 250 Hz is weight and warmth. From 250 to 500 Hz is body, and mud when too many parts crowd in. Up to 2 kHz are notes and words. From 2 to 6 kHz is bite. Above that is air. The borders are habits, not laws." },
    { say: "The ear is not flat. It is keenest between about 2 and 5 kHz, where the ear canal itself rings, and it is much less keen for lows. At a low volume a 50 Hz tone needs a lot more pressure than a 1 kHz tone to sound as loud. The dashed line on the figure is a rough picture of that.",
      term: { word: "equal loudness", means: "how much sound pressure each frequency needs to sound as loud as a 1 kHz tone. It changes with the volume." } },
    { say: "Turn the volume up and the ear gets flatter, so the lows and highs seem to grow. The same mix sounds fuller when it is loud. That is why people mix at one steady, moderate volume, and compare songs at the same level." },
    { say: "Inside your ear, frequencies close to each other share the same spot. The loud one wins and the quiet one is hidden. Two parts an octave apart are easy to tell from each other. Two parts in the same half octave fight." },
    { say: "So before you reach for an EQ, ask where each part lives. On the figure, find the part that owns the lowest hill, then the one at the top right. The hills that lie on top of each other are where the work will be." },
  ],
  maths: [
    { say: "The length of a sound wave in air, with sound at about 343 m/s:", formula: math(v("λ"), o("="), frac(row(n(343), u("m/s")), v("f"))) },
    { say: "How many octaves lie between two frequencies:", formula: math(v("N"), o("="), u("log₂"), o("("), frac(sub(v("f"), n(2)), sub(v("f"), n(1))), o(")")) },
    { say: "From the bottom of hearing to the top:", formula: math(u("log₂"), o("("), frac(n(20000), n(20)), o(")"), o("≈"), n("9.97"), u("octaves")) },
    { say: "The edges of a window one octave wide around f:", formula: math(sub(v("f"), up("low")), o("="), frac(v("f"), n("1.414")), o(","), sub(v("f"), up("high")), o("="), n("1.414"), o("×"), v("f")) },
    { say: "The frequency of MIDI note m. Each of the 12 steps in an octave is the same ratio, and A above middle C is 440 Hz:", formula: math(v("f"), o("="), n(440), o("×"), sup(n(2), row(o("("), v("m"), o("−"), n(69), o(")"), o("/"), n(12)))) },
  ],
  worked: {
    ask: "The song's bass starts on MIDI note 45. What is its frequency, and how long is its wave? A phone's speaker plays almost nothing below 250 Hz. Can you still hear the bass line on it?",
    steps: [
      { say: "Note 45 is 24 steps, two octaves, below A at 440 Hz:", formula: math(v("f"), o("="), n(440), o("×"), sup(n(2), row(o("−"), n(24), o("/"), n(12))), o("="), n(110), u("Hz")) },
      { say: "Its wave in air:", formula: math(v("λ"), o("="), frac(n(343), n(110)), o("≈"), n("3.1"), u("m")) },
      { say: "Its harmonics are at 2, 3, 4 times that:", formula: math(n(220), o(","), n(330), o(","), n(440), o(","), n(550), u("Hz"), o("…")) },
      { say: "The phone loses 110 and 220 Hz and plays 330, 440 and 550 Hz. They are all 110 Hz apart. The brain hears that pattern and fills in the note at 110 Hz, though it is not there." },
    ],
    answer: "110 Hz, a wave about 3 m long. Yes, you can follow the line, as long as the bass has harmonics above 250 Hz. A pure low sine would vanish. So on small speakers, a bit more of a bass's upper harmonics helps, and more lows do not.",
  },
  problems: [
    { ask: "How many octaves are there from 100 Hz to 6400 Hz?", answer: "6400 / 100 = 64 = 2⁶: six octaves." },
    { ask: "How long is the wave of a 50 Hz kick, and of a 5 kHz hi-hat?", answer: "343 / 50 ≈ 6.9 m, longer than many rooms. 343 / 5000 ≈ 0.069 m, about 7 cm." },
    { ask: "On the figure, what does the ear's curve say at 100 Hz? What does it mean?", answer: "About −19 dB. To a quiet ear a 100 Hz tone counts 19 dB less than a 1 kHz tone at the same pressure." },
    { ask: "You mix very loud at night, and the next day at a normal volume the bass is weak. Why?", answer: "At a high volume the ear hears lows more fully, so you set them too low. At a normal volume the ear is less keen on lows, and the bass falls away." },
    { ask: "A window one octave wide sits on 1 kHz. Where are its edges?", answer: "1000 / 1.414 ≈ 707 Hz and 1000 × 1.414 ≈ 1414 Hz. Their ratio is 2: one octave." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and open the Shape tab under the notes. The shape behind the line is the sound itself, by frequency. Double-click the line near 100 Hz to add a dot, then hold the dot still for a moment: you hear only that range, and you can drag it along to hear the next one, until you let go. Then choose Bass and Hat in \"Shape on\" and see where each one lives.",
    href: "/desk",
  },
  why: { say: "Why does the ear work in ratios, for pitch and for loudness? It lets one sense cover a huge range. The scale built for that is the decibel, one stop down.", lesson: "decibels" },
  gear: { say: "Speaker Builder: a box is good at some frequencies and poor at others. Load a cabinet and see where its lows give up.", href: "/speakers.html" },
  canNow: "say where the parts of a song sit by frequency, and why a mix sounds different loud and quiet",
  readMore: [
    { name: "OpenStax College Physics 2e: Hearing", href: "https://openstax.org/books/college-physics-2e/pages/17-6-hearing" },
    { name: "HyperPhysics: Equal loudness curves", href: "http://hyperphysics.phy-astr.gsu.edu/hbase/Sound/eqloud.html" },
    { name: "HyperPhysics: The sensitivity of the ear", href: "http://hyperphysics.phy-astr.gsu.edu/hbase/Sound/earsens.html" },
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
  ],
};
