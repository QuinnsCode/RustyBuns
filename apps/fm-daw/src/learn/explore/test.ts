// Explore, Make a board, 6 (#7435): before a new board gets power, a meter in beep mode checks its copper: two pads of
// one net beep, two nets stay silent, and 9 V to ground must never beep. No volts and no formula: the young twin of
// `board-test`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-test",
  level: "explore",
  path: "explore-boards",
  title: "Test a board",
  minutes: 10,
  toy: { figure: "toy-beep", say: "Put the meter's two probes on two pads of Q Dist's board. It beeps when copper joins them. Then add a blob of solder across C5 and probe 9 V and ground." },
  steps: [
    { say: "Test a new board before it gets any power. A mistake found with the power off costs nothing. The same mistake with the power on can burn a part. So first look closely, then check the copper with a meter.", figure: "toy-beep", set: { pair: "in" },
      term: { word: "multimeter", means: "a tester with two probes, a red and a black, that measures voltage, current and resistance. Most can beep too." } },
    { say: "In beep mode, the meter sends a tiny current out of one probe and looks for it coming back into the other. If copper joins the two pads, it gets back easily and the meter beeps. Two pads of one net must beep, even far apart, like the two ground pins here.", figure: "toy-beep", set: { pair: "gnd" },
      term: { word: "continuity", means: "an unbroken path of metal between two points. The meter's beep mode tests for it." } },
    { say: "Two pads on different nets must stay silent. In and Out are not joined by copper: parts sit between them. If the meter beeps here, copper or solder is touching where it should not.", figure: "toy-beep", set: { pair: "inout" } },
    { say: "The most important test: put the probes on 9 V and ground. It must stay silent. If it beeps, the supply would pour its current straight into ground the moment you plug it in.", figure: "toy-beep", set: { pair: "short" },
      term: { word: "short", means: "a path where there should not be one, so current takes the easy way round instead of through the parts." } },
    { say: "Now there is a blob of solder across C5's two legs, which sit only 2.5 mm apart. The meter beeps: a short. Don't power the board. Heat the blob with the iron and pull it away, then test again until it is silent.", figure: "toy-beep", set: { pair: "short", bridge: "1" },
      term: { word: "solder bridge", means: "solder that has run across from one pad to the next and joined two nets by mistake." } },
  ],
  tryIt: { say: "In Circuit Lab, choose Q Dist, then click one of the copper lines on its board. The scope moves to that line's net: every pin on it is one the meter should beep between.", href: "/builder.html" },
  real: { say: "Power a board for the first time through a current limit, read the voltages each net must show, and follow a signal to a fault.", lesson: "board-test" },
  canNow: "say how a meter's beep mode checks a board, and why 9 V to ground must stay silent",
};
