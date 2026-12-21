// Qollab Studio's front door, as data: a room you make (its name, the studio it's in), the invite link a friend opens,
// and the last few rooms you made or joined. The page (main.ts) draws it; the room itself is an FM DAW sesh, whose
// first visitor with a key is its maker (packages/desktop/world.ts), so making a room and walking in makes you its leader.
import { arr, bool, check, int, obj, str, type Of } from "@rustybuns/util/guard";
import { seshName } from "../sesh.ts";
import { ROOMS, ROOM_LIST, LIVE_ROOM } from "./rooms/index.ts";
import { yours } from "./builder.ts";
import type { StudioDef } from "./room.ts";
import type { HubFriend, HubNote } from "@rustybuns/util/eqosys";
import type { Full } from "../project.ts";
import { GUEST_ROOMS_A_DAY } from "../tiers.ts";
import { linkRoom } from "./door-wait.ts";

/** A studio as the pickers show it: its id, name, a line on what it is, and the room itself (for its shot). */
/** Why an event's room turned this page away or sent it out (world.ts eventDoor and endEvent, #6428, #6554), in plain words for the entry panel; null for
 *  any other reason (the password has its own field). Signed out, the way in is to sign in so the event knows who you are. */
export function turnedAway(full: Full | undefined, signedIn: boolean, n?: number): string | null {
  const who = signedIn ? "" : " Sign in with eqosys so it knows who you are.";
  // the room's tier (src/tiers.ts): its seats are taken, its time is up, or a guest has had today's rooms
  const more = signedIn ? "" : " Sign in for a bigger, longer room.";
  if (full === "room" && n) return `This room holds ${n} people, and they're all here.${more}`;
  if (full === "time") return `This room's ${n === 1 ? "hour is" : n ? `${n} hours are` : "time is"} up. Its groove is kept.${more}`;
  if (full === "day") return `Without an account it's one room at a time, ${GUEST_ROOMS_A_DAY} a day. Sign in for more.`;
  if (full === "rsvp") return `This event lets in people who RSVPed, and you're not on its list yet.${who}`;
  if (full === "invite") return `This event is invite only, and you're not on its list.${signedIn ? " Ask whoever is hosting it." : who}`;
  if (full === "blocked") return "You can't come in to this room.";
  if (full === "over") return "This event's four hours are up.";
  if (full === "busy") return "Whoever made this room has another event open, and it's one at a time. Try again when that one is done.";
  if (full === "early") return n ? `The doors open to you in ${n < 60 ? `${n} minute${n === 1 ? "" : "s"}` : n < 2880 ? `about ${Math.round(n / 60)} hour${Math.round(n / 60) === 1 ? "" : "s"}` : `${Math.round(n / 1440)} days`}.${who}` : `The host hasn't opened this room yet. Try again soon.${signedIn ? "" : " If you're the host, sign in with eqosys to open it."}`;
  if (full === "unchecked") return "This room couldn't check the event's guest list just now. Try again in a minute.";
  return null;
}

export interface Studio { id: string; name: string; about: string; def: StudioDef }
/** The studio the pickers show first (the owner's pick): the desert gathering. */
export const FIRST_STUDIO = "desert-gathering";
/**
 * The studios a room can be in, as the pickers list them: the builder's rooms with the desert gathering first, and the
 * one you built in /rooms.html (?studio=yours) when there is one.
 */
export function studios(): Studio[] {
  const mine = yours(), rooms = [...ROOM_LIST].sort((a, b) => Number(b.id === FIRST_STUDIO) - Number(a.id === FIRST_STUDIO));
  return [...rooms.map((r) => ({ id: r.id, name: r.name, about: r.about ?? "", def: r })),
    ...(mine ? [{ id: "yours", name: "The one you built", about: "Your own room, from Stage Builder.", def: mine }] : [])];
}

/**
 * Where this page goes when the sesh's studio isn't the one its link names: the same room's link in the sesh's studio,
 * so everyone in it walks into the room the leader picked and the invite link names it. Null: stay (it matches, or the
 * sesh names none yet, or a studio this page doesn't know).
 */
export function follow(origin: string, here: { room: string; studio: string; name: string }, sesh: string | undefined): string | null {
  if (!sesh || sesh === here.studio || !(ROOMS[sesh] || sesh === "yours")) return null;
  return inviteLink(origin, here.room, sesh, here.name);
}

const SUFFIX = "abcdefghijkmnpqrstuvwxyz23456789";
/** A sesh id for a room called `name`: its words, then four letters so two "Friday jam"s are two rooms. No name, a sesh name. */
export function roomId(name: string, rand: () => number = Math.random): string {
  const words = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  if (!words) return seshName(rand);
  let tail = "";
  for (let i = 0; i < 4; i++) tail += SUFFIX[Math.floor(rand() * SUFFIX.length)];
  return `${words}-${tail}`;
}

/**
 * A room's link: the jam room, in this sesh, in this studio, under the name its maker gave it. `from`, who is sending it
 * (the lobby's `invitedBy` reads it back), lets a friend who opens it signed out read "Ada invited you".
 */
export function inviteLink(origin: string, room: string, studio = LIVE_ROOM.id, name = "", from = ""): string {
  const u = new URL("/jam.html", origin);
  u.searchParams.set("room", room);
  u.searchParams.set("studio", studio);
  if (name) u.searchParams.set("name", name.slice(0, 60));
  if (from) u.searchParams.set("from", from.slice(0, 40));
  return u.href;
}

/**
 * What the front door says to someone signed out. On an invite link: who asked them in, that eqosys opens beside the
 * room (a new account made right there) and that they land back in this room; on the bare door, how rooms work.
 */
export function doorWords(here: { room: string; name: string } | null, from: string | null): { invited: string; lead: string; button: string } {
  if (!here) return { invited: "", lead: "Sign in with eqosys to make a room and jam in it with friends, wearing your own character.", button: "Sign in with eqosys" };
  const room = here.name || here.room;
  return {
    invited: from ? `${from} invited you to ${room}.` : `You're invited to ${room}.`,
    lead: "Join with your eqosys account. New here? Make one in the window that opens (a name, an email, a password) and you're straight back in this room.",
    button: "Join the room",
  };
}

/** What an invite link (or the address bar) says: the room and its studio, or null on the front door. */
export function fromLink(search: string): { room: string; studio: string; name: string } | null {
  const here = linkRoom(search);
  if (!here) return null;
  const studio = new URLSearchParams(search).get("studio") ?? "";
  return { ...here, studio: ROOMS[studio] || studio === "yours" ? studio : LIVE_ROOM.id };
}

/** A room in the lobby's list. */
export const Recent = obj({ room: str(64), name: str(60, { min: 0, dflt: "" }), studio: str(64), mine: bool(false), at: int(0, 1e15) });
export type Recent = Of<typeof Recent>;
const RecentList = arr(Recent, 50, { drop: true });
/** How many rooms the lobby lists. */
export const RECENT_MAX = 6;
const KEY = "qollab-studio:rooms";

/** The rooms you made or joined, newest first; a room you go back into moves to the top and keeps being yours if it was. */
export function remember(list: Recent[], r: Recent): Recent[] {
  const had = list.find((x) => x.room === r.room);
  const row = { ...r, name: r.name || had?.name || "", mine: r.mine || !!had?.mine };
  return [row, ...list.filter((x) => x.room !== r.room)].slice(0, RECENT_MAX);
}

export function loadRecent(): Recent[] {
  try { return check(RecentList, JSON.parse(localStorage.getItem(KEY) ?? "[]")) ?? []; } catch { return []; }
}
export function saveRecent(list: Recent[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private window: this visit only */ }
}

/** What an invite says in a friend's eqosys notes (it carries the room's link beside it): 280 characters at most. */
export function inviteNote(room: string, studio: string): string {
  return `Come jam with me in ${room ? `"${room}"` : "my room"}${studio ? `, in ${studio}` : ""}.`.slice(0, 280);
}

/** An invite a friend sent you through eqosys: who, when, and the room's link on this site. */
export interface Invite { from: string; at: number; room: string; name: string; link: string }
/**
 * The invites in your eqosys notes: the notes this app sent with a room's link, newest first, one per room. The link is
 * rebuilt on `origin` from the room it names, so a note never sends you anywhere but a room here.
 */
export function invitesIn(notes: readonly HubNote[], app: string, origin: string): Invite[] {
  const out: Invite[] = [], seen = new Set<string>();
  for (const n of [...notes].sort((a, b) => b.at - a.at)) {
    if (n.app !== app || !n.link) continue;
    let u: URL;
    try { u = new URL(n.link); } catch { continue; }
    const r = u.pathname === "/jam.html" ? fromLink(u.search) : null;
    if (!r || seen.has(r.room)) continue;
    seen.add(r.room);
    out.push({ from: n.from.name || "A friend", at: n.at, room: r.room, name: r.name, link: inviteLink(origin, r.room, r.studio, r.name) });
  }
  return out;
}

/** Your eqosys friends to invite: the ones with this app open now first (`here`), then the rest, each by name. */
export function friendOrder(friends: readonly HubFriend[], app: string): (HubFriend & { here: boolean })[] {
  return friends.map((f) => ({ ...f, here: f.presence.some((p) => p.app === app) }))
    .sort((a, b) => Number(b.here) - Number(a.here) || (a.name || a.id).localeCompare(b.name || b.id));
}

