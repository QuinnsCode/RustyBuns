// One transactional email over Cloudflare Email Sending: the `send_email` binding a rustybuns.config.ts declares
// (`EMAIL: { type: "send_email", allowedSenderAddresses: [from] }`), sent from EMAIL_FROM. Every app sends through
// `sendMail`, so no app rolls its own (#6964).
//
//   if (mailOn(env)) await sendMail(env, linkMail(user.email, "Reset your password", ["Open this link within the hour:"], url, { name: "qCRM" }));
//
// It never throws. "" when the binding took the message, else why not, in a line (and logged): no binding (dev and
// tests send nothing), a message of the wrong shape, or the binding's own error. A reset form answers the same
// whether the address has an account or not, so a failure must not reach the person who asked.

import { esc } from "./index.ts";
import { check, obj, opt, str, type Of } from "./guard.ts";

const address = str(254, { min: 3, re: /^[^\s@<>,;]+@[^\s@<>,;]+$/ });

/** One email to one person: what `sendMail` takes, and what a fake binding in a test reads back. `name` is the sender's name. */
export const Mail = obj({
  to: address,
  subject: str(200),
  text: str(100_000),
  html: opt(str(200_000)),
  name: opt(str(64)),
});
export type Mail = Of<typeof Mail>;

/** What the `send_email` binding takes (Email Sending's builder form, one recipient). */
export interface MailBinding {
  send(m: { from: { email: string; name?: string }; to: string; subject: string; text: string; html?: string }): Promise<unknown>;
}

/** The env fields mail needs: the binding and the address it sends from (one of its allowedSenderAddresses). */
export interface MailEnv { EMAIL?: MailBinding; EMAIL_FROM?: string }

/** EMAIL and EMAIL_FROM are both set: mail goes out. */
export const mailOn = (env: MailEnv) => !!(env.EMAIL && env.EMAIL_FROM);

/** The house account email: a few lines, the link, a quiet footer. Plain text and HTML, the same words. */
export function linkMail(to: string, subject: string, lines: string[], link: string, o: { foot?: string; name?: string } = {}): Mail {
  const foot = o.foot ?? "If this wasn't you, ignore this email.";
  return {
    to, subject, ...(o.name ? { name: o.name } : {}),
    text: [...lines, "", link, "", foot].join("\n"),
    html: `${lines.map((l) => `<p>${esc(l)}</p>`).join("")}<p><a href="${esc(link)}">${esc(link)}</a></p><p style="color:#57606a">${esc(foot)}</p>`,
  };
}

const why = (s: string) => { console.error(`[mail] not sent: ${s}`); return s; };

/** Send one email. "" when it went, else why not. Never throws. */
export async function sendMail(env: MailEnv, msg: unknown): Promise<string> {
  if (!env.EMAIL) return why("no EMAIL binding (declare send_email in rustybuns.config.ts)");
  if (!env.EMAIL_FROM) return why("no EMAIL_FROM");
  let m: Mail;
  try { m = Mail(msg); } catch (e) { return why(`bad message: ${e instanceof Error ? e.message : String(e)}`); }
  try {
    await env.EMAIL.send({ from: { email: env.EMAIL_FROM, ...(m.name ? { name: m.name } : {}) }, to: m.to, subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}) });
    return "";
  } catch (e) {
    const code = check(obj({ code: str(64) }), e)?.code;
    return why(`${code ? `${code} ` : ""}${e instanceof Error ? e.message : String(e)}`.slice(0, 500));
  }
}
