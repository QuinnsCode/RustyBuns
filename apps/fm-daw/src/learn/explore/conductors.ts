// Explore, What's inside a part, 2 (#7361): why metal conducts and plastic doesn't. The young twin of `bands`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-conductors",
  level: "explore",
  path: "explore-physics",
  title: "Why metal carries electricity and plastic doesn't",
  minutes: 8,
  toy: { figure: "toy-conduct", say: "Pick copper, silicon or plastic, then turn the battery on. Only some of them let the electrons through." },
  steps: [
    { say: "In copper, every atom has let go of one outer electron, and is left with a small + charge. The loose electrons form a crowd that roams between the atoms. Push them with a battery and the whole crowd drifts one way.", figure: "toy-conduct", set: { stuff: "copper" },
      term: { word: "conductor", means: "stuff that lets electrons flow through it easily. Copper, silver and aluminium are good ones." } },
    { say: "Plastic is made of long chains of atoms. Each of its electrons is held tight, by its own atom or in a bond, the link that joins two atoms. A battery can't pull them loose, so almost nothing flows. That is why a cable is copper inside and plastic outside: the plastic keeps the current from reaching your hand or the next wire.", figure: "toy-conduct", set: { stuff: "plastic" },
      term: { word: "insulator", means: "stuff that hardly lets electrons through. Plastic, glass and rubber are good ones." } },
    { say: "Scientists draw this with energy. To move, an electron needs an empty place to move into. In a metal there are plenty, right beside it. In an insulator it first has to make a big jump in energy, and a battery can't give it that much. (This picture uses diamond for the insulator; its numbers are for the real version.)", figure: "band-diagram", set: { mode: "materials" },
      term: { word: "energy gap", means: "the jump an electron has to make before it can move. There is none in a metal, a big one in an insulator, and a small one in silicon." } },
    { say: "Silicon is in between. Its electrons sit in bonds too, but the jump is small, so at room warmth a few shake loose and a trickle flows. This in-between stuff is what chips are made of.", figure: "toy-conduct", set: { stuff: "silicon" },
      term: { word: "semiconductor", means: "stuff in between a conductor and an insulator, such as silicon." } },
  ],
  tryIt: { say: "Open Q Builder and look at the pedal's board. Its lines are copper tracks that carry the signal; the board under them is an insulator that keeps each track apart from the next.", href: "/builder.html" },
  real: { say: "See where the gap comes from: atoms' energy levels spreading into bands.", lesson: "bands" },
  canNow: "say why copper conducts and plastic doesn't",
};
