// A store's wrapper around GeoBoxQ. `POST /pack` takes a Shopify cart (the `/cart.js` shape, or a draft order's
// line items), looks up each variant's size, asks GeoBoxQ's `POST /api/solve`, and answers in the store's own box ids.
// Config is env: STORE_BOXES (the store's box set), STORE_DIMS (variant id -> size), GEOBOXQ_URL, GEOBOXQ_KEY.

import { privateJson as json } from "@rustybuns/util/http";
import { arr, check, field, int, nul, num, obj, opt, or, raw, rec, str, type Of } from "@rustybuns/util/guard";

const Size = num(0, 1e7);
const StoreBox = obj({ id: str(500), name: str(500), l: Size, w: Size, h: Size });
export type StoreBox = Of<typeof StoreBox>;
const Dims = obj({ l: Size, w: Size, h: Size, wall: opt(Size) });
export type Dims = Of<typeof Dims>;
/** One cart line (`/cart.js` items or a draft order's line_items); a quantity past GeoBoxQ's 400 pieces is refused. */
const Line = obj({ variant_id: opt((v) => typeof v === "number" && Number.isSafeInteger(v) ? v : str(200)(v)), title: opt(str(1000, { min: 0 })), quantity: or(int(1, 400), 1) });
type Line = Of<typeof Line>;
const Cart = (v: unknown) => arr(Line, 400)(field(v, "items") ?? field(v, "line_items"));
/** What GeoBoxQ's `/api/solve` answers, as far as the wrapper reads it. */
const Solved = obj({ error: opt(str(2000)), fits: or((v) => v === true, false), box: opt(nul(obj({ index: int(0, 1000), fill: or(num(0, 1e9), 0) }))), tree: opt(raw) });
export interface Env {
  /** GeoBoxQ's Worker, when this one is on the same Cloudflare account and binds it (README): asked instead of GEOBOXQ_URL over the internet. */
  GEOBOXQ?: { fetch(url: string, init?: RequestInit): Promise<Response> };
  GEOBOXQ_URL?: string; GEOBOXQ_KEY?: string; STORE_BOXES?: string; STORE_DIMS?: string; fetch?: typeof fetch }


/** Cart lines to GeoBoxQ items. Variants with no size are returned apart: the store has to say how big they are. */
export function toItems(lines: Line[], dims: Record<string, Dims>) {
  const items: { name: string; l: number; w: number; h: number; qty: number; wall?: number }[] = [];
  const missing: string[] = [];
  for (const line of lines) {
    const id = String(line.variant_id ?? "");
    const d = Object.hasOwn(dims, id) ? dims[id] : undefined; // a variant id like "constructor" is not a size
    if (!d) { missing.push(line.title ?? id); continue; }
    items.push({ name: line.title ?? id, ...d, qty: line.quantity });
  }
  return { items, missing };
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(req.url);
  if (pathname === "/health") return json({ ok: true });
  if (pathname !== "/pack") return json({ error: "not found" }, 404);
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let cart: unknown, boxes: StoreBox[] | null, dims: Record<string, Dims> | null;
  try {
    cart = await req.json();
    boxes = check(arr(StoreBox, 30), JSON.parse(env.STORE_BOXES ?? "[]"));
    dims = check(rec(Dims, 100_000), JSON.parse(env.STORE_DIMS ?? "{}"));
  } catch { return json({ error: "body or store config is not JSON" }, 400); }
  if (!boxes || !dims) return json({ error: "STORE_BOXES or STORE_DIMS is not the shape the README gives" }, 500);
  const lines = check(Cart, cart);
  if (!lines) return json({ error: "send a Shopify cart: { items: [...] }, at most 400 lines of up to 400 each" }, 400);
  const { items, missing } = toItems(lines, dims);
  if (missing.length) return json({ error: "no size for these products", missing }, 422);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (env.GEOBOXQ_KEY) headers.authorization = `Bearer ${env.GEOBOXQ_KEY}`;
  const bound = env.GEOBOXQ, get = env.fetch ?? (bound ? (url: string, init?: RequestInit) => bound.fetch(url, init) : fetch);
  const res = await get(`${env.GEOBOXQ_URL ?? "https://geoboxq.qntbr.com"}/api/solve`, {
    method: "POST", headers, body: JSON.stringify({ boxes: boxes.map(({ name, l, w, h }) => ({ name, l, w, h })), items }),
  });
  const out = check(Solved, await res.json().catch(() => null)) ?? Solved({});
  if (!res.ok) return json({ error: out.error ?? "GeoBoxQ refused the cart" }, res.status === 401 ? 502 : res.status);
  const box = out.box ? boxes[out.box.index] ?? null : null;
  return json({ fits: out.fits, box: box && { id: box.id, name: box.name, fill: out.box?.fill ?? 0 }, tree: out.tree });
}

export default { fetch: (req: Request, env: Env) => handle(req, env) };
