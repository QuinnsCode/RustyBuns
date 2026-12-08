// Tour page "Why it sounds like that" (#7509, brief 3): the three things that give an amp its voice, each one a curve
// you bend and then a riff you hear on the real amp. Soft and hard clipping, the tone stack, the tube output stage.
// The curves are the How it works lessons' own figures; amp-hear plays Q Amp's head on the rig Q Amp runs.
import { conceptHref } from "../../learn/concept.ts";
import type { TourPage } from "../tour.ts";

export const page: TourPage = {
  id: "why-it-sounds",
  order: 2,
  title: "Why it sounds like that",
  promise: "Grit, warmth, bite and roar are three curves inside the amp. Bend each one and hear it.",
  description: "Soft clipping or hard, the tone stack's scoop, the power tubes pushed hard: bend each curve with a knob and hear it on a real tube amp, worked out sample by sample.",
  hero: {
    figure: "amp-hear", set: { knobs: "gain" },
    say: "Tap Play, then turn Gain. That's Q Brit 3: three tubes, a tone stack, two power tubes and a 4x12 cabinet, worked out sample by sample. Watch the held note's wave grow corners and its overtones climb while you hear it go from clean to crunch.",
  },
  sections: [
    {
      id: "soft-hard", kicker: "Clipping", title: "Two ways to cut a wave", figure: "clip-hard-soft",
      say: [
        "Push a wave harder than a circuit can swing and its tops get cut. How they get cut is the whole story.",
        "On the left, Q Dist: the diodes sit after the gain and chop the top off flat. On the right, Q Drive: the same diodes sit in the op-amp's feedback and round it off. Raise Input and watch the bars.",
      ],
      why: "A flat cut sprays many high harmonics: fizz and bite. A rounded one adds fewer: smooth and thick. Same parts, different spot.",
      more: { name: "Clipping", href: conceptHref("clipping") },
    },
    {
      id: "warm", kicker: "Tube or transistor", title: "Why people call tubes warm", figure: "clip-compare",
      say: [
        "One sine into a 12AX7 tube stage and a transistor stage, each pushed equally hard from the point where it starts to distort.",
        "The tube bends early and gently and adds a few low harmonics. The transistor stays clean longer, then hits a wall.",
      ],
      why: "Low harmonics sit in tune with the note, so a pushed tube sounds fuller, not harsher. That's the warmth.",
      more: { name: "Soft and hard clipping", href: conceptHref("soft-hard-clipping") },
    },
    {
      id: "tone-curve", kicker: "The tone stack", title: "Three knobs, one curve", figure: "tone-bend",
      say: [
        "Bass, Mid and Treble aren't three separate filters. They're one passive network of three caps and three pots, and every knob bends the same curve.",
        "Turn Mid down and watch the dip in the middle. Then turn Bass and see the dip move too.",
      ],
      why: "That dip, the scoop, is a big part of what tells one amp's voice from another's.",
      more: { name: "The tone stack", href: conceptHref("tone-stack") },
    },
    {
      id: "tone-hear", kicker: "Hear the curve", title: "Now play through it", figure: "amp-hear", set: { knobs: "tone" },
      say: [
        "The same tone stack, inside the amp. Tap Play and turn the knobs.",
        "The bars are the held note and its overtones. The curve you bent above is pressed into them: cut Treble and the high bars fall, cut Mid and the middle ones sink.",
      ],
      why: "On the amp the tone stack sits after the tubes have clipped, so it shapes the grit as well as the note.",
    },
    {
      id: "output", kicker: "The output stage", title: "Two big tubes, taking turns", figure: "tube-push-pull",
      say: [
        "At the end of the amp, two power tubes pull in turn on a transformer. On their side: hundreds of volts and a small current. On the speaker's side: tens of volts and amperes.",
        "Raise the watts and watch both sides swing.",
      ],
      why: "These tubes run out of swing too. When they do, the whole amp squashes and breathes. That's the sound of a loud amp, not just a louder one.",
      more: { name: "The tube output stage", href: conceptHref("tube-output-stage") },
    },
    {
      id: "master", kicker: "Turn it up", title: "Push the power tubes", figure: "amp-hear", set: { knobs: "master", gain: "3" },
      say: [
        "Gain starts low here, so the small tubes stay nearly clean. Tap Play and raise Master.",
        "Watch Level out in the readout. The first few turns add a lot. Past about 3 they add almost nothing: the power tubes and their supply have run out of swing, and the amp squashes instead of getting louder.",
      ],
      why: "Gain distorts early in the amp, Master late, in the big tubes and the supply that sags under them. That squash is the feel of an amp turned all the way up.",
    },
  ],
  forWho: [
    "Guitar players who turn knobs by ear and want to know what each one actually does.",
    "Pedal and amp builders choosing where the clipping goes.",
    "Producers who want words for crunch, warmth and fizz.",
    "Anyone who has heard a loud amp and wondered why it doesn't just sound like a quiet one turned up.",
  ],
  tryIt: {
    name: "Open Q Amp",
    href: "/amp.html",
    say: "Plug in a guitar, or play the built-in riff, through the same heads, pedals and cabinets. Every curve on this page is running under its knobs.",
  },
};
