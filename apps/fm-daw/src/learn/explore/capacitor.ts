// Explore, Circuits, 4 (#7421): a capacitor fills and empties. The young twin of `capacitors-rc`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-capacitor",
  level: "explore",
  path: "explore-ee",
  title: "A capacitor fills up",
  minutes: 8,
  toy: { figure: "toy-fill", say: "Press Fill and watch electrons pile onto one plate. Then empty it, and try the bigger resistor." },
  steps: [
    { say: "A capacitor is two metal plates with a thin gap between them. The gap is an insulator, so no current can cross it.", figure: "toy-fill", set: { mode: "empty" },
      term: { word: "capacitor", means: "a part made of two metal plates kept apart by a thin layer that doesn't conduct. It stores charge on its plates." } },
    { say: "Join it to a battery and the battery pushes electrons onto one plate, and pulls just as many off the other. One plate fills with − charge, the other is left +. No electron crosses the gap.", figure: "toy-fill" },
    { say: "At first the flow is fast. As charge piles up, the plates push back against the battery, so the flow slows. When they push back just as hard, it stops: the capacitor is full.", figure: "toy-fill" },
    { say: "A bigger resistor lets less current through, so the plates take longer to fill. Here 22 kΩ takes almost five times as long as 4.7 kΩ.", figure: "toy-fill", set: { ohms: "22000" } },
    { say: "Swap the battery for a plain wire and the full plates push the electrons back round, until neither plate has spare charge. A capacitor keeps charge, and gives it back.", figure: "toy-fill", set: { mode: "empty" } },
    { say: "A swinging push, like this one, fills one plate and then the other, over and over, so the swing gets through to the far side. A steady push fills it once and then nothing more flows. Pedals use this to pass the music and block a steady push.", figure: "toy-swing", set: { kind: "swing" } },
  ],
  tryIt: { say: "Open Q Builder and pick Q Dist. Put the scope on the track just before C1, the capacitor after the input jack, while the riff plays, then just after it. The music's swing is on both sides.", href: "/builder.html" },
  real: { say: "Find the one number that says how fast it fills, and build a filter that smooths a bright guitar.", lesson: "capacitors-rc" },
  canNow: "say how a capacitor fills and empties, and why a swing gets through it",
};
