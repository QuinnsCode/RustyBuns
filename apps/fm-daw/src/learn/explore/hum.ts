// Explore, Make it loud, 4 (#7422): hum is the mains' 50 or 60 waves a second getting into a signal, often through a
// ground loop, and the safe ways to break one (never the safety earth). The young twin of `ground-hum`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-hum",
  level: "explore",
  path: "explore-setup",
  title: "Why it hums",
  minutes: 10,
  toy: { figure: "toy-hum", say: "A scope on a guitar signal with hum on it. Break the loop and the hum almost goes; turn the guitar off to see the hum alone. Press Play to hear it." },
  steps: [
    { say: "The power in a wall socket is not steady. Its voltage swings up and down 50 times a second in most of the world, and 60 times in North America and a few other places. Gear runs on that power, and some of the swing can leak into a signal.", figure: "toy-hum", set: { guitar: "off" },
      term: { word: "mains", means: "the power in the wall sockets, sent from a power station." } },
    { say: "That leak is hum: a low, steady note at the mains' own pitch, 50 or 60 Hz, often with some of its higher copies too. It sits under the music, and it stays when the band stops.", figure: "toy-hum", set: { guitar: "on" },
      term: { word: "hum", means: "a low, steady note from the mains that has got into a signal." } },
    { say: "One common way in is a ground loop. Two boxes are joined twice: by the cable's shield, and by the earth wire in each mains plug. That makes a loop, and a small mains current can run round it, along the same shield the signal uses.", figure: "ground-loop",
      term: { word: "ground", means: "the wire a box measures every voltage from. It is 0 volts." } },
    { say: "Make the loop harmless on the signal side: a DI box's ground lift switch, an isolating transformer, or both boxes on one power strip. Never cut or tape over a plug's earth pin: it stops a fault from making metal live, which can kill.", figure: "ground-loop", set: { fix: "lift" },
      term: { word: "DI box", means: "a small box that takes an instrument's signal into a mixing desk's microphone input." } },
    { say: "With the loop broken, the hum falls to almost nothing and the guitar is clean again. On the scope, the guitar's fast wave stops riding up and down on the slow one.", figure: "toy-hum", set: { loop: "broken" } },
  ],
  tryIt: { say: "Open Q Amp and its Board. Pick the 9 V brick: its outlets share one ground, so each pedal is joined to the next twice, by its cable and by the supply. Then pick the Isolated, 8 outs supply: each outlet stands alone, and those loops are gone.", href: "/amp.html" },
  real: { say: "See how big the hum gets, why the shield carries it, and how much each safe fix cuts it.", lesson: "ground-hum" },
  canNow: "say where hum comes from, and the safe ways to stop it",
};
