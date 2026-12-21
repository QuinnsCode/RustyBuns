// An event's public page and door (QOLLAB.md "Events"), the parts that aren't HTML (the pages are app/events.tsx): what each
// page shows, the calendar file, the CSV and what the forms post. These are eqosys's own pages, so the signed-in person is the
// session cookie's; reading the page, its picture and the calendar file takes no account. The host's forms are event-host.ts.
import { Answers, opensFor, RUN_SHEET, type Event } from "@rustybuns/util/events";
import { can, isIn, rankOf } from "@rustybuns/util/guests";
import { hostPost, newEvent, pictureFile, pictureUrl } from "./event-host.ts";
import { qrSvg } from "@rustybuns/util/qr";
import { APPS } from "./apps.ts";
import { authOn, isAdmin, meOf, type Me } from "./auth.ts";
import { answerEvent, isDown, reportEvent, whyOf } from "./event-reports.ts";
import { issuer } from "./door.ts";
import { crossSite, json, type Env } from "./env.ts";
import { icsOf } from "./ics.ts";
import { deleteEvent, eventRow, listWith } from "./qollab/events.ts";
import { cancel, countIn, guestCsv, invite, inviteRole, joinCrew, look, rsvp, rsvpOf, scan, taken, ticketsOf } from "./qollab/rsvp.ts";

const PATH = /^\/e\/([\w-]{1,40})(?:\/(event\.ics|list\.csv|signin|rsvp|cancel|join|invite|scan|edit|picture|guest|delete|report|moderate))?$/;

/** The event this browser was RSVPing to, kept half an hour while its person signs in or makes an account. */
const BACK = "eqosys.event";
const backCookie = (req: Request, value: string, age: number) =>
  `${BACK}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`;
/** Where someone who just signed in goes back to, when they came from an event's page. */
export function eventBack(req: Request): string | null {
  const m = (req.headers.get("cookie") ?? "").match(/(?:^|;\s*)eqosys\.event=([\w-]{1,40}(?:\.[\w-]{4,40})?)(?:;|$)/);
  if (!m) return null;
  const [id, code] = m[1]!.split(".");
  return `/e/${id}${code ? `?invite=${code}` : ""}`;
}

/** Who still reads a taken-down event: the admin, and the crew who can change what was wrong with it. */
const seesDown = (e: Event, me: Me | null, conf: Env) => !!me && (isAdmin(me, conf) || can(e.guests, me.id, "edit"));

/** The event's room, only when it is Qollab Studio's own page: the link is what a host's page sent, and this page offers it as a button. */
function studioRoom(link: string | undefined): string | null {
  const at = link && URL.canParse(link) ? new URL(link) : null, ours = APPS.find((a) => a.id === "fm-daw")?.origins ?? [];
  return at && at.pathname === "/jam.html" && (ours.includes(at.origin) || at.protocol === "http:") ? at.href : null;
}

/** What a public page may show: never the guest list, the plan's link or the crew's day. */
export async function eventView(req: Request, conf: Env, id: string) {
  const e = (await eventRow(conf, id))?.event;
  if (!e) return null;
  const me = await meOf(req, conf), url = `${issuer(req, conf)}/e/${e.id}`, q = new URL(req.url).searchParams;
  const admin = isAdmin(me, conf), down = await isDown(conf, id);
  const code = q.get("invite")?.match(/^[\w-]{4,40}$/)?.[0] ?? "";
  const role = code ? inviteRole(e.guests, code) : null;
  const on = !!me && isIn(await listWith(conf, e, me.id), me.id), mine = me ? await rsvpOf(conf, id, me.id) : null;
  const may = (perm: string) => !!me && can(e.guests, me.id, perm);
  const letIn = on || (e.who.access === "anyone" && !(me && e.guests.blocked[me.id])), level = (me && (e.guests.owner === me.id ? "owner" : e.guests.guests[me.id]?.role)) || "guest";
  const room = studioRoom(e.where.room);
  // Your own invite links, and (a role that revokes) those of anyone below you: the ones you may cancel.
  const links = me ? e.guests.invites.filter((i) => i.by === me.id || (may("revoke") && rankOf(e.guests, i.by) < rankOf(e.guests, me.id))) : [];
  const roles = me && may("invite") ? e.guests.roles.filter((r) => r.rank < rankOf(e.guests, me.id)) : [];
  const tickets = me ? await Promise.all((await ticketsOf(conf, id, me.id)).map(async (t) => qrSvg(`${url}/door?t=${t}`))) : [];
  return {
    event: {
      id: e.id, kind: e.kind, name: e.name, line: e.line, where: { address: e.where.address, pin: e.where.pin }, who: e.who, there: e.there, host: e.guests.ownerName,
      when: { doors: e.when.doors, start: e.when.start, curfew: e.when.curfew, sets: e.when.sets },
    },
    url, qr: qrSvg(url), picture: await pictureUrl(conf, id), dated: (e.when.start ?? e.when.doors) !== undefined, taken: await taken(conf, id),
    down, hidden: down && !seesDown(e, me, conf), admin: admin ? { why: await whyOf(conf, id) } : null,
    me: me ? { name: me.name } : null, said: q.get("said") ?? "", answers: mine, tickets,
    /** The invite this link carries, and whether it hands out a place on the crew. */
    code: role ? code : "", crewRole: role && role !== "guest" && !(me && isIn(e.guests, me.id)) ? e.guests.roles.find((r) => r.id === role)?.name ?? null : null,
    /** Your night there, before, during and after, and its online room's link: for someone the event lets in. */
    night: letIn && room ? { room, opens: opensFor(level, e.when), sheet: RUN_SHEET.find((r) => r.role === level) ?? null } : null,
    mayRsvp: e.who.access !== "invite" || on || !!role,
    host: {
      owner: !!me && e.guests.owner === me.id, door: may("door"), manage: may("edit") || may("revoke") || may("block"), roles: roles.map((r) => ({ id: r.id, name: r.name })),
      links: links.map((i) => ({ code: i.code, role: e.guests.roles.find((r) => r.id === i.role)?.name ?? i.role, url: `${url}?invite=${i.code}` })),
    },
  };
}
export type EventView = NonNullable<Awaited<ReturnType<typeof eventView>>>;

/** Door mode, for crew whose role has `door`: who is in, and the ticket the phone's camera opened it with, not yet used. */
export async function doorView(req: Request, conf: Env, id: string) {
  const e = (await eventRow(conf, id))?.event;
  if (!e) return null;
  const me = await meOf(req, conf), q = new URL(req.url).searchParams, t = q.get("t") ?? "";
  if (!me || !can(e.guests, me.id, "door")) return { id, name: e.name, allowed: false as const, signedIn: !!me, ticket: t };
  const seen = t ? await look(conf, e, t) : null;
  return { id, name: e.name, allowed: true as const, in: await countIn(conf, id), cap: e.who.cap, said: q.get("said") ?? "", who: q.get("who") ?? "", ticket: t, seen: seen && { state: seen.state, who: seen.who } };
}
export type DoorView = NonNullable<Awaited<ReturnType<typeof doorView>>>;

const text = (body: string, type: string, file: string) =>
  new Response(body, { headers: { "content-type": `${type}; charset=utf-8`, "content-disposition": `attachment; filename="${file}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
const to = (location: string, cookie?: string) => new Response(null, { status: 303, headers: { location, ...(cookie ? { "set-cookie": cookie } : {}) } });

/** An event's paths that aren't a page, or null. */
export async function eventPaths(req: Request, conf: Env): Promise<Response | null> {
  const url = new URL(req.url), m = PATH.exec(url.pathname);
  // POST /events makes one; GET /events is the page worker.tsx renders.
  if (url.pathname === "/events" && req.method === "POST") {
    if (crossSite(req, conf)) return json({ error: "cross-site request refused" }, 403);
    const me = authOn(conf) ? await meOf(req, conf) : null;
    return me ? newEvent(req, conf, me) : to("/login");
  }
  if (!m || !m[2]) return null;
  const id = m[1]!, what = m[2], page = `/e/${id}`;
  const post = !["event.ics", "list.csv", "signin"].includes(what) && !(what === "picture" && req.method === "GET");
  if (req.method !== (post ? "POST" : "GET")) return json({ error: post ? "POST" : "GET" }, 405);
  if (post && crossSite(req, conf)) return json({ error: "cross-site request refused" }, 403);
  const e: Event | undefined = (await eventRow(conf, id))?.event;
  if (!e) return json({ error: "there's no event with that id" }, 404);
  if (!post && (what === "event.ics" || what === "picture") && await isDown(conf, id) && !seesDown(e, authOn(conf) ? await meOf(req, conf) : null, conf))
    return json({ error: "this event's page was taken down" }, 404);
  if (what === "event.ics") {
    const file = icsOf(e, `${issuer(req, conf)}${page}`);
    return file ? text(file, "text/calendar", "event.ics") : json({ error: "this event has no date yet" }, 404);
  }
  if (what === "picture" && !post) return (await pictureFile(conf, id)) ?? json({ error: "this event has no picture" }, 404);
  if (!authOn(conf)) return json({ error: "accounts off" }, 503);
  if (what === "signin") {
    const code = url.searchParams.get("invite")?.match(/^[\w-]{4,40}$/)?.[0];
    return to("/login", backCookie(req, code ? `${id}.${code}` : id, 1800));
  }
  const me: Me | null = await meOf(req, conf);
  const wantsJson = !!req.headers.get("accept")?.includes("application/json");
  if (!me) return wantsJson ? json({ error: "sign in first" }, 401) : to(`${page}/signin`);
  if (what === "list.csv")
    return e.guests.owner === me.id ? text(await guestCsv(conf, e), "text/csv", "guests.csv") : json({ error: "only the host downloads the guest list" }, 403);
  if (what === "edit" || what === "picture" || what === "guest") return hostPost(req, conf, e, what, me.id);
  const form = await req.formData().catch(() => new FormData());
  const field = (k: string) => String(form.get(k) ?? "");
  const code = field("invite").match(/^[\w-]{4,40}$/)?.[0] ?? "";
  const back = (said: string) => to(`${page}?said=${said}${code ? `&invite=${code}` : ""}`);
  if (what === "delete") {
    if (e.guests.owner !== me.id) return new Response("only its owner deletes an event", { status: 403 });
    await deleteEvent(conf, id);
    return to("/events?said=deleted");
  }
  if (what === "moderate") {
    if (!isAdmin(me, conf)) return new Response("only the admin does that", { status: 403 });
    return back(await answerEvent(conf, id, field("t")) ?? "gone");
  }
  if (what === "report") return back(await reportEvent(conf, id, me.id, field("why"), `${issuer(req, conf)}${page}`));
  // Nobody new comes to a page that is down; leaving still works.
  if ((what === "rsvp" || what === "join" || what === "invite") && await isDown(conf, id) && !seesDown(e, me, conf)) return back("gone");
  if (what === "rsvp") {
    const answers = Answers({ plus: field("plus") === "yes", food: field("food").slice(0, 200), song: field("song").slice(0, 120) });
    return back(await rsvp(conf, id, me, answers, code) ?? "coming");
  }
  if (what === "cancel") return back(await cancel(conf, id, me.id) ?? "cancelled");
  if (what === "join") return to(`${page}?said=${await joinCrew(conf, id, me, code) ?? "joined"}`);
  if (what === "invite") {
    const made = await invite(conf, id, me.id, field("role"));
    return to(`${page}?said=${"why" in made ? made.why : "invited"}#host`);
  }
  if (!can(e.guests, me.id, "door")) return json({ error: "your role on this event doesn't work the door" }, 403);
  const done = await scan(conf, e, me.id, field("ticket").slice(0, 600));
  if (wantsJson) return json(done.reply);
  return to(`${page}/door?said=${done.said}`);
}
