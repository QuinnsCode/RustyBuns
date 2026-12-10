// Inbound email: the Worker's `email(message, env, ctx)` for the Email Routing rule a rustybuns.config.ts declares
// (`worker.email: { to: ["support@example.com"] }`). Every app reads mail through `onEmail`, so no app parses MIME
// by hand (#7005).
//
//   export default { fetch, email: onEmail(async (mail, env) => { await saveTicket(env, mail.from, mail.subject, mail.text); }) };
//
// The raw MIME is buffered once (a stream reads only once) and parsed by postal-mime, then checked by `Inbound`.
// A message of the wrong shape is refused with setReject, so the sender gets a bounce and the handler never sees it.
// On the desktop and box hosts, `POST /__rb/email?from=&to=` with the raw message as its body runs the same email()
// (a box only with `Authorization: Bearer $RB_EMAIL_SECRET`, a secret binding of 16+ characters; without it, a 404).

import PostalMime from "postal-mime";
import { Bad, obj, opt, or, str, type Of } from "./guard.ts";
import { address } from "./mail.ts";

/** One inbound email, parsed: what `onEmail`'s handler gets. `from` and `to` are the envelope; `name` is the From header's. */
export const Inbound = obj({
  from: address,
  to: address,
  subject: or(str(998, { min: 0 }), ""),
  text: or(str(1_000_000, { min: 0 }), ""),
  html: opt(str(2_000_000, { min: 0 })),
  name: opt(str(200)),
  messageId: opt(str(998)),
  inReplyTo: opt(str(998)),
});
export type Inbound = Of<typeof Inbound>;

/** What Email Routing hands email(): the envelope, the raw MIME, and the way to refuse it (ForwardableEmailMessage, in part). */
export interface InboundMessage {
  readonly from: string;
  readonly to: string;
  readonly raw: ReadableStream | ArrayBuffer | Uint8Array<ArrayBuffer> | string;
  setReject(reason: string): void;
}

/** Email Routing's own cap on one message. */
export const MAX_INBOUND = 25 * 1024 * 1024;

/** Read one message: raw buffered once, parsed, then through `Inbound`. Throws `Bad` on a wrong shape. */
export async function readInbound(m: InboundMessage): Promise<Inbound> {
  const raw = await new Response(m.raw).arrayBuffer();
  if (raw.byteLength > MAX_INBOUND) throw new Bad(`a message up to ${MAX_INBOUND} bytes`, ["raw"]);
  const p = await PostalMime.parse(raw);
  return Inbound({
    from: m.from, to: m.to, subject: p.subject, text: p.text, html: p.html,
    name: p.from?.name || undefined, messageId: p.messageId, inReplyTo: p.inReplyTo,
  });
}

/**
 * The Worker's `email` export. Each message is read and checked once; a wrong one is refused (setReject, logged)
 * before `handle` sees it. An error `handle` throws is the Worker's, as on the edge: the message is not delivered.
 */
export function onEmail<E>(handle: (mail: Inbound, env: E, message: InboundMessage) => unknown) {
  return async (message: InboundMessage, env: E): Promise<void> => {
    let mail: Inbound;
    try { mail = await readInbound(message); } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      console.error(`[mail] refused inbound from ${String(message.from).slice(0, 254)}: ${why}`);
      message.setReject(`not accepted: ${why}`.slice(0, 500));
      return;
    }
    await handle(mail, env, message);
  };
}
