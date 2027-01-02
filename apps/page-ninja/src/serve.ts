// The page with the link box, the game as one script, and a link fetched as a copy to play on. Only this computer's own
// page may ask for a copy: it is a local tool, not a proxy for the web.
import { esc } from "@rustybuns/util";
import { PORTS } from "@rustybuns/util/ports";
import index from "../index.html";

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/, BIG = 12_000_000;
const html = (body: string | ArrayBuffer, status: number, more: Record<string, string> = {}) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...more } });
const sorry = (why: string) => html(`<!doctype html><title>No page</title><body style="font:16px ui-monospace,monospace;padding:3rem">${esc(why)}</body>`, 502);

/** The game, bundled for a page that isn't ours. */
async function bundle(): Promise<string> {
  const out = await Bun.build({ entrypoints: [`${import.meta.dir}/play.ts`], target: "browser", format: "iife", minify: true });
  return out.outputs[0]!.text();
}

/**
 * A copy of `bytes` from `url` to play on: its words and styles, none of its scripts, and the game at the end. The
 * answer is sandboxed, so nothing in it can reach this computer's own pages.
 */
export async function playable(bytes: ArrayBuffer, url: string, self: string, type = "text/html; charset=utf-8"): Promise<Response> {
  let base = url, based = false;
  await new HTMLRewriter().on("base[href]", { element(e) { const to = URL.parse(e.getAttribute("href") ?? "", url); if (to) base = to.href; } }).transform(new Response(bytes)).arrayBuffer();
  const tag = `<base href="${esc(base)}">`;
  const page = await new HTMLRewriter()
    .on("script, base, meta[http-equiv], iframe, object, embed, link[rel=preload][as=script], link[rel=modulepreload]", { element(e) { e.remove(); } })
    .on("*", { element(e) { if (based || e.tagName === "html") return; based = true; if (e.tagName === "head") e.prepend(tag, { html: true }); else e.before(tag, { html: true }); } })
    .onDocument({ end(e) { e.append(`<script src="${self}/play.js"></script>`, { html: true }); } })
    .transform(new Response(bytes)).arrayBuffer();
  return html(page, 200, { "content-type": type, "content-security-policy": `sandbox allow-scripts; script-src ${self}/play.js; object-src 'none'; frame-src 'none'; form-action 'none'` });
}

/** Pages fetched in the last few minutes, so going again does not ask the site again. */
const copies = new Map<string, { at: number; bytes: ArrayBuffer; from: string; type: string }>();

async function copy(req: Request): Promise<Response> {
  const host = req.headers.get("host") ?? "", site = req.headers.get("sec-fetch-site");
  if (!LOCAL.test(host) || (site && site !== "same-origin" && site !== "none")) return new Response("Only this computer's own page can ask for a copy", { status: 403 });
  const url = URL.parse(new URL(req.url).searchParams.get("url") ?? "");
  if (!url || !/^https?:$/.test(url.protocol)) return sorry("That is not a web link.");
  const self = `http://${host}`, kept = copies.get(url.href);
  if (kept && Date.now() - kept.at < 300_000) return playable(kept.bytes, kept.from, self, kept.type);
  try {
    // A busy site may leave one request hanging; a second usually gets through.
    const ask = async () => {
      const got = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; page-ninja)" } });
      return { got, bytes: await got.arrayBuffer() };
    };
    const { got, bytes } = await ask().catch(ask), type = got.headers.get("content-type") ?? "";
    if (!got.ok) return sorry(`${url.host} answered ${got.status}. Try the bookmark on that page instead.`);
    if (!type.includes("html")) return sorry("That link is not a web page.");
    if (bytes.byteLength > BIG) return sorry("That page is too big.");
    const from = got.url || url.href;
    for (const old of copies.keys()) if (copies.size >= 8) copies.delete(old);
    copies.set(url.href, { at: Date.now(), bytes, from, type });
    return await playable(bytes, from, self, type);
  } catch { return sorry(`${url.host} did not answer.`); }
}

export const serve = (port: number) => Bun.serve({
  port, hostname: "127.0.0.1", idleTimeout: 30,
  routes: {
    "/": index,
    "/play.js": async () => new Response(await bundle(), { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" } }),
    "/page": copy,
  },
  fetch: () => new Response("Not here", { status: 404 }),
});

if (import.meta.main) console.log(`Page Ninja: ${serve(PORTS.pageNinja).url}`);
