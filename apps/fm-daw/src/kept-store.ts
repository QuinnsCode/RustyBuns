// Pedal boards, speaker stacks and sets on a person's Profile (#6741), shaped like design-store.ts: the same Durable
// Object, the same token check, one function for every kind. One item a request, so two devices never overwrite each other's.
import { check } from "@rustybuns/util/guard";
import { json, privateJson } from "@rustybuns/util/http";
import { putDesign } from "./studio/designs.ts";
import { KEPT_BYTES, KEPT_MAX, ONE, REPLY, type Item, type Kind } from "./kept.ts";
import type { Storage } from "./party-store.ts";

/** `/<kind>` for one person: GET them all, PUT one, DELETE `?id=`. Each answers with the list as it now is. */
export async function keptStore(storage: Storage, req: Request, kind: Kind): Promise<Response> {
  let body: unknown;
  if (req.method === "PUT") {
    const text = await req.text();
    if (text.length > KEPT_BYTES) return json({ error: "too big" }, 413);
    try { body = JSON.parse(text); } catch { return json({ error: "not JSON" }, 400); }
  }
  let list = check(REPLY[kind], await storage.get(kind)) ?? [];
  if (req.method === "PUT") {
    const item = check(ONE[kind], body);
    if (!item) return json({ error: `that isn't a kept ${kind} item` }, 400);
    const next = putDesign(list, item, KEPT_MAX);
    if (!next) return json({ error: "full" }, 409);
    await storage.put(kind, list = next);
  } else if (req.method === "DELETE") {
    const id = new URL(req.url).searchParams.get("id");
    await storage.put(kind, list = list.filter((d) => d.id !== id));
  } else if (req.method !== "GET") return json({ error: "GET, PUT or DELETE" }, 405);
  return privateJson(list satisfies Item<unknown>[]);
}
