// The sealed frame a world runs in, the way codeSplitter runs a person's page: index.html with its own files put
// inline, a Content-Security-Policy first (libraries from four CDNs only; no fetch, sockets or forms), and a small
// reporter that tells the page what went wrong in there (errors, blocked loads), which page_read hands the agent.
// The frame is `sandbox="allow-scripts"` with no same-origin: an opaque origin, so no cookies, storage or reach into
// this page. Pure strings here (no DOM), so the Worker could serve the same document later.
import { camera } from "./camera.ts";
import { KIT } from "./kit.ts";
import { KIT_LIBS } from "./kitLibs.ts";
import { isRecord } from "@rustybuns/util/guard";
import type { Page } from "./page.ts";
import type { Went } from "./play.ts";

/** A model's name among the files beside a world (files.ts): all a world may name when it asks the page for one. */
export const MODEL_NAME = /^[a-z0-9][a-z0-9_-]{0,40}\.glb$/;
/** Most files one room keeps. */
export const ROOM_FILES = 24;

/** Where a world may load libraries from, pinned versions being the author's job (as codeSplitter's LIBRARY_HOSTS). */
export const LIBRARY_HOSTS = ["https://esm.sh", "https://cdn.jsdelivr.net", "https://unpkg.com", "https://cdnjs.cloudflare.com"];

/** The frame's policy. `libs`: this app's own copies of the kit's libraries, each by its whole address, nothing else here. */
export const worldCsp = (libs: readonly string[] = []) => [
  "default-src 'none'",
  `script-src 'unsafe-inline' data: ${[...LIBRARY_HOSTS, ...libs].join(" ")}`,
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  "font-src data: https://fonts.gstatic.com",
  "img-src data: blob:",
  "media-src data: blob:",
  "connect-src data: blob:",
  "worker-src blob:",
  "form-action 'none'",
  "base-uri 'none'",
].join("; ");

/** What a world's frame says to the page, under this key: it started, it loaded, or something went wrong. */
export const SAID_KEY = "agentworld_world";

// Runs first in the frame. Errors with the file they came from (each file carries a sourceURL, which a module's
// syntax error only has inside its data: URL), loads the frame wouldn't make, and console.error, each cut to a line.
const REPORTER = `(() => {
  const say = (kind, text) => { try { parent.postMessage({ ${SAID_KEY}: true, kind, text: String(text).slice(0, 400) }, "*"); } catch {} };
  say("start", "");
  addEventListener("load", () => say("loaded", ""));
  addEventListener("error", (e) => {
    if (e.target && e.target !== window) return say("error", "couldn't load " + (e.target.src || e.target.href || e.target.tagName));
    let f = e.filename;
    if (f && f.startsWith("data:")) f = decodeURIComponent(f).split("//# sourceURL=").pop();
    if (f && f.includes("://")) f = f.split("/").pop();
    const at = f ? " (" + f + ":" + e.lineno + ")" : "";
    say("error", (e.message || "error") + at);
  }, true);
  addEventListener("unhandledrejection", (e) => say("error", "unhandled: " + ((e.reason && e.reason.message) || e.reason)));
  addEventListener("securitypolicyviolation", (e) => say("blocked", e.blockedURI + " (" + e.effectiveDirective + ": the frame is sealed)"));
  const ce = console.error.bind(console);
  console.error = (...a) => { say("error", a.map(String).join(" ")); ce(...a); };
})();`;

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, "i"))?.[2] ?? null;
/** One of the world's own paths, from a name in index.html (`world.js`, `./world.js`), or null for anything else. */
const own = (files: Page["files"], dir: string, name: string): string | null => {
  if (/^[a-z]+:|^\/\//i.test(name)) return null;
  const parts = (name.startsWith("/") ? name.slice(1) : `${dir}${name}`).split("/");
  const out: string[] = [];
  for (const p of parts) { if (p === "..") out.pop(); else if (p !== "." && p !== "") out.push(p); }
  const path = out.join("/");
  return path in files ? path : null;
};
const dirOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "");
const safeIn = (text: string, tag: string) => text.replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`);

/** A module's imports of the world's own files, as bare `@world/<path>` names that the import map resolves. */
const bareImports = (files: Page["files"], from: string, text: string) =>
  text.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])([^"']+)\2/g, (m, lead: string, q: string, spec: string) => {
    const p = spec.startsWith(".") || spec.startsWith("/") ? own(files, dirOf(from), spec) : null;
    return p ? `${lead}${q}@world/${p}${q}` : m;
  });

/** A script as a `data:` URL named `path`: a document of its own, so an error's line is the file's line. */
const dataScript = (text: string, path: string) => `data:text/javascript;charset=utf-8,${encodeURIComponent(`${text}\n//# sourceURL=${path}`)}`;

/** The document the frame opens: index.html with its own scripts and styles carried in it, sealed and reporting. `origin`
 *  is the app's, whose copies of the kit's libraries it loads (kitLibs.ts); without one they come from esm.sh. */
export function worldDoc(page: Page, origin: string | undefined = globalThis.location?.origin): string {
  const files = page.files;
  const index = files["index.html"];
  if (index === undefined) return `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#05060f;color:#9aa0c4;font:14px ui-monospace,monospace;display:grid;place-items:center;height:100vh">No index.html yet: ask your AI to write one.`;
  const scripts = Object.keys(files).filter((p) => /\.m?js$/.test(p));
  const imports: Record<string, string> = Object.fromEntries(scripts.map((p) => [`@world/${p}`, dataScript(bareImports(files, p, files[p]!), p)]));
  // The kit's bare name has no extension, so no file of the world's (its own kit.js is `@world/kit.js`) can take it.
  imports["@world/kit"] = dataScript(KIT, "@world/kit");
  let html = index
    .replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs: string, body: string, at: number) => {
      const src = attr(attrs, "src");
      const type = attr(attrs, "type");
      if (type === "importmap") {
        // The world's own import map (three.js from a CDN, say) and the map of its files become one.
        try { const map: unknown = JSON.parse(body); const mine = typeof map === "object" && map !== null && "imports" in map && typeof map.imports === "object" ? map.imports : {}; Object.assign(imports, mine); } catch { /* a bad map: ours alone */ }
        return "";
      }
      const p = src === null ? null : own(files, "", src);
      const rest = attrs.replace(/\bsrc\s*=\s*(["']).*?\1/i, "");
      const js = type === null || /^(|(text|application)\/javascript)$/i.test(type);
      if (p === null) {
        if (src !== null || !body.trim() || !(js || type === "module")) return m;
        // index.html's own script, as a file named index.html whose code starts on its line there: an error's line is
        // index.html's line, whatever was carried in or taken out above it.
        const above = "\n".repeat(index.slice(0, at + m.indexOf(">") + 1).split("\n").length - 1);
        return `<script${rest} src="${dataScript(above + (type === "module" ? bareImports(files, "index.html", body) : body), "index.html")}"></script>`;
      }
      // A module imports its entry in the map, so a file that's also imported by another runs once, as on a server.
      if (type === "module" && `@world/${p}` in imports) return `<script${rest}>import ${safeIn(JSON.stringify(`@world/${p}`), "script")}</script>`;
      if (js) return `<script${rest} src="${dataScript(files[p]!, p)}"></script>`;
      // Any other type (a shader, a template) is text the world reads off the tag: it stays inline.
      return `<script${rest}>${safeIn(files[p]!, "script")}</script>`;
    })
    .replace(/<link\b[^>]*>/gi, (m) => {
      const href = attr(m, "href");
      const p = href === null || !/stylesheet/i.test(attr(m, "rel") ?? "") ? null : own(files, "", href);
      return p === null ? m : `<style>${safeIn(files[p]!, "style")}</style>`;
    });
  // Our copies stand in for their esm.sh addresses, whether a module names one or the world's own map does.
  const libs: Record<string, string> = origin ? Object.fromEntries(Object.entries(KIT_LIBS).map(([url, path]) => [url, origin + path])) : {};
  for (const [name, to] of Object.entries(imports)) imports[name] = libs[to] ?? to;
  const map = safeIn(JSON.stringify({ imports: { ...libs, ...imports } }), "script");
  const head = `<meta http-equiv="Content-Security-Policy" content="${worldCsp([...new Set(Object.values(libs))])}"><script>${REPORTER}\n${camera(SAID_KEY)}</script><script type="importmap">${map}</script>`;
  // First in the document, so nothing of the world's runs before the policy and the reporter.
  const doctype = html.match(/^\s*<!doctype[^>]*>/i)?.[0] ?? "";
  html = html.slice(doctype.length);
  return `${doctype || "<!doctype html>"}${head}${html}`;
}

/** The same document, come through a level's door (the kit's `level`): the level's own file runs in world.js's place, or
 *  world.js again when there is none, and the kit is told which level this is and the counters brought along. */
export function atLevel(doc: string, went: Went): string {
  const open = '<script type="importmap">', at = doc.indexOf(open), end = doc.indexOf("</script>", at);
  if (at < 0) return doc;
  const map: unknown = JSON.parse(doc.slice(at + open.length, end));
  const imports = isRecord(map) && isRecord(map.imports) ? map.imports : {};
  const file = imports[`@world/${went.to}.js`];
  if (file !== undefined) imports["@world/world.js"] = file;
  return `${doc.slice(0, at)}<script>globalThis.agentworld_went = ${safeIn(JSON.stringify(went), "script")}</script>${open}${safeIn(JSON.stringify({ imports }), "script")}${doc.slice(end)}`;
}
