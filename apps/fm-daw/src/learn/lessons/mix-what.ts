// What a mix is: Sound and mixing (#8185), first of the path.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "mix-what",
  path: "mix",
  title: "What a mix is",
  minutes: 20,
  wonder: { figure: "mix-faders", say: "Press Play and move the four faders. The notes never change, but the song does: a mix is the choice of what you hear first." },
  steps: [
    { say: "Record a band and each player gets a track of their own. A speaker has only one cone to move, so the tracks have to become one signal. The mix is how you add them up.",
      term: { word: "track", means: "one recorded or played part on its own: the kick, the bass, a voice." } },
    { say: "Adding is all the desk does. At each moment it takes the height of every track's wave and adds them. Sound does the same in the air: two people talking make one pressure at your ear." },
    { say: "Before it adds, it multiplies each track by a number. That number is the fader. At 0 dB it is 1 and the track goes through as it is. At −6 dB it is about a half.",
      term: { word: "fader", means: "a slider that sets how much of a track goes into the mix, in dB. 0 dB changes nothing." } },
    { say: "Your ear compares. Turn the drums down and the keys seem to come forward, though nobody touched the keys. So a level is only loud or quiet next to the others.",
      term: { word: "balance", means: "how loud the parts are against each other. It matters more than any effect." } },
    { say: "Pick what the listener should follow: a voice, a riff, the beat. Set that first. Then bring up each other part until you can hear it but it does not take over." },
    { say: "Loud parts hide quiet ones that sit at the same pitches. A bass can hide the low notes of a piano. When you can't hear a part, turning down what covers it often works better than turning it up.",
      term: { word: "masking", means: "a louder sound making a quieter one near the same pitch hard to hear." } },
    { say: "Try it on the figure. Start from \"Drums buried\" and mend it with the faders. Turn the pad and keys down before you turn the drums up: you get the same balance, and the mix keeps room at the top." },
    { say: "Check a balance quietly. At a low volume only the parts that are really in front are left. If you can still follow the song, the balance holds." },
  ],
  maths: [
    { say: "The mix y is every track's wave x times its own gain g, added up, moment by moment:", formula: math(v("y"), o("="), sub(v("g"), n(1)), sub(v("x"), n(1)), o("+"), sub(v("g"), n(2)), sub(v("x"), n(2)), o("+"), sub(v("g"), n(3)), sub(v("x"), n(3)), o("+"), o("…")) },
    { say: "A fader at L decibels is this gain:", formula: math(v("g"), o("="), sup(n(10), row(v("L"), o("/"), n(20)))) },
    { say: "Parts that play different things add as powers, so the levels L₁, L₂ and so on make:", formula: math(v("L"), o("="), n(10), log(sup(n(10), row(sub(v("L"), n(1)), o("/"), n(10))), o("+"), sup(n(10), row(sub(v("L"), n(2)), o("/"), n(10))), o("+"), o("…"))) },
    { say: "So two different parts at the same level make 3 dB more than one of them:", formula: math(n(10), log(n(2)), o("≈"), n("3.0"), u("dB")) },
  ],
  worked: {
    ask: "On the figure's song the drums average −24.3 dB, the bass −25.6 dB, the keys −28.9 dB and the pad −27.7 dB. How loud is the mix? And what is left of it with the drums 15 dB down?",
    steps: [
      { say: "Turn each level into a power. The drums:", formula: math(sup(n(10), row(o("−"), n("24.3"), o("/"), n(10))), o("="), n("0.00372")) },
      { say: "The bass, the keys and the pad the same way: 0.00275, 0.00129 and 0.00170. Add all four:", formula: math(n("0.00372"), o("+"), n("0.00275"), o("+"), n("0.00129"), o("+"), n("0.00170"), o("="), n("0.00946")) },
      { say: "Back to decibels:", formula: math(n(10), log(n("0.00946")), o("≈"), o("−"), n("20.2"), u("dB")) },
      { say: "Now the drums 15 dB down. That is this much of their power:", formula: math(frac(n("0.00372"), sup(n(10), n("1.5"))), o("≈"), n("0.00012")) },
      { say: "The new sum is 0.00586:", formula: math(n(10), log(n("0.00586")), o("≈"), o("−"), n("22.3"), u("dB")) },
    ],
    answer: "The mix averages about −20.2 dB, and the figure's own meter reads −20.1 dB: the parts are not perfectly unrelated. Without the drums it falls only 2 dB. The meter hardly moves, yet the song has lost its beat: a meter can't tell you the balance.",
  },
  problems: [
    { ask: "What gain is a fader at −12 dB?", answer: "10^(−12/20) = 10^(−0.6) ≈ 0.25: a quarter of the wave's height." },
    { ask: "Four different parts all average −30 dB. What does the mix average?", answer: "Four times the power is 10 log₁₀(4) ≈ 6 dB more: −24 dB." },
    { ask: "You record the same synth note twice, exactly the same, on two tracks. How much louder is the pair than one?", answer: "The two waves are the same, so their heights add: twice the height is 20 log₁₀(2) ≈ 6 dB, not 3 dB." },
    { ask: "You bring every fader down by 5 dB. What happens to the balance, and to the level?", answer: "The balance stays the same, since every part keeps its distance from the others. The level falls 5 dB." },
    { ask: "The singer is hard to hear and the guitar is loud. Name two moves, and say which one leaves more room at the top.", answer: "Turn the singer up, or turn the guitar down. Turning the guitar down gives the same balance at a lower level, so it leaves more room." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and open the Mixer tab under the notes. Pull the faders of the Kick, Snare, Hat, Clap, Tom, Bass, Keys and Pad all the way down to off. Bring the Kick up to 0 dB. Then add one part at a time, each only until you can follow it. Press S on a strip to hear that part alone.",
    href: "/desk",
  },
  why: { say: "Why does a fader count in decibels and not in halves and quarters? Because your ear hears ratios. That is the decibel, one stop down.", lesson: "decibels" },
  gear: { say: "Q2Decks: two channel faders and a crossfader are a mix of two parts, made live. The crossfader turns one down as it turns the other up.", href: "/decks.html" },
  canNow: "say what a mix is, set a balance with faders, and add up the levels of its parts",
  readMore: [
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
    { name: "OpenStax University Physics 1: Interference of waves (how waves add)", href: "https://openstax.org/books/university-physics-volume-1/pages/16-5-interference-of-waves" },
    { name: "OpenStax College Physics 2e: Hearing", href: "https://openstax.org/books/college-physics-2e/pages/17-6-hearing" },
  ],
};
