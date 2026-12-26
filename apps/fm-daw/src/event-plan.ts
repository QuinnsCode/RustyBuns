// A night as the Event tab plans it (src/event-menu.ts): When, Who and What, and the event on your eqosys account it becomes
// (@rustybuns/util/events). A plan is what you tap before it is made; an event read back is a plan again, so the same cards
// change either. Pure: no DOM, no network.
import { arr, bool, int, nul, obj, oneOf, str, type Of } from "@rustybuns/util/guard";
import { ACCESS, PLAYS, type Event, type NewEvent, type Plays, type When } from "@rustybuns/util/events";
import { nightRoom } from "./guest-list.ts";
import { TRACKS } from "./engine/params.ts";

const HOUR = 3_600_000, MIN = 60_000;
/** An event's room runs this long from the first person in (src/lobby.ts EVENT_MS), so a night is never planned longer. */
export const MAX_HOURS = 4;
const HOURS = [1, 2, 3, 4] as const, DOORS = [0, 15, 30, 60] as const;

/** The desk's channels by the instrument that plays them: a fresh room's tracks (src/presets.ts), the drums on five. */
export const INSTRUMENTS: { name: string; channels: number[] }[] = [
  { name: "Drums", channels: [0, 1, 2, 3, 4] }, { name: "Bass", channels: [5] }, { name: "Keys", channels: [6] }, { name: "Pad", channels: [7] },
  { name: "Lead", channels: [8] }, { name: "Strings", channels: [9] }, { name: "Sub", channels: [10] }, { name: "Bells", channels: [11] },
];
export const DRUMS = ["Kick", "Snare", "Hat", "Clap", "Tom"];

export const Plan = obj({
  name: str(80, { min: 0 }), place: str(40, { min: 1 }),
  /** When it starts, or null for as soon as it's made. */
  start: nul(int(0, 1e15)),
  hours: oneOf(HOURS), doors: oneOf(DOORS),
  acts: arr(str(80, { min: 1 }), 12), access: oneOf(ACCESS),
  channels: arr(oneOf(PLAYS), TRACKS, { min: TRACKS }), split: bool(),
});
export type Plan = Of<typeof Plan>;
export type Hours = Plan["hours"];
export const hoursOf = (n: number): Hours => HOURS.find((h) => h >= n) ?? MAX_HOURS;
export const doorsOf = (n: number): Plan["doors"] => DOORS.find((d) => d >= n) ?? 60;

const desk = (open: Record<string, Plays> = {}): Plays[] => {
  const out = Array<Plays>(TRACKS).fill("artist");
  for (const i of INSTRUMENTS) for (const c of i.channels) out[c] = open[i.name] ?? "artist";
  return out;
};
/** Ready-made answers to What: who may play, in one tap. */
export const DESKS: { id: string; name: string; does: string; channels: Plays[] }[] = [
  { id: "show", name: "A show", does: "Only artists play", channels: desk() },
  { id: "vip", name: "VIP jam", does: "VIPs join on keys and bells", channels: desk({ Keys: "vip", Bells: "vip" }) },
  { id: "open", name: "Open jam", does: "Everyone plays everything", channels: Array<Plays>(TRACKS).fill("guest") },
];
export const deskOf = (channels: readonly Plays[]) => DESKS.find((d) => d.channels.every((c, i) => c === channels[i]))?.id ?? null;

/** Nine in the evening, this many days from `now`. */
function evening(now: number, days: number): number { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(21, 0, 0, 0); return d.getTime(); }
/** Ready-made answers to When, from now: tonight only while nine is still to come, and the next Friday and Saturday. */
export function dates(now: number): { id: string; name: string; start: number | null }[] {
  const day = new Date(now).getDay(), tonight = evening(now, 0), to = (d: number) => (d - day + 7) % 7;
  const out: { id: string; name: string; start: number | null }[] = [{ id: "now", name: "Right now", start: null }];
  if (tonight > now) out.push({ id: "tonight", name: "Tonight", start: tonight });
  out.push({ id: "tomorrow", name: "Tomorrow", start: evening(now, 1) });
  for (const [id, name, d] of [["friday", "Friday", 5], ["saturday", "Saturday", 6]] as const) if (to(d) > 1) out.push({ id, name, start: evening(now, to(d)) });
  return out;
}

export const freshPlan = (host: string): Plan => ({
  name: host ? `${host}'s night`.slice(0, 80) : "Our night", place: "sound-stage", start: null, hours: 2, doors: 0, acts: [], access: "anyone", channels: desk(), split: false,
});

/** The set times: the night shared out evenly, in the order the acts are listed. */
export const setsOf = (acts: readonly string[], start: number, hours: number): When["sets"] =>
  acts.map((who, i) => ({ who, at: Math.round(start + (i * hours * HOUR) / acts.length), until: Math.round(start + ((i + 1) * hours * HOUR) / acts.length) }));

/** The parts of an event a plan answers. `was` keeps what the plan doesn't ask (the crew's day, a pin, a cap). */
export function partsOf(p: Plan, now: number, was?: Event) {
  const start = p.start ?? now;
  return {
    name: p.name.trim() || "Our night",
    when: { ...was?.when, start, doors: p.doors ? start - p.doors * MIN : undefined, curfew: start + p.hours * HOUR, sets: setsOf(p.acts, start, p.hours) },
    who: { ...was?.who, access: p.access },
    there: { offers: [], asks: [], ...was?.there, lineup: p.acts },
    sound: { channels: p.channels },
  } satisfies Omit<NewEvent, "kind">;
}

/** The room an event's night is in, for anyone it lets in: its own room, in the place the host picked. */
export const nightHref = (e: { id: string; name: string }, place: string) =>
  `/jam.html?${new URLSearchParams({ room: nightRoom(e.id), studio: place, name: e.name, event: e.id })}`;

/** Whether the Event tab made this event: it has an online room of ours. */
export const placeOf = (e: Event): string | null => {
  const u = e.where.room && URL.canParse(e.where.room) ? new URL(e.where.room).searchParams : null;
  return u?.get("room") === nightRoom(e.id) ? u.get("studio") : null;
};

/** An event's room in `place`. A setup taken live (studio/take-live.ts) is in "yours", and keeps the link it has: that names whose gear it is. */
export const roomHref = (e: Pick<Event, "id" | "name" | "where">, place: string): string =>
  place === "yours" && e.where.room && URL.canParse(e.where.room) ? `/jam.html${new URL(e.where.room).search}` : nightHref(e, place);

/** An event read back as a plan. */
export function planOf(e: Event, place: string): Plan {
  const start = e.when.start ?? e.at, end = e.when.curfew ?? start + 2 * HOUR, channels = desk().map((c, i) => e.sound?.channels[i] ?? c);
  const drums = INSTRUMENTS[0]!.channels.map((c) => channels[c]);
  return {
    name: e.name, place, start, hours: hoursOf((end - start) / HOUR), doors: e.when.doors === undefined ? 0 : doorsOf((start - e.when.doors) / MIN),
    acts: e.there.lineup.slice(0, 12), access: e.who.access, channels, split: drums.some((c) => c !== drums[0]),
  };
}

export const PHASES = ["before", "during", "after"] as const;
export type Phase = (typeof PHASES)[number];
/** Which part of the night it is. */
export function phaseOf(p: Pick<Plan, "start" | "hours">, now: number): Phase {
  if (p.start === null || now < p.start) return "before";
  return now < p.start + p.hours * HOUR ? "during" : "after";
}
