// Wall clocks in a time zone, with nothing but Intl: what a clock in "Europe/London" reads at a moment, and the
// moment it reads a given wall time. Cron Swanson's schedules and qCRM's booking slots both stand on these.
import { Bad, str, type Guard } from "./guard.ts";

/** A time zone the runtime knows ("Europe/London", "UTC"). */
export const Zone: Guard<string> = (v) => {
  const tz = str(64)(v);
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); } catch { throw new Bad("a time zone like Europe/London"); }
  return tz;
};

const fmts = new Map<string, Intl.DateTimeFormat>();
const fmt = (tz: string) => {
  let f = fmts.get(tz);
  if (!f) fmts.set(tz, f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }));
  return f;
};

/** A wall clock's reading; `m` is 1 to 12. */
export interface Wall { y: number; m: number; d: number; h: number; mi: number; s: number }

/** What a clock in `tz` reads at `t` (ms since the epoch). */
export function wall(t: number, tz: string): Wall {
  const p: Record<string, number> = {};
  for (const { type, value } of fmt(tz).formatToParts(t)) p[type] = Number(value);
  return { y: p.year!, m: p.month!, d: p.day!, h: p.hour! % 24, mi: p.minute!, s: p.second! };
}

const offset = (t: number, tz: string) => {
  const w = wall(t, tz);
  return Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s) - Math.floor(t / 1000) * 1000;
};

/**
 * The moment a clock in `tz` reads this wall time. A time the clocks skip (spring forward) lands just after
 * the jump; a time they pass twice (fall back) is the first of the two.
 */
export function fromWall(y: number, m: number, d: number, h: number, mi: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const o1 = offset(guess, tz), a = guess - o1, o2 = offset(a, tz);
  if (o1 === o2) return a;
  const b = guess - o2;
  return offset(b, tz) === o2 ? b : a;
}
