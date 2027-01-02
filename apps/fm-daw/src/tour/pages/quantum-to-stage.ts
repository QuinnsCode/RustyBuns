// Tour page "Quantum to stage" (#7509, brief 1): the whole line in one scroll, from one electron to a band in a room.
// Every stop is a live Learn figure, and each "Go deeper" link is the lesson it came from.
import { conceptHref } from "../../learn/concept.ts";
import { STUDIO_START } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

export const page: TourPage = {
  id: "quantum-to-stage",
  order: 0,
  title: "Quantum to stage",
  promise: "From one electron to a band playing in a room, and you can touch every step.",
  description: "Follow one electron through silicon, a transistor and a clipping op-amp into a pedal, a speaker and a 3D room where friends play. Every step is live.",
  hero: {
    figure: "electron-zoom",
    say: "Drag the slider. This is a real pedal, zoomed in on its board, a diode, the silicon crystal, one atom and one electron. The rest of the page goes back out.",
  },
  trailer: {
    title: "The whole way, in one zoom",
    say: "One slow zoom at real scale, from one electron out to a speaker wall at the Desert Gathering, scored with Qollab Studio's own instruments. Tap Play to hear it.",
    cuts: [
      { id: "out", title: "Zoom out", file: "/tour/trailer/quantum-out.mp4", poster: "/tour/trailer/quantum-out.jpg" },
      { id: "in", title: "Zoom in", file: "/tour/trailer/quantum-in.mp4", poster: "/tour/trailer/quantum-in.jpg" },
    ],
  },
  sections: [
    {
      id: "drift", kicker: "One electron", title: "It starts with a slow crowd", figure: "wire-drift",
      say: [
        "A wire is full of electrons that are free to move. Push on them with a battery and the whole crowd drifts along.",
        "Each one is slower than a snail, well under a millimetre a second. The push crosses the wire at a large part of the speed of light.",
      ],
      why: "Every sound in this app is that push, rising and falling a few hundred times a second.",
      more: { name: "What is an electron?", href: conceptHref("electron") },
    },
    {
      id: "atom", kicker: "An atom", title: "Shells, and the one on the outside", figure: "atom-shells",
      say: [
        "Pick an element and watch its electron cloud grow shell by shell.",
        "The outer shell, in teal, decides everything: whether the atom lets go of an electron, holds on, or shares.",
      ],
      why: "Silicon has four in its outer shell. That number is why your phone and your pedal are made of it.",
      more: { name: "Atoms and their shells", href: conceptHref("atoms") },
    },
    {
      id: "doping", kicker: "Doped silicon", title: "A pinch of something else", figure: "doped-crystal",
      say: [
        "Pure silicon holds its electrons tight. Swap in one phosphorus atom and a spare electron wanders off. Swap in boron and you get a hole that hops.",
        "Turn the temperature up and watch how often the carrier gets free.",
      ],
      why: "Two flavours of silicon, N and P, are the whole toolkit. Every diode and transistor is the two side by side.",
      more: { name: "Doping", href: conceptHref("doping") },
    },
    {
      id: "junction", kicker: "A PN junction", title: "Push one way, it opens. Push back, it shuts.", figure: "junction-bias", set: { bias: "-2" },
      say: [
        "Put N next to P and a thin empty strip forms where they meet. That strip is the depletion region.",
        "Drag the bias. Backwards, the strip grows and nothing gets through. Forwards past about 0.6 V, it closes and current pours across.",
      ],
      why: "That 0.6 V edge is the clip in a distortion pedal. Hold on to it.",
      more: { name: "The PN junction", href: conceptHref("pn-junction") },
    },
    {
      id: "transistor", kicker: "A transistor", title: "A small current steers a big one", figure: "bjt-flow",
      say: [
        "Three layers, N P N. A trickle into the thin middle lets a flood cross from one end to the other.",
        "Turn up the base current and the flood grows with it, about two hundred times bigger, until it can't grow any more.",
      ],
      why: "That's amplifying: a small signal from a guitar, made big enough to drive the rest of the chain.",
      more: { name: "The transistor", href: conceptHref("bjt") },
    },
    {
      id: "clip", kicker: "An op-amp that clips", title: "Turn it up until it breaks, on purpose", figure: "toy-gain", set: { gain: "3" },
      say: [
        "An op-amp is dozens of transistors on one chip, working as one huge, steady amplifier.",
        "Press Play, then raise the gain. Past about × 4 the wave hits the most the stage can swing and its tops get cut flat. You hear it turn from clean to gritty.",
      ],
      why: "That cut is distortion. Every rock guitar tone you know is some shape of it.",
      more: { name: "The op-amp", href: conceptHref("op-amp") },
    },
    {
      id: "pedal", kicker: "A pedal on the amp", title: "The same clip, inside a real pedal", figure: "pedal-flow",
      say: [
        "This is Q Dist, block by block: the input, the op-amp's gain, two clipping diodes, a tone filter, a level knob.",
        "Each block shows the wave at that point, worked out by the same circuit solver Q Amp plays through.",
      ],
      why: "On Q Amp this isn't a picture. It's the circuit, running live, between your guitar and the amp.",
      more: { name: "Open Q Amp", href: "/amp.html" },
    },
    {
      id: "speaker", kicker: "Out into the air", title: "A coil, a magnet, a cone", figure: "toy-buzz",
      say: [
        "The signal ends in a speaker: a coil on a paper cone, sitting in a magnet's gap.",
        "Press Play. A swinging push shoves the cone in and out, and the cone pushes the air into sound.",
      ],
      why: "Last stop before ears. In the studio, a whole band's worth of these fill one 3D room.",
      more: { name: "Speaker Builder", href: "/speakers.html" },
    },
  ],
  forWho: [
    "Guitar players who want to know why a pedal sounds the way it does.",
    "Students who'd rather turn a knob than read a page of equations first.",
    "Teachers who want one scroll that ties physics class to music.",
    "Anyone who has ever wondered what is actually inside the box.",
  ],
  tryIt: {
    name: "Walk in and play",
    href: STUDIO_START,
    say: "The last step is yours. Walk into a studio room, sit at the keys or plug in a guitar, and send a friend the link. Everything above is under the floor.",
  },
};
