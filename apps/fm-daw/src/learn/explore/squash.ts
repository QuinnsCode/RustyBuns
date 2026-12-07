// Explore, What's inside a part, 5 (#7361): a diode squashes a guitar wave, and that is distortion. The young twin of
// `diode-drop`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-squash",
  level: "explore",
  path: "explore-physics",
  title: "Squash a wave: how a pedal distorts",
  minutes: 10,
  toy: { figure: "toy-squash", say: "Turn up the drive (how hard the pedal pushes the wave) and watch two diodes cut the top off the wave. Press Play to hear what that does to the sound." },
  steps: [
    { say: "A guitar string shakes back and forth. The pickup, a magnet and a coil of wire under the strings, turns that into a voltage that swings up and down: the signal. Drawn over time, the signal is a wave, and playing harder makes a taller one.", figure: "toy-squash", set: { diodes: "out", drive: "1" },
      term: { word: "wave", means: "here, a line that shows a voltage going up and down over time." } },
    { say: "A distortion pedal has two diodes from the signal to ground, one each way round. While the wave stays well below about 0.6 volts, both gates stay shut and the wave goes through almost untouched.", figure: "toy-squash", set: { drive: "0.4" },
      term: { word: "ground", means: "the wire a circuit measures every voltage from. It is 0 volts." } },
    { say: "The drive knob makes the wave bigger before it reaches the diodes. Turn it up, and the wave tries to go higher: now the gates open and send the extra to ground, so the top and bottom are cut nearly flat.", figure: "toy-squash", set: { drive: "3" },
      term: { word: "clipping", means: "cutting off the top and bottom of a wave where it goes past a limit." } },
    { say: "A clipped wave has new tones in it, mostly higher ones, that the string never played. They make the sound fuzzy and buzzy. Press Play on the toy with the diodes in, then out, and hear them come and go.", figure: "diode-clip",
      term: { word: "distortion", means: "a change in a wave's shape that adds new tones to the sound." } },
  ],
  tryIt: { say: "Open Q Amp, play the riff and turn up the drive pedal. You are pushing the wave harder into the same two diodes.", href: "/amp.html" },
  real: { say: "Work out why a diode opens at about 0.6 volts, and why that is only a rule of thumb.", lesson: "diode-drop" },
  canNow: "say how a diode squashes a wave, and what distortion is",
};
