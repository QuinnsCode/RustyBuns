// The checks watch's doors (live/checks-done.ts), patched into the office's router by scripts/rustybunsify.ts:
//   POST /__rb/checks/nudge    GitHub's webhook (workflow_run / check_suite completed), relayed here: look now. Before the
//                              sign-in, so a relay can reach it; the body is never read, and looks closer than 5 s are one.
//                              The relay sends `Authorization: Bearer $CHECKS_NUDGE_SECRET`; without the secret set, or
//                              without it sent, the door answers 401 and nothing looks (#8106: through a tunnel anyone
//                              could otherwise spend the owner's GitHub budget).
//   GET  /__rb/checks          the board's alarms and the watch's health, as JSON (signed in)
//   GET  /__rb/checks/events   the same as server-sent events, one `alarms` event at the start and after every look (signed in)
// No watch running is an alarm of its own: the page (checks/alarms.ts) shows one when this answers nothing, too.
import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { office, type ChecksFloor } from "./checks-done.ts";
import type { ChecksReply } from "./replies.ts";

export function checksReply(): ChecksReply {
  if (!office) return { running: false, alarms: [{ key: "watch-off", text: "The checks watch isn't running in this office (AGENT_OFFICE_CHECKS_WATCH=off, or an office started before it)", since: 0 }] };
  const h = office.health();
  return { running: true, alarms: office.alarms(), lastPass: h.lastPass, lastError: h.lastError || undefined };
}

/** The nudge door's 401, or undefined when `authorization` carries the relay's secret. Compared as hashes, so the
 *  time taken says nothing about the secret, its length included. No secret set: every nudge is refused. */
export function nudgeRefused(authorization: string | undefined | null, secret = process.env.CHECKS_NUDGE_SECRET ?? ""): { status: 401; body: { error: string } } | undefined {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  if (secret && timingSafeEqual(hash(authorization ?? ""), hash(`Bearer ${secret}`))) return undefined;
  return { status: 401, body: { error: secret ? "A nudge needs the relay's secret" : "Nudges are off: CHECKS_NUDGE_SECRET isn't set" } };
}

/** POST /__rb/checks/nudge: answered at once, the look runs behind it. */
export function nudge(floors: () => Iterable<ChecksFloor>, authorization: string | undefined): { status: number; body: unknown } {
  const refused = nudgeRefused(authorization);
  if (refused) return refused;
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
