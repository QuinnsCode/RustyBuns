// Tour page "One account, every room." (#7509, brief 11): one eqosys sign-in, then the Green Room, then a jam, a lesson
// and an event. The map of every door is the Learn figure `room-map` (PATHS, the How it works paths, the runes and the
// sign-in flags themselves); the Green Room's column on two screens is `green-column` (green-room-layout.ts's own
// opened, starred and layoutOf). The jam, the lesson and the event are the figures the earlier Tour pages built.
import { DOOR, lessonOf, pathOf, STUDIO_START } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

export const page: TourPage = {
  id: "one-account",
  order: 11,
  title: "One account, every room.",
  promise: "Sign in once and every door opens: the jam room, the lessons, the amps and the show. Your name, your face and your shortcuts come with you.",
  description: "One eqosys sign-in opens every room in Qollab Studio. See the map of every door, the Green Room that follows you, and walk into a jam, a lesson and a show.",
  hero: {
    figure: "room-map",
    say: "Every door in Qollab Studio on one map. Tap Play the map to hear them all, tap a door to see what's behind it, then tap Show signed in.",
  },
  sections: [
    {
      id: "sign-in", kicker: "One sign-in", title: "Most doors are already open", figure: "room-map", set: { lane: "locked" },
      say: [
        "Nearly everything opens with no account at all: the lessons, the amps, the desk, the decks, the speakers and the planner.",
        "Two doors have a lock: the Playground and The Event. Those are rooms you share with other people, so they need to know who you are. Tap Show signed in and both open at once.",
      ],
      why: "You sign in with eqosys, one account for every app here. The room checks your pass, so friends see your name and your character, not a stranger.",
    },
    {
      id: "green-room", kicker: "The Green Room", title: "Your own front door, on every screen", figure: "green-column",
      say: [
        "Signed in, the front door becomes the Green Room: every app in one column, your favourites on top, the last ten you opened under them.",
        "Tap an app on the phone and watch it come up first under Recent on the laptop too. Switch to Stars it and star one.",
      ],
      why: "Your layout is kept on your account, not in one browser. Sign in on a new screen and your column is already there.",
      more: { name: "Open the Green Room", href: DOOR },
    },
    {
      id: "jam", kicker: "A jam", title: "Walk into a room and play", figure: "riff-five", set: { views: "room,players", drive: "20" },
      say: [
        "The studio is a 3D room. You are an avatar with a guitar, and a friend who joins from your link stands beside you.",
        "Tap Play and watch each note send a ring of air across the floor. Drag to look round the room.",
      ],
      why: "Signed in, your room has an invite link. Send it, and a friend is in the room with you in one tap.",
      more: { name: "Walk into the studio", href: STUDIO_START },
    },
    {
      id: "lesson", kicker: "A lesson", title: "Learn on the real gear", figure: "amp-hear", set: { knobs: "gain" },
      say: [
        "Every lesson runs on the real tools. This is the amp from the Dial in an amp lesson: turn Gain up and watch the wave flatten as it clips.",
        "Tap Play to hear the riff through it. The bars show the new harmonics that clipping adds.",
      ],
      why: "Lessons need no account at all. Open one and the first step is on screen, signed out.",
      more: { name: "Start the amp lesson", href: lessonOf("amp")?.href ?? pathOf("amps").href },
    },
    {
      id: "event", kicker: "An event", title: "Take it to a stage", figure: "stack-stage",
      say: [
        "An event starts in the Event Planner: place the stacks, aim them, and see the power you need. Here, wire a stack and stand in front of it.",
        "Move where you stand and tap Play. The sound gets quieter and later the further back you go.",
      ],
      why: "Take a planned party live as an event with a guest list, and the crowd gets a link to listen in.",
      more: { name: "Plan an event", href: pathOf("event").href },
    },
  ],
  forWho: [
    "Anyone new who wants to see everything before they sign up.",
    "Players who switch between a phone, a laptop and a desk computer.",
    "Friends who want to jam in the same room from different places.",
    "Teachers who want a class to learn signed out and jam signed in.",
  ],
  tryIt: {
    name: "Open the front door",
    href: DOOR,
    say: "Open the front door and try anything signed out. When you want a room with friends, sign in once with eqosys and you land in the Green Room.",
  },
};
