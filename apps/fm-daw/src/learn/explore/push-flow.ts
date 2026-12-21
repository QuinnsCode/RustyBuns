// Explore, Circuits, 1 (#7421): push and flow, steady or swinging. The young twin of `voltage-current`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-push-flow",
  level: "explore",
  path: "explore-ee",
  title: "Push and flow: steady or swinging",
  minutes: 7,
  toy: { figure: "toy-swing", say: "Pick a steady push or a swinging one, then turn it up. Watch which way the electrons go, and which way the current is counted." },
  steps: [
    { say: "Two words do most of the work in circuits. Voltage is the push. Current is the flow it drives. Through the same loop, a bigger push drives a bigger current, and the lamp glows brighter.", figure: "toy-swing", set: { push: "9" },
      term: { word: "voltage", means: "the push on the electrons between two points, such as the two ends of a battery, measured in volts (V)." } },
    { say: "Current is counted from + round to −. Electrons carry − charge, so they really go the other way, from − round to +. The two arrows show one flow: gold for the way it is counted, teal for the way the electrons go.", figure: "toy-swing",
      term: { word: "current", means: "the amount of charge flowing by each second, measured in amps (A)." } },
    { say: "A battery gives a steady push. Its + end stays +, so the current always goes the same way round the loop.", figure: "toy-swing", set: { kind: "steady" },
      term: { word: "DC", means: "direct current: a flow that always goes the same way." } },
    { say: "A swinging push keeps swapping which end is +. The electrons go one way, slow, stop and come back, over and over. They rock to and fro on the spot instead of going round.", figure: "toy-swing", set: { kind: "swing" },
      term: { word: "AC", means: "alternating current: a flow that keeps turning round." } },
    { say: "A guitar's pickup is a magnet wound with fine wire, under the strings. A string shaking over it makes a swinging push of about a tenth of a volt, 82 or more swings a second. The picture draws it far bigger and slower. That swing carries the sound to the amplifier.", figure: "toy-swing", set: { kind: "swing", push: "1" },
      term: { word: "signal", means: "a voltage that changes in step with a sound, so a wire can carry the sound." } },
  ],
  tryIt: { say: "Open Circuit Lab and click a copper track near the pedal's input jack. That puts the scope on it: a screen that draws a voltage as a moving line. Play the riff: the line goes above and below the middle, because the guitar's signal swings both ways.", href: "/builder.html" },
  real: { say: "Put numbers on a swinging signal: how high it peaks, and how strong it is on average.", lesson: "voltage-current" },
  canNow: "tell voltage from current, and a steady push from a swinging one",
};
