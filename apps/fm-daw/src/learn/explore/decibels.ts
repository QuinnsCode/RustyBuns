// Explore, Circuits, 5 (#7421): loud and quiet, counted in decibels. The young twin of `decibels`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-decibels",
  level: "explore",
  path: "explore-ee",
  title: "Loud and quiet: decibels",
  minutes: 7,
  toy: { figure: "toy-loud", say: "Turn the sound up 10 dB at a time and press Play. Each step up is ten times the power." },
  steps: [
    { say: "Sound is the air being squeezed and spread, very fast. A louder sound squeezes harder and carries more power.", figure: "toy-loud", set: { db: "0" },
      term: { word: "power", means: "how much energy something carries or uses each second, measured in watts (W)." } },
    { say: "Power covers a huge range. The loudest sound you can stand carries about a million million times the power of the quietest you can hear. Numbers that big are hard to use, so we count in steps.", figure: "toy-loud", set: { db: "40" } },
    { say: "Each 10 dB step up means ten times the power. +10 dB is ten times, +20 dB a hundred times, +30 dB a thousand times.", figure: "toy-loud", set: { db: "30" },
      term: { word: "decibel", means: "a step in level, written dB. 10 dB up is ten times the power; 10 dB down is a tenth." } },
    { say: "Hearing works in steps too. To most people, +10 dB sounds roughly twice as loud, though it is ten times the power. So counting in dB is close to how loudness feels.", figure: "toy-loud", set: { db: "10" } },
    { say: "Loud sound can harm your ears for good. Every 3 dB up is about twice the power, so the time it is safe to listen halves. Keep loud music short and wear earplugs at gigs.", figure: "toy-loud", set: { db: "40" } },
  ],
  tryIt: { say: "Open Speaker Builder and pick a speaker in the Rigs row. Its sheet has a row called Loudest: the most it can play, in dB at 1 m. A speaker whose Loudest is 10 dB higher than another's puts out ten times the sound power.", href: "/speakers.html" },
  real: { say: "Turn two readings into dB, for power and for voltage, and add up a whole chain of gains.", lesson: "decibels" },
  canNow: "say what +10 dB means for the power of a sound",
};
