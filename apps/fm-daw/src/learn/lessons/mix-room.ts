// Reverb and depth: Sound and mixing (#8432). One stop down is pan and width: left and right first, then near and far.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const sqrt = (...inside: Parameters<typeof row>) => sup(row(o("("), ...inside, o(")")), row(n(1), o("/"), n(2)));

export const lesson: ConceptLesson = {
  id: "mix-room",
  path: "mix",
  title: "Reverb and depth",
  minutes: 25,
  wonder: { figure: "mix-room", say: "Everybody stands right in front of you. Turn the pad's reverb up and hear it walk to the back of the room. Then do the same with the drums, and notice what happens to the beat." },
  steps: [
    { say: "Pan puts a part left or right. Depth is the other direction: near or far. Your ear hears it mostly from reverb, the sound that reaches you after it has bounced off the walls.",
      term: { word: "reverb", means: "thousands of echoes from a room, so close together that you hear one fading tail." } },
    { say: "Close to someone, you hear mostly them. Walk away and their direct sound gets weaker, but the room's sound stays about the same everywhere. So more reverb against the dry sound means further back.",
      term: { word: "dry and wet", means: "dry is the sound itself, wet is only the effect, here the reverb." } },
    { say: "At one distance the two are equally loud. Past it, the room wins and words get hard to follow. In a living room that distance is less than a metre.",
      term: { word: "critical distance", means: "how far from a sound its direct level and the room's reverb are equal." } },
    { say: "On a desk you don't walk. Every part has a send: a second fader that feeds one shared reverb. One room for everybody is what makes the parts sound as if they were played together.",
      term: { word: "send", means: "a copy of a part, at its own level, that goes to a shared effect." } },
    { say: "Decay is how long the tail lasts: the time to fall by 60 dB, called RT60. A tail that is longer than the gap between the hits fills that gap. For a fast song choose a short decay, for a slow one a longer one.",
      term: { word: "RT60", means: "the time a room's sound takes to fall by 60 dB after the source stops." } },
    { say: "Pre-delay is a short gap before the reverb starts. Standing close to a singer in a big hall, you hear them first and the hall a moment later. So a gap of 20 to 40 ms gives a part a big room and still keeps it in front.",
      term: { word: "pre-delay", means: "the time between a sound and the first of its reverb." } },
    { say: "Keep the lows out of the reverb. A long tail on a kick or a bass turns into mud. Our Space reverb filters out what is under about 150 Hz before it starts, and the demo's bass sends nothing at all." },
    { say: "Not everything can be far away. Something is only at the back if something else is in front. Choose one or two parts to stay dry, and let the others have the room." },
  ],
  maths: [
    { say: "How long a room rings, from its volume V in m³ and its absorption A in m² (Sabine's rule):", formula: math(sub(v("T"), n(60)), o("="), n("0.161"), frac(v("V"), v("A"))) },
    { say: "The distance where direct sound and reverb are equal, in metres, for a source that sounds the same on all sides:", formula: math(sub(v("d"), up("c")), o("≈"), n("0.057"), sqrt(v("V"), o("/"), sub(v("T"), n(60)))) },
    { say: "With the reverb S dB against the dry sound, a part seems to stand at:", formula: math(v("d"), o("="), sub(v("d"), up("c")), o("×"), sup(n(10), row(v("S"), o("/"), n(20)))) },
    { say: "And after a time t the tail has fallen by:", formula: math(o("−"), n(60), frac(v("t"), sub(v("T"), n(60))), u("dB")) },
  ],
  worked: {
    ask: "A room is 10 by 8 by 4 metres and absorbs like 34.3 m² of open window. How long does it ring, and what is its critical distance? The keys have their reverb at −6 dB: how far away do they seem? The song runs at 118 beats a minute: how much of the tail is left after one beat?",
    steps: [
      { say: "The volume is 10 × 8 × 4 = 320 m³, so:", formula: math(sub(v("T"), n(60)), o("="), n("0.161"), o("×"), frac(n(320), n("34.3")), o("≈"), n("1.5"), u("s")) },
      { say: "The critical distance:", formula: math(sub(v("d"), up("c")), o("≈"), n("0.057"), o("×"), sqrt(n(320), o("/"), n("1.5")), o("≈"), n("0.83"), u("m")) },
      { say: "The keys, at −6 dB:", formula: math(n("0.83"), o("×"), sup(n(10), row(o("−"), n(6), o("/"), n(20))), o("≈"), n("0.42"), u("m")) },
      { say: "One beat lasts 60 / 118 = 0.508 s. The tail has fallen by:", formula: math(o("−"), n(60), o("×"), frac(n("0.508"), n("1.5")), o("≈"), o("−"), n("20.3"), u("dB")) },
    ],
    answer: "The room rings for 1.5 s and its critical distance is about 0.83 m. The keys seem to stand half that far away, about 0.42 m. After one beat the tail is 20.3 dB down: you still hear it, but the next hit covers it.",
  },
  problems: [
    { ask: "On the figure, turn the pad's reverb to 0 dB. Where does the pad stand?", answer: "On the dashed line: the readout says 1.00 × the even distance. Its reverb is as loud as the pad itself." },
    { ask: "You set a decay of 4 s. How far has the tail fallen after one beat of 0.508 s?", answer: "60 × 0.508 / 4 ≈ 7.6 dB. The next hit comes while the last one is still loud, so everything runs together." },
    { ask: "What extra path does a pre-delay of 20 ms stand for?", answer: "Sound goes about 343 m in a second, so 0.020 × 343 ≈ 6.9 m: to a wall about three and a half metres away and back." },
    { ask: "You want a singer in front, but in a big hall. What do you set?", answer: "A long decay, a pre-delay of 20 to 40 ms, and a low send. The hall is there, and the words come first." },
    { ask: "You turned the reverb up on every part and the mix sounds far away and unclear. Why isn't it deep?", answer: "Because nothing is near. Depth is a difference. Take the reverb off the drums' kick, the bass and the lead part." },
  ],
  check: {
    say: "Open QDAW, press Start, then Play, and open the Mixer tab. Each strip has a knob called Send Space: Space is our shared reverb and echo. Turn it up on the Pad and leave the Kick and the Bass at zero: the pad steps back and the beat stays in front. The Space amount under Feel sets the whole room at once. Space has no decay or pre-delay knob: its tail is long, and its echo follows the song's tempo.",
    href: "/desk",
  },
  why: { say: "First left and right, then near and far. How two speakers can put a sound between them is one stop down.", lesson: "mix-pan" },
  gear: { say: "A guitar amp's spring reverb is a real spring in a box: the sound runs along the metal and bounces off its ends. Put one on Q Amp's floor and pluck a short note.", href: "/amp.html" },
  canNow: "place parts near or far with a shared reverb, and choose its decay and pre-delay to fit the song",
  readMore: [
    { name: "Miller Puckette, UC San Diego: Controlling reverberators", href: "https://msp.ucsd.edu/techniques/latest/book-html/node112.html" },
    { name: "Miller Puckette, UC San Diego: Reverberator", href: "https://msp.ucsd.edu/techniques/latest/book-html/node124.html" },
    { name: "MIT OpenCourseWare 21M.380: Recording Techniques and Audio Production", href: "https://ocw.mit.edu/courses/21m-380-music-and-technology-recording-techniques-and-audio-production-fall-2016/" },
  ],
};
