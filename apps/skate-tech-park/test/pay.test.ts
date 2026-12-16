// The Stripe side: a purchase counts only from a correctly signed "paid" webhook, priced by the catalog and not the page.
import { expect, test } from "bun:test";
import { Purchases, handlePay, type PayEnv } from "../src/edge/pay.ts";
import { priceOf } from "../src/shop.ts";
import { signStripe } from "@rustybuns/util/stripe";

const SECRET = "whsec_test", UID = "player-abcdef12";

function env(): PayEnv & { stores: Map<string, Map<string, unknown>> } {
  const stores = new Map<string, Map<string, unknown>>();
  return {
    stores, STRIPE_SECRET_KEY: "sk_test", STRIPE_WEBHOOK_SECRET: SECRET,
    PURCHASES: {
      idFromName: (n) => n,
      get: (id) => {
        const m = stores.get(id as string) ?? new Map();
        stores.set(id as string, m);
        const p = new Purchases({ storage: { get: async (k) => m.get(k), put: async (k, v) => void m.set(k, v) } }, {});
        return { fetch: (r) => p.fetch(r) };
      },
    },
  };
}
const sign = (body: string, t = Date.now()) => signStripe(body, SECRET, t);
const call = async (e: PayEnv, path: string, init?: RequestInit) => (await handlePay(new Request("https://x" + path, init), e, new URL("https://x" + path)))!;
const paid = (item: string, status = "paid") => JSON.stringify({ type: "checkout.session.completed", data: { object: { payment_status: status, client_reference_id: UID, metadata: { item } } } });
const owned = async (e: PayEnv) => ((await (await call(e, `/api/owned?uid=${UID}`)).json()) as { owned: string[] }).owned;

test("a signed paid webhook unlocks the item; unsigned, stale, unpaid or unpriced ones do not", async () => {
  const e = env();
  const hook = async (body: string, sig: string | null) => (await call(e, "/api/stripe-webhook", { method: "POST", body, headers: sig ? { "Stripe-Signature": sig } : {} })).status;
  const good = paid("trucks:gold");
  expect(await hook(good, null)).toBe(400);
  expect(await hook(good, await sign(good + " "))).toBe(400);
  expect(await hook(good, await sign(good, Date.now() - 3_600_000))).toBe(400);
  expect(await owned(e)).toEqual([]);
  expect(await hook(paid("trucks:gold", "unpaid"), await sign(paid("trucks:gold", "unpaid")))).toBe(200);
  expect(await hook(paid("deck:sunset"), await sign(paid("deck:sunset")))).toBe(200); // free: nothing to record
  expect(await owned(e)).toEqual([]);
  expect(await hook(good, await sign(good))).toBe(200);
  expect(await owned(e)).toEqual(["trucks:gold"]);
});

test("checkout refuses free or unknown items and unset payments, and asks Stripe for the catalog price", async () => {
  const e = env();
  const post = (item: string, env: PayEnv = e) => call(env, "/api/checkout", { method: "POST", body: JSON.stringify({ uid: UID, item }) });
  expect((await post("deck:sunset")).status).toBe(400);
  expect((await post("nope:x")).status).toBe(400);
  expect((await post("trucks:gold", { ...e, STRIPE_SECRET_KEY: undefined })).status).toBe(501);
  const real = globalThis.fetch;
  let sent = "";
  globalThis.fetch = (async (_u: unknown, init: RequestInit) => ((sent = String(init.body)), Response.json({ url: "https://checkout.stripe.test/s" }))) as typeof fetch;
  try {
    const res = await post("trucks:gold");
    expect(await res.json()).toEqual({ url: "https://checkout.stripe.test/s" });
    expect(new URLSearchParams(sent).get("line_items[0][price_data][unit_amount]")).toBe(String(priceOf({ part: "trucks", id: "gold" })));
    expect(new URLSearchParams(sent).get("client_reference_id")).toBe(UID);
  } finally { globalThis.fetch = real; }
});

test("an item named after the catalog's prototype is refused, not a crash", async () => {
  const e = env();
  for (const item of ["constructor:x", "__proto__:x", "toString:x", "hasOwnProperty:x"]) {
    const res = await call(e, "/api/checkout", { method: "POST", body: JSON.stringify({ uid: UID, item }) });
    expect(res.status).toBe(400);
  }
});

test("one address gets ten checkouts a minute, so a script can't spin Stripe sessions on the owner's key", async () => {
  const e = env();
  const real = globalThis.fetch;
  let sessions = 0;
  const stripe = async (..._: Parameters<typeof fetch>) => (sessions++, Response.json({ url: "https://checkout.stripe.test/s" }));
  globalThis.fetch = Object.assign(stripe, { preconnect: () => {} });
  const post = (ip: string) => call(e, "/api/checkout", { method: "POST", body: JSON.stringify({ uid: UID, item: "trucks:gold" }), headers: { "CF-Connecting-IP": ip } });
  try {
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await post("203.0.113.7")).status);
    expect(codes.filter((c) => c === 200)).toHaveLength(10);
    expect(codes.at(-1)).toBe(429);
    expect(sessions).toBe(10);
    expect((await post("203.0.113.8")).status).toBe(200); // someone else is still served
  } finally { globalThis.fetch = real; }
});
