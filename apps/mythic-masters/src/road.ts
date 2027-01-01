// Who you meet on the road (#8227): the Second Opinion, three con artists with three planets between them, once in each
// region with a new disguise and a worse vehicle; and the chance meetings, small things at the verge between two stones.
// Pure: no three.js, no DOM. road-view.ts draws them, road-desk.ts gives them the floor. Words: content/second-opinion.json
// and content/chance.json. Where a thing stands comes from a hash, so the same journey meets the same road.
import { arr, bool, int, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import type { Foe } from "./factions/engine.ts";
import { BOOK_PAGE, sections, START_LEVEL, type Journey } from "./journey.ts";
import { REGIONS } from "./regions.ts";
import { hash } from "./world/seed.ts";
import { pointAt, TRAILS, WORLD } from "./world/trail.ts";
import { dry, ownerAt } from "./world/world.ts";
import opinion from "../content/second-opinion.json";
import chance from "../content/chance.json";

export const CREW = ["delve", "level", "nil"] as const;
export type CrewId = (typeof CREW)[number];
export const VEHICLES = ["bus", "van", "hearse", "sidecar", "tandem", "trolley", "barrow", "feet", "punt"] as const;
export type Vehicle = (typeof VEHICLES)[number];
export const PROPS = ["person", "cart", "light", "pie", "phone", "prints", "bird", "piano", "chair", "radio", "sign", "dog", "goat", "door", "scarecrow", "table", "box", "well", "scope",
  // the evenings' (src/world/evenings.ts)
  "gate", "bog-dry", "bog-red", "canoe", "spruce", "hodag-bare", "hodag-done", "horns", "hide", "coil", "tent", "sky-plane", "sky-gold", "sky-eyes", "nest", "nest-egg"] as const;
export type Prop = (typeof PROPS)[number];

const Person = obj({ name: str(40), sub: str(60) });
const Line = obj({ who: oneOf(CREW), line: str(260) });
const Show = obj({
  n: int(1, 64), vehicle: oneOf(VEHICLES), disguise: str(80), /** What each of their three creatures is billed as. */ title: opt(str(30)),
  says: arr(Line, 6), /** What they shout first, by how the last meeting went. */ since: obj({ won: opt(str(160)), lost: opt(str(160)), new: opt(str(160)) }),
  won: arr(Line, 4), lost: arr(Line, 4), book: str(200), /** They hand you ink instead of a fight. */ help: opt(bool()),
});
export const Opinion = obj({ name: str(40), people: obj({ delve: Person, level: Person, nil: Person }), shows: arr(Show, 16) });
export type Show = Of<typeof Show>;
const Reply = obj({ id: str(16), say: str(60), said: str(240), ink: opt(int(1, 3)) });
const Meeting = obj({
  id: str(24), at: opt(arr(int(1, 64), 16)), when: opt(oneOf(["day", "night"])), prop: oneOf(PROPS), who: str(60),
  says: arr(str(300), 3), replies: arr(Reply, 3), book: str(200),
  /** Only after another: its id, or `id:reply` for one answer to it. */ needs: opt(str(48)),
});
export type Meeting = Of<typeof Meeting>;
const Chance = obj({ meetings: arr(Meeting, 200) });

export const OPINION = Opinion(opinion);
export const MEETINGS = readMeetings(chance);
/** Reads the meetings, and refuses one that waits for a meeting or an answer that does not exist. */
export function readMeetings(raw: unknown): Meeting[] {
  const list = Chance(raw).meetings, by = new Map(list.map((m) => [m.id, m]));
  if (by.size !== list.length) throw new Error("chance.json: two meetings share an id");
  for (const m of list) if (m.needs) {
    const [id, reply] = m.needs.split(":"), before = by.get(id!);
    if (!before || (reply && !before.replies.some((r) => r.id === reply))) throw new Error(`chance.json: ${m.id} waits for ${m.needs}, which never happens`);
  }
  return list;
}

/** Whether this is a stranger you have met before, back for the second half: a `needs` with the same prop, not the lamp the hiker left. */
export const metBefore = (m: Meeting) => !!m.needs && MEETINGS.find((q) => q.id === m.needs!.split(":")[0])?.prop === m.prop;

export interface Spot { x: number; z: number; yaw: number }
type Road = Pick<Journey, "road">;
const roadOf = (j: Road) => (j.road ??= { crew: {}, met: {} });
/** The section the Second Opinion waits in, before its stone (0-based). */
export const CREW_K = 3;
/** Whether this journey has won a fight yet: somebody in it has learned something, or been bound. */
export const wonOnce = (j: Pick<Journey, "party" | "journal" | "cleared">) =>
  Object.values(j.cleared).some((k) => k > 0) || [...j.party, ...j.journal].some((m) => m.xp > 0 || m.level > (m.caught?.level ?? START_LEVEL) || (!!m.caught && m.caught.where !== BOOK_PAGE));
/** The section they wait in on this journey, or undefined before they turn up. In the Pine Barrens they come to you, by
 *  the first stone, once you have won a fight (#8482); walk past them for three stones and they are ahead of you again. */
export const crewK = (j: Pick<Journey, "party" | "journal" | "cleared">, n: number): number | undefined =>
  n !== 1 || (j.cleared[1] ?? 0) >= CREW_K ? CREW_K : wonOnce(j) ? 0 : undefined;

/** A spot `off` metres from the path of section k, part way along it, on its own region's dry ground. It faces the path. `sides` (1, -1) is which side to try first; a hash picks when it is left out. */
export function verge(n: number, k: number, along: number, off: number, sides?: readonly number[]): Spot | undefined {
  const t = TRAILS.get(n);
  if (!t || !t.stoneAt[k]) return undefined;
  const s0 = k ? t.stoneAt[k - 1]! : 0, span = t.stoneAt[k]! - s0, first = hash(n, k, 71) < 0.5 ? -1 : 1;
  for (const nudge of [0, 0.08, -0.08, 0.16, -0.16]) for (const side of sides ?? [first, -first]) {
    const s = s0 + span * (along + nudge), p = pointAt(t, s), q = pointAt(t, s + 1), d = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const x = p.x - ((q.z - p.z) / d) * off * side, z = p.z + ((q.x - p.x) / d) * off * side;
    if (ownerAt(x, z) !== n || !dry(WORLD, x, z) || t.stones.some((st) => Math.hypot(st.x - x, st.z - z) < 25)) continue;
    return { x, z, yaw: Math.atan2(p.x - x, p.z - z) };
  }
  return undefined;
}

const crewAt = new Map<string, Spot | undefined>();
/** Where they stand in section k: part way along it, or, in the first, a short walk back from its stone, where the first fights are. */
export function crewSpot(n: number, k = CREW_K): Spot | undefined {
  const key = `${n}:${k}`;
  if (!crewAt.has(key)) crewAt.set(key, verge(n, k, k === CREW_K ? 0.35 : 0.8, 4.5));
  return crewAt.get(key);
}
const slotAt = new Map<string, Spot | undefined>();
/** Where section k's chance meeting stands: far enough off the path that you go to it, not it to you. */
export function meetingSpot(n: number, k: number): Spot | undefined {
  const key = `${n}:${k}`;
  if (!slotAt.has(key)) slotAt.set(key, k === CREW_K ? undefined : verge(n, k, 0.45, 7.5));
  return slotAt.get(key);
}

/** The Second Opinion's show in region n, or undefined once it is over (they never play a town twice). */
export function showIn(j: Road, n: number): Show | undefined {
  const s = OPINION.shows.find((q) => q.n === n);
  return s && j.road?.crew[n] !== "won" ? s : undefined;
}
/** How the last show before this one went, on the road's own order. */
export function lastShow(j: Road, n: number): "won" | "lost" | "new" {
  const order = OPINION.shows.map((s) => s.n);
  for (let i = order.indexOf(n); i >= 0; i--) { const r = j.road?.crew[order[i]!]; if (r) return r; }
  return "new";
}
const named = (l: Of<typeof Line>) => `${OPINION.people[l.who].name}: ${l.line}`;
/** What they say when you walk up, first to last. */
export function hail(j: Road, s: Show): string[] {
  const first = s.since[lastShow(j, s.n)];
  return [...(first ? [named({ who: "level", line: first })] : []), ...s.says.map(named)];
}
/** Their three creatures: that section's own wild ones, billed as exhibits. */
export function crewTeam(s: Show, k = CREW_K): Foe[] {
  const g = REGIONS[s.n - 1]!, sec = sections(g)[k]!;
  return s.help ? [] : [0, 1, 2].map((i) => ({ id: sec.wilds[i % sec.wilds.length]!, level: sec.level, title: `${s.title ?? "Exhibit"} ${"ABC"[i]}` }));
}
/** Their fight is over: kept, and what they say about it. */
export function crewFought(j: Road, n: number, won: boolean): string {
  const s = OPINION.shows.find((q) => q.n === n);
  if (!s) return "";
  roadOf(j).crew[n] = won ? "won" : "lost";
  return s[won ? "won" : "lost"].map(named).join(" ");
}

const ready = (j: Road, m: Meeting) => {
  if (!m.needs) return true;
  const [id, reply] = m.needs.split(":"), said = j.road?.met[id!];
  return said !== undefined && (!reply || said === reply);
};
/** What waits in each section of region n at this hour: one meeting a section at most, never one you have had, and never
 * the same one twice. One that pays off an earlier meeting comes before a new one. */
export function meetingsIn(j: Road, n: number, dark: boolean): { m: Meeting; k: number; at: Spot }[] {
  const left = MEETINGS.flatMap((m, i) => (j.road?.met[m.id] === undefined && ready(j, m) && (!m.at || m.at.includes(n)) && (!m.when || (m.when === "night") === dark)
    ? [{ m, w: (m.needs ? 0 : m.at ? 1 : 2) + hash(n, i, 73) }] : [])).sort((a, b) => a.w - b.w);
  const out: { m: Meeting; k: number; at: Spot }[] = [];
  for (let k = 0; k < 10 && left.length; k++) {
    const at = meetingSpot(n, k);
    // about two sections in three have someone; the last few before the lair are left to the dark
    if (at && hash(n, k, 74) < 0.67) out.push({ m: left.shift()!.m, k, at });
  }
  return out;
}
/** You answered meeting m with `reply`: kept, and what comes of it. */
export function answer(j: Road & Pick<Journey, "talk">, m: Meeting, reply: string): { said: string; ink: number } | null {
  const r = m.replies.find((q) => q.id === reply);
  if (!r || roadOf(j).met[m.id] !== undefined) return null;
  roadOf(j).met[m.id] = r.id;
  if (r.ink) giveInk(j, r.ink);
  return { said: r.said, ink: r.ink ?? 0 };
}
/** Spare drops for your next world fight, three at most. */
export function giveInk(j: Pick<Journey, "talk">, n: number) {
  const t = (j.talk ??= { heard: [], said: {} });
  t.ink = Math.min(3, (t.ink ?? 0) + n);
}
