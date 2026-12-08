// Tour page "Stack it" (#7509, brief 5): speaker load, power amp classes, rails and heat, then stand in front of the stack
// you wired. The hero and the last stop are `stack-stage` (the stack on a stage, heard from where you stand); the stops
// between are the speaker-load, wire-a-stack, tube output, amp classes and rails-and-heat lessons' own figures.
import { conceptHref } from "../../learn/concept.ts";
import { PATHS } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

const PLANNER = PATHS.find((p) => p.id === "planner")?.href ?? "/rooms.html";

export const page: TourPage = {
  id: "stack-it",
  order: 2,
  title: "Stack it",
  promise: "Wire a speaker stack piece by piece, watch the ohms, watts and heat move, then stand in front of it and hear it.",
  description: "Speaker load, power amp classes, rails and heat, all live: wire cabinets onto an amp, watch every number move, then stand on the stage and hear the stack you built.",
  hero: {
    figure: "stack-stage",
    say: "Tap Play the riff. Add a box, flip series and parallel, turn the master, then walk back down the hall and listen to it drop.",
  },
  sections: [
    {
      id: "load", kicker: "The load", title: "A speaker is not one number", figure: "speaker-impedance", set: { wiring: "one" },
      say: [
        "The 8 Ω printed on a cabinet is only its floor. Sweep the pitch and watch it climb: a big hump where the cone likes to bounce, and a rise up top from its coil.",
        "Now wire two boxes. In series their ohms add; in parallel they halve.",
      ],
      why: "The amp only knows the load you hand it. Get it wrong and it either strains or loafs.",
      more: { name: "The speaker as a load", href: conceptHref("speaker-load") },
    },
    {
      id: "wire", kicker: "The wiring", title: "Piece by piece, on one amp", figure: "stack-wiring", set: { amp: "amp-head", box: "cab-4x12", count: "2", wiring: "parallel" },
      say: [
        "Two 4x12 cabinets in parallel on the tube head make 4 Ω, and the head has a 4 Ω tap. Every wire's dashes move as fast as its current.",
        "Try three boxes, or four in series, or swap in the rack amp. The numbers are our gear list's own, the same sums the studio's patch checker runs.",
      ],
      why: "Real stacks are wired this way by hand before every show. Here you can't burn anything trying.",
      more: { name: "Wire a stack", href: conceptHref("wire-a-stack") },
    },
    {
      id: "tubes", kicker: "The tubes", title: "Two tubes taking turns", figure: "tube-push-pull", set: { pairs: "2" },
      say: [
        "Inside the head, power tubes pull on the two ends of a transformer in turn: hundreds of volts and a little current on one side, a few volts and a lot of current on the speaker side.",
        "Two pairs make the 100 W head; one pair makes 50 W.",
      ],
      why: "That transformer is why a tube head has taps: each one matches a different load to the same tubes.",
      more: { name: "The tube output stage", href: conceptHref("tube-output-stage") },
    },
    {
      id: "classes", kicker: "The classes", title: "A, B, AB and D", figure: "power-classes", set: { class: "AB" },
      say: [
        "One wave, four ways to carry it. Class A keeps its parts on all the time and runs hot. Class B hands the wave between two halves and stumbles at the middle.",
        "AB fixes the stumble, and D switches so fast it barely warms up. Watch the meter split the power between the speaker and heat.",
      ],
      why: "The class decides how big, heavy and hot an amp has to be for the same watts.",
      more: { name: "Power amp classes", href: conceptHref("power-amp-classes") },
    },
    {
      id: "heat", kicker: "The heat", title: "Where the lost watts go", figure: "heat-chain", set: { watts: "30" },
      say: [
        "Every watt that isn't sound is heat in a transistor no bigger than a thumbnail. It has to cross the case, a pad and a heatsink to reach the air.",
        "Turn the heat up and watch each step warm. Past about 150 °C the silicon gives up.",
      ],
      why: "Rails and heatsinks are the quiet half of every loud amp. A stack is only as loud as its amp stays cool.",
      more: { name: "Supply rails, heat and heatsinks", href: conceptHref("rails-heat") },
    },
    {
      id: "stage", kicker: "The stage", title: "Now stand in front of it", figure: "stack-stage", set: { amp: "qsc-pld4-5", count: "4", wiring: "series", master: "8", stand: "2" },
      say: [
        "A wall of four cabinets in series on one channel of the rack amp. Stand two metres out, tap Play, then slide back toward the far wall.",
        "Each doubling of the distance takes 6 dB off. The sound also reaches you later, about 3 ms a metre, and Safe for tells you how long your ears would last there.",
      ],
      why: "This is the stage the numbers were for: the same boxes, the same watts, now a level at your ears.",
      more: { name: "Decibels", href: conceptHref("decibels") },
    },
  ],
  forWho: [
    "Guitar players about to plug into a stack for the first time.",
    "Anyone who's carried cabinets for a band and wondered why the wiring matters.",
    "Sound crew and students learning loads, amp classes and heat without risking real gear.",
    "Event planners who want to know how loud it will be at the back of the room.",
  ],
  tryIt: {
    name: "Plan a stage",
    href: PLANNER,
    say: "Open the Event Planner: draw the room, place and aim real stacks, and see the coverage, the power and the gear list for your own show.",
  },
};
