// Agent Galaxy on Cloudflare: one Durable Object for the whole map (`idFromName("galaxy")`). It keeps the plots in its
// storage and the players' sockets (hibernating, each player's spot on its socket's attachment); the logic is
// ../galaxy.ts, which the dev server runs in memory too. A plot's picture and saved world are the plot's own Room's
// (GET /api/r/<room>/picture, /world, /made): the Galaxy looks the room up and asks it. Who a request is from is
// ../who.ts, against EQOSYS_URL's keys. It also keeps the app's one count of what has gone into Artifacts and into R2 (../budget.ts),
// asked by Rooms at /spend: the Worker sends only /api paths here from outside.
import { Seats } from "@rustybuns/util/seats";
import type { RoomCtx, RoomSocket } from "@rustybuns/util/room";
import { KEY_ROOM } from "../agentKey.ts";
import type { Repos } from "../keep.ts";
import { Budget, MODELS_MAX } from "../budget.ts";
import { prefixed } from "../saved.ts";
import { Galaxy as Plots, type FromGalaxy, type Hub, joined, type Kv, left, walked, type Walker } from "../galaxy.ts";
import { eqosysAt, type EqosysBinding } from "@rustybuns/util/token";
import { EQOSYS, whoSent } from "../who.ts";

interface Stub { fetch(r: Request): Promise<Response> }
interface Env { ROOM: { idFromName(name: string): unknown; get(id: unknown): Stub }; EQOSYS_URL?: string; /** Where agent folders go (../folder.ts). */ ARTIFACTS?: Repos; /** eqosys's Worker (wrangler.jsonc `services`, #6750); absent in dev and tests. */ EQOSYS?: EqosysBinding }

/** Who a request is from, for the Galaxy: its token checked over the EQOSYS binding when bound, else at EQOSYS_URL. */
export const whoFor = (env: Pick<Env, "EQOSYS_URL" | "EQOSYS">) => (req: Request) => whoSent(req, eqosysAt(env, EQOSYS));

// A position is a few dozen bytes; a page sends at most 10 a second.
const LIMITS = { maxBytes: 256, rate: 12, burst: 24 };

export class Galaxy {
  private plots: Plots;
  private sockets: Seats<Walker, FromGalaxy>;
  private hub: Hub<RoomSocket>;
  private budget: Budget;
  private modelBudget: Budget;
  constructor(ctx: RoomCtx & { storage: Kv }, private env: Env) {
    this.plots = new Plots(ctx.storage, whoFor(env), env.ARTIFACTS ?? null);
    this.sockets = new Seats(ctx, LIMITS);
    this.budget = new Budget(ctx.storage);
    this.modelBudget = new Budget(prefixed(ctx.storage, "m:"), MODELS_MAX);
    this.hub = {
      list: () => this.sockets.open().flatMap((s) => { const p = this.sockets.who(s); return p ? [{ s, p }] : []; }),
      save: (s, p) => this.sockets.attach(s, p),
      send: (s, m) => this.sockets.send(s, m),
    };
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/spend") return this.budget.http(req);
    if (url.pathname === "/spend-models") return this.modelBudget.http(req);
    // The Worker asks which room a key opens (../agentKey.ts): the body is the key.
    if (url.pathname === KEY_ROOM) return new Response(await this.plots.keyRoom(await req.text()));
    if (url.pathname === "/free-models") return this.modelBudget.http(req, true);
    const rest = url.pathname.startsWith("/api/me/") ? url.pathname.slice("/api".length) : url.pathname.replace(/^\/api\/galaxy/, "");
    if (rest === "/socket") {
      const p = await this.plots.seat(req);
      if (p instanceof Response) return p;
      // One socket per room: another tab of the same room takes the character over.
      const { server, response } = this.sockets.take(p);
      joined(this.hub, server, p);
      return response;
    }
    return this.plots.http(req, rest, (room, path) =>
      this.env.ROOM.get(this.env.ROOM.idFromName(room)).fetch(new Request(`${url.origin}/api/r/${room}${path}`)));
  }

  webSocketMessage(ws: RoomSocket, raw: string | ArrayBuffer) {
    const f = this.sockets.frame(ws, raw);
    if (f) walked(this.hub, ws, f.value);
  }

  webSocketClose(ws: RoomSocket) {
    const p = this.sockets.who(ws);
    if (this.sockets.leave(ws) && p) left(this.hub, ws, p);
    try { ws.close(1000, "bye"); } catch { /* closed */ }
  }
}
