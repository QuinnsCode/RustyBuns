// Explore, Circuits, 2 (#7421): what a resistor does, Ohm's law in words. The young twin of `ohms-law`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-resistor",
  level: "explore",
  path: "explore-ee",
  title: "What a resistor does",
  minutes: 7,
  toy: { figure: "toy-resist", say: "Pick a resistor (its size is in ohms, Ω) and a push, and read the meter (in milliamps, mA). A bigger resistor lets the same push drive less current." },
  steps: [
    { say: "Bare copper wire lets current through very easily. Put a resistor in the loop and the same push drives much less current. The meter on the loop shows how much flows.", figure: "toy-resist",
      term: { word: "resistor", means: "a small part that makes it harder for current to flow, so it sets how much current a push can drive." } },
    { say: "Resistance is measured in ohms. Swap 100 Ω for 1 kΩ, ten times as much, and the same push drives a tenth of the current.", figure: "toy-resist", set: { ohms: "1000" },
      term: { word: "ohm", means: "the unit of resistance, written Ω. 1 kΩ (one kilohm) is 1,000 ohms." } },
    { say: "Now keep the resistor and double the push: the current doubles too. More push, more flow; more resistance, less flow. That one rule works for every resistor in a pedal.", figure: "toy-resist", set: { ohms: "1000", push: "9" },
      term: { word: "milliamp", means: "a thousandth of an amp, the unit of current, written mA. The meter reads in milliamps." } },
    { say: "Current is not used up in a resistor. As much flows out as flows in, all the way round. What the resistor takes is energy: it turns some of the battery's energy into heat, and gets warm.", figure: "toy-resist", set: { ohms: "100", push: "9" } },
    { say: "Inside a resistor, electrons bump into atoms far more often than in copper. Each bump hands some energy to the atoms as heat. That is why, for the same push, more resistance means less current.", figure: "toy-resist", set: { ohms: "1000", push: "9" } },
    { say: "A real resistor is too small to print its value on, so it wears coloured stripes. Start at the end where they bunch up: the first stripes are digits, the next says how many zeros follow, and the one set apart is how close to its value the part is made. Each stripe's colour is named above it, and the whole chart is under the picture.", figure: "colour-code",
      term: { word: "colour code", means: "the stripes on a resistor that give its value: black 0, brown 1, red 2, orange 3, yellow 4, green 5, blue 6, violet 7, grey 8, white 9." } },
  ],
  tryIt: { say: "Open Circuit Lab: on the pedal's board, R1, R2 and so on are resistors. While the riff plays, click the track on each side of one to put the scope on it, a screen that draws the voltage as a moving line. The swings often differ, because the resistor sets the current between them.", href: "/builder.html" },
  real: { say: "Write the rule as a sum, and work out how much heat a part turns into.", lesson: "ohms-law" },
  canNow: "say what a resistor does to the current a push drives",
};
