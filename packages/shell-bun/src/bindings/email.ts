// Cloudflare Email Sending off the edge: send() delivers nowhere. Each message lands as an .eml
// file in the data dir (open it in any mail client) and a line on stdout, so a sign-in link or a
// receipt the app mails is still there to read. Same sender check as the edge's
// allowed_sender_addresses.

import { timingSafeEqual } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EmailMessage } from "../shims.ts";

/** The Email Sending builder form: env.EMAIL.send({ from, to, subject, text, html }). */
export interface EmailBuilder {
  from: string | { email: string; name?: string };
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string;
  headers?: Record<string, string>;
}

const addr = (a: string | { email: string; name?: string }) => typeof a === "string" ? a : a.email;
const list = (a: string | string[] | undefined) => a == null ? [] : Array.isArray(a) ? a : [a];

function compose(m: EmailBuilder): string {
  const from = typeof m.from === "string" ? m.from : m.from.name ? `${m.from.name} <${m.from.email}>` : m.from.email;
  const head: [string, string][] = [["From", from], ["To", list(m.to).join(", ")], ["Subject", m.subject], ["Date", new Date().toUTCString()], ["MIME-Version", "1.0"]];
  if (m.cc) head.push(["Cc", list(m.cc).join(", ")]);
  if (m.replyTo) head.push(["Reply-To", m.replyTo]);
  for (const [k, v] of Object.entries(m.headers ?? {})) head.push([k, v]);
  const lines = (h: [string, string][]) => h.map(([k, v]) => `${k}: ${v}`).join("\r\n");
  if (m.text != null && m.html != null) {
    const b = `rb-${crypto.randomUUID()}`;
    return `${lines([...head, ["Content-Type", `multipart/alternative; boundary="${b}"`]])}\r\n\r\n`
      + `--${b}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${m.text}\r\n`
      + `--${b}\r\nContent-Type: text/html; charset=utf-8\r\n\r\n${m.html}\r\n--${b}--\r\n`;
  }
  const type = m.html != null ? "text/html" : "text/plain";
  return `${lines([...head, ["Content-Type", `${type}; charset=utf-8`]])}\r\n\r\n${m.html ?? m.text ?? ""}\r\n`;
}

async function rawText(raw: EmailMessage["raw"]): Promise<string> {
  if (typeof raw === "string") return raw;
  return new Response(raw as BodyInit).text();
}

export class LocalSendEmail {
  constructor(readonly dir: string, readonly name = "EMAIL", readonly allowedSenderAddresses?: string[]) {}

  /** Writes the message to <dir>/<time>-<id>.eml and returns its id, as the edge returns a messageId. */
  async send(message: EmailMessage | EmailBuilder): Promise<{ messageId: string }> {
    const isRaw = message instanceof EmailMessage || "raw" in message;
    const from = isRaw ? (message as EmailMessage).from : addr((message as EmailBuilder).from);
    const to = isRaw ? [(message as EmailMessage).to] : [...list((message as EmailBuilder).to), ...list((message as EmailBuilder).cc), ...list((message as EmailBuilder).bcc)];
    if (this.allowedSenderAddresses?.length && !this.allowedSenderAddresses.includes(from))
      throw new Error(`${this.name}: ${from} isn't in allowed_sender_addresses`);
    const eml = isRaw ? await rawText((message as EmailMessage).raw) : compose(message as EmailBuilder);
    const messageId = crypto.randomUUID();
    mkdirSync(this.dir, { recursive: true });
    const file = join(this.dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${messageId.slice(0, 8)}.eml`);
    writeFileSync(file, eml);
    console.log(`[email] ${this.name}: ${from} -> ${to.join(", ")} (not sent; saved to ${file})`);
    return { messageId };
  }
}

export const sendEmail = (dir: string, name?: string, allowedSenderAddresses?: string[]) => new LocalSendEmail(dir, name, allowedSenderAddresses);

/** The local email(): what Email Routing hands the Worker, built from a POST. forward() and reply() deliver nowhere, as send() does. */
export interface LocalInbound {
  readonly from: string; readonly to: string; readonly raw: ReadableStream; readonly rawSize: number; readonly headers: Headers;
  setReject(reason: string): void; forward(rcptTo: string, headers?: Headers): Promise<void>; reply(message: EmailMessage): Promise<void>;
}

/** The header block of a raw message as Headers (folded lines joined), for message.headers. */
function rawHeaders(eml: string): Headers {
  const h = new Headers();
  const head = eml.split(/\r?\n\r?\n/, 1)[0]!.replace(/\r?\n[ \t]+/g, " ");
  for (const line of head.split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) try { h.append(line.slice(0, i).trim(), line.slice(i + 1).trim()); } catch {}
  }
  return h;
}

/**
 * Email Routing off the edge: `POST /__rb/email?from=a@x&to=b@y` with the raw message as its body runs the Worker's
 * email() as a routing rule would. 200 when it was taken, 422 with the reason when the Worker refused it
 * (setReject), 400 for a request with no envelope.
 *
 * `o.secret` is for a public host (a box), which has no host token: then the request must carry
 * `Authorization: Bearer <secret>`, and with no secret set (or one under 16 characters) the door isn't there (404). On the
 * edge only Email Routing can call email(); without this anyone online could hand the Worker a message "from" anyone.
 */
export async function inboundEmail(req: Request, email: ((m: LocalInbound, env: any, ctx: any) => unknown) | undefined, env: unknown, o: { secret?: string | null } = {}): Promise<Response> {
  if (o.secret !== undefined) {
    if (!o.secret || o.secret.length < 16) return new Response("not found", { status: 404 });
    const got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${o.secret}`);
    if (got.length !== want.length || !timingSafeEqual(got, want)) return new Response("Authorization: Bearer $RB_EMAIL_SECRET", { status: 401 });
  }
  if (req.method !== "POST") return new Response("POST the raw message, with ?from=&to=", { status: 405 });
  const q = new URL(req.url).searchParams, from = q.get("from") ?? "", to = q.get("to") ?? "";
  if (!from.includes("@") || !to.includes("@")) return new Response("from and to (?from=&to=) are the envelope, both addresses", { status: 400 });
  if (typeof email !== "function") return new Response("the Worker exports no email()", { status: 404 });
  const bytes = new Uint8Array(await req.arrayBuffer());
  let rejected = "";
  const message: LocalInbound = {
    from, to, rawSize: bytes.byteLength, headers: rawHeaders(new TextDecoder().decode(bytes.subarray(0, 64 * 1024))),
    raw: new Response(bytes).body!,
    setReject(reason) { rejected = String(reason) || "rejected"; },
    async forward(rcptTo) { console.log(`[email] ${to} forwarded to ${rcptTo} (not delivered off the edge)`); },
    async reply(m) { console.log(`[email] reply to ${m.to} (not delivered off the edge)`); },
  };
  await email(message, env, { waitUntil(p: Promise<unknown>) { p.catch(() => {}); }, passThroughOnException() {} });
  return rejected ? Response.json({ rejected }, { status: 422 }) : Response.json({ accepted: true });
}
