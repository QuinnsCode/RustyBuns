// Tour page "Bedroom to the big stage" (#7509, brief 9): the same song in a bedroom, the live room, the sound stage and a
// festival field. Every stop is the Learn figure `room-hear`: the desk's band through each studio room's own impulse
// response, the gear list's speakers and a crowd, heard from where you stand. The last stop is `stack-stage` (from
// "Stack it"), for how the level falls off as you walk back from a stack.
import { conceptHref } from "../../learn/concept.ts";
import { PATHS } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

const BUILDER = PATHS.find((p) => p.id === "planner")?.href ?? "/rooms.html";

export const page: TourPage = {
  id: "bedroom-to-stage",
  order: 9,
  title: "Bedroom to the big stage",
  promise: "Play one song in a bedroom, a live room, a TV sound stage and a festival field, and hear every room change it.",
  description: "One song, four rooms: a bedroom, the live room, a sound stage and a festival field. Walk around, fill it with a crowd and hear how each room rings.",
  hero: {
    figure: "room-hear",
    say: "Tap Play the song, then switch rooms. Slide where you stand and fill the room with people. The bars show how long the room keeps ringing after each hit.",
  },
  sections: [
    {
      id: "bedroom", kicker: "The bedroom", title: "Small, soft, and right in your face", figure: "room-hear", set: { room: "bedroom", rooms: "bedroom" },
      say: [
        "Two little powered speakers on a desk, a carpet, shelves of books. Most of what reaches you comes off the walls within a few thousandths of a second.",
        "Walk from the desk to the door. It barely gets quieter: in a room this small the walls send the sound back at you wherever you stand.",
      ],
      why: "It's where most songs start. A soft, small room is honest: it adds little of its own to your mix.",
    },
    {
      id: "live", kicker: "The live room", title: "A real room that plays along", figure: "room-hear", set: { room: "live", rooms: "bedroom,live" },
      say: [
        "Brick behind the band, wood under your feet, absorbers down one side. Bigger speakers, more air, and the reflections come back a little later.",
        "Flip between the bedroom and the live room. Same song, same tempo, but the live room has a little more space around every drum hit.",
      ],
      why: "Bands record in rooms like this because the room is part of the sound: you can hear the space they played in.",
      more: { name: "Walk into the live room", href: "/jam.html?studio=live-room" },
    },
    {
      id: "stage", kicker: "The sound stage", title: "A big room built to stay quiet", figure: "room-hear", set: { room: "stage", rooms: "live,stage", crowd: "0" },
      say: [
        "A late-night TV studio: sixteen metres across, seven high, black drapes on every wall. It's ten times the air of the live room and still rings no longer.",
        "Now fill the bleachers. Each person soaks up about as much sound as two thirds of a square metre of heavy curtain, so the ring gets shorter. And they talk.",
      ],
      why: "Big rooms don't have to boom. Drapes and an audience keep the band close and clear on camera.",
      more: { name: "Walk into the sound stage", href: "/jam.html?studio=sound-stage" },
    },
    {
      id: "field", kicker: "The festival", title: "No walls: only the speakers", figure: "room-hear", set: { room: "field", rooms: "stage,field" },
      say: [
        "Out under the sky there's nothing to send the sound back, so you hear only what comes straight from the stacks: horn-loaded bass bins and tops.",
        "Slide back through the crowd. Each time you double your distance it falls 6 dB. Indoors the walls held the level up; outside nothing does.",
      ],
      why: "That's why festival rigs are so big: every decibel at the back has to come from the speakers, none from the room.",
      more: { name: "Walk out into the open air", href: "/jam.html?studio=desert-gathering" },
    },
    {
      id: "back", kicker: "The back of the field", title: "How loud is it where you stand?", figure: "stack-stage", set: { amp: "qsc-pld4-5", count: "4", wiring: "series", master: "8", stand: "20" },
      say: [
        "Here's one side of a stage up close: four cabinets on a rack amp. You start twenty metres out. Slide closer and the level climbs fast.",
        "The sound also reaches you later, about 3 ms a metre. At the back of a big field the band you see is a beat ahead of the band you hear.",
      ],
      why: "Every show planner works this out before load-in: how loud at the front, how loud at the back, and is it safe.",
      more: { name: "Decibels", href: conceptHref("decibels") },
    },
  ],
  forWho: [
    "Bedroom producers wondering why their mix sounds different everywhere else.",
    "Bands about to play their first real stage.",
    "Anyone who's stood at the back of a festival and wondered why it sounded thin.",
    "Students learning how rooms, speakers and distance shape what you hear.",
  ],
  tryIt: {
    name: "Build your own room",
    href: BUILDER,
    say: "Open the studio builder: draw a room, pick what its walls are made of, place the band and the speakers, and hear it ring. Then walk in and play.",
  },
};
