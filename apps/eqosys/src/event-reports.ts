// Reporting a Qollab event's page and picture, and the admin's answer (#6617): anyone signed in says what is wrong, the
// admin reads it on /events and on the event's page, and takes the page down, puts it back or clears the reports.
// The report's words never leave eqosys: an event's first report (since the admin last cleared them) only tells the owner's
// phone the event's name and where to look (ALERT_NTFY), as a full room tier does in FM DAW (#6671).
import { push } from "@rustybuns/util/ntfy";
import type { Env } from "./env.ts";
import { PER_DAY } from "./reports.ts";

export const WHY_MAX = 500;

/** Keep one account's report of an event (said again, it replaces the first), a few events a day. `page` is the event's link, for the alert. */
export async function reportEvent(conf: Env, id: string, userId: string, why: string, page: string, now = Date.now()): Promise<"reported" | "nowhy" | "enough"> {
  const text = why.trim().slice(0, WHY_MAX);
  if (!text) return "nowhy";
  const first = !(await conf.DB.prepare("SELECT 1 AS y FROM event_reports WHERE event_id = ? LIMIT 1").bind(id).first<number>("y"));
  const kept = await conf.DB.prepare(`INSERT INTO event_reports (event_id, user_id, why, at) SELECT ?1, ?2, ?3, ?4
    WHERE (SELECT COUNT(*) FROM event_reports WHERE user_id = ?2 AND event_id != ?1 AND at > ?4 - 86400000) < ?5
    ON CONFLICT (event_id, user_id) DO UPDATE SET why = excluded.why, at = excluded.at RETURNING at`)
    .bind(id, userId, text, now, PER_DAY).first<number>("at");
  if (kept === null) return "enough";
  if (first && conf.ALERT_NTFY) {
    const name = await conf.DB.prepare("SELECT json_extract(body, '$.name') AS name FROM events WHERE id = ?").bind(id).first<string>("name");
    await push(conf.ALERT_NTFY, "Qollab event reported", `${name ?? id} was reported. Read it and answer on ${page}`, { tags: "warning", agent: "eqosys" });
  }
  return "reported";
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
