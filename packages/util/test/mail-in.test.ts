import { expect, test } from "bun:test";
import { onEmail, type Inbound, type InboundMessage } from "../src/mail-in.ts";

/** What Email Routing hands email(): an envelope, the raw MIME as a stream (it reads once), and setReject. */
function message(from: string, to: string, eml: string) {
  const out = { rejected: "" };
  const m: InboundMessage = { from, to, raw: new Response(eml).body!, setReject: (r) => { out.rejected = r; } };
  return { m, out };
}

const eml = [
  "From: Ada Lovelace <ada@example.com>",
  "To: support@app.example.com",
  "Subject: =?utf-8?Q?Caf=C3=A9_order?=",
  "Message-ID: <1@example.com>",
  "Content-Type: multipart/alternative; boundary=b",
  "",
  "--b",
  "Content-Type: text/plain; charset=utf-8",
  "",
  "Where is my order?",
  "--b",
  "Content-Type: text/html; charset=utf-8",
  "",
  "<p>Where is my order?</p>",
  "--b--",
  "",
].join("\r\n");

test("an inbound message reaches the handler parsed: envelope, decoded subject, text and html", async () => {
  const got: Inbound[] = [];
  const email = onEmail<{ tag: string }>((mail, env) => { got.push(mail); expect(env.tag).toBe("env"); });
  const { m, out } = message("ada@example.com", "support@app.example.com", eml);
  await email(m, { tag: "env" });
  expect(out.rejected).toBe("");
  expect(got).toHaveLength(1);
  expect(got[0]).toMatchObject({ from: "ada@example.com", to: "support@app.example.com", subject: "Café order", name: "Ada Lovelace", messageId: "<1@example.com>" });
  expect(got[0]!.text.trim()).toBe("Where is my order?");
  expect(got[0]!.html?.trim()).toBe("<p>Where is my order?</p>");
});

test("a message of the wrong shape is refused with setReject and never reaches the handler", async () => {
  let called = false;
  const email = onEmail(() => { called = true; });
  const { m, out } = message("not an address", "support@app.example.com", eml);
  await email(m, {});
  expect(called).toBe(false);
  expect(out.rejected).toBe("not accepted: from: text in the right form");
});
