// Qollab Studio's first-visit join (#7528, part of #7527), as data: what you can say you're into, who you play with, and
// for each interest the rooms that fit it, the things to add to your room (checklist item ids: #7529's catalog,
// src/studio/addables.ts, owns their names and forms) and a lesson. `roomsFor` turns your picks into the two or three
// ready-made rooms the join shows. Pure and light: the Green Room and the studio door both read it, and neither pulls
// the 3D rooms in for it.

export const INTERESTS = ["beats", "mix", "dj", "band", "sing", "guitar", "learn", "host", "stream"] as const;
export type Interest = (typeof INTERESTS)[number];
/** Each interest as its chip says it. */
export const INTEREST_WORDS: Record<Interest, string> = {
  beats: "Make beats", mix: "Mix", dj: "DJ", band: "Play in a band", sing: "Sing",
  guitar: "Guitar and pedals", learn: "Learn the gear", host: "Host nights", stream: "Stream a show",
};

/** Who you play with: one pick. */
export const WHO = ["solo", "friends", "class", "crowd"] as const;
export type Who = (typeof WHO)[number];
export const WHO_WORDS: Record<Who, string> = { solo: "Just me", friends: "Friends", class: "A class", crowd: "A crowd" };

/** A ready-made room the join can offer: its picture (`/places/<pic>.jpg`), its name, what's in it, and where it opens.
 *  `studio` is the jam room's studio id (`/jam.html?studio=<id>`); `href` a page of its own (the gear room). */
export interface PickRoom { id: string; name: string; has: string; pic: string; studio?: string; href?: string }
export const PICK_ROOMS = {
  console: { id: "console", name: "The console room", has: "A big desk, studio monitors and a couch: make a beat and mix it", pic: "console-room", studio: "console-room" },
  mixing: { id: "mixing", name: "The mixing room", has: "The live room's control room: a big desk, the monitors and the couch, set to mix", pic: "mixing-room", studio: "mixing-room" },
  desert: { id: "desert", name: "Desert Gathering", has: "Decks in a DJ booth, a speaker stack and a crowd under the stars", pic: "desert-gathering", studio: "desert-gathering" },
  live: { id: "live", name: "The live room", has: "A drum kit, keys, a bass synth and a vocal booth, all in view", pic: "live-room", studio: "live-room" },
  desk: { id: "desk", name: "The desk concert", has: "A small set behind a desk: play and sing it close up", pic: "desk-concert", studio: "desk-concert" },
  gear: { id: "gear", name: "The gear room", has: "The guitar on its stand, pedals and the amps on the rack", pic: "tool-amps", href: "/studio.html" },
  orchestra: { id: "orchestra", name: "The orchestra room", has: "Seats for a whole orchestra and a hall that blooms", pic: "orchestra-room", studio: "orchestra-room" },
  stage: { id: "stage", name: "The sound stage", has: "A stage with lights, cameras and a PA, set to stream a show", pic: "sound-stage", studio: "sound-stage" },
} as const satisfies Record<string, PickRoom>;
export type PickRoomId = keyof typeof PICK_ROOMS;

/** The room "Mix" offers: the mixing room (#7530), the live room's control room on its own. */
export const MIX_ROOM: PickRoomId = "mixing";

/** Each interest: its rooms (best first), the things to add to your room (#7529's catalog ids), and a lesson (paths.ts LESSONS id) or null. */
export interface InterestPick { rooms: readonly PickRoomId[]; items: readonly string[]; lesson: string | null }
export const PICKS: Record<Interest, InterestPick> = {
  beats: { rooms: ["console"], items: ["drum-machine", "sampler", "qdaw-screen"], lesson: "beat" },
  mix: { rooms: [MIX_ROOM], items: ["mixing-desk", "monitors", "qdaw-screen"], lesson: null },
  dj: { rooms: ["desert"], items: ["decks", "speaker-stack", "qdjs-screen"], lesson: "mix" },
  band: { rooms: ["live", "desk"], items: ["kit", "keys", "bass-synth"], lesson: null },
  sing: { rooms: ["live", "desk"], items: ["mic", "monitors"], lesson: null },
  guitar: { rooms: ["live", "gear"], items: ["amp-pedals", "qamps-screen"], lesson: "guitar" },
  learn: { rooms: ["gear"], items: ["amp-pedals", "synth-wall"], lesson: "guitar" },
  host: { rooms: ["desert", "orchestra"], items: ["speaker-stack", "planner-screen"], lesson: "plan" },
  stream: { rooms: ["stage"], items: ["cameras-lights", "mic"], lesson: null },
};

/** Who you play with tips a tie: a crowd wants the big rooms, a class the gear room, friends the live room. */
const LEAN: Record<Who, readonly PickRoomId[]> = { solo: ["console"], friends: ["live"], class: ["gear"], crowd: ["desert", "stage", "orchestra"] };

/** The rooms to offer for these picks, best fit first: each room scores by how many of your interests name it (and how
 *  early), `who` breaks a tie. Two or three of them; no interests (or only one room fits) tops up from the live room and
 *  the desert, so there are always two to choose from. */
export function roomsFor(interests: readonly Interest[], who: Who | "" = "", max = 3): PickRoom[] {
  const score = new Map<PickRoomId, number>();
  for (const i of interests) PICKS[i].rooms.forEach((r, n) => score.set(r, (score.get(r) ?? 0) + 10 - n));
  if (who) LEAN[who].forEach((r, n) => { if (score.has(r)) score.set(r, (score.get(r) ?? 0) + 3 - n * 0.5); });
  const ids = [...score.keys()].sort((a, b) => (score.get(b) ?? 0) - (score.get(a) ?? 0));
  for (const fill of ["live", "desert"] as const) if (ids.length < 2 && !ids.includes(fill)) ids.push(fill);
  return ids.slice(0, Math.max(2, Math.min(3, max))).map((id) => PICK_ROOMS[id]);
}

/** The things to add for these picks (#7531's checklist starts ticked from this), each once, in the order the picks name them. */
export const itemsFor = (interests: readonly Interest[]): string[] => [...new Set(interests.flatMap((i) => PICKS[i].items))];
/** The first lesson these picks point at, or null. */
export const lessonFor = (interests: readonly Interest[]): string | null => interests.map((i) => PICKS[i].lesson).find((l) => l !== null) ?? null;
