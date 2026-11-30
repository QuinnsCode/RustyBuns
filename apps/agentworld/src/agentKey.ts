// The keyed door (#6696): one revocable key per signed-in person, for agents that read a project's MCP config rather
// than the room's link. The agent posts to `/api/agent/mcp`, the same for everyone, with `Authorization: Bearer <key>`;
// the Galaxy keeps only a hash of the key and which room it opens (galaxy.ts), and the room's relay answers in keyed
// mode (relay.ts): no room link in any reply. A new key throws the old one away. No platform: edge/worker.ts and
// scripts/dev.ts each look the key up and hand the call to the room.
import { hex, sha256 } from "@rustybuns/util/bytes";
import { obj, str, type Of } from "@rustybuns/util/guard";
import type { Links } from "./doors.ts";

/** What the Worker tells a room a call came through the keyed door with: the key, so a write carrying it is refused.
 *  Set from outside it only narrows what the relay answers. */
export const KEYED = "x-agentworld-key";
/** The keyed door's one path. */
export const AGENT_MCP = "/api/agent/mcp";
/** The Worker's word to the Galaxy, asking which room a key opens. Not under /api/, so nothing from outside reaches it. */
export const KEY_ROOM = "/key-room";
/** What a wrong or thrown-away key is told. */
export const WRONG_KEY = "That key doesn't open a world (a new key replaces the old one). Press New key on your world's page and use the new one.";

/** POST /api/me/key's answer: a new key, shown this once, and where it opens. */
export const AgentKey = obj({ key: str(64, { re: /^[0-9a-f]{64}$/ }), mcp: str(300) });
export type AgentKey = Of<typeof AgentKey>;

/** A fresh key: 32 random bytes, in hex. */
export const mintKey = () => hex(crypto.getRandomValues(new Uint8Array(32)));
/** What the Galaxy keeps instead of the key. */
export const keyHash = (key: string) => sha256(`agentworld-key:${key}`);

/** The key a request carries, or null. */
export const bearerOf = (req: Request) => {
  const m = req.headers.get("authorization")?.match(/^Bearer ([0-9a-f]{64})$/);
  return m ? m[1]! : null;
};

/** The links a keyed reply may name: the site's own, never the room's. */
export const keyedLinks = (origin: string): Links => ({ page: `${origin}/world`, api: `${origin}/api/agent`, mcp: `${origin}${AGENT_MCP}` });

/** The room a call to the keyed door opens, and its key; or the 401 a wrong key gets. `lookup` is the Galaxy's. */
export async function keyedRoom(req: Request, lookup: (key: string) => Promise<string | null>): Promise<{ room: string; key: string } | Response> {
  const key = bearerOf(req);
  const room = key && (await lookup(key));
  return key && room ? { room, key } : Response.json({ error: WRONG_KEY }, { status: 401 });
}

/** The call as the room's own MCP door gets it, saying it came keyed. */
export async function toRoom(req: Request, room: string, key: string): Promise<Request> {
  const headers = new Headers(req.headers);
  headers.set(KEYED, key);
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();
  return new Request(`${new URL(req.url).origin}/api/r/${room}/mcp`, { method: req.method, headers, body });
}
