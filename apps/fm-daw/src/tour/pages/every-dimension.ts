// Tour page "Every dimension" (#7509, brief 2): one riff, seen five ways at once. The hero is `riff-five` with every view
// on; each stop then turns one dimension up with the Learn figure that goes deepest on it, and links the lesson.
import { conceptHref } from "../../learn/concept.ts";
import { STUDIO_START } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

export const page: TourPage = {
  id: "every-dimension",
  order: 1,
  title: "Every dimension",
  promise: "Play one riff and see it five ways at once: the wave, its pitches, the current, the room and the people playing it.",
  description: "One guitar riff, seen as a wave, as pitches, as current in a circuit, as air in a 3D room and as friends playing it. Switch each view, turn up the drive, hear it.",
  hero: {
    figure: "riff-five",
    say: "Tap Play the riff, then turn up Drive. Every view follows the same note at the same moment. Tap a switch to turn a view off and back on.",
  },
  sections: [
    {
      id: "wave", kicker: "The wave", title: "A voltage that rises and falls", figure: "toy-gain", set: { gain: "2" },
      say: [
        "The riff starts as a tiny voltage from a guitar pickup, about a tenth of a volt, swinging back and forth a hundred times a second or more.",
        "Raise the gain here. The wave grows until it hits the most the stage can swing, and its tops are cut flat. Press Play and hear clean turn gritty.",
      ],
      why: "A scope shows what the speaker will do. Flat tops on the screen are the crunch in your ears.",
      more: { name: "Clipping", href: conceptHref("clipping") },
    },
    {
      id: "pitches", kicker: "The pitches", title: "One note is many notes stacked", figure: "toy-filter", set: { kind: "off" },
      say: [
        "A single plucked note is really its own pitch plus whole-number copies above it: two times, three times, four times as high, each a little quieter.",
        "Pick a filter and slide its corner. The bars you keep and the bars you drop decide how bright or dull the note sounds.",
      ],
      why: "Clipping adds more of those copies. That's why a driven riff sounds thicker than a clean one, though it's the same notes.",
      more: { name: "What a filter does", href: conceptHref("explore-filter") },
    },
    {
      id: "circuit", kicker: "The current", title: "Two diodes doing the cutting", figure: "diode-clip",
      say: [
        "Inside the distortion pedal, the wave pushes through a resistor into two diodes, one each way. Zoom from the part into its silicon.",
        "Below about 0.6 volts the diodes barely let anything through. Past it, current pours in and the voltage stops growing. That stop is the flat top.",
      ],
      why: "The crunch is physics you can watch: the same junction from the electron pages, at work in a pedal.",
      more: { name: "Soft and hard clipping", href: conceptHref("soft-hard-clipping") },
    },
    {
      id: "air", kicker: "The air", title: "A cone pushing a room full of air", figure: "toy-air", set: { hz: "220" },
      say: [
        "At the end of the cable, a speaker cone moves out and back with the wave. Each push squeezes the air in front of it, and the squeeze travels on.",
        "Follow the big dot. The air itself only rocks in place. What crosses the room to your ear is the pattern.",
      ],
      why: "In the studio's 3D rooms, that's where the sound comes from: speakers you can walk up to and stand in front of.",
      more: { name: "What sound is", href: conceptHref("explore-sound") },
    },
    {
      id: "players", kicker: "The players", title: "You, your friend, the same riff", figure: "riff-five", set: { views: "room,players", drive: "30" },
      say: [
        "Now only the room and the people in it. You're on guitar; your friend nods along to the beat.",
        "Drag the room to look round it. Each note sends a ring of air across the floor, and the walls warm as it gets louder.",
      ],
      why: "These are the studio's own avatars, the bodies you and your friends wear when you jam together in a room.",
      more: { name: "Open the jam room", href: STUDIO_START },
    },
  ],
  forWho: [
    "Guitar players who hear a tone and want to see why it sounds that way.",
    "Visual thinkers: anyone who gets it faster from a picture than from a word.",
    "Teachers showing that sound, electricity and space are one thing seen from different sides.",
    "Friends looking for a room to play in together, from anywhere.",
  ],
  tryIt: {
    name: "Play it in a room",
    href: STUDIO_START,
    say: "Walk into a studio room, pick up an instrument, and send a friend the link. Every view on this page is running under the floor while you play.",
  },
};
