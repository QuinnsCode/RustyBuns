// Tour page "Practice room" (#7509, brief 12): four friends, an hour, from four places. Invite, join, count in, play, with
// the jam room's own shared clock (clock.ts) shown live in the Learn figure `jam-clock`: real Clocks pinging over a pretend
// network, the guest tier's seats and hour (tiers.ts), the door's invite link, and the three ways to hear the others.
// The last stop is the studio's 3D room with its avatars (`riff-five`).
import { STUDIO_START } from "../../paths.ts";
import { DESK_MS } from "../../clock.ts";
import { tier } from "../../tiers.ts";
import type { TourPage } from "../tour.ts";

const GUEST = tier("guest"), ACCOUNT = tier("account");
const hours = (n: number) => (n === 1 ? "an hour" : `${n} hours`);

export const page: TourPage = {
  id: "practice-room",
  order: 12,
  title: "Practice room.",
  promise: `${GUEST.people} friends, ${hours(GUEST.hours)}, from ${GUEST.people} places. Send a link, count in, and play together like you're in one room.`,
  description: `Open a practice room for ${GUEST.people} people for ${hours(GUEST.hours)}, no sign-in. Watch the shared clock line up four computers to a few milliseconds, then hear the band three ways.`,
  hero: {
    figure: "jam-clock",
    say: "Tap Hear the room. Your friends walk in, a bar of clicks counts you in, and the band plays. Each dot on a line is a ping setting a friend's clock to yours.",
  },
  sections: [
    {
      id: "invite", kicker: "Invite", title: "One link, no sign-in", figure: "jam-clock", set: { step: "invite" },
      say: [
        `Make a room and it's yours, with ${GUEST.people} seats and ${hours(GUEST.hours)} on its clock. Copy the link and send it to your friends.`,
        `A friend who opens it reads who invited them and walks straight in. Sign in and a room holds ${ACCOUNT.people} people for ${hours(ACCOUNT.hours)}.`,
      ],
      why: "Nothing to install and no account to make, so the hard part of practising together is picking a song.",
      more: { name: "Open a practice room", href: STUDIO_START },
    },
    {
      id: "join", kicker: "Join", title: "Four computers, one clock", figure: "jam-clock", set: { step: "join" },
      say: [
        "Every computer's clock is a little wrong. Here Sam's is more than two seconds off, and Kit's is five. Tap Join and watch them walk in.",
        "Each friend asks your computer the time a few times a second, keeps the answers that came back fastest, and moves their clock to match. In a second or two it's within a few milliseconds.",
      ],
      why: "With one clock, beat 1 lands at the same moment on every computer, however far apart they are.",
    },
    {
      id: "count", kicker: "Count in", title: "Everyone counts the same four", figure: "jam-clock", set: { step: "join", clock: "off" },
      say: [
        "This time the shared clock is off. Tap Count in and watch the four lights: each friend counts from their own computer's time, so nobody flashes together.",
        "Now switch Shared clock on. The lights come together in a beat, and the count-in is the same four clicks for all of you.",
      ],
      why: "In the studio, Record counts in one bar for the whole room, then records every player's notes on their own track.",
    },
    {
      id: "hear", kicker: "Play", title: "Hear the band your way", figure: "jam-clock", set: { step: "play", listen: "now" },
      say: [
        "Sound takes time to cross a city, and longer to cross a sea. As it comes, Kit is heard about 80 ms late, and the band smears. Tap Hear the room and listen.",
        `Pick A loop late and every note lands on the beat, one loop behind. Pick At the desk and the whole band lines up ${DESK_MS} ms behind, the way a person mixing hears it.`,
      ],
      why: "The internet can't be faster than light. The shared clock lets each player choose tight or right now.",
    },
    {
      id: "room", kicker: "The room", title: "Then you're in the room", figure: "riff-five", set: { views: "room,players", drive: "20" },
      say: [
        "In the practice room everyone gets a body: you on guitar, your friends on their seats, all in one 3D room.",
        "Drag to look round it. Each note sends a ring of air across the floor.",
      ],
      why: "Seeing who is playing makes it feel like a rehearsal, not a call.",
      more: { name: "Open a practice room", href: STUDIO_START },
    },
  ],
  forWho: [
    "Bands whose players live in different towns.",
    "Friends who want to jam tonight without hauling gear.",
    "Teachers who want to play along with a student at home.",
    "Anyone curious how four computers agree on the beat.",
  ],
  tryIt: {
    name: "Open a practice room",
    href: STUDIO_START,
    say: `Walk in, copy the room's link and send it to up to ${GUEST.people - 1} friends. The room is yours for ${hours(GUEST.hours)}. For a song to play over, start one on the desk.`,
  },
};
