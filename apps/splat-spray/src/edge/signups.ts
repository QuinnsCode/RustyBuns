// The sign-up list for people who own a place worth scanning (the real-places scanning game). One Durable Object holds
// it, a row per email (signing up again with the same email just updates the place), capped so nobody can fill it.
import { check } from "@rustybuns/util/guard";
import { json, parseJson } from "@rustybuns/util/http";
import { SpotSignup } from "../api.ts";

export const MAX_SIGNUPS = 5000;
/** A sign-up is three short fields; a body past this is refused before it is all read. */
export const MAX_BODY = 4096;

interface Store { get(k: string): Promise<unknown>; put(k: string, v: unknown): Promise<void>; list(o: { prefix: string; limit: number }): Promise<Map<string, unknown>> }

/** The body as text, or null once it passes `max` bytes: the stream is cancelled there, so a huge body is never held whole. */
async function readCapped(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  if (!req.body) return "";
  const reader = req.body.getReader(), dec = new TextDecoder();
  let text = "", bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + dec.decode();
    bytes += value.byteLength;
    if (bytes > max) { await reader.cancel().catch(() => {}); return null; }
    text += dec.decode(value, { stream: true });
  }
}

export class Signups {
  constructor(private ctx: { storage: Store }) {}
  async fetch(req: Request): Promise<Response> {
    if (req.method !== "POST") return new Response("post only", { status: 405 });
    const text = await readCapped(req, MAX_BODY);
    if (text === null) return json({ error: "that sign-up is too long" }, 413);
    const got = check(SpotSignup, parseJson(text));
    if (!got) return json({ error: "need a real email and a place" }, 400);
    const key = `s:${got.email.toLowerCase()}`;
    const { storage } = this.ctx;
    if (!(await storage.get(key)) && (await storage.list({ prefix: "s:", limit: MAX_SIGNUPS })).size >= MAX_SIGNUPS) return json({ error: "the list is full for now" }, 503);
    await storage.put(key, { ...got, at: Date.now() });
    return json({ ok: true });
  }
}
