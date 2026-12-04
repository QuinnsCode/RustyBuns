// One transactional email over Cloudflare Email Sending: the `send_email` binding a rustybuns.config.ts declares
// (`EMAIL: { type: "send_email", allowedSenderAddresses: [MAIL_FROM] }`), sent from the house sender MAIL_FROM unless the
// app sets EMAIL_FROM. Every app sends through `sendMail`, so no app rolls its own (#6964).
//
//   if (mailOn(env)) await sendMail(env, linkMail(user.email, "Reset your password", ["Open this link within the hour:"], url, { name: "qCRM" }));
//
// It never throws. "" when the binding took the message, else why not, in a line (and logged): no binding (dev and
// tests send nothing), a message of the wrong shape, or the binding's own error. A reset form answers the same
// whether the address has an account or not, so a failure must not reach the person who asked.

import { TOKENS } from "@rustybuns/ui";
import { esc } from "./index.ts";
import { check, obj, opt, str, type Of } from "./guard.ts";

/** One email address, as an envelope or a To field carries it. */
export const address = str(254, { min: 3, re: /^[^\s@<>,;]+@[^\s@<>,;]+$/ });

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

/** The house sender: every app's mail comes from it unless the app sets EMAIL_FROM (one of the binding's allowedSenderAddresses). */
export const MAIL_FROM = "no-reply@qntbr.com";

/** The env fields mail needs: the binding, and EMAIL_FROM when the app sends from its own address. */
export interface MailEnv { EMAIL?: MailBinding; EMAIL_FROM?: string }

/** The EMAIL binding is there: mail goes out. */
export const mailOn = (env: MailEnv) => !!env.EMAIL;

const T = (k: keyof typeof TOKENS) => TOKENS[k];

/**
 * The house account email: the app's name, a few lines, one orange button, a quiet footer. Ink on white in one
 * outlined card, inline styles only (mail clients drop <style>). Plain text carries the same words, the link on its own line.
 */
export function linkMail(to: string, subject: string, lines: string[], link: string, o: { foot?: string; name?: string; button?: string } = {}): Mail {
  const foot = o.foot ?? "If this wasn't you, ignore this email.";
  const button = o.button ?? subject;
  const font = `font-family:${T("--ui-font")};`;
  const p = (l: string) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:${T("--ui-ink")}">${esc(l)}</p>`;
  const html = [
    `<div style="background:${T("--ui-soft")};padding:24px 12px;${font}">`,
    `<div style="max-width:480px;margin:0 auto;background:${T("--ui-bg")};border:${T("--ui-border")} solid ${T("--ui-line")};border-radius:${T("--ui-radius")};padding:28px">`,
    o.name ? `<p style="margin:0 0 20px;font-size:14px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:${T("--ui-ink")}">${esc(o.name)}</p>` : "",
    lines.map(p).join(""),
    `<p style="margin:20px 0"><a href="${esc(link)}" style="display:inline-block;background:${T("--ui-accent")};color:${T("--ui-bg")};font-weight:800;font-size:16px;text-decoration:none;padding:12px 22px;border-radius:999px">${esc(button)}</a></p>`,
    `<p style="margin:0 0 4px;font-size:13px;color:${T("--ui-dim")}">Or open this link:</p>`,
    `<p style="margin:0 0 20px;font-size:13px;word-break:break-all"><a href="${esc(link)}" style="color:${T("--ui-accent")}">${esc(link)}</a></p>`,
    `<p style="margin:0;padding-top:16px;border-top:1px solid ${T("--ui-soft")};font-size:13px;color:${T("--ui-dim")}">${esc(foot)}</p>`,
    `</div></div>`,
  ].join("");
  const text = [...(o.name ? [o.name.toUpperCase(), ""] : []), ...lines, "", `${button}:`, link, "", "--", foot].join("\n");
  return { to, subject, ...(o.name ? { name: o.name } : {}), text, html };
}

const why = (s: string) => { console.error(`[mail] not sent: ${s}`); return s; };

/** Send one email. "" when it went, else why not. Never throws. */
export async function sendMail(env: MailEnv, msg: unknown): Promise<string> {
  if (!env.EMAIL) return why("no EMAIL binding (declare send_email in rustybuns.config.ts)");
  let m: Mail;
  try { m = Mail(msg); } catch (e) { return why(`bad message: ${e instanceof Error ? e.message : String(e)}`); }
  try {
    await env.EMAIL.send({ from: { email: env.EMAIL_FROM || MAIL_FROM, ...(m.name ? { name: m.name } : {}) }, to: m.to, subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}) });
    return "";
  } catch (e) {
    const code = check(obj({ code: str(64) }), e)?.code;
    return why(`${code ? `${code} ` : ""}${e instanceof Error ? e.message : String(e)}`.slice(0, 500));
  }
}
