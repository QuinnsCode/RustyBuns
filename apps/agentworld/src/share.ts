// What a room shows the outside world: its latest picture (`PUT` and `GET /api/r/<room>/picture`), its view link
// (`/v/<view>`, which can look and nothing else, and can be turned off) and the link preview tags on its pages. No platform here, as in relay.ts: the Worker (edge/worker.ts, the picture in the Room
// Durable Object's storage) and the local dev server (scripts/dev.ts, in memory) both use it.
import { esc } from "@rustybuns/util";
import { json } from "@rustybuns/util/http";
import { obj, str, type Of } from "@rustybuns/util/guard";
import type { Kv } from "./galaxy.ts";
import { TokenBucket } from "@rustybuns/util/limits";
import { fromPage } from "./relay.ts";
import { PICTURE_DUE } from "./saved.ts";
import { ROOM } from "./tools.ts";

export const PICTURE_MAX = 150_000;
/** The picture of a room that has none, and of the main page: `bun scripts/og.ts` makes it. */
export const DEFAULT_PICTURE = "/og.jpg";

/** Where one room's picture is kept. */
export interface Pictures {
  get(): Promise<Uint8Array<ArrayBuffer> | undefined>;
  put(bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  /** Whether a build made with no page open came after the latest picture (home.ts marks it, `put` clears it). */
  due(): Promise<boolean>;
}

/** A room's pictures: the bytes where `bytes` keeps them, whether one is due in the room's `kv`. */
export const roomPictures = (bytes: Pick<Pictures, "get" | "put">, kv: Kv): Pictures => ({
  get: () => bytes.get(),
  put: async (b) => { await bytes.put(b); await kv.delete([PICTURE_DUE]); },
  due: async () => (await kv.get([PICTURE_DUE])).get(PICTURE_DUE) === true,
});

/** Set by viewHttp on a picture a view link's page sends. Sent from outside it only narrows what is taken. */
const FROM_VIEW = "x-agentworld-view";

/** One room's allowance of uploads: the page sends one per quiet write. */
export const pictureBucket = () => new TokenBucket(0.5, 10, Date.now());

export async function pictureHttp(req: Request, pictures: Pictures, bucket: TokenBucket): Promise<Response> {
  if (req.method === "GET" || req.method === "HEAD") {
    const bytes = await pictures.get();
    if (!bytes) return json({ error: "this world has no picture yet" }, 404);
    return new Response(req.method === "HEAD" ? null : bytes, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=60", "x-content-type-options": "nosniff" } });
  }
  if (req.method !== "PUT") return json({ error: "GET the picture, or PUT it" }, 405);
  if (!fromPage(req)) return json({ error: "only this site's page may set the picture" }, 403);
  // A view link's page only fills in for a build made with the page closed: one picture per such build.
  if (req.headers.has(FROM_VIEW) && !(await pictures.due())) return json({ ok: true, kept: false });
  if (!bucket.take(Date.now())) return json({ error: "too many pictures: wait a moment" }, 429);
  const tooBig = () => json({ error: `a picture is ${PICTURE_MAX / 1000} KB at most` }, 413);
  if (Number(req.headers.get("content-length")) > PICTURE_MAX) return tooBig();
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > PICTURE_MAX) return tooBig();
  if (req.headers.get("content-type") !== "image/jpeg" || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return json({ error: "send a JPEG, as image/jpeg" }, 415);
  await pictures.put(bytes);
  return json({ ok: true });
}

/** A world's public name. It is not the room's: the room's link is its key, and a view link only looks. */
export const VIEW = /^[a-z0-9]{16}$/;
/** What `POST /api/r/<room>/share` answers. */
export const Shared = obj({ view: str(16, { re: VIEW }) });
export type Shared = Of<typeof Shared>;
const newView = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");

/** `POST /api/r/<room>/share`: this room's view name, made the first time. `keep` remembers which room it is.
 *  `DELETE` turns it off (`drop` forgets both ways): its link finds no world, and the next POST makes a new one. */
export async function shareHttp(req: Request, had: () => Promise<string | undefined>, keep: (view: string) => Promise<void>, drop: (view: string) => Promise<void>): Promise<Response> {
  if (req.method !== "POST" && req.method !== "DELETE") return json({ error: "POST to get the view link, DELETE to turn it off" }, 405);
  if (!fromPage(req)) return json({ error: "only this site's page may share the world" }, 403);
  let view = await had();
  if (req.method === "DELETE") {
    if (view) await drop(view);
    return json({ ok: true, off: view !== undefined });
  }
  if (!view) await keep(view = newView());
  return json({ view } satisfies Shared);
}

/** `/api/view/<view>/world`, `/picture` and `/files/<name>`: reads, passed on to the room that `of` names. The one
 *  write is the picture, which the room takes only when one is due (pictureHttp). Nothing else of a room is reachable,
 *  and the room's name never comes back. `ask` sends `init` to the room's `/api/r/<room><rest>`. */
export async function viewHttp(req: Request, of: (view: string) => Promise<string | undefined>, ask: (room: string, rest: string, init: RequestInit) => Response | Promise<Response>): Promise<Response> {
  const [, view, rest] = new URL(req.url).pathname.match(/^\/api\/view\/([^/]+)(\/world|\/picture|\/files\/[^/]+)$/) ?? [];
  if (!view || !rest || !VIEW.test(view)) return json({ error: "a view link reads /world, /picture and /files/<name>" }, 404);
  const put = req.method === "PUT" && rest === "/picture";
  if (req.method !== "GET" && req.method !== "HEAD" && !put) return json({ error: "a view link only looks" }, 405);
  const room = await of(view);
  if (!room) return json({ error: "no world at this link" }, 404);
  if (!put) return ask(room, rest, { method: req.method });
  if (Number(req.headers.get("content-length")) > PICTURE_MAX) return json({ error: `a picture is ${PICTURE_MAX / 1000} KB at most` }, 413);
  const headers = { origin: req.headers.get("origin") ?? "", "content-type": req.headers.get("content-type") ?? "", [FROM_VIEW]: "1" };
  return ask(room, rest, { method: "PUT", headers, body: await req.arrayBuffer() });
}

/** The page served at `url` (`/`, `/r/<room>` or `/v/<view>`) with its link preview in the head: that world's picture
 *  when it `has` one, else the default. Anything but HTML passes as it is. */
export async function withCard(page: Response, url: URL, has: (picture: string) => Promise<boolean>): Promise<Response> {
  if (!page.headers.get("content-type")?.includes("text/html")) return page;
  const [, kind, id = ""] = url.pathname.match(/^\/(r|v)\/([^/]+)\/?$/) ?? [];
  const picture = kind === "r" && ROOM.test(id) ? `/api/r/${id}/picture` : kind === "v" && VIEW.test(id) ? `/api/view/${id}/picture` : null;
  const image = picture && await has(picture) ? picture : DEFAULT_PICTURE;
  const meta = (key: "property" | "name", name: string, content: string) => `<meta ${key}="${name}" content="${esc(content)}">`;
  const tags = [
    meta("property", "og:title", kind === "v" ? "Come see my world" : "Agent World"),
    meta("property", "og:description", kind === "v" ? "An AI built this world in Agent World." : "Your AI writes your world. You watch it light up."),
    meta("property", "og:image", `${url.origin}${image}`),
    meta("name", "twitter:card", "summary_large_image"),
  ].join("");
  const headers = new Headers(page.headers);
  // The tags change when the picture first arrives, so the file's own validator no longer holds.
  headers.delete("etag");
  headers.delete("content-length");
  return new HTMLRewriter().on("head", { element(head) { head.append(tags, { html: true }); } })
    .transform(new Response(page.body, { status: page.status, headers }));
}
