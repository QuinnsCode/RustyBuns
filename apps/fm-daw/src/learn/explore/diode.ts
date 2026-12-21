// Explore, What's inside a part, 4 (#7361): the one-way gate. The young twin of `pn-junction`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-diode",
  level: "explore",
  path: "explore-physics",
  title: "The one-way gate: a diode",
  minutes: 8,
  toy: { figure: "toy-led", say: "Slide the push up, then turn the LED round. One way it lights; the other way it stays dark. The resistor holds the current down to a safe level; its size is in ohms (Ω)." },
  steps: [
    { say: "Join N-type silicon to P-type silicon and you get a diode: a gate that lets current through one way only. An LED (light-emitting diode) is a diode that gives off light while current flows through it.", figure: "toy-led",
      term: { word: "diode", means: "a part that lets current flow through it one way, and blocks it the other way." } },
    { say: "Where the two kinds meet, spare electrons from the N side cross over and drop into holes on the P side. That leaves a thin layer at the join with no loose electrons and no holes: a barrier to the flow.", figure: "junction-form",
      term: { word: "depletion layer", means: "the thin layer at the join that has no loose electrons and no holes left in it." } },
    { say: "Push the wrong way round, and the battery pulls the electrons and holes further back from the join. The barrier gets wider, and almost no current gets through.", figure: "junction-bias", set: { bias: "-2" } },
    { say: "Push the right way round, and the barrier gets thinner. A red LED needs about 1.8 volts before much current flows; then it lights. At 1.5 volts, one AA battery, it stays dark.", figure: "toy-led", set: { push: "1.5" } },
    { say: "This graph shows the same thing: almost no current until the push reaches about 1.8 volts, then the current shoots up.", figure: "iv-curve", set: { part: "led", v: "1.8" } },
    { say: "That is why the toy has a resistor in the loop. Without it, a little more push would make so much current that the LED burns out.", figure: "toy-led", set: { push: "4.5" },
      term: { word: "resistor", means: "a part that holds the current down. Its size is in ohms (Ω): the more ohms, the less current for the same push." } },
  ],
  tryIt: { say: "Open the Swap a circuit part lesson and change the pedal's clipping diodes for LEDs. LEDs need more push to open, so the pedal clips later and sounds more open.", href: "/amp.html?lesson=build" },
  real: { say: "See the junction's bands, the voltage built into the join, and how a push moves the barrier.", lesson: "pn-junction" },
  canNow: "say what a diode does, and light an LED the right way round",
};
