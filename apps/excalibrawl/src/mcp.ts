// /api/mcp: the pen as a remote MCP server (Streamable HTTP), so a person's own Claude Code or Codex draws with it:
//
//   claude mcp add --transport http excalibrawl https://excalibrawl.notryanquinn.workers.dev/api/mcp
//
// The tools are the page's pen tools (pen-tools.ts): eb_pen_card, eb_draw (its answer is the pen's look; a `done`
// line finishes) and eb_clear. Each MCP session (Mcp-Session-Id, minted on initialize) has one practice canvas,
// kept in R2 at pens/<id>.json, and every eb_draw answer links its .excalidraw file (GET /api/pens/<id>/excalidraw).
// No model calls and no account: the cost is the R2 reads and writes, so the door is rate-limited per address.
// Each POST is one JSON-RPC message answered with JSON; no server-sent stream.

import { arr, bool, check, int, isRecord, obj, oneOf, opt, raw, str } from "@rustybuns/util/guard";
import { Element } from "./live-wire.ts";
import { penCommands, penStep } from "./pen-tools.ts";
import type { SkeletonEl } from "./engine/types.ts";

/** What the door keeps a drawing in: the archive bucket, or a Map in tests. */
export interface PenStore {
  get(key: string): Promise<unknown>;
  put(key: string, value: string): Promise<unknown>;
}

export interface Door {
  store: PenStore;
  /** False once this caller is over the rate limit. */
  allow(req: Request): Promise<boolean>;
}

export const PEN_ID = /^p-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const INSTRUCTIONS = "Excalibrawl's pen: a tiny drawing language the arena's text-model fighters draw with. Read eb_pen_card, then draw "
  + "with eb_draw, up to 8 lines a call, and finish with a `done` line. Each answer shows the canvas as pen lines and links "
  + "the drawing as a .excalidraw file that opens in Excalidraw.";

const Drawing = obj({ scene: arr(Element, 1_000), turn: int(0, 1e6), done: opt(bool()) });
const keyOf = (id: string) => `pens/${id}.json`;
export const penFileUrl = (origin: string, id: string) => `${origin}/api/pens/${id}/excalidraw`;

/** A session's drawing, or null when it has none (or the id isn't one of ours). */
export async function readPen(store: PenStore, id: string) {
  if (!PEN_ID.test(id)) return null;
  return check(Drawing, await store.get(keyOf(id)));
}

const Rpc = obj({ jsonrpc: oneOf(["2.0"]), id: raw, method: str(200), params: raw });
const Params = obj({ protocolVersion: raw, name: raw, arguments: raw });

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", "access-control-allow-origin": "*", "access-control-expose-headers": "mcp-session-id", ...headers } });
const rpc = (id: unknown, result: unknown, headers?: Record<string, string>) => json({ jsonrpc: "2.0", id, result }, 200, headers);
const rpcError = (id: unknown, code: number, message: string, status = 200) => json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, status);

/** The tools, bound to one session's canvas. */
function toolsFor(store: PenStore, origin: string, id: string) {
  return penCommands({
    draw: async (lines) => {
      const was = await readPen(store, id);
      const scene = new Map<string, SkeletonEl>((was?.scene ?? []).map((el) => [el.id, el]));
      const { r, answer } = penStep(scene, lines);
      await store.put(keyOf(id), JSON.stringify({ scene: [...r.scene.values()], turn: (was?.turn ?? 0) + 1, done: r.done }));
      return { ...answer, file: penFileUrl(origin, id) };
    },
    clear: () => store.put(keyOf(id), JSON.stringify({ scene: [], turn: 0 })),
  }, { where: `Your drawing downloads as a .excalidraw file from the link in each answer.`, cleared: "The next eb_draw starts on a blank canvas." });
}

export async function mcp(req: Request, door: Door): Promise<Response> {
  const origin = new URL(req.url).origin;
  if (req.method === "GET") {
    return json({ name: "excalibrawl", transport: "http", url: `${origin}/api/mcp`, claude: `claude mcp add --transport http excalibrawl ${origin}/api/mcp`,
      tools: toolsFor(door.store, origin, "").map((t) => t.name), note: "POST JSON-RPC here. Free: no model calls, no account; rate-limited per address." });
  }
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type, mcp-session-id, mcp-protocol-version", "access-control-expose-headers": "mcp-session-id" } });
  if (req.method !== "POST") return json({ error: "POST JSON-RPC here; GET says how to connect" }, 405, { allow: "GET, POST" });
  if (!(await door.allow(req))) return json({ error: "too many calls: wait a minute" }, 429, { "retry-after": "60" });

  let sent: unknown;
  try { sent = await req.json(); } catch { return rpcError(null, -32700, "parse error", 400); }
  const msg = check(Rpc, sent);
  if (!msg) return rpcError(isRecord(sent) ? sent.id : undefined, -32600, "one JSON-RPC 2.0 message per POST", 400);
  // Notifications (initialized, cancelled, …) need no answer.
  if (msg.id === undefined) return new Response(null, { status: 202 });

  const { id, method } = msg, params = check(Params, msg.params) ?? {};
  switch (method) {
    case "initialize": {
      const version = VERSIONS.find((v) => v === params.protocolVersion) ?? VERSIONS[0];
      return rpc(id, { protocolVersion: version, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "excalibrawl", title: "Excalibrawl pen", version: "0.1.0" }, instructions: INSTRUCTIONS },
        { "mcp-session-id": `p-${crypto.randomUUID()}` });
    }
    case "ping":
      return rpc(id, {});
    case "tools/list":
      return rpc(id, { tools: toolsFor(door.store, origin, "").map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema ?? { type: "object", properties: {} }, annotations: t.annotations })) });
    case "tools/call": {
      const session = req.headers.get("mcp-session-id") ?? "";
      if (!PEN_ID.test(session)) return rpcError(id, -32600, "no session: initialize first, then send its Mcp-Session-Id header", 400);
      const tool = toolsFor(door.store, origin, session).find((t) => t.name === params.name);
      if (!tool) return rpcError(id, -32602, `no tool ${String(params.name)}`);
      try {
        const out = await tool.execute(params.arguments ?? {}, "agent");
        return rpc(id, { content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out) }] });
      } catch (e) {
        return rpc(id, { content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true });
      }
    }
    default:
      return rpcError(id, -32601, `no method ${method}`);
  }
}

/** How long a pen drawing lives after its last eb_draw or eb_clear. */
export const PEN_DAYS = 7;

/** The part of the archive bucket the sweep needs: list a prefix, delete keys. */
export interface PenSweepStore {
  list(o: { prefix: string; cursor?: string; limit?: number }): Promise<{ objects: { key: string; uploaded: Date }[]; truncated: boolean; cursor?: string }>;
  delete(keys: string[]): Promise<unknown>;
}

/**
 * The hourly cron's clean-up: deletes pens/ drawings last written more than PEN_DAYS ago. Only the pens/ prefix is
 * listed, so fight replays (matches/) and index.json are never seen. At most `pages` pages of 1,000 a run; the next
 * hour takes the rest. Returns how many it deleted.
 */
export async function sweepPens(store: PenSweepStore, now: number, pages = 5): Promise<number> {
  const before = now - PEN_DAYS * 86_400_000;
  let cursor: string | undefined, gone = 0;
  for (let i = 0; i < pages; i++) {
    const page = await store.list({ prefix: "pens/", cursor, limit: 1000 });
    const old = page.objects.filter((o) => o.key.startsWith("pens/") && o.uploaded.getTime() < before).map((o) => o.key);
    if (old.length) await store.delete(old);
    gone += old.length;
    if (!page.truncated || !page.cursor) break;
    cursor = page.cursor;
  }
  return gone;
}

/**
 * The cron's hour: the fight and the pen sweep, each on its own. A fight that throws (eqosys down, the arena busy)
 * must not stop old pens expiring, and a sweep that throws must not stop the fight. A failure is rethrown after both
 * have run, so the cron still logs it.
 */
export async function onTheHour(fight: () => Promise<unknown>, store: PenSweepStore | undefined, now: number): Promise<void> {
  const [ran, swept] = await Promise.allSettled([fight(), store ? sweepPens(store, now) : Promise.resolve(0)]);
  if (swept.status === "fulfilled") console.log("old pens deleted", swept.value);
  if (ran.status === "rejected") throw ran.reason;
  if (swept.status === "rejected") throw swept.reason;
}
