// What the game repo's packages/desktop/world.ts looks like: the CF shell's
// body with the base class removed. ctx is structurally a DurableObjectState.
import { Sockets, type RoomCtx, type RoomSocket } from "@rustybuns/util/room";

/** The part of a DurableObjectState this world uses. */
interface Ctx extends RoomCtx {
  blockConcurrencyWhile(f: () => Promise<void>): Promise<void>;
  storage: { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void> };
}
interface Env {
  PRESENCE_KV: { put(key: string, value: string, opts: { expirationTtl: number }): Promise<void> };
  WEBAUTHN_APP_NAME?: string;
}
/** What each socket carries through hibernation. */
interface Who { userId: string; name: string | null; slug: string | null }
type Out =
  | { t: "hello"; youUserId: string; boots: number; slug: string | null }
  | { t: "echo"; from: string | null; m: string; version?: string };

export default class World {
  private boots = 0;
  private sockets: Sockets<Who, Out>;
  constructor(private ctx: Ctx, private env: Env) {
    this.sockets = new Sockets(ctx);
    ctx.blockConcurrencyWhile(async () => { this.boots = ((await ctx.storage.get<number>("boots")) ?? 0) + 1; await ctx.storage.put("boots", this.boots); });
  }
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("world DO — websocket only", { status: 400 });
    const userId = request.headers.get("X-User-Id");
    if (!userId) return new Response("Unauthenticated", { status: 401 });
    const slug = request.headers.get("X-World-Slug");
    const { server, response } = this.sockets.upgrade({ userId, name: request.headers.get("X-User-Name"), slug });
    this.sockets.send(server, { t: "hello", youUserId: userId, boots: this.boots, slug });
    await this.env.PRESENCE_KV.put(`presence:${userId}`, "1", { expirationTtl: 60 });
    return response;
  }
  webSocketMessage(ws: RoomSocket, m: string | ArrayBuffer) {
    const from = this.sockets.who(ws)?.name ?? null;
    this.sockets.send(ws, { t: "echo", from, m: typeof m === "string" ? m : "bin", version: this.env.WEBAUTHN_APP_NAME });
  }
  webSocketClose() {}
}
