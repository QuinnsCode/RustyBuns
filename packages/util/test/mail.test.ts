import { expect, test } from "bun:test";
import { linkMail, Mail, sendMail, type MailBinding } from "../src/mail.ts";

/** A stand-in for the send_email binding: what it was handed, read back through the same guard. */
function fake() {
  const sent: (Mail & { from: { email: string; name?: string } })[] = [];
  const EMAIL: MailBinding = { send: async (m) => { sent.push({ ...Mail(m), from: m.from }); } };
  return { env: { EMAIL, EMAIL_FROM: "no-reply@example.com" }, sent };
}

test("a reset link goes out from EMAIL_FROM, its link escaped in the HTML", async () => {
  const { env, sent } = fake();
  const link = "https://app.example.com/reset?token=a&b=<x>";
  expect(await sendMail(env, linkMail("ada@example.com", "Reset your password", ["Open this link:"], link, { name: "qCRM" }))).toBe("");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ from: { email: "no-reply@example.com", name: "qCRM" }, to: "ada@example.com", subject: "Reset your password" });
  expect(sent[0]!.text).toContain(link);
  expect(sent[0]!.html).toContain("token=a&#38;b=&#60;x&#62;");
});

test("a message of the wrong shape, or no binding, sends nothing and says why", async () => {
  const { env, sent } = fake();
  expect(await sendMail(env, { to: "two@a.com, three@b.com", subject: "hi", text: "x" })).toBe("bad message: to: text in the right form");
  expect(await sendMail(env, { to: "ada@example.com", text: "no subject" })).toStartWith("bad message: subject");
  expect(await sendMail({}, linkMail("ada@example.com", "hi", ["x"], "https://x"))).toStartWith("no EMAIL binding");
  expect(sent).toHaveLength(0);
});
