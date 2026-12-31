// A finished mix on small speakers: Sound and mixing (#8432), the path's last lesson. One stop down is the ear itself.
import type { ConceptLesson } from "../concept.ts";
import { math, n, o, row, sup, u, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "mix-small",
  path: "mix",
  title: "A finished mix on small speakers",
  minutes: 25,
  wonder: { figure: "mix-small", say: "This mix has a deep, round bass. Switch to Phone, and the bass is gone. Now turn Bass drive up until you can follow its line again, on a speaker that can't play a single one of its low notes." },
  steps: [
    { say: "Most people will hear your song on a phone, a laptop or small earbuds. A mix is finished when it works there too, and not only on your best speakers." },
    { say: "A phone's speaker is about as big as a fingertip. It can't move enough air for low notes, so nearly everything under a few hundred hertz is missing. It is also close to being one speaker, so left and right are added together." },
    { say: "You can't put the lows back. But a note is more than its lowest frequency: it has harmonics at two, three, four times that. If the ear hears those, it fills in the missing note by itself.",
      term: { word: "missing fundamental", means: "a low note that the ear hears from its harmonics, though the note itself isn't there." } },
    { say: "So a bass that is nearly only lows needs harmonics. Bending its wave a little, with a drive or a tape sound, makes them. That is the Bass drive on the figure.",
      term: { word: "harmonics", means: "frequencies at whole multiples of a note's own. They give it its tone." } },
    { say: "Our demo's bass has harmonics already, so drive hardly helps it. There, a few dB more in the middle does. Look at what a part has before you choose a tool." },
    { say: "Then check in mono. A part that is wide because one side is late can go hollow or thin when both sides are added. If something important drops, make it narrower." },
    { say: "Listen very quietly as well. At low volume the ear loses the lows and highs first. What you still hear is the balance: the voice or the lead, then the snare. If one of those disappears, turn it up." },
    { say: "Last, compare with a song you know well, at the same loudness, on the same small speaker. Then rest your ears and listen again tomorrow. A mix is finished when nothing in it bothers you, on any speaker you try." },
  ],
  maths: [
    { say: "The harmonics of a note at f are whole multiples of it:", formula: math(n(2), v("f"), o(","), n(3), v("f"), o(","), n(4), v("f"), o(","), o("…")) },
    { say: "Our rough phone loses 24 dB per octave under 400 Hz. Well below the corner, a frequency f is down by about:", formula: math(v("L"), o("≈"), n(80), log(v("f"), o("/"), n(400))) },
    { say: "A level L in dB, as a share of the wave's height:", formula: math(sup(n(10), row(v("L"), o("/"), n(20)))) },
  ],
  worked: {
    ask: "The bass plays an A at 110 Hz. How far down is that note on the phone? Which of its harmonics are above 400 Hz? A round bass keeps −38.6 dB on the phone, and −22.5 dB after 12 dB of drive. How many times taller is its wave there?",
    steps: [
      { say: "The note itself:", formula: math(n(80), log(n(110), o("/"), n(400)), o("≈"), o("−"), n(45), u("dB")) },
      { say: "The first harmonic above 400 Hz is the fourth:", formula: math(n(4), o("×"), n(110), o("="), n(440), u("Hz")) },
      { say: "The gain from the drive:", formula: math(o("−"), n("22.5"), o("−"), o("("), o("−"), n("38.6"), o(")"), o("="), n("16.1"), u("dB")) },
      { say: "As a factor:", formula: math(sup(n(10), row(n("16.1"), o("/"), n(20))), o("≈"), n("6.4")) },
    ],
    answer: "The note is about 45 dB down: gone. The phone plays it only from the fourth harmonic, 440 Hz, and up. With 12 dB of drive the bass is about 6.4 times taller on the phone, while on the big speakers it is exactly as loud as before.",
  },
  problems: [
    { ask: "On the figure, choose the song's own bass and turn Bass drive up to 12 dB. How much does the phone get?", answer: "Nothing: it stays at about −9.1 dB. That bass is already full of harmonics. Now try Mid at +6: about −5.9 dB." },
    { ask: "Why not simply turn the bass up until the phone plays it?", answer: "The round bass is 38.6 dB down there. On big speakers it would be far too loud long before the phone had enough." },
    { ask: "The kick can't be heard on a laptop. What do you turn up?", answer: "Not its lows. Its click, somewhere around 2 to 5 kHz, is what the laptop can play." },
    { ask: "On your headphones the pad is huge and wide. On a phone it nearly disappears. What do you suspect?", answer: "That its two sides cancel when they are added. Listen in mono, and make it narrower or take off the delay between the sides." },
    { ask: "Your mix is good on the phone but has too much bass in the car. Which one do you believe?", answer: "Both. The phone can't show you the bass at all, so the car is right about that. Compare with a song you know in the same car." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and listen on your phone or your laptop's own speakers, not on headphones. Can you follow the bass line? Open the Mixer tab, find the Bass, and turn its Mid to +6 dB. The line comes forward. Now put on headphones or go to bigger speakers: the bass should have changed much less there. If it is too much, bring its fader down a little, not its Mid.",
    href: "/desk",
  },
  why: { say: "Why does the ear lose the lows first when it is quiet, and how can it hear a note that isn't there? It starts with how the ear splits a sound. That is one stop down.", lesson: "mix-ear" },
  gear: { say: "The Drive on Q Amp's floor makes harmonics from whatever you play. Press Analyse above it and see how one pure tone goes in and a whole row comes out.", href: "/amp.html" },
  canNow: "check a mix on a small speaker, in mono and very quietly, and make a deep bass heard where its lows can't be",
  readMore: [
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
    { name: "Miller Puckette, UC San Diego: Waveshaping", href: "https://msp.ucsd.edu/techniques/latest/book-html/node78.html" },
    { name: "OpenStax College Physics 2e: Hearing", href: "https://openstax.org/books/college-physics-2e/pages/17-6-hearing" },
  ],
};
