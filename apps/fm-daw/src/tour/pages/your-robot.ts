// Tour page "Wait, is that your robot?" (#7509, brief 6): jam with a friend and a robot bandmate. The robot is the desk's
// own drum machine and quantize, in the Learn figure `bot-jam`: its grooves played by the desk's engine, your taps
// pulled onto its beat. The studio's avatars have no robot look yet (#7544), so the robot plays from the desk and the
// page says so; the friend and you are the studio's own avatars in `riff-five`'s room.
import { conceptHref } from "../../learn/concept.ts";
import { lessonOf, pathOf, STUDIO_START } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

export const page: TourPage = {
  id: "your-robot",
  order: 6,
  title: "Wait, is that your robot?",
  promise: "A drummer that never drops the beat, a friend on bass, and you. Tap along and the robot plays you back, right on time.",
  description: "Jam with a robot drummer and a friend on bass. Tap five pads, and the robot plays your notes back pulled onto its beat. Six grooves, one desk, live.",
  hero: {
    figure: "bot-jam",
    say: "Tap Play with the band, then tap the pads along. From the next time round, the robot plays your notes back on its beat. Rings are where you played; dots are where it plays them.",
  },
  sections: [
    {
      id: "robot", kicker: "The robot", title: "A drummer that never drops the beat", figure: "bot-jam", set: { seats: "robot", groove: "liquid" },
      say: [
        "The robot is the desk's own drum machine: kick, snare and hats written step by step, and played by the same synth engine the desk plays.",
        "Pick a groove. The beat changes and the tempo goes with it, from a steady 122 up to fast rollers at 174. Watch its eyes light on every kick.",
      ],
      why: "A robot keeps time, so the people can stop counting and listen to each other.",
      more: { name: "Make a beat yourself", href: lessonOf("beat")?.href ?? pathOf("daw").href },
    },
    {
      id: "pull", kicker: "The pull", title: "It pulls your notes onto its beat", figure: "bot-jam", set: { seats: "robot,you", demo: "1", pull: "0", grid: "8" },
      say: [
        "Someone already tapped a loose phrase here. Each ring is where a note was played. Slide Pull onto the beat up and watch the dots move onto the grid.",
        "At 100% every note snaps. At 50% each moves half way: tighter, and it still sounds like a person. The readout says how far off the beat it was, in milliseconds, before and after.",
      ],
      why: "This is the desk's own Quantize, the same sum. What you hear here is what it does to your recording.",
    },
    {
      id: "friend", kicker: "Your friend", title: "Turn the robot off and it's you and a friend", figure: "bot-jam", set: { seats: "friend,you", groove: "half" },
      say: [
        "Switch the Robot seat off and it's just you and a bass line. Play over it, then switch the robot back on and hear the gaps fill.",
        "Every seat is a switch, so you can hear what each player adds to the band.",
      ],
      why: "In a studio room, the friend seat is a real person who joined from a link. Here it plays the desk's demo bass line.",
    },
    {
      id: "room", kicker: "The room", title: "Everyone gets a body in the room", figure: "riff-five", set: { views: "room,players", drive: "20" },
      say: [
        "In the studio, you and your friends are avatars in a 3D room: you on guitar, your friend nodding along to the beat.",
        "Drag the room to look round it. Each note sends a ring of air across the floor.",
      ],
      why: "The robot doesn't have a body of its own yet. Today it plays from the desk, and a robot look for the room is being built.",
      more: { name: "Open the jam room", href: STUDIO_START },
    },
    {
      id: "notes", kicker: "Under the hood", title: "The robot speaks in notes", figure: "midi-wire",
      say: [
        "Every hit the robot plays is a note: when it starts, which one, and how hard. Your pads make the same kind of note.",
        "A keyboard sends those over a MIDI cable, bit by bit. Pick a message and watch it go down the wire.",
      ],
      why: "A robot bandmate is notes on a grid. Once you can see the notes, you can write your own robot.",
      more: { name: "How MIDI works", href: conceptHref("midi") },
    },
  ],
  forWho: [
    "Players with no drummer who want a beat that waits for nobody.",
    "Beginners whose timing wobbles: hear the pull, then practise with less of it.",
    "Two friends who want a third player in the room.",
    "Anyone who wants to see how a drum machine thinks.",
  ],
  tryIt: {
    name: "Jam on the desk",
    href: pathOf("daw").href,
    say: "Open the desk, pick a groove from the drum machine, play over it, and press Quantize to pull your notes onto the beat.",
  },
};
