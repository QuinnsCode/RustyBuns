// The checks watch's doors (live/checks-done.ts), patched into the office's router by scripts/rustybunsify.ts:
//   POST /__rb/checks/nudge    GitHub's webhook (workflow_run / check_suite completed), relayed here: look now. Before the
//                              sign-in, so a relay can reach it; the body is never read, and looks closer than 5 s are one.
//   GET  /__rb/checks          the board's alarms and the watch's health, as JSON (signed in)
//   GET  /__rb/checks/events   the same as server-sent events, one `alarms` event at the start and after every look (signed in)
// No watch running is an alarm of its own: the page (checks/alarms.ts) shows one when this answers nothing, too.
import type { IncomingMessage, ServerResponse } from "node:http";
import { office, type ChecksFloor } from "./checks-done.ts";
import type { ChecksReply } from "./replies.ts";

export function checksReply(): ChecksReply {
  if (!office) return { running: false, alarms: [{ key: "watch-off", text: "The checks watch isn't running in this office (AGENT_OFFICE_CHECKS_WATCH=off, or an office started before it)", since: 0 }] };
  const h = office.health();
  return { running: true, alarms: office.alarms(), lastPass: h.lastPass, lastError: h.lastError || undefined };
}

/** POST /__rb/checks/nudge: answered at once, the look runs behind it. */
export function nudge(floors: () => Iterable<ChecksFloor>): { status: number; body: unknown } {
  if (!office) return { status: 503, body: { error: "The checks watch isn't running" } };
  void office.nudge(floors);
  return { status: 202, body: { looking: true } };
}

/** GET /__rb/checks/events: a stream that ends when the page goes. Sent again every 30 s. */
export function stream(req: IncomingMessage, res: ServerResponse) {
  res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive" });
  const send = () => res.write(`event: alarms\ndata: ${JSON.stringify(checksReply())}\n\n`);
  send();
  const off = office?.on(send);
  // again every 30 s, so a watch that stopped looking shows up as an alarm even with no look to send
  const beat = setInterval(send, 30_000);
  req.on("close", () => { off?.(); clearInterval(beat); });
}
