// Explore, Circuits, 6 (#7421): make a speaker buzz. The young twin of `speaker-load`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-speaker",
  level: "explore",
  path: "explore-ee",
  title: "Make a speaker buzz",
  minutes: 8,
  toy: { figure: "toy-buzz", say: "Give the speaker a steady push, then a swinging one, and press Play. Only the swinging one makes a note." },
  steps: [
    { say: "Inside a speaker, a coil sits in the gap of a strong magnet: wire wound on a light tube. The tube is glued to a cone of stiff paper or plastic.", figure: "toy-buzz",
      term: { word: "coil", means: "wire wound round and round, like thread on a reel." } },
    { say: "Current through the coil makes it a magnet too. The big magnet pushes it or pulls it, depending on which way the current goes, and the cone moves with it.", figure: "toy-buzz", set: { kind: "steady" } },
    { say: "A steady push moves the cone once and holds it there. You hear a click as it moves, then nothing: a sound needs the air pushed back and forth.", figure: "toy-buzz", set: { kind: "steady" } },
    { say: "A swinging push moves the cone out and in, over and over. Each push squeezes the air in front of it, each pull spreads it, and those waves travel to your ears as sound.", figure: "toy-buzz", set: { kind: "swing" } },
    { say: "The number of swings each second sets the note. 110 a second is the low A string of a guitar; 440 is the A above middle C.", figure: "toy-buzz", set: { hz: "440" },
      term: { word: "pitch", means: "how high or low a note sounds, set by how many swings it makes each second." } },
    { say: "To an amplifier, a speaker is a load. A speaker marked 8 ohms is near that for much of its range, but far more at the low note where it rings on its own. So the amplifier's job changes with the music.", figure: "toy-buzz", set: { hz: "60" },
      term: { word: "load", means: "whatever an amplifier pushes current through. How easily current flows through it decides how much the amplifier must give." } },
  ],
  tryIt: { say: "Open Speaker Builder and press Listen: a bass loop plays through a real speaker plan's box. Press No box to hear the same loop without the box, and listen to what changes in the deep notes.", href: "/speakers.html" },
  real: { say: "Watch the load an amplifier really sees as the pitch sweeps, and wire two cabinets in a row and side by side.", lesson: "speaker-load" },
  canNow: "say how a speaker turns a swinging push into sound",
};
