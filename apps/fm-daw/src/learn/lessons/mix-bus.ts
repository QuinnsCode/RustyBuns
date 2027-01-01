// Buses and glue: Sound and mixing (#8432). One stop down is the compressor itself.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const log = (...inside: Parameters<typeof row>) => row(u("log₁₀"), o("("), ...inside, o(")"));

export const lesson: ConceptLesson = {
  id: "mix-bus",
  path: "mix",
  title: "Buses and glue",
  minutes: 25,
  wonder: { figure: "mix-bus", say: "Watch the pad. With a compressor on each part, it hardly moves. Put the same compressor on the bus, and the pad starts to breathe with the drums. Nobody touched the pad." },
  steps: [
    { say: "A bus is a place where several parts meet and go on as one sound. Every mix has at least one: the master, where everything meets.",
      term: { word: "bus", means: "a channel that carries the sum of several others." } },
    { say: "Many desks let you make more: all the drums into one bus, all the voices into another. Then one fader moves the whole group, and the balance inside it stays as you set it.",
      term: { word: "group", means: "parts sent to a bus of their own so that you can treat them as one." } },
    { say: "Ten compressors on ten parts are not the same as one on their bus. On a part, a compressor hears only that part. On the bus it hears the sum, and turns the whole sum down." },
    { say: "So when the drums hit, everything dips a little with them: bass, keys and pad. When they let go, everything comes back. The parts move together, as if one hand played them. People call that glue.",
      term: { word: "glue", means: "the sense that parts belong together, from one gentle compressor working on their sum." } },
    { say: "Glue is gentle. A low ratio such as 2:1, an attack slow enough to let the hits through, and only a few dB taken off. If you clearly hear it work, it is probably too much." },
    { say: "The loudest thing on a bus steers it. If the kick is too loud, the whole mix ducks for the kick. So first set the balance, then add the glue. Glue doesn't repair a balance, it only holds it." },
    { say: "An EQ on a bus is different. Turning each part up 2 dB at 1 kHz, or their bus, gives the same result. An EQ treats every sound alike, loud or soft, so it doesn't matter where the sum is. For a compressor it does." },
    { say: "Our desk has one bus for this, the master, and Warmth sits on it. It has a gentle 2:1 compressor inside. The desk has no groups yet, so you can't put glue on the drums alone." },
  ],
  maths: [
    { say: "On its own, a part at level L is turned down by its own level only (threshold T, ratio R):", formula: math(up("off"), o("="), o("("), v("L"), o("−"), v("T"), o(")"), o("×"), o("("), n(1), o("−"), frac(n(1), v("R")), o(")")) },
    { say: "On a bus, L is the level of the sum. Parts that have nothing to do with each other add as powers:", formula: math(sub(v("L"), up("bus")), o("="), n(10), log(row(o("Σ"), sup(n(10), row(v("L"), o("/"), n(10)))))) },
    { say: "And every part on it gets the same turn down, loud or soft:", formula: math(sub(up("off"), up("pad")), o("="), sub(up("off"), up("drums")), o("="), sub(up("off"), up("bus"))) },
  ],
  worked: {
    ask: "A pad holds a steady −26 dBFS. A drum hits at −12 dBFS. The compressor has its threshold at −24 dBFS and a ratio of 2:1. What happens to the pad if the compressor is on the pad alone? And if it is on their bus? Give it time to follow.",
    steps: [
      { say: "On the pad alone: −26 is under the threshold of −24, so:", formula: math(up("off"), o("="), n(0), u("dB")) },
      { say: "On the bus, while the drum sounds, the powers add:", formula: math(n(10), log(sup(n(10), row(o("−"), n("1.2"))), o("+"), sup(n(10), row(o("−"), n("2.6")))), o("≈"), o("−"), n("11.8"), u("dBFS")) },
      { say: "That is this far over the threshold:", formula: math(o("−"), n("11.8"), o("−"), o("("), o("−"), n(24), o(")"), o("="), n("12.2"), u("dB")) },
      { say: "At 2:1, half of it is taken off:", formula: math(n("12.2"), o("×"), o("("), n(1), o("−"), frac(n(1), n(2)), o(")"), o("="), n("6.1"), u("dB")) },
    ],
    answer: "On its own the pad is not touched. On the bus it dips by about 6.1 dB each time the drum hits, down to about −32 dBFS, and comes back after. The pad adds only 0.2 dB to the sum, so the drum decides nearly alone.",
  },
  problems: [
    { ask: "On the figure, compare On each part with On the bus. By how much does the pad move?", answer: "1.5 dB on its own, and 4.2 dB on the bus. The settings are the same. Only what the compressor listens to has changed." },
    { ask: "You turn the drum bus down by 3 dB. What happens to the balance between kick and snare?", answer: "Nothing. Both go down by 3 dB, so the difference between them stays." },
    { ask: "Every time the kick hits, the singer gets quieter, and you don't want it. Where do you look?", answer: "At the compressor on the bus they share. Turn the kick down a little, raise the threshold, or take the voice off that bus." },
    { ask: "You put +2 dB at 1 kHz on each of four parts. Your friend puts +2 dB at 1 kHz on their bus. Who gets more?", answer: "Nobody: it is the same sound. An EQ works on a sum exactly as it works on the pieces." },
    { ask: "Why do you give bus glue a slow attack?", answer: "So that the front of each drum hit gets through before the compressor turns the mix down. With a fast attack the whole mix loses its punch." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and open Feel. Move Warmth from 0 to about half and back while the song plays. The whole mix gets closer together: it adds a small room, some tape warmth, more width and a 2:1 glue compressor, all on the master. To judge it fairly, turn your volume so that both sound equally loud. Squash, beside it, is a much harder compressor in three bands: turn that up and hear what too much sounds like.",
    href: "/desk",
  },
  why: { say: "Why does the threshold decide who gets turned down, and by how much? That is the compressor on its own, one stop down.", lesson: "mix-comp" },
  gear: { say: "Q2Decks: two decks meet on one bus, the master. While you fade from one song to the other, what the room hears is their sum.", href: "/decks.html" },
  canNow: "say what a bus is, why one compressor on it sounds unlike many on the parts, and use a little glue",
  readMore: [
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
    { name: "Miller Puckette, UC San Diego: Envelope following", href: "https://msp.ucsd.edu/techniques/latest/book-html/node153.html" },
    { name: "OpenStax College Physics 2e: Sound intensity and sound level", href: "https://openstax.org/books/college-physics-2e/pages/17-3-sound-intensity-and-sound-level" },
  ],
};
