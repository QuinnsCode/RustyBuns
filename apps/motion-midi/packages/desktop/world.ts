// The world: a class with a Durable Object's shape and no base class.
// The host binds it in-process with sqlite storage and alarms; the same class
// (plus `extends DurableObject`) is your Cloudflare shell.
import { Sockets, type RoomCtx, type RoomSocket } from "@rustybuns/util/room";

/** The part of a DurableObjectState this world uses. */
interface Ctx extends RoomCtx {
  blockConcurrencyWhile(f: () => Promise<void>): Promise<void>;
  storage: { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void> };
}
/** What each socket carries through hibernation. */
interface Who { userId: string; name: string | null }
type Out = { t: "hello"; userId: string; boots: number; sockets: number } | { t: "echo"; m: string };

export default class World {
  private boots = 0;
  private sockets: Sockets<Who, Out>;
  constructor(private ctx: Ctx, private env: unknown) {
    this.sockets = new Sockets(ctx);
    ctx.blockConcurrencyWhile(async () => {
      this.boots = ((await ctx.storage.get<number>("boots")) ?? 0) + 1;
      await ctx.storage.put("boots", this.boots);
    });
  }
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("websocket only", { status: 400 });
    const userId = request.headers.get("X-User-Id");
    if (!userId) return new Response("Unauthenticated", { status: 401 });
    const { server, response } = this.sockets.upgrade({ userId, name: request.headers.get("X-User-Name") });
    this.sockets.send(server, { t: "hello", userId, boots: this.boots, sockets: this.ctx.getWebSockets().length });
    return response;
  }
  webSocketMessage(_ws: RoomSocket, m: string | ArrayBuffer) {
    if (typeof m === "string") this.sockets.broadcast({ t: "echo", m });
    else for (const s of this.sockets.open()) s.send(m);
  }
  webSocketClose() {}
}
