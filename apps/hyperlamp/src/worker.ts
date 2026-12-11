// The Hyper Lamp's only Worker code: the page itself (`/`) gets a random share card in its head, one of the jokes in
// scripts/og-phrases.json drawn to public/og/NNN.jpg, so every paste of the link can land a different one.
// Everything else (scripts, styles, the cards) is plain static assets with no Worker call.
import phrases from "../scripts/og-phrases.json";

type Env = { ASSETS: { fetch(req: Request): Promise<Response> } };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The page with the link preview for card `n` (0-based) in its head. Anything but HTML passes as it is. */
export function withCard(page: Response, origin: string, n: number): Response {
  if (!page.headers.get("content-type")?.includes("text/html")) return page;
  const i = Math.min(Math.max(Math.floor(n), 0), phrases.length - 1);
  const image = `${origin}/og/${String(i + 1).padStart(3, "0")}.jpg`;
  const meta = (key: "property" | "name", name: string, content: string) => `<meta ${key}="${name}" content="${esc(content)}">`;
  const tags = [
    meta("property", "og:type", "website"),
    meta("property", "og:title", "Hyper Lamp"),
    meta("property", "og:description", "512 lava lamps folded into a tesseract, and every wax bubble holds it again."),
    meta("property", "og:url", `${origin}/`),
    meta("property", "og:image", image),
    meta("property", "og:image:width", "1200"),
    meta("property", "og:image:height", "630"),
    meta("property", "og:image:alt", phrases[i]),
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:image", image),
  ].join("");
  const headers = new Headers(page.headers);
  // A different card each time, so no cache may keep one and the file's own validator no longer holds.
  headers.delete("etag");
  headers.delete("content-length");
  headers.set("cache-control", "no-cache");
  return new HTMLRewriter().on("head", { element(head) { head.append(tags, { html: true }); } })
    .transform(new Response(page.body, { status: page.status, headers }));
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const page = await env.ASSETS.fetch(req);
    if (url.pathname !== "/" && url.pathname !== "/index.html") return page;
    return withCard(page, url.origin, Math.random() * phrases.length);
  },
};
