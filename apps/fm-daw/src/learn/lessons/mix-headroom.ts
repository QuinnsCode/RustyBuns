// Level and headroom: Sound and mixing (#8185). One stop down is the converter (why there is a top at all).
import type { ConceptLesson } from "../concept.ts";
import { math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "mix-headroom",
  path: "mix",
  title: "Level and headroom",
  minutes: 20,
  wonder: { figure: "mix-headroom", say: "Turn every track up by 9 dB and the mix runs out of numbers: the tops go flat and it crackles. Now bring the master down, and it is whole again." },
  steps: [
    { say: "Digital sound is a list of numbers, and the biggest one it can send to your speakers is called full scale. A meter in a DAW counts down from there: 0 dBFS is the top, and everything you hear is below it.",
      term: { word: "full scale", means: "the biggest number a digital signal can send out, 0 dBFS. There is nothing above it." } },
    { say: "A wave that wants to go higher can't. Its top is cut off flat, which adds pitches nobody played. That is clipping, and here it is a mistake, not a guitar sound." },
    { say: "Headroom is the gap between your loudest moment and the top. A mix that peaks at −6 dBFS has 6 dB of headroom: room for a harder hit you did not expect.",
      term: { word: "headroom", means: "how many dB are left between the loudest peak and full scale." } },
    { say: "Two numbers tell you a level. The peak is the single highest moment, and it decides if you clip. The average is closer to how loud it sounds.",
      term: { word: "RMS", means: "root mean square: a kind of average of the wave that goes with its power, so roughly with loudness." } },
    { say: "Drums have high peaks and a low average. A pad has them close together. That is why a drum part can touch the top while it still sounds quiet.",
      term: { word: "crest factor", means: "the peak minus the average, in dB. High for drums, low for a pad or a distorted guitar." } },
    { say: "Every part you add brings the mix up, so tracks that are each fine can clip together. Leave room on the way in. Peaks around −12 dBFS on each track are plenty: a 24-bit recording keeps its noise far below that." },
    { say: "Inside a DAW the sum may go over the top without harm, because it is kept in numbers with room to spare. The damage happens on the way out. So if the mix is too hot, turn the master down, or all the faders by the same amount." },
    { say: "Many desks end in a limiter, a very fast hand on the volume that catches what is left. QDAW's holds everything under −1 dBFS and lights a lamp. If the lamp is always on, the limiter is mixing for you: turn down.",
      term: { word: "limiter", means: "a circuit or program that turns the level down the moment it would pass a set ceiling." } },
  ],
  maths: [
    { say: "The peak of a mix, against full scale (1.0):", formula: math(sub(v("L"), up("peak")), o("="), n(20), log(sub(v("x"), up("max")))) },
    { say: "Headroom is what is left:", formula: math(v("H"), o("="), n(0), o("−"), sub(v("L"), up("peak"))) },
    { say: "Crest factor, from the peak and the RMS average in dB:", formula: math(v("C"), o("="), sub(v("L"), up("peak")), o("−"), sub(v("L"), up("RMS"))) },
    { say: "The sum of N parts at the same level. Different parts add up to the first number, exact copies to the second:", formula: math(n(10), log(v("N")), u("dB"), o("to"), n(20), log(v("N")), u("dB")) },
    { say: "How far a recording of b bits reaches below full scale, roughly:", formula: math(n("6.02"), o("×"), v("b"), u("dB"), o(","), n("6.02"), o("×"), n(24), o("≈"), n(144), u("dB")) },
  ],
  worked: {
    ask: "The figure's mix peaks at −4.4 dBFS and averages −20.1 dBFS. You turn every track up by 9 dB. Does it clip, and what master level puts the peak at −1 dBFS?",
    steps: [
      { say: "Headroom before:", formula: math(n(0), o("−"), row(o("("), o("−"), n("4.4"), o(")")), o("="), n("4.4"), u("dB")) },
      { say: "Gains in dB add, so the new peak is:", formula: math(o("−"), n("4.4"), o("+"), n(9), o("="), o("+"), n("4.6"), u("dB")) },
      { say: "That is above full scale, by this much as a ratio:", formula: math(sup(n(10), row(n("4.6"), o("/"), n(20))), o("≈"), n("1.70")) },
      { say: "To come back to −1 dBFS the master has to take away:", formula: math(n("4.6"), o("+"), n(1), o("="), n("5.6"), u("dB")) },
      { say: "The crest factor is the same before and after, since both numbers moved together:", formula: math(o("−"), n("4.4"), o("−"), row(o("("), o("−"), n("20.1"), o(")")), o("="), n("15.7"), u("dB")) },
    ],
    answer: "It clips: the peak wants to be 1.7 times full scale. A master at −5.6 dB puts it at −1 dBFS. The whole mix is then 3.4 dB louder than it was at first, and not one top is flat.",
  },
  problems: [
    { ask: "A mix peaks at −9 dBFS. How much headroom has it, and what part of full scale is its peak?", answer: "9 dB. 10^(−9/20) ≈ 0.35, about a third of full scale." },
    { ask: "Eight different tracks each average −30 dBFS. About what does the sum average?", answer: "10 log₁₀(8) ≈ 9 dB more: about −21 dBFS." },
    { ask: "A snare peaks at −6 dBFS and averages −26 dBFS. A pad peaks at −15 dBFS and averages −22 dBFS. Which one sounds louder, and which one clips first if you turn both up?", answer: "The pad sounds louder: its average is 4 dB higher. The snare clips first: it has only 6 dB of headroom. Their crest factors are 20 dB and 7 dB." },
    { ask: "On the figure, go from three parts to four with the other sliders at 0 dB. The average goes up, but the peak goes down a little. How can that be?", answer: "At the loudest moment the pad's wave happens to point the other way, so it takes a little off that one peak. Over the whole loop it still adds power." },
    { ask: "You record a voice with peaks at −12 dBFS in 24 bits. How far above the smallest step is that?", answer: "The steps reach about 144 dB below full scale, so the peaks are about 144 − 12 = 132 dB above them. The room and the mic are far noisier than that: there is no need to record close to 0." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play. Look at the Master slider and the meter with the Limit lamp. With the Master at −12 dB the beat peaks near −10 dBFS. Bring the Master up slowly to 0 dB: the meter stops at −1.0 and the lamp lights. Turn it down until the lamp stays dark: that is your headroom back.",
    href: "/desk",
  },
  why: { say: "Why is there a top at all? Because a converter has a fixed count of steps, and the last one is the last one. That is one stop down.", lesson: "adc-dac" },
  gear: { say: "Q Amp is the other side of the same story: a guitar amp is pushed past its top on purpose, and the flat tops are the sound.", href: "/amp.html" },
  canNow: "read peak, average and headroom on a meter, and stop a mix from clipping without spoiling its balance",
  readMore: [
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
    { name: "OpenStax University Physics 1: Sound intensity (decibels)", href: "https://openstax.org/books/university-physics-volume-1/pages/17-3-sound-intensity" },
    { name: "HyperPhysics: Sound intensity and the decibel", href: "http://hyperphysics.phy-astr.gsu.edu/hbase/Sound/intens.html" },
  ],
};
