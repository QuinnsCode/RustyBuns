// Qollab Studio as one place: your character on eqosys, the lobby, the jam room, and the rooms off it (the gear room,
// Q Amp, the speaker plans, the FM DAW desk, the remote). The logo menu's Apps tab (menu-apps.ts) lists them, and a door carries the room you came from
// (?room, ?studio, ?name), so the jam room's door brings you back into the same sesh. Pure.
import { EQOSYS } from "./account.ts";
import { DOOR } from "./paths.ts";

export type Here = "paths" | "character" | "jam" | "gear" | "amp" | "builder" | "speakers" | "desk" | "remote" | "surface";
/** Each place, its page and the word on its door. The lobby and the jam room are one page (jam.html): no ?room is the lobby. */
export const PLACES: Record<Here, { page: string; label: string; title: string }> = {
  paths: { page: DOOR, label: "Paths", title: "Qollab Studio's front door: learn, build, play" },
  character: { page: `${EQOSYS}/?tab=account`, label: "Character", title: "Your character, on eqosys" },
  jam: { page: "/jam.html", label: "Studio", title: "Qollab Studio: the studio (the lobby when you're not in a room)" },
  gear: { page: "/studio.html", label: "Gear room", title: "Qollab Studio: the gear room, amps and pedals to cable" },
  amp: { page: "/amp.html", label: "Amps & Pedals", title: "Qollab Studio: Amps & Pedals, the amp as circuits" },
  builder: { page: "/builder.html", label: "Circuit Lab", title: "Qollab Studio: Circuit Lab, a pedal's board to change, scope and remake" },
  speakers: { page: "/speakers.html", label: "Speaker Builder", title: "Qollab Studio: speaker boxes from their build plans, the walls and the sound" },
  desk: { page: "/desk", label: "QDAW", title: "Qollab Studio: QDAW, tracks from MIDI and audio clips" },
  remote: { page: "/remote.html", label: "Remote", title: "Qollab Studio: the remote, one screen for a phone (master faders and the instrument you're at)" },
  surface: { page: "/surface.html", label: "Deck remote", title: "QDJs: a phone or tablet as a control surface for the room's decks" },
};
const ORDER: Here[] = ["paths", "character", "jam", "gear", "amp", "builder", "speakers", "desk", "remote", "surface"];
const KEEP = ["room", "studio", "name"];

/** The doors from `here`: every other place, carrying the room in `search` along (never to eqosys or the front door, which need none). */
export function doors(here: Here, search: string): { to: Here; href: string; label: string; title: string }[] {
  const q = new URLSearchParams(search), keep = new URLSearchParams();
  for (const k of KEEP) { const v = q.get(k); if (v) keep.set(k, v); }
  const tail = keep.size ? `?${keep}` : "";
  return ORDER.flatMap((to) => to === here ? [] : [{ to, href: to === "character" || to === "paths" ? PLACES[to].page : PLACES[to].page + tail, label: PLACES[to].label, title: PLACES[to].title }]);
}

/** The place a page is, by its path (with or without .html), or null for a page that is none of them. */
export function placeAt(pathname: string): Here | null {
  const bare = (p: string) => p.replace(/\.html$/, "");
  return ORDER.find((h) => bare(PLACES[h].page) === bare(pathname)) ?? null;
}
