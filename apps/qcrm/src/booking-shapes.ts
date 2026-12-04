// What a booking link sends and answers, as guards the server (booking.ts, plugins.ts) and the page
// (app/Booking.tsx) both import. Every time on the wire is UTC, in ms since the epoch; a zone is only for showing.
import { arr, bool, int, obj, oneOf, opt, or, str, type Of } from "@rustybuns/util/guard";
import { Zone } from "@rustybuns/util/zone";

const HHMM = str(5, { re: /^([01]\d|2[0-3]):[0-5]\d$/ });
/** Slot lengths on offer. 15 minutes is the floor: shorter is a phone call, not a meeting a link should book. */
export const MINUTES = [15, 20, 30, 45, 60, 90] as const;
/**
 * The most slots one day offers, whatever the hours and length say. 32 is an 8-hour day of 15-minute slots: past it a
 * rep is a call centre, the page stops being readable, and a 60-day link stays under 2,000 slots to work out per visit.
 */
export const SLOTS_PER_DAY = 32;
/** How far ahead a link books: 60 days is two months, past which most reps don't know their week. */
export const AHEAD_MAX = 60;

/** A booking link's config, as stored on its plugin row: the rep's hours on their own clock. */
export const BookingConfig = obj({
  title: or(str(100), "A meeting"),
  tz: or(Zone, "UTC"),
  days: or(arr(int(0, 6), 7, { min: 1 }), [1, 2, 3, 4, 5]), // 0 is Sunday, as Date.getUTCDay counts
  start: or(HHMM, "09:00"),
  end: or(HHMM, "17:00"),
  minutes: or(oneOf(MINUTES), 30),
  ahead: or(int(1, AHEAD_MAX), 14),
});
export type BookingConfig = Of<typeof BookingConfig>;

/** A change to a booking link: only the fields sent change. */
export const BookingPut = obj({
  title: opt(str(100)), tz: opt(Zone), days: opt(arr(int(0, 6), 7, { min: 1 })), start: opt(HHMM), end: opt(HHMM),
  minutes: opt(oneOf(MINUTES)), ahead: opt(int(1, AHEAD_MAX)), rotate: opt(bool()), disabled: opt(bool()),
});

/** GET /api/book/:token — the open slots, soonest first. `preview` is the sample link, which books nothing. */
export const Slots = obj({
  title: str(100), minutes: int(1, 1440), tz: str(64), preview: bool(),
  slots: arr(int(0, Number.MAX_SAFE_INTEGER), SLOTS_PER_DAY * AHEAD_MAX),
});
export type Slots = Of<typeof Slots>;

/** POST /api/book/:token — a visitor takes a slot. `tz` is theirs, kept on the note so the rep knows their clock. */
export const BookBody = obj({
  start: int(0, Number.MAX_SAFE_INTEGER),
  name: str(200),
  email: str(254, { re: /^[^@\s]+@[^@\s]+\.[^@\s]+$/ }),
  tz: opt(Zone),
  message: opt(str(1000, { min: 0 })),
});
export type BookBody = Of<typeof BookBody>;

/** What a booking answers: the slot it took. */
export const Booked = obj({ start: int(0, Number.MAX_SAFE_INTEGER), minutes: int(1, 1440), title: str(100) });
export type Booked = Of<typeof Booked>;
