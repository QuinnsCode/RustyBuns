// Explore, Make it loud, 4 (#7422): hum is the mains' 50 or 60 waves a second getting into a signal, often through a
// ground loop, and the safe ways to break one (never the safety earth). The young twin of `ground-hum`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-hum",
  level: "explore",
  path: "explore-setup",
  title: "Why it hums",
  minutes: 10,
  toy: { figure: "toy-hum", say: "A scope on a guitar signal with hum on it (Hz means waves a second). Break the loop and the hum almost goes; turn the guitar off to see the hum alone. Press Play to hear it." },
  steps: [
    { say: "Power from a wall socket is not steady. Its voltage rises and falls 50 times each second across much of the globe, and 60 times in North America and a few more countries. Gear runs on that power, and a little of the swing can creep into a signal.", figure: "toy-hum", set: { guitar: "off" },
      term: { word: "mains", means: "the power in the wall sockets, sent from a power station." } },
    { say: "That leak is hum: a low, steady note at the mains' own pitch, 50 or 60 Hz, often with some of its higher copies too. It sits under the music, and it stays when the band stops.", figure: "toy-hum", set: { guitar: "on" },
      term: { word: "hum", means: "a low, steady note from the mains that has got into a signal." } },
    { say: "One common way in is a ground loop: two boxes connected by two routes. One is the cable's shield, the wire mesh round its inner wire. The other is the earth wire in each mains plug, a safety wire through the building. Round that loop a small mains current can flow, through the shield.", figure: "ground-loop",
      term: { word: "ground", means: "the wire a box measures every voltage from. It is 0 volts." } },
    { say: "Make the loop harmless: the ground lift switch on a DI box, an isolating transformer (it passes the signal with no wire joining its two sides), or both boxes on one power strip. Never cut or tape over a plug's earth pin: it stops a fault making metal live, and that can kill.", figure: "ground-loop", set: { fix: "lift" },
      term: { word: "DI box", means: "a small box that takes an instrument's signal into a mixing desk's microphone input." } },
    { say: "With the loop broken, the hum falls to almost nothing and the guitar is clean again. On the scope, the guitar's fast wave stops riding up and down on the slow one.", figure: "toy-hum", set: { loop: "broken" } },
  ],
  tryIt: { say: "In Q Amp, open the Board and choose the 9 V brick. Every outlet on it shares one ground, so each pedal is connected to its neighbour by two routes: its cable and the supply. Now choose Isolated, 8 outs: no outlet is connected to another, so those loops are broken.", href: "/amp.html" },
  real: { say: "See how big the hum gets, why the shield carries it, and how much each safe fix cuts it.", lesson: "ground-hum" },
  canNow: "say where hum comes from, and the safe ways to stop it",
};
