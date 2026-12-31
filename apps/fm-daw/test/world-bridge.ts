// Worlds (world-kit.ts) behind one real socket server, for pages in Chrome: plain vite has no /ws, so a page's own is sent
// here (`bridge.port`), to the World its ?room= names. `through` sees each message on its way to a page, and may change
// it, or lose it (null).
import { afterAll } from "bun:test";
import { setup, type Sock } from "./world-kit.ts";

type Data = { query: string; room: string; sock: Promise<Sock> | null };

export function worldBridge(through: (m: string) => string | null = (m) => m) {
  const rooms = new Map<string, ReturnType<typeof setup>>();
  let joined: Promise<unknown> = Promise.resolve(), people = 0;
  const bridge = Bun.serve<Data, never>({
    port: 0, hostname: "127.0.0.1",
    fetch: (req, server) => {
      const query = new URL(req.url).search.slice(1), room = new URLSearchParams(query).get("room") ?? "";
      return server.upgrade(req, { data: { query, room, sock: null } }) ? undefined : new Response("no", { status: 400 });
    },
    websocket: {
      open(ws) {
        // one join at a time: the newest socket the World holds is this one
        ws.data.sock = joined.then(async () => {
          const at = rooms.get(ws.data.room) ?? setup({ LEAVE_GRACE_MS: "0" }, ws.data.room);
          rooms.set(ws.data.room, at);
          const { join } = await at, { ws: sock } = await join({ "X-User-Id": `u${++people}` }, "", ws.data.query);
          for (const m of sock.sent) ws.send(JSON.stringify(m));
          sock.send = (m: string) => { const on = through(m); if (on !== null) ws.send(on); };
          return sock;
        });
        joined = ws.data.sock;
      },
      async message(ws, raw) { const sock = await ws.data.sock, at = rooms.get(ws.data.room); if (sock && at) (await at).world.webSocketMessage(sock, typeof raw === "string" ? raw : new Uint8Array(raw).buffer); },
      async close(ws) { const sock = await ws.data.sock, at = rooms.get(ws.data.room); if (sock && at) (await at).leave(sock); },
    },
  });
  afterAll(() => void bridge.stop(true));
  return bridge;
}
