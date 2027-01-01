// Compressing drums and a bass: Sound and mixing (#8432). One stop down is the capacitor, whose charging curve attack and
// release follow. The issue asked for a drum and a voice: the song has no voice, so the uneven bass does the voice's job.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sup, u, up, v } from "../math.ts";

const off = (t: string, ms: string) => sup(v("e"), row(o("−"), n(t), o("/"), n(ms)));

export const lesson: ConceptLesson = {
  id: "mix-comp-two",
  path: "mix",
  title: "Compressing drums and a bass",
  minutes: 25,
  wonder: { figure: "mix-comp-two", say: "These drums are squashed flat. Turn Attack up to about 10 ms and hear the hits jump out again. Then pick Uneven bass and turn Release down until the soft notes come forward." },
  steps: [
    { say: "The same compressor does two opposite jobs. On drums you often want more punch: hits that stand out. On a bass or a voice you want less difference: every note at one level. Attack and release decide which one you get." },
    { say: "A drum hit is a click and then a body. The click lasts a few thousandths of a second. If the attack is slower than that, the click gets through and the body behind it is turned down. The hit sounds sharper.",
      term: { word: "transient", means: "the short, sharp start of a sound, such as the click of a stick on a drum." } },
    { say: "Make the attack very fast, a tenth of a millisecond, and the click is caught too. Now the whole hit is flat. Sometimes you want that, to hide a sharp part. On a beat it takes the life out." },
    { say: "The bass in the figure is played by an uneven hand: some notes are far softer than others. Here a fast attack is right, since the whole note should come down, not just its end." },
    { say: "Release matters most on the bass. If it is slower than the time between two notes, a loud note still holds the compressor down when the soft one comes. The soft note is turned down for something it didn't do." },
    { say: "Too fast a release has a price as well. Then the level comes up between the hits, and you hear the room, the breath or the hum rise each time. People call that pumping.",
      term: { word: "pumping", means: "hearing a compressor let go: what is behind the part swells up after each loud moment." } },
    { say: "A voice is like the uneven bass: loud words and soft ones, and the soft ones carry meaning too. The same settings are a good start. The demo song has no singer, so this lesson uses the bass." },
    { say: "A good way to find the settings: pull the threshold far too low so that you hear the compressor clearly. Set the attack, then the release, by ear. Then bring the threshold back up until it only works on the loud moments." },
  ],
  maths: [
    { say: "After a time t, an attack of τ has done this share of its work:", formula: math(up("done"), o("="), n(1), o("−"), sup(v("e"), row(o("−"), v("t"), o("/"), v("τ")))) },
    { say: "After the sound stops, a release of τ still holds this share:", formula: math(up("left"), o("="), sup(v("e"), row(o("−"), v("t"), o("/"), v("τ")))) },
    { say: "Two notes over the threshold end up this far apart, if the compressor has time to follow both:", formula: math(up("apart after"), o("="), frac(up("apart before"), v("R"))) },
  ],
  worked: {
    ask: "A stick's click lasts 2 ms. How much of its work has a 10 ms attack done by then, and a 0.1 ms one? The bass notes start about 381 ms apart. How much does a 1 second release still hold when the next note comes, and a 60 ms one?",
    steps: [
      { say: "The 10 ms attack, after 2 ms:", formula: math(n(1), o("−"), off("2", "10"), o("≈"), n("0.18")) },
      { say: "The 0.1 ms attack, after 2 ms:", formula: math(n(1), o("−"), off("2", "0.1"), o("≈"), n("1.00")) },
      { say: "The 1 second release, 381 ms later:", formula: math(off("381", "1000"), o("≈"), n("0.68")) },
      { say: "The 60 ms release, 381 ms later:", formula: math(off("381", "60"), o("≈"), n("0.002")) },
      { say: "The notes are up to 12 dB apart. At 4:1, with time to follow each:", formula: math(frac(row(n(12), u("dB")), n(4)), o("="), n(3), u("dB")) },
    ],
    answer: "The 10 ms attack is only 18% done when the click is over, so the click gets through. The fast one is finished. The 1 second release still holds 68% when the next note starts, and the 60 ms one holds almost nothing. So with the 60 ms release the notes end up close to 3 dB apart.",
  },
  problems: [
    { ask: "On the drums, the figure starts with a 0.1 ms attack and a 30 ms release. How far do the hits stand over the average, before and after?", answer: "18.7 dB before and 18.2 dB after. With a 10 ms attack it is over 22 dB: the hits stand out more than in the untouched part." },
    { ask: "On the uneven bass, the release starts at 1 second. How far apart are the loudest and the softest note?", answer: "12.0 dB before and about 8.0 dB after. Turn the release down to about 60 ms and it is about 3.4 dB, close to the 3 dB of the sum above." },
    { ask: "A snare sounds dull after you compressed it. Which knob do you turn first?", answer: "Attack, up. It is so fast that it takes the click away." },
    { ask: "You hear the breath between a singer's words get louder each time. What do you change?", answer: "Make the release longer, or raise the threshold so that the compressor takes off less." },
    { ask: "The Leveler has no attack or release knob. How would you make a snare's click softer with it?", answer: "You can't set it to. Its attack is about 10 ms, so a click that short gets through. Use a different sound, or turn the High knob down." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and click the Bass. Under its notes is a row of bars, one for each note's velocity. Drag every second bar down to about a quarter of its height: now you have an uneven bass. Open the Stack tab, press +, and pick Leveler under Studio effects. Turn Squeeze to 5 and Level up until it is as loud as before. The soft notes come closer to the loud ones. The Leveler has no threshold, ratio, attack or release: it lets go of a short note fast and a long one slowly by itself. Undo brings the even bass back.",
    href: "/desk",
  },
  why: { say: "That e with a power is the curve of a capacitor that fills through a resistor. In an old compressor, a real one sets the release. That is one stop down.", lesson: "capacitors-rc" },
  gear: { say: "On a bass guitar's pedalboard a compressor often comes first, so that every pedal after it gets a steady level. Put one on Q Amp's floor and try it before and after a drive.", href: "/amp.html" },
  canNow: "set attack and release for punch on drums and for even notes on a bass or a voice, and say why they differ",
  readMore: [
    { name: "Miller Puckette, UC San Diego: Envelope following", href: "https://msp.ucsd.edu/techniques/latest/book-html/node153.html" },
    { name: "Miller Puckette, UC San Diego: Theory and Technique of Electronic Music", href: "https://msp.ucsd.edu/techniques/latest/book-html/" },
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
  ],
};
