// Agent World on Cloudflare: the built page as static assets (every /r/<room> is the same page), and one Room Durable
// Object per room that relays agents' calls to the page open in someone's browser (../relay.ts). /api/r/<room>/socket
// is the page's socket; /tools and /mcp are the agents' doors; /picture and the page's link preview are share.ts;
// /world is the room's saved world and /made marks it made (../saved.ts), each change kept in the room's Artifacts
// repo (../keep.ts) by the object's alarm; /files are the models beside it, in R2 (../files.ts); what all rooms
// together may store is counted by the Galaxy (../budget.ts). /api/galaxy is Agent Galaxy, one Durable
// Object for the whole map (./galaxy.ts), which also keeps each signed-in person's world (/api/me/world). `bun run deploy`.
import { type RoomCtx, type RoomSocket, Sockets } from "@rustybuns/util/room";
import { json } from "@rustybuns/util/http";
import { AGENT_MCP, KEY_ROOM, keyedRoom, toRoom } from "../agentKey.ts";
import { freeAt, roomSpend, type Spend, spendAt } from "../budget.ts";
import { type Bucket, filesHttp, type Models } from "../files.ts";
import type { Kv } from "../galaxy.ts";
import { Home } from "../home.ts";
import type { Repos } from "../keep.ts";
import { fromPage, linksFor, Relay } from "../relay.ts";
import { KEEP_AFTER_MS, Saved } from "../saved.ts";
import { pictureBucket, pictureHttp, type Pictures, roomPictures, shareHttp, viewHttp, withCard } from "../share.ts";
import { agentStream } from "../stream.ts";
import { ROOM } from "../tools.ts";

export { Galaxy } from "./galaxy.ts";

interface Stub { fetch(r: Request): Promise<Response> }
interface Env {
  ASSETS: Stub;
  ROOM: { idFromName(name: string): unknown; get(id: unknown): Stub };
  GALAXY: { idFromName(name: string): unknown; get(id: unknown): Stub };
  /** Where eqosys is (wrangler.jsonc's vars): the Galaxy checks sign-in tokens against its keys. */
  EQOSYS_URL?: string;
  /** One repo per room (../keep.ts). */
  ARTIFACTS?: Repos;
  /** The models beside the worlds (../files.ts). */
  MODELS?: Bucket;
}

/** /api/r/<room><rest>: the room and the rest of the path, or null. */
const roomOf = (path: string) => {
  const m = path.match(/^\/api\/r\/([^/]+)(\/.*)?$/);
  return m && ROOM.test(m[1]!) ? { room: m[1]!, rest: m[2] ?? "" } : null;
};

/** A view link's read: the `view:<view>` object knows the room. No outside path reaches that object (a room's name
 *  has no colon), and only what viewHttp lets through goes on to the room. */
const viewing = (req: Request, env: Env) => {
  const { origin } = new URL(req.url);
  const object = (name: string) => env.ROOM.get(env.ROOM.idFromName(name));
  return viewHttp(req, async (view) => {
    const r = await object(`view:${view}`).fetch(new Request(`${origin}/view-of`));
    return r.ok ? r.text() : undefined;
  }, (room, rest, init) => object(room).fetch(new Request(`${origin}/api/r/${room}${rest}`, init)));
};

export default {
  async fetch(req: Request, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    const url = new URL(req.url);
    // An MCP client asks whether it must sign in first (OAuth discovery): no.
    if (url.pathname.startsWith("/.well-known/")) return json({ error: "no sign-in: the room's link is its key" }, 404);
    const galaxy = env.GALAXY.get(env.GALAXY.idFromName("galaxy"));
    if (url.pathname === "/api/galaxy" || url.pathname.startsWith("/api/galaxy/") || url.pathname === "/api/me/world" || url.pathname.startsWith("/api/me/folder")) return galaxy.fetch(req);
    if (url.pathname.startsWith("/api/view/")) return viewing(req, env);
    // An agent's stream is held here, so the room it belongs to can sleep (../stream.ts).
    const hold = (room: string) => {
      const stub = env.ROOM.get(env.ROOM.idFromName(room));
      return agentStream(req, async (id, open) => {
        const res = await stub.fetch(new Request(`https://room${HELD}?room=${room}&id=${id}`, { method: open ? "PUT" : "DELETE" }));
        if (!res.ok) throw new Error(`the room said ${res.status}`);
      }, (p) => ctx.waitUntil(p));
    };
    // The keyed door: every request's key is looked up, the stream's too (../agentKey.ts).
    if (url.pathname === AGENT_MCP) {
      const k = await keyedRoom(req, async (key) => (await (await galaxy.fetch(new Request(`https://galaxy${KEY_ROOM}`, { method: "POST", body: key }))).text()) || null);
      if (k instanceof Response) return k;
      if (req.method === "GET") return hold(k.room);
      return env.ROOM.get(env.ROOM.idFromName(k.room)).fetch(await toRoom(req, k.room, k.key));
    }
    if (url.pathname.startsWith("/api/")) {
      const r = roomOf(url.pathname);
      if (r?.rest === "/mcp" && req.method === "GET") return hold(r.room);
      return r ? env.ROOM.get(env.ROOM.idFromName(r.room)).fetch(req) : json({ error: "not a room: /api/r/<room>/tools" }, 404);
    }
    // `/`, `/r/<room>` and `/v/<view>` (the viewer's own page): the built page, with its link preview written into its head.
    const headers = new Headers(req.headers);
    headers.delete("if-none-match");
    headers.delete("if-modified-since");
    const view = url.pathname.startsWith("/v/");
    const page = await env.ASSETS.fetch(new Request(view ? new URL("/view", url) : url, { method: req.method, headers }));
    if (url.pathname !== "/" && !url.pathname.startsWith("/r/") && !view) return page;
    return withCard(page, url, async (picture) => {
      const head = new Request(`${url.origin}${picture}`, { method: "HEAD" });
      const room = roomOf(picture)?.room;
      return (room ? await env.ROOM.get(env.ROOM.idFromName(room)).fetch(head) : await viewing(head, env)).ok;
    });
  },
};

/** The Worker's word to a room about a stream it holds. Not under /api/, so nothing from outside reaches it. */
const HELD = "/held";

/** What the room's object keeps (its latest picture), and its alarm. */
interface Storage {
  get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void>; delete(key: string): Promise<boolean>;
  getAlarm(): Promise<number | null>; setAlarm(at: number): Promise<void>;
}

/** One room: its page's sockets (the newest one gets the calls) and the relay between them and the agents. */
export class Room {
  private sockets: Sockets<{ at: number }>;
  private relay: Relay;
  private pictures: Pictures;
  private uploads = pictureBucket();
  private saved: Saved;
  private repos: Repos | null;
  private spend: Spend;
  private models: Models | null;
  private kv: Kv;
  private store: Storage;
  private rooms: Env["ROOM"];
  /** What each room name does with no page open (one object, one name: made at its first request). */
  private home: Home | null = null;
  constructor(ctx: RoomCtx & { storage: Storage & Kv }, env: Env) {
    this.kv = ctx.storage;
    this.store = ctx.storage;
    this.rooms = env.ROOM;
    this.pictures = roomPictures({ get: () => ctx.storage.get<Uint8Array<ArrayBuffer>>("picture"), put: (bytes) => ctx.storage.put("picture", bytes) }, ctx.storage);
    // A page only answers calls: a few frames a second, each at most one file's worth of JSON.
    this.sockets = new Sockets(ctx, { maxBytes: 8_000_000, rate: 20, burst: 40 });
    this.repos = env.ARTIFACTS ?? null;
    const galaxy = (req: Request) => env.GALAXY.get(env.GALAXY.idFromName("galaxy")).fetch(req);
    this.spend = roomSpend(ctx.storage, spendAt(galaxy));
    this.models = env.MODELS ? { bucket: env.MODELS, repos: this.repos, spend: roomSpend(ctx.storage, spendAt(galaxy, "/spend-models"), "r:models"), free: freeAt(galaxy) } : null;
    // One alarm at a time: a change while one is set goes out with it.
    const later = async () => { if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + KEEP_AFTER_MS); };
    this.saved = new Saved(ctx.storage, this.repos && { repos: this.repos, spend: this.spend, later });
    this.relay = this.relayFor(null);
  }
  private relayFor(home: Home | null) {
    return new Relay(() => {
      const newest = this.sockets.open().sort((a, b) => (this.sockets.who(b)?.at ?? 0) - (this.sockets.who(a)?.at ?? 0))[0];
      return newest ? Object.assign((frame: string) => newest.send(frame), { drop: () => newest.close(4000, "not answering") }) : null;
    }, undefined, home);
  }
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    // This object as `view:<view>`: which room that view shows, if it's still on. Only the Worker and a room ask.
    if (url.pathname === "/view-of") {
      if (req.method === "PUT") await this.store.put("of", await req.text());
      if (req.method === "DELETE") await this.store.delete("of");
      const of = await this.store.get<string>("of");
      return of ? new Response(of) : new Response(null, { status: 404 });
    }
    const held = url.pathname === HELD;
    const r = held ? { room: url.searchParams.get("room") ?? "", rest: HELD } : roomOf(url.pathname);
    if (!r) return json({ error: "not a room" }, 404);
    if (!this.home) {
      this.home = new Home(this.kv, this.saved, r.room, this.models);
      this.relay = this.relayFor(this.home);
    }
    if (held) {
      const id = url.searchParams.get("id") ?? "";
      await (req.method === "PUT" ? this.relay.hold(id) : this.relay.release(id));
      return new Response(null, { status: 204 });
    }
    if (r.rest === "/socket") {
      if (req.headers.get("Upgrade") !== "websocket") return json({ error: "this is the page's socket" }, 426);
      if (!fromPage(req)) return json({ error: "only this site's page may hold the room" }, 403);
      const { server, response } = this.sockets.upgrade({ at: Date.now() });
      await this.relay.greet((frame) => server.send(frame));
      return response;
    }
    const viewOf = (view: string, init: RequestInit) => this.rooms.get(this.rooms.idFromName(`view:${view}`)).fetch(new Request(`${url.origin}/view-of`, init));
    if (r.rest === "/share") return shareHttp(req, () => this.store.get<string>("view"), async (view) => {
      await viewOf(view, { method: "PUT", body: r.room });
      await this.store.put("view", view);
    }, async (view) => {
      await viewOf(view, { method: "DELETE" });
      await this.store.delete("view");
    });
    if (r.rest === "/picture") return pictureHttp(req, this.pictures, this.uploads);
    if (r.rest === "/world") return this.saved.http(req);
    if (r.rest === "/made") return this.saved.http(req, true);
    if (r.rest === "/files" || r.rest.startsWith("/files/")) return filesHttp(req, this.models, this.home.uploads, r.room, r.rest);
    return this.relay.http(req, r.rest, linksFor(url.origin, r.room));
  }
  /** A throw is retried by the runtime, and the next change sets the alarm again. */
  alarm() { return this.saved.keep(); }
  /** An answer to a call from before the object slept finds nothing waiting, and is dropped. */
  webSocketMessage(ws: RoomSocket, raw: string | ArrayBuffer) {
    const f = this.sockets.frame(ws, raw);
    if (f) this.relay.heard(f.value);
  }
  webSocketClose(ws: RoomSocket) { ws.close(1000, "bye"); }
}
