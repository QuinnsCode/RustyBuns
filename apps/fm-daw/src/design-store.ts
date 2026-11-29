// A person's own designs on their account (#6623), in the same Durable Object as their parties and Stage Builder builds
// (party-store.ts), behind the same token check. One design a request, so two devices never overwrite each other's.
import { check } from "@rustybuns/util/guard";
import { json, privateJson } from "@rustybuns/util/http";
import { Design, DESIGN_MAX, MAX_MY_DESIGNS, putDesign, sanitizeDesigns } from "./studio/designs.ts";
import type { Storage } from "./party-store.ts";

/** `/designs` for one person: GET them all, PUT one, DELETE `?id=`. Each answers with the list as it now is. */
export async function designStore(storage: Storage, req: Request): Promise<Response> {
  let body: unknown;
  if (req.method === "PUT") {
    const text = await req.text();
    if (text.length > DESIGN_MAX) return json({ error: "too big" }, 413);
    try { body = JSON.parse(text); } catch { return json({ error: "not JSON" }, 400); }
  }
  // the body is read first: nothing else lands between this read and the write below
  let designs = sanitizeDesigns(await storage.get("designs"));
  if (req.method === "PUT") {
    const design = check(Design, body);
    if (!design) return json({ error: "that isn't a design" }, 400);
    const next = putDesign(designs, design, MAX_MY_DESIGNS);
    if (!next) return json({ error: "your designs are full" }, 409);
    await storage.put("designs", designs = next);
  } else if (req.method === "DELETE") {
    const id = new URL(req.url).searchParams.get("id");
    await storage.put("designs", designs = designs.filter((d) => d.id !== id));
  } else if (req.method !== "GET") return json({ error: "GET, PUT or DELETE" }, 405);
  return privateJson(designs);
}
