// The Green Room's app column on the owner's account (src/green-room-layout.ts), in the same Durable Object as their
// parties and designs, behind the same token check: one small value, read whole and written whole.
import { check } from "@rustybuns/util/guard";
import { json, privateJson } from "@rustybuns/util/http";
import { Layout, LAYOUT_MAX, layoutOf } from "./green-room-layout.ts";
import type { Storage } from "./party-store.ts";

/** `/layout` (GET, PUT): the column as it now stands. */
export async function layoutStore(storage: Storage, req: Request): Promise<Response> {
  if (req.method === "GET") return privateJson(layoutOf(await storage.get("layout")));
  if (req.method !== "PUT") return json({ error: "GET or PUT" }, 405);
  const text = await req.text();
  if (text.length > LAYOUT_MAX) return json({ error: "too big" }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: "not JSON" }, 400); }
  const sent = check(Layout, body);
  if (!sent) return json({ error: "that isn't an app column" }, 400);
  const layout = layoutOf(sent);
  await storage.put("layout", layout);
  return privateJson(layout);
}
