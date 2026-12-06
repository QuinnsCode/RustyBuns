// Who is on which track: each page says which track it has selected, and the World tells everyone who's in
// (by person id, src/chat.ts) and the track each one is on, so QDAW's track list shows a dot per person.
// It rides the room's one socket, after the hello that names each person. Pure, so the World, the page and the tests share it.
import { check, int, nul, obj, oneOf, rec, str, type Guard } from "@rustybuns/util/guard";
import { TRACKS } from "./engine/params.ts";

/** People a room lists; past it, the rest are left off the strip (a room has far fewer seats). */
export const MAX_ON = 64;
const ID = str(64, { re: /^[0-9a-f]{8,64}$/ });
const TRACK = nul(int(0, TRACKS - 1));

/** Page to World: the track this page has selected (null: none, as on a page with no track list). */
export type OnTrackClient = { t: "on-track"; track: number | null };
/** World to page: everyone named in the room, each with the track they're on (null: not said yet). */
export type OnTrackServer = { t: "tracks-on"; on: Record<string, number | null> };

const CLIENT: Guard<OnTrackClient> = obj({ t: oneOf(["on-track"]), track: TRACK });
const ON: Guard<Record<string, number | null>> = (v) =>
  Object.fromEntries(Object.entries(rec(TRACK, MAX_ON)(v)).filter(([k]) => check(ID, k) !== null));
const SERVER: Guard<OnTrackServer> = obj({ t: oneOf(["tracks-on"]), on: ON });

export const decodeOnTrackClient = (v: unknown): OnTrackClient | null => check(CLIENT, v);
export const decodeOnTrackServer = (v: unknown): OnTrackServer | null => check(SERVER, v);

/** The message for these seats: one entry per person, the last of their tabs to say a track wins. */
export function tracksOn(seats: { me: string; on: number | null }[]): OnTrackServer {
  const on: Record<string, number | null> = {};
  for (const s of seats.slice(0, MAX_ON * 4)) if (Object.keys(on).length < MAX_ON || s.me in on) on[s.me] = s.on ?? on[s.me] ?? null;
  return { t: "tracks-on", on };
}
