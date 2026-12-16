// Outgoing webhooks: an owner adds a URL and the events it wants; every event is a POST of
// JSON signed with HMAC-SHA256 of the body (`x-qcrm-signature: sha256=<hex>`), the way GitHub
// signs. Every delivery is a row, every try a message on the HOOKS queue: the first goes out at
// once, a failed one books the next after min(60 * 2^attempt, 3600) seconds, and after 8 tries
// the delivery is "dead".
//
//   GET    /api/orgs/:org/webhooks                     (owner+)
//   POST   /api/orgs/:org/webhooks {url, events?, format?}   the secret is shown this once
//   PUT    /api/orgs/:org/webhooks/:id {url?, events?, disabled?, format?}
//
// format: json (the default) sends the event as it is; slack and discord send {text} or {content}, one line
// with a link to the row, so a team channel's incoming-webhook URL works without a relay in between.
//   DELETE /api/orgs/:org/webhooks/:id
//   GET    /api/orgs/:org/webhooks/:id/deliveries      the last 50
//   POST   /api/orgs/:org/webhooks/:id/deliveries/:delivery/replay   send it again as a fresh first try (409 while it waits)
//
// URLs must be https, and never a private or loopback address literal. When BETTER_AUTH_URL is
// http:// the app runs on someone's own machine (the desktop, tests), and there http and
// loopback are allowed: the receiver is the same machine.

import { error, hex, hmacHex, json, need, parseJson, Strings, type Env, type HookMessage, type Shown } from "./env.ts";
import { arr, Bad, bool, maybe, obj, oneOf, opt, or, raw, rec, said, str, type Guard } from "@rustybuns/util/guard";
import type { Ctx } from "./orgs.ts";

const ENTITIES = ["contact", "company", "deal", "activity"] as const;
export const EVENTS = [...ENTITIES.flatMap((e) => [`${e}.created`, `${e}.updated`, `${e}.deleted`]), "member.added", "member.changed", "member.removed", "file.added", "file.deleted"] as const;
export type Event = (typeof EVENTS)[number];
const MAX_ATTEMPTS = 8;
const MAX_HOOKS = 10;

export async function sign(secret: string, body: string) {
  return "sha256=" + await hmacHex(secret, body);
}

const local = (env: Env) => !!env.BETTER_AUTH_URL?.startsWith("http://");

/** Whether `host` is an address literal that points inward: loopback, RFC 1918, link-local, CGNAT, IPv6 private. */
export function privateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal")) return true;
  const a = /^\d+\.\d+\.\d+\.\d+$/.test(h) ? h.split(".").map(Number) : null;
  if (a) {
    const [x, y] = a as [number, number];
    return x === 0 || x === 10 || x === 127 || x >= 224 || (x === 169 && y === 254) || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || (x === 100 && y >= 64 && y <= 127);
  }
  if (!h.includes(":")) return false;
  // An IPv4 address inside IPv6 (::ffff:a.b.c.d): the URL parser writes it back as hex (::ffff:7f00:1).
  const hex = /^::(?:ffff:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  const mapped = /(\d+\.\d+\.\d+\.\d+)$/.exec(h)?.[1] ?? (hex && [hex[1]!, hex[2]!].map((g) => parseInt(g, 16)).flatMap((n) => [n >> 8, n & 255]).join("."));
  return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith("ff") || (!!mapped && privateHost(mapped));
}

function checkUrl(env: Env, u: unknown) {
  try {
    const url = new URL(String(u));
    const scheme = url.protocol === "https:" || (local(env) && url.protocol === "http:");
    return scheme && !url.username && !url.password && (local(env) || !privateHost(url.hostname)) ? url.toString() : null;
  } catch { return null; }
}

/** Something happened in `org`: a delivery row per hook that listens, and its first try on the queue. */
export async function emit(env: Env, org: string, event: Event, data: Shown) {
  try {
    const { results } = await env.DB.prepare("SELECT id, events FROM webhooks WHERE org_id = ? AND disabled = 0").bind(org).all<{ id: string; events: string }>();
    const hooks = results.filter((h) => parseJson(h.events, [], Strings).includes(event));
    if (!hooks.length) return;
    const now = Date.now();
    const payload = JSON.stringify({ event, org, at: now, data });
    const ids = hooks.map(() => crypto.randomUUID());
    await env.DB.batch(hooks.map((h, i) => env.DB.prepare("INSERT INTO webhook_deliveries (id, webhook_id, org_id, event, payload, status, attempts, next_at, created_at) VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)")
      .bind(ids[i], h.id, org, event, payload, now, now)));
    for (const id of ids) await env.HOOKS?.send({ delivery: id, attempt: 1 });
  } catch {
    // A hook never gets in the way of what happened.
  }
}

/** What `emit` writes as a delivery's payload, as far as a chat line reads it: the event and the row's fields. */
const Payload = obj({ event: maybe(str(200)), data: maybe(rec(raw)) });

export const FORMATS = ["json", "slack", "discord"] as const;

/** An event as one line a team channel shows: what happened, to whom, and a link that opens the row. */
export function chatLine(env: Env, payload: string): string {
  const p = parseJson(payload, { event: undefined, data: undefined }, Payload);
  const event = p.event ?? "event", d = p.data ?? {};
  const pick = (...ks: string[]) => ks.map((k) => d[k]).filter((v): v is string => typeof v === "string" && !!v.trim());
  const name = pick("name").concat([pick("first_name", "last_name").join(" ")]).find(Boolean) || pick("email", "body")[0] || "";
  const amount = typeof d.amount_cents === "number" && d.amount_cents ? ` · ${(d.amount_cents / 100).toLocaleString("en-US", { style: "currency", currency: typeof d.currency === "string" ? d.currency : "USD", maximumFractionDigits: 0 })}` : "";
  const stage = typeof d.stage === "string" ? ` · ${d.stage}` : "";
  const entity = { contact: "contacts", company: "companies", deal: "deals", activity: "activities" }[event.split(".")[0]!];
  const link = entity && typeof d.id === "string" && env.BETTER_AUTH_URL ? ` ${env.BETTER_AUTH_URL}/app?entity=${entity}&id=${encodeURIComponent(d.id)}` : "";
  return `qCRM ${event}: ${name.slice(0, 120)}${amount}${stage}${link}`.trim();
}

/**
 * One try of a delivery. Stale messages (the row moved on since) are dropped: a message the
 * queue hands out twice is sent once.
 */
export async function deliver(env: Env, { delivery, attempt }: HookMessage) {
  const d = await env.DB.prepare(`SELECT d.id, d.event, d.payload, d.attempts, h.url, h.secret, h.format FROM webhook_deliveries d LEFT JOIN webhooks h ON h.id = d.webhook_id
    WHERE d.id = ? AND d.status = 'pending'`).bind(delivery).first<{ id: string; event: string; payload: string; attempts: number; url: string | null; secret: string | null; format: string | null }>();
  if (!d || d.attempts !== attempt - 1) return;
  if (!d.url || !d.secret) { await env.DB.prepare("UPDATE webhook_deliveries SET status = 'dead', next_at = NULL WHERE id = ?").bind(d.id).run(); return; }
  let code = 0;
  const body = d.format === "slack" || d.format === "discord" ? JSON.stringify({ [d.format === "slack" ? "text" : "content"]: chatLine(env, d.payload) }) : d.payload;
  try {
    const res = await fetch(d.url, {
      method: "POST", body, redirect: "manual", signal: AbortSignal.timeout(10_000),
      headers: { "content-type": "application/json", "user-agent": "qCRM-Hookshot", "x-qcrm-event": d.event, "x-qcrm-delivery": d.id, "x-qcrm-signature": await sign(d.secret, body) },
    });
    code = res.status;
    await res.body?.cancel();
  } catch { /* code stays 0: unreachable or timed out */ }
  const ok = code >= 200 && code < 300;
  const status = ok ? "ok" : attempt >= MAX_ATTEMPTS ? "dead" : "pending";
  const delay = status === "pending" ? Math.min(60 * 2 ** attempt, 3600) : null;
  await env.DB.prepare("UPDATE webhook_deliveries SET status = ?, attempts = ?, next_at = ?, last_code = ? WHERE id = ?")
    .bind(status, attempt, delay === null ? null : Date.now() + delay * 1000, code, d.id).run();
  if (delay !== null) await env.HOOKS?.send({ delivery: d.id, attempt: attempt + 1 }, { delaySeconds: delay });
}

/** A webhooks row as the list and PUT read it: `events` is stored as JSON, `disabled` as 0 or 1. */
type HookRow = { id: string; url: string; events: string; created_at: number; disabled: number | boolean; format: string | null };
const shown = (h: HookRow) => ({ ...h, events: parseJson(h.events, [], Strings), disabled: !!h.disabled, format: h.format ?? "json" });
const Events = said(arr(oneOf(EVENTS), EVENTS.length * 4, { min: 1 }), `some of ${EVENTS.join(", ")}`);
const Format = said(oneOf(FORMATS), `one of ${FORMATS.join(", ")}`);
/** A URL a hook may post to here (https out on the internet; http and private hosts on the desktop). */
const hookUrl = (env: Env, why: string): Guard<string> => (v) => checkUrl(env, v) ?? (() => { throw new Bad(why); })();
/** POST /api/orgs/:org/webhooks: every event in JSON unless it says otherwise. */
const NewHook = (env: Env) => obj({ url: hookUrl(env, "an https URL out on the internet, without a password in it"), events: or(Events, [...EVENTS]), format: or(Format, "json") });
/** PUT /api/orgs/:org/webhooks/:id: the fields to change. */
const HookEdit = (env: Env) => obj({ url: opt(hookUrl(env, "an https URL out on the internet")), events: opt(Events), disabled: opt(said(bool(), "true or false")), format: opt(Format) });

export async function webhookRoutes({ req, env, org, p, audit }: Ctx): Promise<Response | null> {
  if (p[0] !== "webhooks") return null;
  if (!p[1] && req.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, url, events, created_at, disabled, format FROM webhooks WHERE org_id = ? ORDER BY created_at").bind(org).all<HookRow>();
    return json({ events: EVENTS, formats: FORMATS, webhooks: results.map(shown) });
  }
  if (!p[1] && req.method === "POST") {
    const b = await need(req, NewHook(env));
    if (b instanceof Response) return b;
    const { url, events, format } = b;
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM webhooks WHERE org_id = ?").bind(org).first<{ n: number }>();
    if ((n?.n ?? 0) >= MAX_HOOKS) return error(400, `an org has at most ${MAX_HOOKS} webhooks`);
    const hook = { id: crypto.randomUUID(), url, events: [...new Set(events)], secret: hex(crypto.getRandomValues(new Uint8Array(24))), created_at: Date.now(), disabled: false, format };
    await env.DB.prepare("INSERT INTO webhooks (id, org_id, url, events, secret, created_at, disabled, format) VALUES (?, ?, ?, ?, ?, ?, 0, ?)")
      .bind(hook.id, org, url, JSON.stringify(hook.events), hook.secret, hook.created_at, format).run();
    await audit("webhook.create", hook.id, new URL(url).host);
    return json(hook, 201);
  }
  const hook = p[1] ? await env.DB.prepare("SELECT id, url, events, created_at, disabled, format FROM webhooks WHERE id = ? AND org_id = ?").bind(p[1], org).first<HookRow>() : null;
  if (!hook) return error(404, "no such webhook");
  if (!p[2] && req.method === "PUT") {
    const b = await need(req, HookEdit(env));
    if (b instanceof Response) return b;
    const url = b.url ?? hook.url, events = b.events ?? parseJson(hook.events, [], Strings);
    const disabled = b.disabled ?? !!hook.disabled, format = b.format ?? String(hook.format ?? "json");
    await env.DB.prepare("UPDATE webhooks SET url = ?, events = ?, disabled = ?, format = ? WHERE id = ?").bind(url, JSON.stringify(events), disabled ? 1 : 0, format, hook.id).run();
    await audit("webhook.update", hook.id);
    return json(shown({ ...hook, url, events: JSON.stringify(events), disabled, format }));
  }
  if (!p[2] && req.method === "DELETE") {
    await env.DB.batch([env.DB.prepare("DELETE FROM webhooks WHERE id = ?").bind(hook.id), env.DB.prepare("DELETE FROM webhook_deliveries WHERE webhook_id = ?").bind(hook.id)]);
    await audit("webhook.delete", hook.id);
    return json({ ok: true });
  }
  if (p[2] === "deliveries" && !p[3] && req.method === "GET") {
    const { results } = await env.DB.prepare("SELECT id, event, status, attempts, next_at, last_code, created_at FROM webhook_deliveries WHERE webhook_id = ? ORDER BY created_at DESC LIMIT 50").bind(hook.id).all();
    return json(results);
  }
  if (p[2] === "deliveries" && p[3] && p[4] === "replay" && !p[5] && req.method === "POST") {
    const d = await env.DB.prepare("SELECT id, status FROM webhook_deliveries WHERE id = ? AND webhook_id = ?").bind(p[3], hook.id).first<{ id: string; status: string }>();
    if (!d) return error(404, "no such delivery");
    if (d.status === "pending") return error(409, "it is still waiting for a try");
    // Back to attempt 0: a retry message still queued for an older attempt no longer matches and is dropped.
    await env.DB.prepare("UPDATE webhook_deliveries SET status = 'pending', attempts = 0, next_at = ?, last_code = NULL WHERE id = ?").bind(Date.now(), d.id).run();
    await env.HOOKS?.send({ delivery: d.id, attempt: 1 });
    await audit("webhook.replay", hook.id, d.id);
    return json({ ok: true });
  }
  return null;
}
