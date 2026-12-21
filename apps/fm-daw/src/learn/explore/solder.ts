// Explore, Make a board, 5 (#7423): solder is a metal, mostly tin, that melts at a low heat and bonds to hot, clean
// copper; the safety lines come first. It explains; it is not a how-to. The young twin of `soldering`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-solder",
  level: "explore",
  path: "explore-boards",
  title: "Join it with solder",
  minutes: 10,
  toy: { figure: "toy-melt", say: "Turn up the heat and watch the solder melt and flow round the leg. Turn it down and it sets solid again, holding the leg to the pad. A real iron burns: read the safety step first." },
  steps: [
    { say: "Safety first. An iron's tip is over 300 °C and burns skin the moment it touches. Only ever solder with an adult right beside you. Keep fresh air moving, so the smoke drifts away from your face. Wear safety glasses, most of all when you clip wire legs, which can fly. Wash your hands afterwards.", figure: "toy-melt", set: { heat: "350" },
      term: { word: "flux", means: "a cleaner inside solder wire. It clears the dull skin off hot metal so the solder can stick, and it makes most of the smoke." } },
    { say: "Solder is mostly tin, a metal that turns liquid long before copper does. Lead-free solder melts at about 217 °C, but copper holds out until 1085 °C. So the solder can run over copper parts and leave them whole.", figure: "toy-melt", set: { heat: "20" },
      term: { word: "solder", means: "a soft metal, mostly tin, that melts easily and joins metal parts when it cools." } },
    { say: "Solder is not glue. When melted solder meets clean, hot copper, it runs out across it and bonds to it, metal to metal. When it cools it is solid metal again, and the leg and the pad are joined.", figure: "toy-melt", set: { heat: "350" },
      term: { word: "wetting", means: "melted solder running across a metal and bonding to it, like water on clean glass." } },
    { say: "So the iron heats the metal, not the solder: pad and leg at once. If the pad stays cold, the solder balls up on the leg and never bonds to the pad. A good joint is a smooth cone, which the picture calls a fillet: shiny, or a little duller with lead-free solder.", figure: "solder-joint",
      term: { word: "cold joint", means: "a joint where the solder never bonded to one of the metals, so it may not connect." } },
    { say: "Copper sitting out in air slowly gets a thin, dull skin: the picture calls it oxide. Solder can't grip it, so the flux clears it as it warms. SAC, on the picture's slider, is a lead-free solder: mostly tin, plus small amounts of silver and copper.", figure: "solder-joint",
      term: { word: "oxide", means: "the thin skin a metal grows where air touches it." } },
  ],
  tryIt: { say: "In Circuit Lab, choose Q Dist. Every round or square pad on its board is one spot that gets a joint of solder: there are 69.", href: "/builder.html" },
  real: { say: "Learn what flux does to copper's oxide, how tin bonds to copper, and the order to fit a board's parts.", lesson: "soldering" },
  canNow: "say what solder is, why the iron heats the metal, and how to stay safe",
};
