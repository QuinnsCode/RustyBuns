// Reporting a Qollab event's page and picture, and the admin's answer (#6617): anyone signed in says what is wrong, the
// admin reads it on /events and on the event's page, and takes the page down, puts it back or clears the reports.
// Nothing leaves eqosys: an event's words are not for the public issue tracker.
import type { Env } from "./env.ts";
import { PER_DAY } from "./reports.ts";

export const WHY_MAX = 500;

/** Keep one account's report of an event (said again, it replaces the first), a few events a day. */
export async function reportEvent(conf: Env, id: string, userId: string, why: string, now = Date.now()): Promise<"reported" | "nowhy" | "enough"> {
  const text = why.trim().slice(0, WHY_MAX);
  if (!text) return "nowhy";
  const kept = await conf.DB.prepare(`INSERT INTO event_reports (event_id, user_id, why, at) SELECT ?1, ?2, ?3, ?4
    WHERE (SELECT COUNT(*) FROM event_reports WHERE user_id = ?2 AND event_id != ?1 AND at > ?4 - 86400000) < ?5
    ON CONFLICT (event_id, user_id) DO UPDATE SET why = excluded.why, at = excluded.at RETURNING at`)
    .bind(id, userId, text, now, PER_DAY).first<number>("at");
  return kept === null ? "enough" : "reported";
}

export const isDown = async (conf: Env, id: string) => (await conf.DB.prepare("SELECT down_at FROM events WHERE id = ?").bind(id).first<number | null>("down_at")) != null;

/** The admin's three answers: take the page down, put it back, or clear the reports and leave it up. */
export async function answerEvent(conf: Env, id: string, what: string, now = Date.now()): Promise<"takendown" | "putback" | "cleared" | null> {
  if (what === "down") await conf.DB.prepare("UPDATE events SET down_at = ? WHERE id = ?").bind(now, id).run();
  else if (what === "up") await conf.DB.prepare("UPDATE events SET down_at = NULL WHERE id = ?").bind(id).run();
  else if (what === "clear") await conf.DB.prepare("DELETE FROM event_reports WHERE event_id = ?").bind(id).run();
  else return null;
  return what === "down" ? "takendown" : what === "up" ? "putback" : "cleared";
}

/** What was said about one event, newest first. */
export const whyOf = async (conf: Env, id: string): Promise<string[]> =>
  (await conf.DB.prepare("SELECT why FROM event_reports WHERE event_id = ? ORDER BY at DESC LIMIT 20").bind(id).all<{ why: string }>()).results.map((r) => r.why);

/** For the admin's list: every event with a report or taken down, the most lately reported first. */
export async function reportedEvents(conf: Env) {
  const { results } = await conf.DB.prepare(`SELECT e.id, json_extract(e.body, '$.name') AS name, e.down_at AS downAt, COUNT(r.user_id) AS n
    FROM events e LEFT JOIN event_reports r ON r.event_id = e.id WHERE e.down_at IS NOT NULL OR r.user_id IS NOT NULL
    GROUP BY e.id ORDER BY MAX(r.at) DESC LIMIT 100`).all<{ id: string; name: string; downAt: number | null; n: number }>();
  return results.map((r) => ({ id: r.id, name: r.name, down: r.downAt !== null, reports: r.n }));
}
