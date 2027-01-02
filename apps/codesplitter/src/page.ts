// Your page: a profile you rebuild however you like (#profile-page).
//
//   GET /api/users/:name/page[/path]   the page, served as a site: files from the public repo `page`
//                                      (index.html by default), else the HTML saved with PUT /api/me
//   POST /api/me/page/revert {to}       put the page back: to "hour" (as every file of it stood an hour ago) or
//                                      "default" (the starter world below, other files emptied). It is edits like
//                                      any other, so the log keeps what it replaced and "hour" again goes further back.
//
//   PUT /api/me/page/assets/:name       one binary file of the page (image, audio, model, font; up to 5 MB) into R2, served
//                                      at /api/users/:name/page/assets/:file under the same sandbox (needs LEVEL_CHUNKS).
//                                      R2 keeps each upload under its content hash, and assets.txt in the page repo says
//                                      which hash a name is, so the repo's history and revert cover these files too
//
// The page is the owner's own code, so it runs, but only in a box with nothing in it:
//   sandbox      the response's CSP carries `sandbox allow-scripts`, so it runs with an opaque origin even
//                when opened on its own: no cookies, no storage, no reach into the app or the API as anyone
//   no network   connect-src is 'self' (its own files); forms go nowhere; frames and plugins are off
//   code         scripts from the page's own files, inline, or a library CDN (three.js, htmx, ...)
//   data         only what a signed-out visitor sees (public repos), so the page can't carry a viewer's
//                private data off to its author through an image URL
// Files are read like any file in the repo: the lines of the file's Durable Object, as the public sees them
// (private lines come back blank). Text only; the repo is the page's storage, so its history, its line
// claims and its conflict handling are the page's too, and an agent edits it with the tools it has already.

import { esc } from "./util.ts";
import { fail, json, readBody, type Env, type R2Like } from "./env.ts";
import { docIn, toFile } from "./archive.ts";
import { FileDoc, FileReply, LogReply } from "./file-do.ts";
import { readJson } from "@rustybuns/util/http";
import { hex } from "@rustybuns/util/bytes";
import type { Op } from "./lines.ts";
import { repoRow, live } from "./repos.ts";
import { dropPrefix } from "./chunks.ts";
/** The public repo whose files are the page. */
export const PAGE_REPO = "page";

/** Where a page may load libraries from: pinned versions are the author's job. */
export const LIBRARY_HOSTS = ["https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com", "https://unpkg.com", "https://esm.sh"];

/** Sites that may show a profile page in a frame besides codeSplitter itself: Agent World (apps/agentworld),
 *  deployed and on this machine, which puts someone's page behind theirs. The page is public and runs in an opaque
 *  sandbox with no session, so a frame elsewhere sees nothing it couldn't fetch. */
export const PAGE_FRAMERS = ["https://agentworld.notryanquinn.workers.dev", "http://127.0.0.1:*", "http://localhost:*"];

/** A page loads images and media from outside only when its index.html says so with this tag; visitors are told. */
export const OUTSIDE_MEDIA = /<meta\s+name=["']codesplitter-outside-media["']\s+content=["']allow["']\s*\/?>/i;

const pageCsp = (outside: boolean) => [
  "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-pointer-lock",
  "default-src 'none'",
  `script-src 'self' 'unsafe-inline' ${LIBRARY_HOSTS.join(" ")}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob:${outside ? " https:" : ""}`,
  `media-src 'self' data: blob:${outside ? " https:" : ""}`,
  "connect-src 'self'",
  "worker-src blob:",
  "form-action 'none'",
  "base-uri 'self'",
  `frame-ancestors 'self' ${PAGE_FRAMERS.join(" ")}`,
].join("; ");

/** The default: a page's own files, uploads and data URLs only, so its script can't carry what it reads out in an image URL. */
export const PAGE_CSP = pageCsp(false);

const TYPES: Record<string, string> = {
  html: "text/html", htm: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json",
  svg: "image/svg+xml", txt: "text/plain", md: "text/plain", glsl: "text/plain", vert: "text/plain", frag: "text/plain", obj: "text/plain",
};

/** Binary files a page may carry in R2 (the repo is text only). */
const ASSET_TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", ico: "image/x-icon",
  mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", mp4: "video/mp4", webm: "video/webm",
  glb: "model/gltf-binary", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf",
};
export const ASSET_MAX = 5_000_000;
/** Asset names a page has at once, uploads R2 keeps per account (old versions too: at most 1 GB), and the text of one page file. */
export const ASSET_FILES = 50, ASSET_KEPT = 200, TEXT_MAX = 1_000_000;
/** The page repo's file that says which upload each asset name is: a line of "name sha256" each. */
export const ASSET_LIST = "assets.txt";
const assetKey = (owner: string, file: string) => `page/${owner}/${file}`;
/** Every upload an account's page has in R2, old versions too: gone with the account (privacy.ts). */
export const dropPageAssets = (bucket: R2Like, owner: string) => dropPrefix(bucket, assetKey(owner, ""));
const assetName = (file: string | undefined) => (file && /^[\w][\w.-]{0,79}$/.test(file) && ASSET_TYPES[file.split(".").pop()!.toLowerCase()] ? file : null);

/** A path inside the page, or null when it climbs out, hides, or is empty. `""` is the index. */
export function pagePath(rest: string[]): string | null {
  const path = rest.join("/") || "index.html";
  if (rest.some((s) => !s || s === "." || s === ".." || s.includes("\\") || s.startsWith("."))) return null;
  return path;
}

/** What a signed-out visitor may be told about the owner: their handle, bio and public repos. */
async function visible(env: Env, name: string) {
  const user = await env.DB.prepare("SELECT name, bio FROM users WHERE name = ?").bind(name).first<{ name: string; bio: string | null }>();
  const { results } = await env.DB.prepare(`SELECT name FROM repos WHERE owner = ? AND visibility = 'public' AND ${live()} ORDER BY created_at DESC`).bind(name, Date.now()).all<{ name: string }>();
  return { name, bio: user?.bio ?? "", repos: results.map((r) => r.name) };
}

/** A JSON block the page reads with JSON.parse(document.getElementById("profile").textContent). `<` is escaped so the data can't close it. */
export const dataBlock = (data: unknown) => `<script type="application/json" id="profile">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

/** The block goes inside <head> (else before </body>, else first), so a doctype stays first. */
export function withData(html: string, data: unknown) {
  const block = dataBlock(data), at = html.search(/<\/head\s*>/i);
  if (at >= 0) return html.slice(0, at) + block + html.slice(at);
  const end = html.search(/<\/body\s*>/i);
  return end >= 0 ? html.slice(0, end) + block + html.slice(end) : html + block;
}

/** Whether `name` has a page to show: HTML saved on the profile, or a public `page` repo. */
export async function hasPage(env: Env, name: string, themeHtml?: string | null) {
  if (themeHtml) return true;
  return (await repoRow(env, name, PAGE_REPO, "visibility", { liveAt: Date.now() }))?.visibility === "public";
}

/** The text of `path` in the public page repo, as the public sees it, or null when there is no such file. */
async function repoFile(env: Env, name: string, path: string) {
  if (!(await hasPage(env, name))) return null;
  const res = await toFile(env, name, PAGE_REPO, path, "anon", "file", { headers: { "x-codesplitter-crew": "0" } }).catch(() => null);
  if (!res?.ok) return null;
  const doc = await readJson(res, FileReply);
  return doc?.lines?.length ? doc.lines.map((l) => l.text).join("\n") : null;
}

/** Every public file of the page with the rev it is at, or "" when there is no page repo: the same string until a file changes. */
async function pageVersion(env: Env, name: string) {
  if (!(await hasPage(env, name))) return "";
  const { results } = await env.DB.prepare("SELECT path FROM files WHERE owner = ? AND repo = ? ORDER BY path").bind(name, PAGE_REPO).all<{ path: string }>();
  const revs = await Promise.all(results.map(async ({ path }) => {
    const res = await toFile(env, name, PAGE_REPO, path, "anon", "file", { headers: { "x-codesplitter-crew": "0" } }).catch(() => null);
    return `${path}:${res?.ok ? (await readJson(res, FileDoc))?.rev ?? 0 : 0}`;
  }));
  return revs.join(" ");
}

const OUTSIDE_NOTICE = `<div style="position:fixed;left:0;right:0;bottom:0;padding:4px 8px;font:12px system-ui;background:#000c;color:#fff;text-align:center;z-index:2147483647">This page loads images or media from other sites, which can see your address.</div>`;

const note = (text: string, status: number) => new Response(`<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light dark"><body style="font:14px system-ui;display:grid;place-items:center;height:100vh;margin:0;opacity:.6">${text}`, { status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": PAGE_CSP, "x-frame-options": "SAMEORIGIN" } });

/** Fetch destinations that run what they load. A page's sandboxed frame is cross-site to its own files, so only the app's origin is same-origin: a script tag injected there must not run a user's file as the app. */
const RUNS = new Set(["script", "worker", "sharedworker", "serviceworker", "audioworklet", "paintworklet"]);
export const runsAsApp = (req: Request) => req.headers.get("sec-fetch-site") === "same-origin" && RUNS.has(req.headers.get("sec-fetch-dest") ?? "");

/** A read of a page's file or asset, by anyone: GET /api/users/:name/page[/path]. */
export const isPageRead = (req: Request, p: string[]) => p[0] === "api" && p[1] === "users" && !!p[2] && p[3] === "page" && (req.method === "GET" || req.method === "HEAD");

/** A read of a game played from its repo (play.ts), by anyone: GET /api/repos/:o/:r/play[/path], its version, and the one its maker last said yes to. */
export const isPlayRead = (req: Request, p: string[]) => p[0] === "api" && p[1] === "repos" && !!p[2] && !!p[3] && (p[4] === "play" || p[4] === "play-before" || (p[4] === "play-version" && !p[5])) && (req.method === "GET" || req.method === "HEAD");

/**
 * With PAGES_ORIGIN set, pages live on a host of their own: scripts there share no origin, cookie or API with the app (#2292).
 * "pages" is a request to that host, which answers page reads and nothing else; a Response is a page read on the app's host sent over, or a 404.
 */
export function pagesHost(req: Request, env: Env, p: string[]): Response | "pages" | null {
  if (!env.PAGES_ORIGIN) return null;
  const url = new URL(req.url), pages = new URL(env.PAGES_ORIGIN);
  const play = isPlayRead(req, p);
  if (url.host === pages.host) return play || isPageRead(req, p) ? "pages" : new Response("not found", { status: 404 });
  if ((!play && !isPageRead(req, p)) || runsAsApp(req)) return null;
  // A game keeps the party its link names, and nothing else.
  if (play) {
    const kept = new URLSearchParams([...url.searchParams].filter(([k]) => k === "party" || k === "invite" || k === "source"));
    return Response.redirect(`${pages.origin}${url.pathname}${kept.size ? `?${kept}` : ""}`, 302);
  }
  // The query stays behind: a sign-in code sent to this page by mistake must not follow it to a host anyone writes scripts on (#3634).
  return Response.redirect(pages.origin + url.pathname, 302);
}

export async function pageRoutes(req: Request, env: Env, p: string[], user?: string | null, onPagesHost = false): Promise<Response | null> {
  if (p[1] === "me" && p[2] === "page" && p[3] === "revert" && !p[4] && req.method === "POST") {
    if (!user) return fail("SignInFirst", "sign in first");
    const b = await readBody<"to">(req);
    return revertPage(env, user, b.to);
  }
  if (p[1] === "me" && p[2] === "page" && !p[3] && req.method === "PUT") {
    if (!user) return fail("SignInFirst", "sign in first");
    const b = await readBody<"path" | "content">(req), path = pagePath(typeof b.path === "string" ? b.path.split("/") : [""]);
    if (!path || !TYPES[path.split(".").pop()!.toLowerCase()]) return fail("BadInput", `path: a text file of the page (${Object.keys(TYPES).join(", ")})`);
    if (typeof b.content !== "string") return fail("BadInput", "content: the file's whole text");
    if (b.content.length > TEXT_MAX) return fail("TooBig", `content: up to ${TEXT_MAX / 1e6} MB of text`);
    if (!(await hasPage(env, user))) return fail("NoPageRepo", "no page repo yet: make a public repo named page");
    return json({ path, changed: await setText(env, user, path, b.content) });
  }
  if (p[1] === "me" && p[2] === "page" && p[3] === "assets" && p[4] && !p[5] && req.method === "PUT") {
    if (!user) return fail("SignInFirst", "sign in first");
    const file = assetName(p[4]);
    if (!file) return fail("BadInput", `name: letters, digits, . _ -, ending in ${Object.keys(ASSET_TYPES).join(", ")}`);
    if (!env.LEVEL_CHUNKS) return fail("NoAssetStore", "binary files need R2, which this server has not got");
    if (!(await hasPage(env, user))) return fail("NoPageRepo", "no page repo yet: make a public repo named page");
    // Turn a big body away before reading it.
    if (Number(req.headers.get("content-length")) > ASSET_MAX) return fail("TooBig", `body: the file's bytes, up to ${ASSET_MAX / 1e6} MB`);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!bytes.length) return fail("BadInput", `body: the file's bytes, up to ${ASSET_MAX / 1e6} MB`);
    if (bytes.length > ASSET_MAX) return fail("TooBig", `body: the file's bytes, up to ${ASSET_MAX / 1e6} MB`);
    return putAsset(env, env.LEVEL_CHUNKS, user, file, bytes);
  }
  if (p[1] === "users" && p[2] && p[3] === "page" && p[4] === "assets" && p[5] && !p[6] && (req.method === "GET" || req.method === "HEAD")) {
    const file = assetName(p[5]);
    let obj = null;
    if (file && env.LEVEL_CHUNKS && (await hasPage(env, p[2]))) {
      // A name the list doesn't have may be an upload from before there was a list, kept under the name itself.
      const kept = assetList(((await repoFile(env, p[2], ASSET_LIST)) ?? "").split("\n")).get(file);
      obj = await env.LEVEL_CHUNKS.get(assetKey(p[2], kept ?? file));
    }
    if (!file || !obj) return fail("NoSuchFile", "no such file");
    return new Response(req.method === "HEAD" ? null : await obj.arrayBuffer(), { headers: {
      "content-type": ASSET_TYPES[file.split(".").pop()!.toLowerCase()], "content-security-policy": PAGE_CSP, "x-frame-options": "SAMEORIGIN",
      "cache-control": "no-cache", "access-control-allow-origin": "*", "x-content-type-options": "nosniff" } });
  }
  // GET /api/users/:name/page-version, changes whenever a file of the page does, so an open page knows when to reload.
  if (p[1] === "users" && p[2] && p[3] === "page-version" && !p[4] && req.method === "GET") return json({ version: await pageVersion(env, p[2]) });
  if (p[1] !== "users" || !p[2] || p[3] !== "page" || (req.method !== "GET" && req.method !== "HEAD")) return null;
  const name = p[2], path = pagePath(p.slice(4));
  if (!path) return fail("NoSuchFile", "no such file");
  const ext = path.split(".").pop()!.toLowerCase();
  const type = TYPES[ext];
  if (!type) return fail("NotPageText", `a page is text: ${Object.keys(TYPES).join(", ")}`);
  if (!onPagesHost && runsAsApp(req)) return fail("PageSandboxOnly", "a page's files run only inside its own sandbox");
  let body = await repoFile(env, name, path);
  // No page repo (or no index in it): the HTML saved on the profile is the index.
  if (body === null && path === "index.html") body = ((await env.DB.prepare("SELECT theme_html FROM users WHERE name = ?").bind(name).first<{ theme_html: string | null }>()))?.theme_html || null;
  if (body === null) return path === "index.html" ? note(`@${esc(name)} hasn't made a page yet`, 404) : fail("NoSuchFile", "no such file");
  const outside = type === "text/html" && path === "index.html" && OUTSIDE_MEDIA.test(body);
  if (type === "text/html" && path === "index.html") body = withData(body, await visible(env, name));
  if (outside) body += OUTSIDE_NOTICE;
  return new Response(req.method === "HEAD" ? null : body, {
    headers: {
      "content-type": `${type}; charset=utf-8`, // Browsers that read frame-ancestors ignore x-frame-options; it's the fallback (codeSplitter only) for the rest.
      "content-security-policy": pageCsp(outside), "x-frame-options": "SAMEORIGIN", "cache-control": "no-cache",
      // The page's origin is opaque, so its module scripts and fetches are cross-origin to its own files.
      "access-control-allow-origin": "*",
    },
  });
}

/** Name to hash, from the lines of the asset list. A name on two lines is the first: uploads go in at the top. */
function assetList(lines: string[]) {
  const list = new Map<string, string>();
  for (const line of lines) {
    const [, name, hash] = /^(\S+) ([0-9a-f]{64})$/.exec(line.trim()) ?? [];
    if (name && hash && !list.has(name)) list.set(name, hash);
  }
  return list;
}

/** Keep the bytes under their hash, then point `file` at them in the asset list. Only that name's line changes, so uploads of other names don't collide. */
async function putAsset(env: Env, bucket: R2Like, owner: string, file: string, bytes: Uint8Array<ArrayBuffer>) {
  const doc = await docIn(await toFile(env, owner, PAGE_REPO, ASSET_LIST, owner, "file"));
  if (!doc) throw new Error(`${ASSET_LIST}: the page repo's copy isn't a lines doc`);
  const list = assetList(doc.lines.map((l) => l.text));
  if (!list.has(file) && list.size >= ASSET_FILES) return fail("AssetsFull", `a page has up to ${ASSET_FILES} asset files: upload over one, or take its line out of ${ASSET_LIST}`);
  const hash = hex(await crypto.subtle.digest("SHA-256", bytes));
  await bucket.put(assetKey(owner, hash), bytes); // first, so the list never names bytes that aren't there
  if (list.get(file) !== hash) {
    const ops: Op[] = doc.lines.filter((l) => l.text.split(" ")[0] === file).map((l) => ({ kind: "delete", line: l.id, base: l.rev }));
    ops.push({ kind: "insert", after: null, text: `${file} ${hash}` });
    await env.DB.prepare("INSERT OR IGNORE INTO files (owner, repo, path) VALUES (?, ?, ?)").bind(owner, PAGE_REPO, ASSET_LIST).run();
    const res = await toFile(env, owner, PAGE_REPO, ASSET_LIST, owner, "ops", { method: "POST", body: JSON.stringify({ ops }) });
    if (!res.ok) return fail("LinesChanged", `${ASSET_LIST} changed or is held, so ${file} was not updated: try again`);
    list.set(file, hash);
  }
  await dropOldUploads(bucket, owner, list);
  return json({ path: `assets/${file}`, bytes: bytes.length, sha256: hash });
}

/** Over ASSET_KEPT, the oldest uploads the page doesn't use now go, and revert can no longer bring those back. */
async function dropOldUploads(bucket: R2Like, owner: string, list: Map<string, string>) {
  const prefix = assetKey(owner, ""), { objects } = await bucket.list({ prefix, limit: 1000 });
  if (objects.length <= ASSET_KEPT) return;
  const used = new Set(list.values());
  const old = objects.filter((o) => {
    const id = o.key.slice(prefix.length);
    // A file from before the list (kept under its name) is in use while the list has no line for that name.
    return !used.has(id) && (!assetName(id) || list.has(id));
  }).sort((a, b) => (a.uploaded?.getTime() ?? 0) - (b.uploaded?.getTime() ?? 0));
  await bucket.delete(old.slice(0, objects.length - ASSET_KEPT).map((o) => o.key));
}

/** What a page looks like before anyone has touched it: a tower per public repo. */
export const STARTER: Record<string, string> = {
  "index.html": `<!doctype html>
<meta charset="utf-8">
<style>html,body{margin:0;height:100%;background:#111}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"}}</script>
<script type="module" src="world.js"></script>`,
  "world.js": `import * as THREE from "three";
const { repos } = JSON.parse(document.getElementById("profile").textContent);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 4, 10);
scene.add(new THREE.HemisphereLight(0xffffff, 0x222244, 2));
// A tower per public repo.
const towers = repos.map((r, i) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1 + (r.length % 5), 1), new THREE.MeshStandardMaterial({ color: 0xff6a00 }));
  m.position.x = (i - repos.length / 2) * 2;
  scene.add(m);
  return m;
});
renderer.setAnimationLoop((t) => { towers.forEach((m, i) => (m.rotation.y = t / 1000 + i)); renderer.render(scene, camera); });
`,
};

/** Make `path` in the owner's page repo say `content` ("" empties it), as edits: its lines go, the new ones come in at the top, last first. */
async function setText(env: Env, owner: string, path: string, content: string) {
  await env.DB.prepare("INSERT OR IGNORE INTO files (owner, repo, path) VALUES (?, ?, ?)").bind(owner, PAGE_REPO, path).run();
  const now = await docIn(await toFile(env, owner, PAGE_REPO, path, owner, "file"));
  if (!now) throw new Error(`${path}: the page repo's copy isn't a lines doc`);
  if (now.lines.map((l) => l.text).join("\n") === content) return false;
  const ops: Op[] = now.lines.map((l) => ({ kind: "delete", line: l.id, base: l.rev }));
  if (content) for (const text of content.split("\n").reverse()) ops.push({ kind: "insert", after: null, text });
  await toFile(env, owner, PAGE_REPO, path, owner, "ops", { method: "POST", body: JSON.stringify({ ops }) });
  return true;
}

/** The file as it was at `cutoff` (ms), "" when it did not exist yet, or null when its history no longer reaches back that far. */
async function textAt(env: Env, owner: string, path: string, cutoff: number) {
  let rev = 0, since = 0;
  for (let i = 0; i < 100; i++) {
    const res = await toFile(env, owner, PAGE_REPO, path, owner, "log", {}, `?since=${since}`);
    if (!res.ok) return null;
    const page = await readJson(res, LogReply);
    if (!page) return null;
    for (const o of page.ops) if (o.at <= cutoff) rev = Math.max(rev, o.rev);
    if (page.next == null || page.next <= since) break;
    since = page.next;
  }
  if (!rev) return "";
  const res = await toFile(env, owner, PAGE_REPO, path, owner, "at", {}, `?rev=${rev}`);
  const doc = res.ok ? await docIn(res) : null;
  return doc ? doc.lines.map((l) => l.text).join("\n") : null;
}

export const HOUR_MS = 3_600_000;

/** POST /api/me/page/revert {to: "hour" | "default"}: what each page file was changed to, and the ones history could not reach. */
export async function revertPage(env: Env, owner: string, to: unknown, now = Date.now()) {
  if (to !== "hour" && to !== "default") return fail("BadInput", 'to: "hour" or "default"');
  if (!(await hasPage(env, owner))) return fail("NoPageRepo", "no page repo yet: make a public repo named page");
  const { results } = await env.DB.prepare("SELECT path FROM files WHERE owner = ? AND repo = ?").bind(owner, PAGE_REPO).all<{ path: string }>();
  const paths = [...new Set([...results.map((r) => r.path), ...(to === "default" ? Object.keys(STARTER) : [])])];
  const changed: string[] = [], unreachable: string[] = [];
  for (const path of paths) {
    const want = to === "default" ? STARTER[path] ?? "" : await textAt(env, owner, path, now - HOUR_MS);
    if (want === null) unreachable.push(path);
    else if (await setText(env, owner, path, want)) changed.push(path);
  }
  return json({ to, changed, unreachable });
}
