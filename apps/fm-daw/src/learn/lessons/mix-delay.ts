// Delay in time: Sound and mixing (#8432). One stop down is reverb: the same echoes, too close together to count.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "mix-delay",
  path: "mix",
  title: "Delay in time",
  minutes: 20,
  wonder: { figure: "mix-delay", say: "Play the keys and listen to the echoes answer. They fall between the beats, right in the rhythm. Now move Nudge to +40 ms, and hear the whole part start to stumble." },
  steps: [
    { say: "A delay plays the sound again a moment later. Set that moment by the song's tempo and the echoes become part of the rhythm. Set it anywhere else and they fight it.",
      term: { word: "delay", means: "an effect that repeats a sound after a set time." } },
    { say: "One beat lasts 60 seconds divided by the beats per minute. Every note length is a share of that: an eighth is half a beat, a sixteenth a quarter of one." },
    { say: "The favourite is the dotted eighth: three quarters of a beat. Its echoes land between the notes you play, so they fill gaps and don't sit on top of what is there.",
      term: { word: "dotted", means: "a note made half as long again. A dotted eighth is an eighth and a sixteenth together." } },
    { say: "Repeats, also called feedback, is how much of each echo goes back in to make the next one. At 50% each echo is half as tall as the last, 6 dB down. At 100% they never die, and above it they grow.",
      term: { word: "feedback", means: "sending an effect's output back into its input." } },
    { say: "An echo is quieter than the part, so the part hides it whenever both sound at once. You hear echoes in the gaps. A part that never stops needs less delay, or none." },
    { say: "Very short delays are something else. Under about 30 ms you don't hear two sounds but one, wider or hollow. That was the late side in the lesson on pan and width." },
    { say: "Echoes that are as bright as the part pull attention from it. Old tape machines lost some treble on each pass, so the repeats fell back by themselves. That is one reason people still like them." },
    { say: "Set the time first, then the repeats, then the level. Turn the level up until you clearly hear the echoes, then bring it back until you'd only notice if they were gone." },
  ],
  maths: [
    { say: "The time of one beat, in milliseconds:", formula: math(sub(v("t"), up("beat")), o("="), frac(n("60 000"), up("BPM"))) },
    { say: "A dotted eighth is three quarters of it:", formula: math(v("t"), o("="), n("0.75"), o("×"), sub(v("t"), up("beat"))) },
    { say: "With a share F fed back, each echo is this many dB from the last:", formula: math(up("step"), o("="), n(20), log(v("F"))) },
    { say: "So echo number k stands this tall against the first:", formula: math(sup(v("F"), row(v("k"), o("−"), n(1)))) },
  ],
  worked: {
    ask: "The song runs at 118 beats a minute. How long is a dotted eighth? With the repeats at 50%, how far down is the fourth echo against the first? And if the delay is set 40 ms too long, how late is the fourth echo?",
    steps: [
      { say: "One beat:", formula: math(frac(n("60 000"), n(118)), o("≈"), n("508.5"), u("ms")) },
      { say: "Three quarters of it:", formula: math(n("0.75"), o("×"), n("508.5"), o("≈"), n(381), u("ms")) },
      { say: "One step at 50%:", formula: math(n(20), log(n("0.5")), o("≈"), o("−"), n("6.0"), u("dB")) },
      { say: "From the first echo to the fourth is three steps:", formula: math(n(3), o("×"), o("("), o("−"), n("6.0"), o(")"), o("≈"), o("−"), n(18), u("dB")) },
      { say: "Each echo adds the error again:", formula: math(n(4), o("×"), n(40), o("="), n(160), u("ms")) },
    ],
    answer: "The delay is 381 ms. The fourth echo is about 18 dB under the first. If the time is 40 ms too long, the fourth echo comes 160 ms late: more than a sixteenth, which is 127 ms here. A small error grows with each repeat.",
  },
  problems: [
    { ask: "A song runs at 120 beats a minute. How long is an eighth?", answer: "A beat is 60 000 / 120 = 500 ms, so an eighth is 250 ms." },
    { ask: "On the figure, set the repeats to 50%. How many echoes come before they are 60 dB down?", answer: "10. Each step is about 6.02 dB, and nine steps after the first are 54 dB. A tenth step would pass 60." },
    { ask: "You change the tempo from 118 to 100. What happens to a delay that is set to 381 ms?", answer: "It is out of time: a dotted eighth is now 450 ms. A delay that follows the tempo changes by itself." },
    { ask: "The echoes of a busy piano part make a mess. Name two things to try before you turn the delay off.", answer: "Fewer repeats, or send only the last note of a phrase into it. Taking the lows and highs out of the echoes helps too." },
    { ask: "What happens when the repeats pass 100%?", answer: "Each echo is louder than the last, so the sound grows until something in the circuit clips. On a tape echo people do this on purpose." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and open the Mixer tab. Turn Send Space up on the Snare's strip, then open Feel and turn Space up to about half. After each hit you hear an echo three quarters of a beat later, inside the reverb. Now change the song's tempo: the echo moves with it. Space always uses the dotted eighth, and more Space also means more repeats. It has no time knob.",
    href: "/desk",
  },
  why: { say: "What if the echoes come so fast that you can't count them? Then you hear a room. That is one stop down.", lesson: "mix-room" },
  gear: { say: "Q Amp's floor has a Tape echo. Its Time knob changes the speed of the tape, so if you turn it while a note rings, the echo bends in pitch.", href: "/amp.html" },
  canNow: "set a delay to a note length at any tempo, and choose its repeats and level so it helps the rhythm",
  readMore: [
    { name: "Miller Puckette, UC San Diego: Recirculating delay networks", href: "https://msp.ucsd.edu/techniques/latest/book-html/node109.html" },
    { name: "Miller Puckette, UC San Diego: Theory and Technique of Electronic Music", href: "https://msp.ucsd.edu/techniques/latest/book-html/" },
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
  ],
};
