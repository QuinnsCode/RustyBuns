// The one event the whole game shares (#8242): one LegendCall Durable Object holds the next one and a record of who
// called what and when. Anyone may read the event (GET /event); only an owner may call or clear it (POST /event), and
// the Worker decides who that is: an eqosys token it checked, whose account id is in OWNERS. No OWNERS, no owner.
//
// Cheap: each isolate asks the object at most once every KEEP_MS however many pages ask it, and storage is written only
// when the owner calls. No timer, no socket: the pages count down by themselves (net/event.ts).
import { check, obj, str, type Of } from "@rustybuns/util/guard";
import { privateJson, readJson } from "@rustybuns/util/http";
import { originAllowed, RoomMintGate } from "@rustybuns/util/limits";
import { whoIs, type Door, type Who } from "@rustybuns/util/token";
import { AHEAD_MS, Ask, HEADS_UP_MS, LATE_MS, NERVOUS_MS, POLL_MS, Reply, type Call, type Called } from "../net/event.ts";

interface Store { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void> }
interface Kept { n: number; event: Called | null; calls: Call[] }

/** Calls kept in the record, and how many of them an owner's panel is sent. */
const RECORD = 50, SHOWN = 5;
/** The most legends called up in a minute, by all the owners together. A clear is never held back. */
export const CALLS_A_MIN = 6;
/** What the Worker tells the object: a checked ask, from a checked owner. */
const Order = obj({ ask: Ask, by: obj({ id: str(200), name: str(60) }) });
type Order = Of<typeof Order>;

const refuse = (why: string, status: number) => new Response(why, { status, headers: { "cache-control": "no-store" } });

export class LegendCall {
  constructor(private ctx: { storage: Store }) {}

  /** Only the Worker reaches this, once it has decided who is asking. */
  async fetch(req: Request): Promise<Response> {
    const order = req.method === "POST" ? await readJson(req, Order) : null;
    if (req.method === "POST" && !order) return refuse("bad order", 400);
    // From here to the put, storage's own gates keep any other request out, so two calls at once are one after the other.
    const kept = (await this.ctx.storage.get<Kept>("kept")) ?? { n: 0, event: null, calls: [] }, now = Date.now();
    const next = kept.event && now < kept.event.at + LATE_MS ? kept.event : null;
    const reply = (event: Called | null, calls: Call[], status = 200) => privateJson({ event, now, owner: true, calls: calls.slice(-SHOWN) } satisfies Reply, status);
    if (!order) return reply(next, kept.calls);

    const { ask, by } = order;
    if (ask.was !== (next?.n ?? null)) return reply(next, kept.calls, 409); // someone called or cleared since: this is what is there now
    let event: Called | null = null;
    if (ask.call) {
      const at = ask.call.at ?? now;
      if (at < now) return refuse("that time has gone", 400);
      if (at > now + AHEAD_MS) return refuse("two days ahead at most", 400);
      if (kept.calls.filter((c) => c.event && now - c.on < 60_000).length >= CALLS_A_MIN) return refuse("too many calls, try again in a minute", 429);
      event = { n: kept.n + 1, what: ask.call.what, region: ask.call.region, at: Math.max(at, now + HEADS_UP_MS) };
    } else if (!next) return reply(null, kept.calls); // nothing to clear
    const calls = [...kept.calls, { by, on: now, event }].slice(-RECORD);
    await this.ctx.storage.put("kept", { n: event?.n ?? kept.n, event, calls } satisfies Kept);
    return reply(event, calls);
  }
}

interface Legends { idFromName(n: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } }
export interface EventEnv {
  /** The eqosys account ids that may call a legend up, commas between. Unset, nobody may. */
  OWNERS?: string;
  EVENT?: Legends;
}

/** Is this checked player one of `owners`? */
export const isOwner = (who: Who, owners: string | undefined): boolean => (owners ?? "").split(/[\s,]+/).some((id) => id !== "" && who.uid === `eq:${id}`);

/** How long an isolate answers from what it last heard. */
const KEEP_MS = 10_000;
/** Before this, only an owner is told: a page has no use for it yet, and tonight's call stays a surprise. */
const TELL_MS = NERVOUS_MS + 2 * POLL_MS;
/** What this isolate last heard, by its binding. Only an answer is kept, never a request on its way: workerd won't let one
 *  request wait on another's. */
const heard = new WeakMap<Legends, { at: number; event: Called | null }>();
/** Asks that carry a token, by address: each costs a signature check. */
const gate = new RoomMintGate(30);

export async function eventRoute(req: Request, env: EventEnv, door: Door): Promise<Response> {
  const legends = env.EVENT;
  if (!legends) return refuse("no events here", 503);
  const calling = req.method === "POST";
  if (!calling && req.method !== "GET") return refuse("GET or POST", 405);
  if (calling && !originAllowed(req.headers.get("Origin"), new URL(req.url))) return refuse("cross-origin call refused", 403);

  // Who is asking comes from the token alone, never from anything else the page says. It rides in a header, so it is in
  // no address a log keeps.
  const token = /^Bearer (\S+)$/.exec(req.headers.get("Authorization") ?? "")?.[1], ip = req.headers.get("CF-Connecting-IP");
  if (token && ip && !gate.allow(ip, crypto.randomUUID(), Date.now())) return refuse("too many asks, try again in a minute", 429);
  const who = token ? await whoIs(new URL(`https://event/?${new URLSearchParams({ token })}`), door) : null;
  const known = who instanceof Response ? null : who, owner = known && isOwner(known, env.OWNERS) ? known : null;

  let order: Order | undefined;
  if (calling) {
    if (!known) return refuse("sign in", 401);
    if (!owner) return refuse("only the owner can call a legend up", 403);
    const ask = await readJson(req, Ask);
    if (!ask) return refuse("what, which region and when", 400);
    order = { ask, by: { id: owner.uid, name: owner.name } };
  }

  const last = heard.get(legends);
  let event = last?.event ?? null;
  if (owner || !last || Date.now() - last.at > KEEP_MS) {
    const res = await legends.get(legends.idFromName("event")).fetch(new Request("https://event/", order && { method: "POST", body: JSON.stringify(order) }));
    const text = await res.text(), got = check(Reply, res.ok || res.status === 409 ? JSON.parse(text) : null);
    if (got) heard.set(legends, { at: Date.now(), event: got.event });
    if (owner) return new Response(text, res);
    if (!got) return refuse("no answer", 502);
    event = got.event;
  }
  const now = Date.now(), soon = event && event.at - now <= TELL_MS && now < event.at + LATE_MS ? event : null;
  return privateJson({ event: soon, now, owner: false, calls: [] } satisfies Reply);
}
