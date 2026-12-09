// Tour page "Decks" (#7509, brief 8): how a DJ mix works on the studio decks: tempo, beat match, the crossfader, EQ
// swaps and hot cues. Every stop is the Learn figure `deck-mix` (two decks on the decks' own demo tracks, beat finder,
// sync, mixer shelves and crossfader), each with only the controls that stop is about.
import { lessonOf } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

const DECKS = "/decks.html";
const MIX = lessonOf("mix")?.href ?? `${DECKS}?lesson=mix`;

export const page: TourPage = {
  id: "decks",
  order: 4,
  title: "Decks",
  promise: "Two tracks, two speeds, one dance floor: drive two decks right here and mix one song into the next.",
  description: "How a DJ mix works, live on the page: match two tempos, lock the beats, swap the bass on the EQ, slide the crossfader and jump on hot cues.",
  hero: {
    figure: "deck-mix",
    say: "Tap Play the decks. Hear the two kicks gallop apart? Press Sync B to A, then slide the crossfader across.",
  },
  sections: [
    {
      id: "tempo", kicker: "Tempo", title: "Every track has a pulse", figure: "deck-mix", set: { show: "tempo", xf: "0" },
      say: [
        "Deck A runs at about 124 beats a minute and deck B at 128. The decks found those numbers by listening for the kicks.",
        "Watch the ticks on the two strips slide past each other. Move B's tempo fader and the gap opens or closes.",
      ],
      why: "Two songs at different speeds can't share a floor. Every mix starts with the tempo.",
      more: { name: "Open the decks", href: DECKS },
    },
    {
      id: "match", kicker: "Beat match", title: "Lock the kicks together", figure: "deck-mix", set: { show: "match", pitch: "-3", xf: "0" },
      say: [
        "B is close to A's speed, but not quite, and it started off the beat. The middle shows how many milliseconds apart the kicks land.",
        "Nudge B back or ahead to catch the beat by ear, the way a hand on a record does. Or press Sync B to A and let the decks do the sums.",
      ],
      why: "Under about 25 ms the ear hears two kicks as one. That's the whole trick of a seamless mix.",
      more: { name: "Mix two tracks, the lesson", href: MIX },
    },
    {
      id: "xf", kicker: "The crossfader", title: "One slider, two songs", figure: "deck-mix", set: { show: "xf", sync: "1", xf: "-1" },
      say: [
        "The beats are already locked. Slide from A to B and the room hears one song give way to the other.",
        "Smooth keeps the loudness even across the middle. Cut keeps both at full until the very edge, for quick scratch chops.",
      ],
      why: "The fader curve is the difference between a slow blend and a sharp cut.",
      more: { name: "Open the decks", href: DECKS },
    },
    {
      id: "eq", kicker: "EQ swap", title: "Never two basslines at once", figure: "deck-mix", set: { show: "eq", sync: "1", xf: "0", bLow: "-1" },
      say: [
        "Both decks are playing, but B's low knob is turned all the way down, so you hear its hats and stabs over A's bass.",
        "Now swap: turn B's low up as you turn A's low down. The kick and bass move from one track to the other in one bar.",
      ],
      why: "Two kicks and two basslines together turn to mud. Swapping the lows keeps the floor clean.",
      more: { name: "Open the decks", href: DECKS },
    },
    {
      id: "cue", kicker: "Hot cues", title: "Jump to the good part", figure: "deck-mix", set: { show: "cue", sync: "1", xf: "0" },
      say: [
        "The numbered flags on B's strip are hot cues: bars 1, 5 and 9. Press one and B jumps straight there.",
        "It lands on the beat because the jump keeps B's place inside the beat. Try it mid-mix and the kicks stay locked.",
      ],
      why: "Hot cues let you drop the chorus, repeat a build or skip an intro without ever losing the beat.",
      more: { name: "Open the decks", href: DECKS },
    },
  ],
  forWho: [
    "Anyone who has watched a DJ and wondered what all the knobs do.",
    "New DJs who want to learn beat matching by ear before buying gear.",
    "Bedroom DJs moving to a room with friends listening in.",
    "Party hosts who want one song to run into the next without a gap.",
  ],
  tryIt: {
    name: "Mix two tracks",
    href: MIX,
    say: "Open the decks with the guided lesson: load two tracks, match their speed, start one on the beat in your headphones, then cross the fader.",
  },
};
