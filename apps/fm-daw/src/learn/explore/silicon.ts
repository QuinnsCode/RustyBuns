// Explore, What's inside a part, 3 (#7361): silicon, and how a pinch of another element changes it. The young twin of
// `doping`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-silicon",
  level: "explore",
  path: "explore-physics",
  title: "Silicon, the in-between stuff",
  minutes: 10,
  toy: { figure: "toy-silicon", say: "Warm up pure silicon, or swap in a few atoms of phosphorus or boron, and watch which electrons get loose." },
  steps: [
    { say: "Most chips are made of silicon. Each silicon atom joins to four others, and each join is a pair of shared electrons. The atoms line up in a pattern that repeats: a crystal.", figure: "silicon-lattice",
      term: { word: "crystal", means: "a solid whose atoms sit in a pattern that repeats again and again." } },
    { say: "Very cold, pure silicon acts like plastic: every electron is held in a bond, so nothing flows. Slide the warmth up, and now and then a bond shakes loose. That frees an electron, and leaves a gap where it was.", figure: "toy-silicon", set: { mix: "pure", warm: "0" },
      term: { word: "hole", means: "the gap an electron leaves in a bond. It acts like a + charge, and it can move: a nearby electron hops into it, so the gap is now where that electron was." } },
    { say: "Now swap in a few phosphorus atoms. Phosphorus has five outer electrons, but its four bonds need only four. The spare one wanders off, free to carry current. This is N type: N for the negative electrons that move.", figure: "toy-silicon", set: { mix: "phosphorus" },
      term: { word: "doping", means: "adding a tiny bit of another element (a kind of atom, such as phosphorus or boron) to silicon on purpose, to change how well it conducts." } },
    { say: "Swap in boron instead. Boron has only three outer electrons, so one of its bonds is short: a hole. Nearby electrons hop in, one after another, and the hole wanders off. This is P type: P for the holes, which act like + charges.", figure: "toy-silicon", set: { mix: "boron" } },
    { say: "The block as a whole still has no charge. Each phosphorus or boron atom brings as many + protons (the bits in an atom's centre) as − electrons. N and P name the kind of carrier that moves, not a charge on the block.", figure: "doped-crystal" },
    { say: "A real chip swaps far fewer atoms than our toy: about one in a million, or fewer. Swap one in a million, and silicon conducts about a million times better, or more. Put N type next to P type, and you can build a diode, next.", figure: "toy-silicon", set: { mix: "phosphorus", warm: "2" } },
  ],
  tryIt: { say: "Open Q Amp and turn up the drive pedal. Its two clipping diodes are tiny chips of silicon, part N type and part P type, and you can hear them squash the sound.", href: "/amp.html" },
  real: { say: "Meet donors and acceptors, and count how many loose carriers a pinch really gives.", lesson: "doping" },
  canNow: "say what N-type and P-type silicon are",
};
