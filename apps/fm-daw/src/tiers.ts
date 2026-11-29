// What a room gets online, by who opened it (#6624): how many people and for how long. A tier's totals (`open` rooms
// at once, `monthHours` room-hours a month) turn nobody away: they are marks, and the owner's phone hears as a tier
// passes half, 80% and all of one, then each time it doubles again (`marks`), and limits it by hand. A new tier is a row in TIERS. Nobody signed in is a `guest` (a practice room);
// an eqosys account is an `account`; an account the owner gave a role on eqosys's People tab (it rides in the token's
// `access`) gets the last row whose `tag` it carries. The Worker names the tier (src/worker.ts), the World holds its
// room to it (packages/desktop/world.ts), and the Lobby keeps the ledger below and counts what was used (GET /usage).
// An event's room has no tier: anyone the event lets in walks in.
//
// The price behind the marks: a room is one Durable Object, about 1 cent an hour while people are in it, so a tier
// at its `monthHours` mark has cost that many cents. The Lobby's MAX_ROOMS (every room, tiered or not) is the hard stop.
import { int, num, obj, oneOf, opt, rec, str, type Of } from "@rustybuns/util/guard";

export const TIERS = [
  { name: "guest", tag: "", people: 4, hours: 1, open: 10, monthHours: 1000 },
  { name: "account", tag: "", people: 8, hours: 3, open: 20, monthHours: 2000 },
  { name: "alpha", tag: "alpha", people: 16, hours: 8, open: 20, monthHours: 2000 },
] as const;
export type Tier = (typeof TIERS)[number];
export type TierName = Tier["name"];
export const TierNameGuard = oneOf(TIERS.map((t) => t.name));
/** Rooms one address may open in a day without an account, one at a time. */
export const GUEST_ROOMS_A_DAY = 3;
/** A room that never checked out frees its slot this long after its time was up. */
export const OVERTIME_MS = 10 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MONTHS_KEPT = 24;

export const tier = (name: TierName): Tier => TIERS.find((t) => t.name === name) ?? TIERS[0];
/** A tier by the name a header carried, or null (the desktop sends none). */
export function tierNamed(name: string | null): Tier | null {
  try { return name ? tier(TierNameGuard(name)) : null; } catch { return null; }
}
/** The tier of whoever holds a token with this `access` (null: no token, a guest). */
export function tierOf(access: readonly string[] | null): TierName {
  if (!access) return "guest";
  return TIERS.findLast((t) => t.tag && access.includes(t.tag))?.name ?? "account";
}
/** When a room opened at `at` closes. */
export const closesAt = (t: Tier, at: number) => at + t.hours * HOUR_MS;

/** A room's time in its tier, as the World keeps it and tells each page: the tier, its seats, and when it opened and closes. */
export const Session = obj({ tier: TierNameGuard, people: int(1, 1000), at: num(0, 1e15), until: num(0, 1e15) });
export type Session = Of<typeof Session>;

const HASH = str(64, { re: /^[0-9a-f]{64}$/ });
/** What a room sends the Lobby with its tier: who opened it, and for a guest their address's hash. */
export const TierAsk = obj({ room: str(64), tier: TierNameGuard, addr: opt(HASH) });
export type TierAsk = Of<typeof TierAsk>;
/** A month's use of one tier: rooms opened, room-hours run, rooms that ran to their time, and rooms turned away. */
export const TierTotal = obj({ rooms: int(0, 1e9), hours: num(0, 1e9), byLimit: int(0, 1e9), turnedAway: int(0, 1e9) });
export type TierTotal = Of<typeof TierTotal>;
/** The highest step of each mark the owner was told about, in percent. */
const Told = obj({ open: opt(int(0, 1e9)), hours: opt(int(0, 1e9)) });
const Open = obj({ tier: TierNameGuard, at: num(0, 1e15), addr: opt(HASH) });
/** The Lobby's book of tiered rooms: the open ones, today's rooms per guest address, and each month's totals per tier. */
export const Ledger = obj({
  open: rec(Open, 10_000), day: str(10, { min: 0 }), today: rec(int(0, 1e6), 100_000),
  months: rec(rec(TierTotal, 100), 1000), told: opt(rec(rec(Told, 100), 1000)),
});
export type Ledger = Of<typeof Ledger>;
export const emptyLedger = (): Ledger => ({ open: {}, day: "", today: {}, months: {} });
export function readLedger(v: unknown): Ledger {
  try { return Ledger(v); } catch { return emptyLedger(); }
}

const monthOf = (ms: number) => new Date(ms).toISOString().slice(0, 7);
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const EMPTY: TierTotal = { rooms: 0, hours: 0, byLimit: 0, turnedAway: 0 };
const total = (l: Ledger, month: string, name: TierName): TierTotal => l.months[month]?.[name] ?? EMPTY;

function count(l: Ledger, at: number, name: TierName, add: Partial<TierTotal>): Ledger {
  const month = monthOf(at), was = total(l, month, name);
  const now: TierTotal = { rooms: was.rooms + (add.rooms ?? 0), hours: was.hours + (add.hours ?? 0), byLimit: was.byLimit + (add.byLimit ?? 0), turnedAway: was.turnedAway + (add.turnedAway ?? 0) };
  const months = { ...l.months, [month]: { ...l.months[month], [name]: now } };
  for (const m of Object.keys(months).sort().slice(0, -MONTHS_KEPT)) delete months[m];
  return { ...l, months };
}

/** A room is out: its hours (at most its tier's) land on the month it opened in. */
export function release(l: Ledger, room: string, now: number): Ledger {
  const o = l.open[room];
  if (!o) return l;
  const t = tier(o.tier), ran = Math.max(0, now - o.at), cap = t.hours * HOUR_MS;
  const open = { ...l.open };
  delete open[room];
  return count({ ...l, open }, o.at, o.tier, { hours: Math.min(ran, cap) / HOUR_MS, byLimit: ran >= cap ? 1 : 0 });
}

/** Rooms whose World never checked out are let go once their time and a little more has passed; a new day clears the guests' counts. */
export function sweep(l: Ledger, now: number): Ledger {
  let out = l.day === dayOf(now) ? l : { ...l, day: dayOf(now), today: {} };
  for (const [room, o] of Object.entries(l.open)) if (now >= closesAt(tier(o.tier), o.at) + OVERTIME_MS) out = release(out, room, now);
  return out;
}

/**
 * A room asks to open in its tier. One already open stays open. `why` set, it is turned away (a guest's address has a
 * room open, or had today's) and `n` is the cap it met. A tier's totals turn nobody away: see `marks`.
 */
export function admit(l0: Ledger, ask: TierAsk, now: number): { ledger: Ledger; why: "day" | null; n: number } {
  const l = sweep(l0, now);
  if (l.open[ask.room]) return { ledger: l, why: null, n: 0 };
  const t = tier(ask.tier), guest = t.name === "guest" ? ask.addr : undefined;
  if (guest && (Object.values(l.open).some((o) => o.addr === guest) || (l.today[guest] ?? 0) >= GUEST_ROOMS_A_DAY)) {
    return { ledger: count(l, now, t.name, { turnedAway: 1 }), why: "day", n: GUEST_ROOMS_A_DAY };
  }
  const next: Ledger = { ...l, open: { ...l.open, [ask.room]: { tier: t.name, at: now, ...(guest ? { addr: guest } : {}) } }, today: guest ? { ...l.today, [guest]: (l.today[guest] ?? 0) + 1 } : l.today };
  return { ledger: count(next, now, t.name, { rooms: 1 }), why: null, n: 0 };
}

/** A tier passed a step of one of its marks: `n` of `of` rooms open at once, or room-hours this month. */
export type Mark = { tier: TierName; what: "open" | "hours"; n: number; of: number; step: number };
/** Half, 80%, all of it, then every further 100%. */
const stepOf = (n: number, of: number) => { const p = (n / of) * 100; return p >= 100 ? Math.floor(p / 100) * 100 : p >= 80 ? 80 : p >= 50 ? 50 : 0; };
/** The marks passed since the owner was last told, each step once a month. Hours count when a room closes. */
export function marks(l: Ledger, now: number): { ledger: Ledger; passed: Mark[] } {
  const month = monthOf(now), told = { ...l.told?.[month] }, passed: Mark[] = [];
  for (const t of TIERS) {
    const open = Object.values(l.open).filter((o) => o.tier === t.name).length, hours = total(l, month, t.name).hours;
    for (const m of [{ what: "open", n: open, of: t.open }, { what: "hours", n: Math.round(hours), of: t.monthHours }] as const) {
      const step = stepOf(m.n, m.of);
      if (step <= (told[t.name]?.[m.what] ?? 0)) continue;
      told[t.name] = { ...told[t.name], [m.what]: step };
      passed.push({ tier: t.name, ...m, step });
    }
  }
  return passed.length ? { ledger: { ...l, told: { [month]: told } }, passed } : { ledger: l, passed };
}
/** A passed mark as the push's title and body. */
export function markLine(m: Mark): { title: string; body: string } {
  const title = `FM DAW ${m.tier} rooms at ${m.step}%`;
  return m.what === "open"
    ? { title, body: `${m.n} open at once, the mark is ${m.of}. Nobody is turned away.` }
    : { title, body: `${m.n} room-hours this month, the mark is ${m.of}: about $${(m.n / 100).toFixed(2)} so far. Nobody is turned away.` };
}

/** What the door says about a tier, in a few words: "4 people, 1 hour". */
export const tierLine = (t: { people: number; hours: number }) => `${t.people} people, ${t.hours} hour${t.hours === 1 ? "" : "s"}`;
