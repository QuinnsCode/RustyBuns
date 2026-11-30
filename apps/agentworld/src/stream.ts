// The stream an MCP client holds for as long as it runs (`GET <room>/mcp`), so its closing says the agent has gone.
// The Worker holds it, not the room's Durable Object: an open response would keep the object awake and billed, and a
// Worker is billed for CPU only. The room is told when it opens, every CHECK_MS while it lasts, and when it closes,
// and sleeps in between. No platform: edge/worker.ts and scripts/dev.ts say how to tell the room.
import { CHECK_MS } from "./tools.ts";

/** How often an open stream is written to. workerd only notices a client is gone on the second write after it left, so
 *  this is what makes "bye" take seconds (5 s: at most about 10). */
const PING_MS = 5_000;

/** Tell the room that stream `id` is open (the first time, and each check-in) or has closed. */
export type Tell = (id: string, open: boolean) => Promise<unknown>;

/** `after` keeps the last word to the room alive once the client has left (the Worker's `waitUntil`). */
export async function agentStream(req: Request, tell: Tell, after: (p: Promise<unknown>) => void = () => {}, every = { ping: PING_MS, check: CHECK_MS }): Promise<Response> {
  const id = crypto.randomUUID();
  await tell(id, true);
  // One word to the room at a time, so a check-in still on its way can't land after the close.
  let said: Promise<unknown> = Promise.resolve();
  const say = (open: boolean) => (said = said.then(() => tell(id, open)));
  const bytes = new TextEncoder().encode(": ping\n\n");
  let ping: ReturnType<typeof setInterval> | undefined, check: ReturnType<typeof setInterval> | undefined;
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    clearInterval(ping);
    clearInterval(check);
    after(say(false).catch((e: unknown) => console.warn(`closing a stream: ${e}`)));
  };
  const body = new ReadableStream<Uint8Array>({
    start: (c) => {
      c.enqueue(bytes);
      ping = setInterval(() => { try { c.enqueue(bytes); } catch { close(); } }, every.ping);
      // A room that can't be told: end the stream, and the client opens a fresh one.
      check = setInterval(() => void say(true).catch(() => { close(); try { c.close(); } catch { /* already gone */ } }), every.check);
    },
    cancel: close,
  });
  req.signal.addEventListener("abort", close, { once: true });
  if (req.signal.aborted) close();
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}
