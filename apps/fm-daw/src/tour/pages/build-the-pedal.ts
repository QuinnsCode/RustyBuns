// Tour page "Build the pedal you played" (#7509, brief 4): Q Dist from the box on your floor down to the files a board
// house makes it from, and back. The hero is `pedal-play` (stomp it, hear it); each stop is the Learn figure that goes
// deepest on that step, on Q Dist's own kit (circuits/q-dist), and links its lesson.
import { conceptHref } from "../../learn/concept.ts";
import type { TourPage } from "../tour.ts";

export const page: TourPage = {
  id: "build-the-pedal",
  order: 3,
  title: "Build the pedal you played",
  promise: "The distortion you just stomped on is a real board. Open it, follow the signal, and order one of your own.",
  description: "Play Q Dist, then open it up: its schematic, the signal inside, the copper, the parts list and the factory files. The same pedal, all the way down, and back on your board.",
  hero: {
    figure: "pedal-play",
    say: "Tap Play the riff, then stomp the footswitch. Turn Drive up and watch the tops of the wave go flat. That flat top is the buzz you hear.",
  },
  sections: [
    {
      id: "schematic", kicker: "Open it", title: "A drawing of what joins to what", figure: "net-morph",
      say: [
        "Every pedal starts as a schematic: a drawing of its parts and the wires between them. Q Dist has 27 parts.",
        "Watch the drawing turn into a netlist, a plain list of which pins are joined, and then into the real board. One net glows the whole way.",
      ],
      why: "The netlist is the truth. The drawing is for people, the board is for the factory, and both come from that one list.",
      more: { name: "Schematics and netlists", href: conceptHref("schematic-netlist") },
    },
    {
      id: "signal", kicker: "Trace the signal", title: "Five stops from the input to the output", figure: "pedal-flow",
      say: [
        "Your guitar meets the input first, then the op-amp's gain, then two diodes that clip, then the tone filter, then the Level knob.",
        "The glow is the signal. The little wave in each block is what it looks like there, worked out by the same solver Q Amp plays.",
      ],
      why: "When you know where the sound changes, you know which part to swap to change it.",
      more: { name: "The pedal floor", href: conceptHref("pedal-floor") },
    },
    {
      id: "copper", kicker: "The board", title: "Copper laid net by net", figure: "toy-route", set: { drawn: "0.4" },
      say: [
        "This is Q Dist's real board, 58 by 68 mm, with its pads in place. Dashed lines are the joins the netlist still asks for.",
        "Slide Copper or press Play. Each net's traces grow along their real paths, the guitar signal first, then power and ground.",
      ],
      why: "A board is a schematic you can hold: the same joins, now as copper that has to fit round every part.",
      more: { name: "Layout and routing", href: conceptHref("layout-routing") },
    },
    {
      id: "parts", kicker: "The parts list", title: "Everything you would order", figure: "pedal-parts",
      say: [
        "This is the kit's own parts list. Pick a kind of part and the board lights every pad it goes in.",
        "The diodes, the tone cap and the op-amp sit in sockets. Pull one out and push another in to change the sound, no iron needed.",
      ],
      why: "Twenty-seven small parts, listed in the order you solder them, lowest first.",
      more: { name: "Soldering it together", href: conceptHref("soldering") },
    },
    {
      id: "fab", kicker: "The factory files", title: "What a board house reads", figure: "gerber-draw",
      say: [
        "A factory does not open your design program. It gets plain files: one picture per layer, and a list of holes to drill.",
        "Drag along the file. Each command draws what it says as it is read: the outline, the copper, the mask, the letters, then the holes.",
      ],
      why: "These are the files Circuit Lab zips for you. Send them to a board house and the board comes in the post.",
      more: { name: "The fab files", href: conceptHref("fab-files") },
    },
    {
      id: "test", kicker: "Back on your board", title: "Check it, then plug it in", figure: "toy-beep",
      say: [
        "Before power goes on, a meter in beep mode checks the copper: pads on one net beep, pads on two nets stay silent.",
        "Add a solder bridge across C5. Now 9 V and ground beep together. That's a short, found before it could do harm.",
      ],
      why: "A board that passes goes in its box, on your floor, in front of the amp. The same pedal you played at the top of this page.",
      more: { name: "Testing a board", href: conceptHref("board-test") },
    },
  ],
  forWho: [
    "Guitar players who want to know what is inside the box they stomp on.",
    "Makers ready to build a first pedal, with every file in hand.",
    "Students who learn circuits faster when the circuit makes a noise.",
    "Teachers who want a project that goes from a drawing to a real thing.",
  ],
  tryIt: {
    name: "Open Q Dist in Circuit Lab",
    href: "/builder.html",
    say: "Pick Q Dist, swap a part and scope it. Your change is on Q Amp's pedal too, so you hear it there. When it sounds right, press Kit for the files and the parts list.",
  },
};
