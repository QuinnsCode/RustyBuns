// Booking links: a public page (/book/:token, app/Booking.tsx) where a lead picks one of the rep's free slots. A
// booking matches or makes the contact by email and files a "meeting" activity on it, at the slot's time.
//
//   GET  /api/book/:token                  the open slots, UTC ms, soonest first (public; src/api.ts rate-limits it)
//   POST /api/book/:token {start, name, email, tz?, message?}   take one; 409 when someone got there first
//   /api/book/preview                      a sample link with sample hours, for the look: it books nothing
//
// The rep's hours are wall times on their own clock (config.tz); each day's slots are worked out on that clock and
// stored as UTC, so a slot is the same moment for everyone and the page shows it on the visitor's clock. A slot the
// clocks skip (spring forward) isn't offered. "Free" means not booked through this link: calendar sync comes later.
// The link is the plugin's inbound token (plugins.ts), kept only as its SHA-256; rotating it retires the old page.

import { fromWall, wall } from "@rustybuns/util/zone";
import { BookBody, BookingConfig, SLOTS_PER_DAY, type Booked, type Slots } from "./booking-shapes.ts";
import { createRow } from "./crm.ts";
import { error, json, needOf, parseJson, readBody, sha256, type Env } from "./env.ts";
import { contactByEmail } from "./plugins.ts";

/** No slot sooner than this: a lead booking for ten minutes from now finds a rep who hasn't seen it yet. */
const LEAD_MS = 60 * 60_000;
/**
 * Bookings one email address makes through one link in an hour. A person books one meeting; three covers a rebook
 * after a typo in the note. More is a script filling the rep's week, which the per-URL rate limit alone wouldn't stop.
 */
const PER_EMAIL_HOUR = 3;
const DAY = 86_400_000;

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Every slot the hours offer from `now` on, UTC ms, soonest first; at most SLOTS_PER_DAY a day. */
export function openSlots(c: BookingConfig, now: number): number[] {
  const out: number[] = [];
  const from = minutesOf(c.start), to = minutesOf(c.end);
  const today = wall(now, c.tz);
  for (let i = 0; i < c.ahead; i++) {
    // The rep's i-th calendar day, counted on a UTC date so month ends and leap days come out right.
    const date = new Date(Date.UTC(today.y, today.m - 1, today.d) + i * DAY);
    if (!c.days.includes(date.getUTCDay())) continue;
    const y = date.getUTCFullYear(), m = date.getUTCMonth() + 1, d = date.getUTCDate();
    let n = 0;
    for (let t = from; t + c.minutes <= to && n < SLOTS_PER_DAY; t += c.minutes) {
      const h = Math.floor(t / 60), mi = t % 60, at = fromWall(y, m, d, h, mi, c.tz);
      const back = wall(at, c.tz);
      if (back.h !== h || back.mi !== mi) continue; // the clocks skip this time that day
      n++;
      if (at >= now + LEAD_MS) out.push(at);
    }
  }
  return out;
}

/** The sample link's hours: what a new link starts with, on New York's clock. */
const PREVIEW = BookingConfig({ title: "Intro call", tz: "America/New_York" });

interface LinkRow { id: string; org_id: string; config: string }
const linkOf = async (env: Env, token: string) =>
  env.DB.prepare("SELECT id, org_id, config FROM plugins WHERE token_hash = ? AND kind = 'booking' AND disabled = 0").bind(await sha256(token)).first<LinkRow>();
const configOf = (row: LinkRow) => parseJson(row.config, BookingConfig({}), BookingConfig);

const taken = async (env: Env, plugin: string, after: number) =>
  new Set((await env.DB.prepare("SELECT start FROM bookings WHERE plugin_id = ? AND start >= ?").bind(plugin, after).all<{ start: number }>()).results.map((r) => r.start));

/** GET or POST /api/book/:token, before sign-in. */
export async function bookingRoute(req: Request, env: Env, token: string): Promise<Response> {
  const now = Date.now();
  if (token === "preview") {
    if (req.method !== "GET") return error(403, "this is a preview: it books nothing");
    return json({ title: PREVIEW.title, minutes: PREVIEW.minutes, tz: PREVIEW.tz, preview: true, slots: openSlots(PREVIEW, now) } satisfies Slots);
  }
  const row = await linkOf(env, token);
  if (!row) return error(404, "this booking link isn't open");
  const c = configOf(row);
  if (req.method === "GET") {
    const busy = await taken(env, row.id, now);
    return json({ title: c.title, minutes: c.minutes, tz: c.tz, preview: false, slots: openSlots(c, now).filter((t) => !busy.has(t)) } satisfies Slots);
  }
  if (req.method !== "POST") return error(405, "GET or POST here");
  const b = needOf(await readBody(req), BookBody);
  if (b instanceof Response) return b;
  // Only a slot the hours offer right now: not a made-up time, not one in the past, not one past the link's reach.
  if (!openSlots(c, now).includes(b.start)) return error(400, "start: one of the open slots");
  const email = b.email.toLowerCase();
  const recent = await env.DB.prepare("SELECT count(*) AS n FROM bookings WHERE plugin_id = ? AND email = ? AND created_at > ?").bind(row.id, email, now - 3_600_000).first<number>("n");
  if ((recent ?? 0) >= PER_EMAIL_HOUR) return error(429, `${PER_EMAIL_HOUR} bookings an hour from one address: wait a while`);
  // The UNIQUE (plugin_id, start) index is what refuses a double booking: two visitors racing for one slot both get
  // here, and only one insert lands. Claim the slot first, so the loser leaves no contact or activity behind.
  const id = crypto.randomUUID();
  const claimed = await env.DB.prepare("INSERT OR IGNORE INTO bookings (id, org_id, plugin_id, start, email, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, row.org_id, row.id, b.start, email, now).run();
  if (!claimed.meta.changes) return error(409, "someone just took that slot: pick another");
  const [first, ...rest] = b.name.trim().split(/\s+/);
  const known = await contactByEmail(env, row.org_id, email);
  const contact = known
    ? known
    : await createRow(env, row.org_id, "contacts", { first_name: first, last_name: rest.join(" ") || undefined, email, tags: ["booking"] }, null);
  if (typeof contact === "string" || !contact) {
    await env.DB.prepare("DELETE FROM bookings WHERE id = ?").bind(id).run();
    return error(400, typeof contact === "string" ? contact : "not found");
  }
  const when = new Date(b.start).toISOString().replace(".000Z", "Z");
  const body = [`Booked: ${c.title}, ${c.minutes} min at ${when}`, b.tz && `(their clock: ${b.tz})`].filter(Boolean).join(" ") + (b.message ? `\n${b.message}` : "");
  const activity = await createRow(env, row.org_id, "activities", { type: "meeting", contact_id: contact.id, body, at: b.start }, null);
  if (typeof activity !== "string") await env.DB.prepare("UPDATE bookings SET contact_id = ?, activity_id = ? WHERE id = ?").bind(String(contact.id), String(activity.id), id).run();
  return json({ start: b.start, minutes: c.minutes, title: c.title } satisfies Booked, 201);
}

