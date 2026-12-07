// Explore, Make it loud, 2 (#7422): a microphone turns the air's push into a small voltage that copies it, a signal;
// a speaker, through an amp, does the reverse. The young twin of `speaker-load`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-mic",
  level: "explore",
  path: "explore-setup",
  title: "Sound in, sound out: microphone and speaker",
  minutes: 8,
  toy: { figure: "toy-mic", say: "Sound comes in at the top, the microphone turns it into a signal, and the speaker at the bottom turns it back into sound. Try a guitar-like wave, or pull out the cable. Press Play to hear it." },
  steps: [
    { say: "A microphone has a thin skin that the air's waves push and pull. In a dynamic microphone, the usual kind on a stage, a tiny coil of wire is glued to that skin and sits in a magnet's field. Move a coil through a magnet's field and a voltage appears across its ends.", figure: "toy-mic",
      term: { word: "voltage", means: "the push that moves electrons along a wire; it is counted in volts (V)." } },
    { say: "The voltage goes up while the air is pressed and down while it is thinned, so it copies the sound's wave. A voltage that carries sound like this is a signal. A microphone's is small: a few thousandths of a volt for a voice.", figure: "toy-mic", set: { wave: "smooth" },
      term: { word: "signal", means: "a voltage that goes up and down in the same shape as a sound." } },
    { say: "The middle band of the toy is a scope. A guitar-like wave has bumps in its shape, and the signal has the very same bumps: the microphone copies the shape, not just the pitch.", figure: "toy-mic", set: { wave: "guitar" },
      term: { word: "scope", means: "a screen that draws a voltage as a line moving over time: up for more, down for less." } },
    { say: "A speaker works the other way round. An amp makes the signal much bigger, and it runs through a coil fixed to the cone, close to a magnet. The coil is pushed and pulled, the cone moves with it, and the air is pressed and thinned again.", figure: "toy-mic", set: { wave: "guitar" },
      term: { word: "amp", means: "short for amplifier: a box that makes a signal big enough to move a speaker." } },
    { say: "Pull out the cable and no signal reaches the speaker. The line goes flat and the cone stays still, even though sound still reaches the microphone.", figure: "toy-mic", set: { cable: "out" } },
  ],
  tryIt: { say: "Open Q Amp, play the riff and press Scope above a screen. The moving line is the signal on its way to your speakers: the same ups and downs their cones will make.", href: "/amp.html" },
  real: { say: "See what a speaker really is to the amp that drives it: a coil in a magnet, whose load changes with pitch.", lesson: "speaker-load" },
  canNow: "say how a microphone and a speaker turn sound into a signal and back",
};
