// Explore, Make a board, 5 (#7423): solder is a metal that melts at a low heat and bonds to hot, clean copper; the
// safety lines come first. It explains; it is not a how-to. The young twin of `soldering`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-solder",
  level: "explore",
  path: "explore-boards",
  title: "Join it with solder",
  minutes: 10,
  toy: { figure: "toy-melt", say: "Turn up the heat and watch the solder melt and flow round the leg. Turn it down and it sets solid again, holding the leg to the pad." },
  steps: [
    { say: "Safety first. An iron's tip is over 300 °C: it burns skin the moment it touches. Only solder with an adult right beside you. Keep fresh air moving: the smoke is flux fumes. Wear safety glasses, most of all when you clip wire legs, which can fly. Wash your hands afterwards.", figure: "toy-melt", set: { heat: "350" },
      term: { word: "flux", means: "a cleaner inside solder wire that clears the dull skin off hot metal, so the solder can stick." } },
    { say: "Solder is a metal that melts at a low heat. Lead-free solder melts at about 217 °C, and copper not until 1085 °C. So melted solder can run over copper parts without melting them.", figure: "toy-melt", set: { heat: "20" },
      term: { word: "solder", means: "a soft metal that melts easily and joins metal parts when it cools." } },
    { say: "Solder is not glue. When melted solder touches clean, hot copper, it spreads out over it and bonds to it, metal to metal. When it cools it is solid metal again, and the leg and the pad are joined.", figure: "toy-melt", set: { heat: "350" },
      term: { word: "wetting", means: "melted solder spreading over a metal and bonding to it, like water on clean glass." } },
    { say: "So the iron heats the metal, not the solder: the pad and the leg together. If the pad stays cold, the solder balls up on the leg and never bonds to the pad. A good joint is a smooth, shiny cone.", figure: "solder-joint",
      term: { word: "cold joint", means: "a joint where the solder never bonded to one of the metals, so it may not connect." } },
  ],
  tryIt: { say: "Open Q Builder and pick Q Dist. Every round or square pad on its board is one spot that gets a joint of solder: there are 69.", href: "/builder.html" },
  real: { say: "Learn what flux does to copper's oxide, how tin bonds to copper, and the order to fit a board's parts.", lesson: "soldering" },
  canNow: "say what solder is, why the iron heats the metal, and how to stay safe",
};
