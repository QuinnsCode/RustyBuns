// Tour page "The whole chain on one page" (#7509, brief 14): the front door of the Tour. The hero is `chain-map`, one
// zoomable map from an electron to a crowd with every Tour page and every Learn lesson at its stop, read from the Tour's
// own glob and Learn's lists, so a page that lands later is on it by itself. The stops below walk the same chain, each a
// live figure from the Tour page that goes deeper.
import { TOUR_PAGE } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

// tour.ts finds this file, so it can't import tourHref back from there
const tour = (id: string) => `${TOUR_PAGE}?page=${id}`;

export const page: TourPage = {
  id: "whole-chain",
  order: -1,
  title: "The whole chain on one page",
  promise: "One map from a single electron to a crowd at a festival. Zoom in anywhere and walk through the door.",
  description: "A live, zoomable map of Qollab Studio from the electron to the crowd, with every Tour page and every lesson at the stop where it happens.",
  hero: {
    figure: "chain-map",
    say: "Drag it, pinch it, tap a stop's name to fly in. Every coloured card is a Tour page and every outlined one is a lesson, and each one opens. Tap Play the chain to hear the electron pass each stop.",
  },
  sections: [
    {
      id: "bottom", kicker: "The bottom", title: "Start with one electron", figure: "electron-zoom",
      say: [
        "This is a real pedal, zoomed into its board, a diode, the silicon crystal, one atom and one electron.",
        "Drag the slider back out. Every stop on the map above is somewhere on this zoom.",
      ],
      why: "Everything you hear in Qollab Studio starts as electrons being pushed around. The map begins where they do.",
      more: { name: "Tour: Quantum to stage", href: tour("quantum-to-stage") },
    },
    {
      id: "pedal", kicker: "A pedal", title: "Stomp the box the chain builds", figure: "pedal-play",
      say: [
        "Two diodes, an op-amp and a few parts make this pedal. Stomp it and hear the riff go from clean to gritty.",
        "Turn Drive and watch the wave beside it lose its tops.",
      ],
      why: "The junctions and transistors in the first stops become this sound, part for part.",
      more: { name: "Tour: Build the pedal you played", href: tour("build-the-pedal") },
    },
    {
      id: "five", kicker: "Every view", title: "One riff, seen five ways", figure: "riff-five", set: { views: "wave,spectrum,circuit" },
      say: [
        "The same notes as a wave, as pitches and as current in the circuit, all on one clock.",
        "Switch on the room and the players to see the same riff in 3D.",
      ],
      why: "Each stop on the map is one way of looking at the same sound. Here you see several at once.",
      more: { name: "Tour: Every dimension", href: tour("every-dimension") },
    },
    {
      id: "room", kicker: "The crowd", title: "From your bedroom to a festival field", figure: "room-hear", set: { room: "field", rooms: "bedroom,field" },
      say: [
        "One song, played in a small bedroom and then on an open field, through the studio's own sound model.",
        "Press Play and switch rooms. Walls, speakers and people change what reaches you.",
      ],
      why: "This is the top of the map: the electrons at the bottom, moving the air in front of a crowd.",
      more: { name: "Tour: Bedroom to the big stage", href: tour("bedroom-to-stage") },
    },
    {
      id: "doors", kicker: "Every door", title: "One account opens all of it", figure: "room-map",
      say: [
        "The lessons, the gear, the rooms you share. Tap a door to see what is behind it.",
        "Show signed in shows what one eqosys sign-in opens.",
      ],
      why: "The map shows how the parts fit together. This shows how to walk in.",
      more: { name: "Tour: One account, every room.", href: tour("one-account") },
    },
  ],
  forWho: [
    "Anyone new to Qollab Studio who wants the whole picture before choosing where to start.",
    "Students who want to see how a physics lesson leads to a pedal, an amp and a room.",
    "Teachers who want one page that shows where each lesson fits.",
    "Players who want to find the one part they're curious about and go straight there.",
  ],
  tryIt: {
    name: "Start at the electron",
    href: tour("quantum-to-stage"),
    say: "Take the long way, from one electron up to a band in a room. Or zoom the map above and pick any door.",
  },
};
