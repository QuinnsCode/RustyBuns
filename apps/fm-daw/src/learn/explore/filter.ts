// Explore, Make it loud, 5 (#7422): a note is many pitches at once, and a filter lets some through more than others:
// one resistor and one capacitor cut the highs, or swapped round, the lows. The young twin of `capacitors-rc`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-filter",
  level: "explore",
  path: "explore-setup",
  title: "What a filter does to a sound",
  minutes: 10,
  toy: { figure: "toy-filter", say: "A buzzy note is many pitches at once (Hz means waves a second). Pick a filter and slide its corner, and watch which pitches it turns down. Press Play to hear it." },
  steps: [
    { say: "Most sounds are many pitches at once. A buzzy note at 110 Hz also has 220, 330, 440 Hz and on up, each a little weaker. Those higher pitches are what make it sound buzzy instead of smooth.", figure: "toy-filter", set: { kind: "off" },
      term: { word: "overtones", means: "the higher pitches inside a note, above the one you name it by." } },
    { say: "A filter lets some pitches through more than others. This one turns down the pitches above its corner, the highs. The note keeps its pitch, but sounds duller and softer.", figure: "toy-filter", set: { kind: "low", hz: "500" },
      term: { word: "filter", means: "a circuit that lets some pitches through more than others." } },
    { say: "This filter is just two parts. The signal goes through a resistor, which holds the current down, and then a capacitor goes from the signal to ground. Fast swings get through a capacitor easily, so the highs leak away to ground; slow ones go on.", figure: "toy-filter", set: { kind: "low", hz: "300" },
      term: { word: "capacitor", means: "a part made of two thin metal sheets kept apart by a gap. It holds charge, and lets a fast swing through more easily than a slow one." } },
    { say: "Swap the two parts round and you get the other kind: it turns down the lows and lets the highs through. The further a pitch is past the corner, the more it is turned down.", figure: "toy-filter", set: { kind: "high", hz: "1200" },
      term: { word: "corner", means: "the pitch where a filter starts to bite: there it has turned a sound down to about seven tenths of its size." } },
    { say: "The Bass and Treble knobs on an amp, and the tone knob on a guitar, are filters. Turn that knob down and more of the highs leak to ground through its capacitor, so the sound gets duller.", figure: "toy-filter", set: { kind: "low", hz: "2000" } },
  ],
  tryIt: { say: "Open Q Amp, play the riff and press Spectrum above a screen. Turn Treble right down, then right up, and watch the bars on the right, the high pitches, fall and rise.", href: "/amp.html" },
  real: { say: "See how a capacitor charges, where a filter's corner sits, and how steeply it cuts past it.", lesson: "capacitors-rc" },
  canNow: "say what a filter does to a sound, and the two simplest kinds",
};
