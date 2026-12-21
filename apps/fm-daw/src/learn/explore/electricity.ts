// Explore, What's inside a part, 1 (#7361): what electricity is. The young twin of `electron`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-electricity",
  level: "explore",
  path: "explore-physics",
  title: "What is electricity?",
  minutes: 8,
  toy: { figure: "toy-wire", say: "Turn the switch on: every electron in the wire starts to creep round at once, and the lamp lights. Give it more push and the lamp glows brighter." },
  steps: [
    { say: "Everything around you is made of atoms, far too small to see. An atom has a heavy centre with tiny electrons around it.", figure: "electron-zoom",
      term: { word: "electron", means: "one of the tiny bits around the centre of an atom. Every electron carries the same small amount of negative (−) charge, the thing that makes tiny bits push and pull on each other." } },
    { say: "In a metal wire, some electrons are loose. They jiggle about fast in every direction, but on their own they go nowhere much. A battery gives them all a push, and then they slowly creep along the wire together.", figure: "wire-drift",
      term: { word: "free electron", means: "an electron that has left its own atom and can roam the whole wire." } },
    { say: "The second arrow shows the way current is counted: from + to −. People chose that way before anyone knew about electrons. The electrons themselves move the other way, from − to +.", figure: "wire-drift",
      term: { word: "current", means: "how much charge flows past a point each second. More electrons going past means more current." } },
    { say: "Electrons only flow round a full loop. Turn the switch off and the loop has a gap: the electrons can't cross it, so the flow stops all the way round.", figure: "toy-wire", set: { on: "0" },
      term: { word: "circuit", means: "a loop of wire and parts that electrons can flow all the way round." } },
    { say: "A battery's push is measured in volts. More push makes more current, and the lamp glows brighter.", figure: "toy-wire", set: { push: "9" },
      term: { word: "volt", means: "the unit of push. One AA battery gives 1.5 volts, and two in a row give 3." } },
    { say: "Each electron creeps slowly, much less than a millimetre a second. But the push reaches the whole loop almost at once, so they all start together, and the lamp lights the moment you switch it on.", figure: "wire-drift" },
  ],
  tryIt: { say: "Open Circuit Lab and click a copper track on the pedal's board. That puts the scope on it: a screen that draws a voltage as a moving line. Play, and the line moves with the music: it is the push on that track's electrons.", href: "/builder.html" },
  real: { say: "Count how many electrons go past each second, and work out just how slowly they creep.", lesson: "electron" },
  canNow: "say what electricity is: electrons pushed round a loop",
};
