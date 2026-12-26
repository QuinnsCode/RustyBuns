// Take it live (#8186): a saved Build setup becomes an event in one press. Three things are made, in this order: the event on
// your eqosys account (@rustybuns/util/events), its room's link on it, and the setup on stage in that room, as your live
// party (party.ts nightParty). The room's link names the setup (`setup=`), so a press after one that failed half way, or
// whose answer was lost, finds the event it made and finishes it instead of making a second. No DOM: the button is
// ../build-start.ts.
import { events, type Event } from "@rustybuns/util/events";
import { getJson } from "@rustybuns/util/http";
import { freshPlan, hoursOf, MAX_HOURS, partsOf } from "../event-plan.ts";
import { nightRoom } from "../guest-list.ts";
import type { Design } from "./designs.ts";
import { MAX_PARTIES, nightParty, PartiesReply } from "./party.ts";

export interface LiveHost { origin: string; url: () => string; token: () => string | null; name: () => string }
export type Live = { ok: true; event: string; link: string } | { ok: false; why: string };

/** The way into a setup taken live, short enough for the event to keep: the join page reads its gear and name off the
 *  owner's live party. With no event yet it names only whose setup it is. */
function liveLink(origin: string, owner: string, setup: string, event?: string): string {
  return `${origin}/jam.html?${new URLSearchParams({ ...(event ? { room: nightRoom(event), event } : {}), studio: "yours", party: owner, setup })}`;
}
/** Whether this event is that setup, taken live and not over yet. */
function isOf(e: Event, owner: string, setup: string, now: number): boolean {
  const q = e.where.room && URL.canParse(e.where.room) ? new URL(e.where.room).searchParams : null;
  return q?.get("party") === owner && q.get("setup") === setup && (e.when.curfew ?? 0) > now;
}

/** Take `setup` live, or finish taking it: the link to share, or why not in plain words. Safe to press again. */
export async function takeLive(host: LiveHost, setup: Pick<Design, "id" | "name" | "def">, now = Date.now()): Promise<Live> {
  const t = host.token(), api = events(host), no = (why: string): Live => ({ ok: false, why });
  if (!t) return no("Sign in with eqosys first, then press Take it live again.");
  const parties = `${host.origin}/parties?token=${encodeURIComponent(t)}`;
  const mine = await getJson(parties, PartiesReply);
  if (!mine) return no("Your account didn't answer, so nothing was made. Press Take it live again.");
  const { owner, store } = mine, listed = await api.list();
  if (!listed.ok) return no(`Nothing was made. ${listed.error} Press Take it live again.`);
  let event = listed.value.find((e) => isOf(e, owner, setup.id, now));
  if (!store.parties.some((p) => p.id === (event && nightRoom(event.id))) && store.parties.length >= MAX_PARTIES)
    return no(`You have ${MAX_PARTIES} parties, the most your account keeps. Take one away in Stage Builder's Event panel, then press again.`);

  if (!event) {
    const plan = { ...freshPlan(host.name()), name: setup.name, place: "yours", hours: hoursOf(MAX_HOURS) };
    const made = await api.make({ kind: "party", ...partsOf(plan, now), where: { address: "", room: liveLink(host.origin, owner, setup.id) } });
    if (!made.ok) return no(`The event didn't go through. ${made.error} Press Take it live again: you won't get two.`);
    event = made.value;
  }
  const link = liveLink(host.origin, owner, setup.id, event.id), half = "Your event is made, but your gear isn't in it yet. Press Take it live again to finish it.";
  // the room is named for the event, so its whole link goes on once there is one
  if (event.where.room !== link && !(await api.edit(event.id, { where: { ...event.where, room: link } })).ok) return no(half);
  const staged = nightParty(store, event.id, setup.name, setup.def, host.name());
  if (!staged.ok) return no(staged.why);
  const kept = await getJson(parties, PartiesReply, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(staged.store) });
  return kept ? { ok: true, event: event.id, link } : no(half);
}
