// Qollab Studio's guest list (@rustybuns/util/guests): its roles, the sesh's grants as permissions beside the list's own,
// and the studio's eqosys skin, so its panel looks like the jam room. `cansOf` reads someone's grants off the list.
// The sesh World keeps one list beside the grants (packages/desktop/world.ts): `GuestClient` asks it to act, `GuestServer`
// is the list it fans out and its answer to the asker. `mayHere` is who may do what with the list counted in.
import type { Skin } from "@rustybuns/util/skin";
import { isEventId } from "@rustybuns/util/events";
import { bool, check, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import { can, GuestAct, GuestList, isIn, LIMITS, rankOf, type Role } from "@rustybuns/util/guests";
import { CANS, may, type Can, type Grants } from "./grants.ts";
import type { Floor } from "./project.ts";

/** The studio's permissions and their words in the Roles tab: the grants of src/grants.ts. */
export const STUDIO_PERMS: Record<Can, string> = { play: "Play", edit: "Edit groove", mix: "Mix", lights: "Lights", speak: "Speak", lead: "Lead" };

export const STUDIO_ROLES: Role[] = [
  { id: "lead", name: "Co-lead", rank: 60, perms: ["play", "edit", "mix", "lights", "speak", "lead", "invite", "revoke", "block", "roles"] },
  { id: "security", name: "Security", rank: 50, perms: ["speak", "revoke", "block"] },
  { id: "band", name: "Band", rank: 40, perms: ["play", "edit", "mix", "lights", "speak", "invite"] },
  { id: "player", name: "Player", rank: 20, perms: ["play", "speak"] },
  { id: "console", name: "Console", rank: 20, perms: ["mix", "speak"] },
  { id: "lighting", name: "Lights only", rank: 20, perms: ["lights"] },
  { id: "guest", name: "Guest", rank: 10, perms: ["speak"] },
  { id: "listener", name: "Listener", rank: 0, perms: [] },
];

/** A list kept from before speak and lights were grants: its roles may speak (but its listeners), who mixed runs the
 *  lights, and the roles it hasn't got are added. A list that already names either is as it is. */
export function withNewPerms(l: GuestList): GuestList {
  if (l.roles.some((r) => r.perms.includes("speak") || r.perms.includes("lights"))) return l;
  const had = l.roles.map((r) => r.id === "listener" ? r : { ...r, perms: [...r.perms, "speak", ...(r.perms.includes("mix") ? ["lights"] : [])] });
  const added = STUDIO_ROLES.filter((r) => !had.some((h) => h.id === r.id));
  return { ...l, roles: [...had, ...added].slice(0, LIMITS.roles).sort((a, b) => b.rank - a.rank) };
}

/** The jam room's look for every eqosys surface, the guest list's included: the house tokens (brand.css), so a person's scheme shows there too. */
export const SKIN: Skin = { theme: {
  "--ui-bg": "color-mix(in srgb, var(--qs-bg) 94%, transparent)", "--ui-ink": "var(--qs-text)", "--ui-dim": "var(--qs-soft)", "--ui-line": "var(--qs-line)", "--ui-soft": "var(--qs-panel)",
  "--ui-accent": "var(--qs-main)", "--ui-on-accent": "var(--qs-on-main)", "--ui-radius": "14px", "--ui-radius-sm": "8px",
} };

/** What an event's roles (@rustybuns/util/events EVENT_ROLES, and its owner) may do in its room. */
const EVENT_CANS = new Map<string, Can[]>([["owner", [...CANS]], ["promoter", [...CANS]], ["crew", ["mix", "lights", "speak"]], ["artist", ["play", "speak"]]]);

/** The grant an event's role walks in with, or null for the floor's: a guest, a role the host added, or on a free floor
 *  anyone who doesn't lead (they can do all of it already, and a grant would only take from them). */
export function eventCans(role: string, floor: Floor): Can[] | null {
  const c = EVENT_CANS.get(role);
  return c && (floor !== "free" || c.includes("lead")) ? c : null;
}

/** An event's night has a room of its own, named for it: only the event's owner opens it, and nothing else can take the name.
 *  Any other `night-` room (night-set, night-shift-k3xp) is a person's, and opens like the rest. */
export const nightRoom = (event: string) => `night-${event}`;
export const nightOf = (room: string): string | null => {
  const id = room.startsWith("night-") ? room.slice("night-".length) : "";
  return isEventId(id) ? id : null;
};

/** How the room's list marks a line the event put there, so it comes off again when the event says so. */
const BY_EVENT = "event";
/** The room's list with this person on it as the event's security (they block there), or off it when the event no longer
 *  says so. The same list back when nothing changes; a line the room's own leader made is never touched. */
export function withSecurity(l: GuestList, who: string, name: string, role: string, now: number): GuestList {
  const had = l.guests[who];
  if (role !== "security") {
    if (had?.via !== BY_EVENT) return l;
    const { [who]: _, ...guests } = l.guests;
    return { ...l, guests };
  }
  if (isIn(l, who) || l.blocked[who] || Object.keys(l.guests).length >= LIMITS.guests) return l;
  const row = STUDIO_ROLES.find((r) => r.id === "security")!;
  const roles = l.roles.some((r) => r.id === row.id) ? l.roles : [...l.roles, row].slice(0, LIMITS.roles).sort((a, b) => b.rank - a.rank);
  return { ...l, roles, guests: { ...l.guests, [who]: { name, role: row.id, by: l.owner, at: now, via: BY_EVENT } } };
}

/** What someone on the list may do in the sesh: the owner leads, a guest gets their role's grants, anyone else none. */
export const cansOf = (l: GuestList, who: string): Can[] => CANS.filter((c) => can(l, who, c));

/** Whether this person may do this: someone on the list gets their role's grants, anyone else the sesh's grants and floor (src/grants.ts). */
export function mayHere(list: GuestList | null | undefined, g: Grants, floor: Floor, who: string | undefined, maker: boolean, c: Can, track?: number): boolean {
  if (list && who && list.guests[who]) return can(list, who, c);
  return may(g, floor, who, maker, c, track);
}

/** The list as `me` sees it: everyone, but only the invites they made or could take back (an invite code is a way in). */
export function listFor(l: GuestList, me: string | undefined): GuestList {
  if (me === l.owner) return l;
  const mine = me ? rankOf(l, me) : -1, mod = !!me && can(l, me, "revoke");
  return { ...l, invites: l.invites.filter((i) => i.by === me || (mod && rankOf(l, i.by) < mine)) };
}

/** Page to World: one act on the sesh's guest list. */
export const GuestClient = obj({ t: oneOf(["guest"]), a: GuestAct });
export type GuestClient = Of<typeof GuestClient>;
/** World to page: the list (on hello and on every change), or the World's answer to this page's last act. */
const GuestsMsg = obj({ t: oneOf(["guests"]), list: GuestList });
/** The answer to this page's last act: ok with the list as it now sees it, or why not. */
const GuestSaid = obj({ t: oneOf(["guest-said"]), ok: bool(), why: opt(str(200)), list: opt(GuestList) });
export type GuestServer = Of<typeof GuestsMsg> | Of<typeof GuestSaid>;
export const decodeGuestClient = (v: unknown): GuestClient | null => check(GuestClient, v);
export const decodeGuestServer = (v: unknown): GuestServer | null => check(GuestsMsg, v) ?? check(GuestSaid, v);
