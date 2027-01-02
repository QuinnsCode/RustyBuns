// Play a game straight from its repo: no deploy, no build step, nothing to install (notes/FULL_CIRCLE.md, "Play before you ship").
//
//   GET  /api/repos/:o/:r/play/[path]     the repo served as the running game, live lines and all. Its own files, from index.html:
//                                         TypeScript comes back as JavaScript, JSON and CSS as modules when a script imports them
//   GET  /api/repos/:o/:r/play-version    {version}: changes when a file of the game does, so an open game reloads itself
//   GET  /api/repos/:o/:r/play-guide      {guide, play, files}: how this game is put together and its source, in one read, for an AI
//   PUT  /api/repos/:o/:r/play {path, content}   save one file whole (or PUT .../play/<path> with the text as the body): the
//                                         lines that differ are edited, as any edit is, and it answers what won't run
//   POST /api/repos/:o/:r/play-prompt     {prompt, play, solo, expires}: words to paste into any AI, with a week's token for this repo alone
//   GET  /api/repos/:o/:r/play-agent      {key}: that token's {made, heard, expires}, or null; `heard` is when an AI last used it. DELETE ends it
//   GET  /api/repos/:o/:r/play-now        {open, answering, latest, seconds, state, errors, say, page}: what the maker's open game last said of
//                                         itself, for the AI that changes it. PUT {said} is the maker's own page passing it on
//   GET  /api/repos/:o/:r/play-kept       {kept, changed, seen}: the files that differ from the game its maker last said yes to. POST {do, seen}
//                                         says yes to it as it is ("keep"), or puts it back as it was ("back"): the maker's choice, never an AI's
//   GET  /api/repos/:o/:r/play-before/[path]   that kept game, running, to put beside the one there is now (play-kept.ts)
//
// Only a public repo plays: whoever has the link sees what a signed-out visitor sees, private lines blank. The game is the maker's
// own code, so it runs as a profile page does (page.ts): in a sandbox with no origin, cookies or network but its own files. Inside
// eqosys's page for it (/play/<id>), `@rustybuns/util/eqosys` is a stand-in (play-eqosys.ts) that asks that page for the sign-in,
// the party and the saves, so the same source deploys later with the real one and no line changed.
import { transform } from "sucrase";
import { fillCopy } from "@rustybuns/util/copy";
import { check, int, isRecord, obj, oneOf, str } from "@rustybuns/util/guard";
import { parseJson, readJson } from "@rustybuns/util/http";
import { fileDoc, handleFor, listDir, materialize, toFile } from "./archive.ts";
import { audit } from "./audit.ts";
import { fail, json, type Env } from "./env.ts";
import { reportPlay } from "./eqosys-ship.ts";
import { FileDoc } from "./file-do.ts";
import { actingAs, onBehalfOf } from "./identity.ts";
import { ERROR_MAX, ERRORS_MAX, FRESH_MS, Kept, Report, STATE_MAX } from "./maker/said.ts";
import { isPlayRead, LIBRARY_HOSTS, runsAsApp } from "./page.ts";
import { changedSince, keep, keepOwn, keptRevs, textAt } from "./play-kept.ts";
import { repoRow } from "./repos.ts";
import { edgeLimit } from "./security.ts";
import { eqosysApp, EQOSYS_FILE } from "./starter.ts";
import { diffToOps } from "./sync.ts";
import { byToken, mint } from "./tokens.ts";
import { esc } from "./util.ts";

/** The parts of @rustybuns/util a game may import when it plays from its repo: built by build.ts into /play-kit/<name>.js. */
export const KIT = ["index", "commands", "dmath", "dom", "eqosys", "guard", "keys", "palette", "quality", "steps", "tutorial"] as const;
const UTIL = "@rustybuns/util";
/** The most text one file of a game holds, and the biggest picture, sound or model it serves. */
export const TEXT_MAX = 1_000_000, BINARY_MAX = 5_000_000;
/** How long a pasted prompt's token is good. */
export const PROMPT_DAYS = 7;
/** What /play-guide hands over at most, in characters, so one read never floods an AI. */
const GUIDE_MAX = 80_000;
/** The most of a game's own AGENTS.md that goes with it. */
const AGENTS_MAX = 16_000;

const BINARY: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", ico: "image/x-icon",
  mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", glb: "model/gltf-binary", woff2: "font/woff2",
};
const TEXT: Record<string, string> = {
  html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", svg: "image/svg+xml", txt: "text/plain", md: "text/plain", glsl: "text/plain",
};
const SCRIPT = new Set(["ts", "tsx", "js", "jsx", "mjs"]);
const extOf = (path: string) => /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? "";
/** A path inside the game, or null when it climbs out or hides. */
const gamePath = (rest: string[]) => rest.some((s) => !s || s === "." || s === ".." || s.includes("\\") || s.startsWith(".")) ? null : rest.join("/");
const sayOf = (e: unknown) => e instanceof Error ? e.message : String(e);

/** The game's policy: a profile page's, with no popups (a game has no reason to open a window) and eqosys allowed to frame it. */
export const playCsp = (eqosys?: string) => [
  "sandbox allow-scripts allow-pointer-lock", "default-src 'none'",
  `script-src 'self' 'unsafe-inline' ${LIBRARY_HOSTS.join(" ")}`,
  "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", "img-src 'self' data: blob:", "media-src 'self' data: blob:",
  "connect-src 'self'", "worker-src blob:", "form-action 'none'", "base-uri 'none'",
  `frame-ancestors 'self' ${eqosys ? `${eqosys} ` : ""}http://127.0.0.1:* http://localhost:*`,
].join("; ");

/** A kept game's files, by the rev each stood at (play-kept.ts). Left out: the game as it is now. */
type Before = ReadonlyMap<string, number>;
/** The live text of a public repo's file as a signed-out visitor sees it, or as it was in the game `before`; null when there is none. */
async function textOf(env: Env, owner: string, repo: string, path: string, before?: Before) {
  if (before) return before.has(path) ? textAt(env, owner, repo, path, before.get(path)) : null;
  return "error" in await materialize(env, owner, repo, path) ? null : textAt(env, owner, repo, path);
}

const dependencies = (pkg: string | null) => { try { const v: unknown = JSON.parse(pkg ?? "null"); return isRecord(v) && isRecord(v.dependencies) ? v.dependencies : {}; } catch { return {}; } };
/** The packages package.json names that aren't ours, as import-map lines: each comes from esm.sh, at its version. */
export function outside(pkg: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, v] of Object.entries(dependencies(pkg))) {
    const version = /\d+(\.\d+){0,2}[\w.-]*/.exec(String(v))?.[0];
    if (name.startsWith("@rustybuns/") || !version || !/^(@[\w.-]+\/)?[\w.-]+$/.test(name)) continue;
    out[name] = `https://esm.sh/${name}@${version}`;
    out[`${name}/`] = `https://esm.sh/${name}@${version}/`;
  }
  return out;
}

/** `text` as a browser runs it: types gone, and Vite's `import.meta.env` filled in. Throws, naming the line, when it can't be read. */
export function browserJs(path: string, text: string): string {
  const out = transform(text, { transforms: /^(ts|js|mjs)$/.test(extOf(path)) ? ["typescript"] : ["typescript", "jsx"], disableESTransforms: true, production: true, filePath: path }).code;
  return out.replaceAll("import.meta.env", `({DEV:false,PROD:true,MODE:"play",BASE_URL:"./"})`);
}

/** The names a script imports: `from "x"`, `import "x"` and `import("x")`. */
const importsOf = (js: string) => [...js.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"'\n]+)["']/g)].map((m) => m[1]!);

/** What keeps one file from running here, in words an AI can act on; [] when nothing does. */
async function problemsIn(env: Env, owner: string, repo: string, path: string, text: string): Promise<string[]> {
  const ext = extOf(path);
  if (ext === "json") { try { JSON.parse(text); return []; } catch (e) { return [`${path}: not JSON (${sayOf(e)})`]; } }
  if (!SCRIPT.has(ext)) return [];
  let js: string;
  try { js = browserJs(path, text); } catch (e) { return [sayOf(e)]; }
  // A test never runs here, so what it imports (bun:test) is no problem of the game's.
  if (path.startsWith("test/")) return [];
  const out: string[] = [];
  let known: Record<string, string> | undefined;
  for (const from of new Set(importsOf(js))) {
    if (from.startsWith(".")) {
      const at = new URL(from, `https://game/${path}`).pathname.slice(1);
      if (!(await find(env, owner, repo, at))) out.push(`${path}: imports ${from}, which isn't in the game`);
    } else if (from === UTIL || from.startsWith(`${UTIL}/`)) {
      const part = from === UTIL ? "index" : from.slice(UTIL.length + 1);
      if (!(KIT as readonly string[]).includes(part)) out.push(`${path}: ${from} isn't one of the parts a game can use here (${KIT.filter((k) => k !== "index").join(", ")})`);
    } else if (!LIBRARY_HOSTS.some((h) => from.startsWith(`${h}/`))) {
      known ??= outside(await textOf(env, owner, repo, "package.json"));
      if (!known[from] && !Object.keys(known).some((k) => k.endsWith("/") && from.startsWith(k))) out.push(`${path}: imports ${from}, which package.json's dependencies don't name: add it there with its version`);
    }
  }
  return out;
}

/** The game's file a request means: the path itself, the same with a script's ending, or the one in public/ (as Vite serves it). */
async function find(env: Env, owner: string, repo: string, path: string, before?: Before): Promise<{ path: string; text: string } | null> {
  const tries = extOf(path) ? [path, `public/${path}`] : [`${path}.ts`, `${path}.tsx`, `${path}.js`, `${path}/index.ts`];
  for (const at of tries) { const text = await textOf(env, owner, repo, at, before); if (text !== null) return { path: at, text }; }
  return null;
}

/**
 * What runs before the game does, sent as text into its page, so it uses nothing from this file. It gives a page with no origin
 * a `localStorage` that lasts a reload (kept in the frame's own `window.name`), shows an error on the screen with a button that
 * copies it for an AI, reloads when a file changes, and tells the page around it how it is doing when that page asks (maker/said.ts).
 */
const BOOT = `(() => {
  const before = new Set(Object.keys(window));
  try { void localStorage; } catch {
    // window.name is whatever the last page here left in it: only a plain object's texts are taken.
    const texts = (v) => v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v).filter(([, x]) => typeof x === "string") : [];
    let kept = new Map();
    try { kept = new Map(texts(JSON.parse(window.name || "{}"))); } catch {}
    const put = () => { window.name = JSON.stringify(Object.fromEntries(kept)); };
    const store = { getItem: (k) => kept.get(String(k)) ?? null, setItem: (k, v) => { kept.set(String(k), String(v)); put(); }, removeItem: (k) => { kept.delete(String(k)); put(); },
      clear: () => { kept.clear(); put(); }, key: (i) => [...kept.keys()][i] ?? null, get length() { return kept.size; } };
    for (const n of ["localStorage", "sessionStorage"]) Object.defineProperty(window, n, { value: store, configurable: true });
  }
  const errors = window.__playErrors = [];
  const make = (tag, props, css) => { const e = Object.assign(document.createElement(tag), props); e.style.cssText = css; return e; };
  const oops = (text) => {
    if (errors.includes(text) || errors.push(text) > 5) return;
    let bar = document.getElementById("play-oops");
    if (!bar) {
      bar = make("div", { id: "play-oops" }, "position:fixed;left:0;right:0;bottom:0;z-index:2147483647;padding:12px 14px;background:#2b1111;color:#ffd9d9;font:14px/1.45 system-ui;max-height:45vh;overflow:auto");
      bar.setAttribute("role", "alert");
      const words = make("div", { id: "play-oops-words" }, "white-space:pre-wrap");
      const copy = make("button", { type: "button", textContent: "Copy this for your AI" }, "display:block;margin-top:8px;min-height:44px;padding:0 14px;border:0;border-radius:8px;background:#ffd9d9;color:#2b1111;font:600 14px system-ui;cursor:pointer");
      copy.onclick = () => {
        const t = make("textarea", { value: "My game stopped with this error. Please fix it:\\n" + errors.join("\\n") }, "position:fixed;opacity:0");
        bar.append(t); t.select(); document.execCommand("copy"); t.remove(); copy.textContent = "Copied: paste it to your AI";
      };
      bar.append(words, copy);
      (document.body ?? document.documentElement).append(bar);
    }
    document.getElementById("play-oops-words").textContent = "The game hit a problem.\\n" + errors.join("\\n");
  };
  const near = (u) => String(u ?? "").replace(/^.*\\/play(-before)?\\//, "");
  addEventListener("error", (e) => oops(e instanceof ErrorEvent ? e.message + (e.filename ? " (" + near(e.filename) + ", line " + e.lineno + ")" : "") : "couldn't load " + near(e.target?.src ?? e.target?.href)), true);
  addEventListener("unhandledrejection", (e) => oops(String(e.reason?.message ?? e.reason)));
  // How the game is, for the page around it. Answered once it has loaded, so an error on the way in is already among them.
  addEventListener("message", (e) => {
    if (parent === window || e.source !== parent || e.origin === "null" || e.data?.ask !== "play-now" || document.readyState !== "complete") return;
    let state = null, wrong = errors;
    try {
      // The game's own handle: what it put on window that answers state().
      const own = Object.keys(window).filter((k) => !before.has(k) && !k.startsWith("__")).map((k) => window[k]).find((v) => typeof v?.state === "function");
      if (own) state = JSON.stringify(own.state()) ?? null;
      if (state && state.length > ${STATE_MAX}) state = JSON.stringify("state() is too long to pass on: " + state.length + " characters, and the most is ${STATE_MAX}");
    } catch (x) { wrong = ["state() stopped with an error: " + String(x?.message ?? x), ...errors]; }
    parent.postMessage({ said: { version: String(window.__playAt ?? ""), running: Math.floor(performance.now() / 1000), state, errors: wrong.slice(0, ${ERRORS_MAX}).map((t) => t.slice(0, ${ERROR_MAX})) } }, e.origin);
  });
  // Reload when a file changes: asked every 2 s while someone watches, slowing to 15 s when nothing has changed for a while.
  let was = window.__playAt ?? "", wait = 2000;
  const look = async () => {
    if (document.visibilityState === "visible") {
      const now = await fetch(window.__playVersion).then((r) => r.json(), () => null);
      if (now?.version) { if (was && was !== now.version) return location.reload(); was = now.version; }
      wait = Math.min(15000, wait * 1.05);
    }
    setTimeout(look, wait);
  };
  // The game from before never changes, so it has nothing to ask.
  if (window.__playVersion) setTimeout(look, 500);
})()`;

/** A value as JSON inside a page's own script, where nothing in it can close the tag. */
const inScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

/** index.html as it plays: addresses made relative, its words filled in, and the import map and BOOT first in the head. */
function page(html: string, o: { copy: string | null; pkg: string | null; at: string; poll: string | null; version: string; eqosys?: string; app: string | null }) {
  let out = html.replace(/((?:src|href)=["'])\/(?!\/)/g, "$1./");
  if (o.copy && out.includes("data-copy")) out = fillCopy(out, JSON.parse(o.copy));
  const imports: Record<string, string> = outside(o.pkg);
  for (const k of KIT) imports[k === "index" ? UTIL : `${UTIL}/${k}`] = `${o.at}/_kit/${k}.js`;
  // The game's invite link is made from its canonical address: eqosys's page for it, not this frame's.
  const head = `${o.eqosys && o.app ? `<link rel="canonical" href="${esc(`${o.eqosys}/play/${o.app}`)}">` : ""}<script>window.__playHost=${inScript(o.eqosys ?? null)};window.__playVersion=${inScript(o.poll)};window.__playAt=${inScript(o.version)};${BOOT}</script><script type="importmap">${inScript({ imports })}</script>`;
  const at = /<head[^>]*>/i.exec(out);
  return at ? out.slice(0, at.index + at[0].length) + head + out.slice(at.index + at[0].length) : head + out;
}

/** A repo that plays (public and still here), with the number that moves when a file of it changes; null for any other. */
async function plays(env: Env, owner: string, repo: string) {
  const r = await repoRow(env, owner, repo, "visibility, play_rev", { liveAt: Date.now() });
  return r?.visibility === "public" ? { version: String(r.play_rev ?? 0), counted: r.play_rev !== null } : null;
}
const eqosysAt = (env: Env) => env.EQOSYS_ISSUER ? new URL(env.EQOSYS_ISSUER).origin : undefined;

/** GET the game: its page, a file of it, or a part of the kit. Answered the same to anyone, so it never asks who is there. */
export async function playRead(req: Request, env: Env, p: string[], onPagesHost = false): Promise<Response | null> {
  if (!isPlayRead(req, p)) return null;
  const owner = p[2]!, repo = p[3]!, url = new URL(req.url), live = `/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/play`, at = p[4] === "play-before" ? `${live}-before` : live;
  // Anyone may ask, so a flood stops here, before it reads a thing.
  const flood = await edgeLimit(req, env, "play", env.PLAY_LIMIT);
  if (flood) return flood;
  const game = await plays(env, owner, repo);
  if (!game) return fail("NoSuchRepo", "no public repo here to play");
  // One row, however many files the game has: this is what every open game keeps asking.
  if (p[4] === "play-version") return json({ version: game.version }, 200, { "access-control-allow-origin": "*", "cache-control": "no-store" });
  if (!p[5] && !url.pathname.endsWith("/")) return new Response(null, { status: 302, headers: { location: `${at}/${url.search}` } });
  if (!onPagesHost && runsAsApp(req)) return fail("PageSandboxOnly", "a game's files run only inside its own sandbox");
  const eqosys = eqosysAt(env);
  const send = (body: string | ArrayBuffer, type: string) => new Response(req.method === "HEAD" ? null : body, { headers: {
    "content-type": type, "content-security-policy": playCsp(eqosys), "x-frame-options": "SAMEORIGIN", "cache-control": "no-cache", "access-control-allow-origin": "*", "x-content-type-options": "nosniff", vary: "sec-fetch-dest",
    // A page that is cross-origin isolated (one our own Bun server serves) frames only what says it may be: public files, so they do.
    "cross-origin-resource-policy": "cross-origin", "cross-origin-embedder-policy": "require-corp" } });
  const js = (code: string) => send(code, "text/javascript; charset=utf-8");
  if (p[5] === "_kit") {
    const part = p[6] && !p[7] && /^[\w-]+\.js$/.test(p[6]) && env.ASSETS ? await env.ASSETS.fetch(new Request(new URL(`/play-kit/${p[6]}`, url.origin))) : null;
    return part?.ok ? js(await part.text()) : fail("NoSuchFile", "no such part of the kit");
  }
  const path = gamePath(p.slice(5));
  if (path === null) return fail("NoSuchFile", "no such file");
  const want = path || "index.html", binary = BINARY[extOf(want)];
  if (binary) {
    const h = await handleFor(env, owner, repo);
    const got = h && ((await h.handle.readFile({ ref: h.branch, path: want })) ?? await h.handle.readFile({ ref: h.branch, path: `public/${want}` }));
    const bytes = got ? await got.arrayBuffer() : null;
    return bytes && bytes.byteLength <= BINARY_MAX ? send(bytes, binary) : fail("NoSuchFile", "no such file");
  }
  const before = p[4] === "play-before" ? await keptRevs(env, owner, repo) : undefined;
  if (before === null) return fail("NoSuchFile", "nothing is kept of this game yet, so there is no before");
  const f = await find(env, owner, repo, want, before);
  if (!f) return fail("NoSuchFile", "no such file");
  if (url.searchParams.has("source")) return send(f.text, "text/plain; charset=utf-8");
  const kind = extOf(f.path);
  if (kind === "html") {
    // Its first play ever starts the count. Opening a file for the first time moves it, so the source is opened before.
    if (!game.counted && !before) {
      await sources(env, owner, repo);
      await env.DB.prepare("UPDATE repos SET play_rev = ? WHERE owner = ? AND name = ? AND play_rev IS NULL").bind(Date.now(), owner, repo).run();
    }
    // Read before the files are, so a save landing while they are read reloads the page rather than going unseen.
    const at0 = before ? "before" : game.counted ? game.version : (await plays(env, owner, repo))?.version ?? "0", poll = before ? null : `${live}-version`;
    const [copy, pkg, eq] = await Promise.all(["content/first-screen.json", "package.json", EQOSYS_FILE].map((x) => textOf(env, owner, repo, x, before)));
    try { return send(page((await textOf(env, owner, repo, f.path, before)) ?? f.text, { copy, pkg, at, poll, version: at0, eqosys, app: eq ? eqosysApp(eq) : null }), "text/html; charset=utf-8"); }
    catch (e) { return send(`<!doctype html><meta charset="utf-8"><script>window.__playVersion=${inScript(poll)};window.__playAt=${inScript(at0)};${BOOT};window.__playErrors.push(${inScript(`The page can't be drawn: ${sayOf(e)}`)})</script><body style="font:16px system-ui;padding:24px"><b>The page can't be drawn.</b><p>${esc(sayOf(e))}`, "text/html; charset=utf-8"); }
  }
  // A file that can't be read still answers as a script, one that says what is wrong with it, so the game's own screen shows it.
  if (SCRIPT.has(kind)) { try { return js(browserJs(f.path, f.text)); } catch (e) { return js(`throw new Error(${JSON.stringify(sayOf(e))});`); } }
  if (req.headers.get("sec-fetch-dest") === "script") {
    if (kind === "json") return js(`export default ${f.text || "null"};`);
    if (kind === "css") return js(`document.head.append(Object.assign(document.createElement("style"),{textContent:${JSON.stringify(f.text)}}));`);
  }
  return TEXT[kind] ? send(f.text, `${TEXT[kind]}; charset=utf-8`) : fail("NoSuchFile", "not a file a game serves");
}

/** What holds for any game while it plays from its repo, whatever the game's own AGENTS.md says. */
const PLAYED = `## While it plays from its repo

- This is you if you were given a \`play-guide\` address and a key. Saving a file changes the running game within a few seconds: skip
  the install, build and deploy steps the game's own files mention. Those are for a copy on your own machine, and for putting it online.
- An empty "problems" means a file can be read and what it imports is there, not that the game works. So after each change ask the open
  game itself: \`play-now\`, beside \`play-guide\`, with your key. \`errors\` is what stopped it, \`state\` is what its \`state()\` says, and \`say\`
  is what that means. Wait until \`latest\` is true, about 15 seconds after a save: before that it is still the game from before.
  When \`open\` is false nobody has it on their screen, so you don't know: give the person the \`page\` link.
- No error so far covers only what has been played. You can't see the picture or run its tests from here: say what you couldn't check,
  and ask the person what they see.
- You have no undo. Before every change, not only the first, keep a copy of the files it touches, so you can put that one change back.
- The person can: they see the game as it was beside the game as it is, and keep yours or put the old one back. So read a file again
  before you change it, and when your change is gone ask what was wrong with it. Never save the same change a second time.
- When you build one of the first asks, put a new one in its place: the person is shown them.
- The game reloads after each save. When a change needs several files, have them all ready, then send them one straight after another.
- \`files\` has each file as it was written, all but the README, AGENTS.md and the tests. Read one of those, or any file again, with
  \`?source\` on its address: \`/play/README.md?source\`. Without it a script comes back with its types gone, so never save that copy.
- When the game has an \`AGENTS.md\`, everything above this part is that file. To add to it, send all of it back with your part in it.
- Every new game starts as the same star game, whatever it is called. When its name says something else, ask if they want that instead.
- Write TypeScript or JavaScript.
- A library such as three: add it to package.json's dependencies with its version, then import it by name. It loads from esm.sh.
- The game has no network of its own and no other sites' pictures or sounds. Draw with code, and make sound with WebAudio.
- Sign-in and parties work from the play link, for whoever made the game and friends they send the invite link.`;

/** How a game is put together, for whichever AI is changing it: its own AGENTS.md (a new one starts with apps/starter-game's), or
 *  for a game made before the starter had one, the few lines that hold for any starter game. */
export const guide = (title: string, handle: string, own?: string | null) => `${own?.trim() || `# ${title}: how to change this game

- src/game.ts is the game itself: plain data and one step(world, dt, aim) function, with no DOM in it. Change this first.
- src/main.ts draws it and reads the mouse, touch and keys. content/first-screen.json has the menu's words. Leave src/eqosys.ts be.
- Keep window.${handle}.state() true to what is on screen, the menu's words true to the rules, and the party buttons working.
- It must work with a mouse, with arrow keys and with a finger on a phone.
- There is no AGENTS.md here yet. Write one when you learn something the next agent needs.`}

${PLAYED}`;

/** The files an AI reads to change a game: its page, its words and its source; never packages, locks or tests. */
const READS = /^(index\.html|package\.json|content\/[\w.-]+\.json|src\/[\w./-]+\.(ts|tsx|js|css|json))$/;

async function sources(env: Env, owner: string, repo: string) {
  const { results } = await env.DB.prepare("SELECT path FROM files WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ path: string }>();
  const h = await handleFor(env, owner, repo), paths = new Set(results.map((r) => r.path));
  // One folder deep is every starter game; a file saved here since is in `files`, whatever its folder.
  if (h) for (const dir of ["", "src", "content"]) for (const e of (await listDir(env, h.handle, h.branch, dir).catch(() => null))?.entries ?? []) paths.add(e.path);
  const files: Record<string, string> = {};
  let left = GUIDE_MAX;
  for (const path of [...paths].filter((x) => READS.test(x)).sort()) {
    const text = await textOf(env, owner, repo, path);
    if (text === null || text.length > left) continue;
    left -= text.length;
    files[path] = text;
  }
  return files;
}

const titleOf = (files: Record<string, string>, repo: string) => /<title>([^<]{1,80})<\/title>/.exec(files["index.html"] ?? "")?.[1]?.trim() || repo;
const handleIn = (files: Record<string, string>) => /\bwindow\.([A-Za-z_$][\w$]*) = harness\b/.exec(files["src/main.ts"] ?? "")?.[1] ?? "game";

const Save = obj({ path: str(200), content: str(TEXT_MAX, { min: 0 }) });
/** What the maker says of the changes since they last said yes, and which game they were looking at. */
const Judge = obj({ do: oneOf(["keep", "back"]), seen: str(64) });
const Edited = obj({ rev: int(0, Number.MAX_SAFE_INTEGER) });

/** The one key play-prompt makes for a person and a game: bound to their name, owner/repo and its label. */
const THEIR_KEY = "name = ? AND repo = ? AND label = ? AND grant_id IS NULL";

/** The words a maker pastes into any AI. */
export function makerPrompt(o: { origin: string; owner: string; repo: string; title: string; play: string; token: string }) {
  const at = `${o.origin}/api/repos/${o.owner}/${o.repo}`;
  return `Help me make a game. It's called ${o.title}, it already runs, and I'm new to this, so talk to me in plain words and leave out the code.

I'm watching it here: ${o.play}
It changes on my screen a few seconds after you save a file. There is nothing to install, build or deploy.

How you work on it (from a shell):
1. Read the guide and the game's files in one go, into a file so nothing gets cut off:
   curl -s -o game.json -H "Authorization: Bearer ${o.token}" ${at}/play-guide
   It is JSON. "guide" is what to read first, and "files" has the whole text of each file.
2. To change a file, write all of it on your side, then send it to its own path:
   curl -s -T game.ts -H "Authorization: Bearer ${o.token}" ${at}/play/src/game.ts
   The answer lists "problems". Fix them until it is empty.
3. After a save, wait 15 seconds and ask how the game on my screen is doing. Fix any error it names:
   curl -s -H "Authorization: Bearer ${o.token}" ${at}/play-now
If you have codeSplitter's own tools instead, do it in one execute program: tools.read_game({owner: "${o.owner}", repo: "${o.repo}"}), then tools.save_game_file({owner, repo, body: {path, content}}). tools.see_game({owner, repo}) is step 3.

If you have neither (no shell, and no codeSplitter tools), you can't change my game. Don't pretend to: tell me so, and that I need an AI that can run commands, like Claude Code or Codex.

That key opens this one game only and stops working in ${PROMPT_DAYS} days. Don't show it to anyone.

Read the guide now. Then tell me in two sentences what the game is, offer me the guide's first asks if it has some, and ask me what I'd like to change first. Make one change at a time and tell me what to look for.`;
}

/** The open game's last report as its maker's AI reads it. Nothing heard lately is never "fine": it says nobody has the game open. */
export function gameNow(kept: string | null, version: string, now: number) {
  const k = check(Kept, parseJson(kept)), none = { state: null, errors: [] as string[] };
  if (!k || now - k.at > FRESH_MS) return { open: false, answering: false, latest: false, seconds: null, ...none, say: "Nobody has the game open on its page right now, so nothing is known about whether it works. Ask the person to open the page and keep it in sight, then ask again." };
  const { said } = k;
  if (!said) return { open: true, answering: false, latest: false, seconds: null, ...none, say: "The game is open but doesn't answer. It is still loading, or it is stuck, perhaps in a loop that never ends. Ask again in a few seconds." };
  const latest = said.version === version;
  return { open: true, answering: true, latest, seconds: said.running, state: parseJson(said.state) ?? null, errors: said.errors,
    say: !latest ? "This is still the game from before the last save. It loads the new files within about 15 seconds: ask again."
      : said.errors.length ? "The game hit a problem: see errors."
      : `No error in the ${said.running} seconds since it loaded. That covers only what has been played so far.` };
}

/** The guide, saving a file, and the prompt. `can` is what the caller may do with this repo; `self` sends a request back into the app as them. */
export async function playRoutes(req: Request, env: Env, p: string[], user: string | null, can: { write: boolean }, self: (r: Request) => Promise<Response>): Promise<Response | null> {
  const owner = p[2]!, repo = p[3]!, url = new URL(req.url), at = `${url.origin}/api/repos/${owner}/${repo}`;
  const held = `${owner}/${repo}`, label = `my AI on ${repo}`.slice(0, 60);
  /** Saves one file whole, through the same doors any edit takes, so claims, protected lines and policies answer as they do there. Its rev before (null: it is new) and after, or what refused it. */
  const save = async (path: string, text: string, by: string): Promise<{ from: number | null; to: number } | Response> => {
    const send = (to: string, payload: unknown) => {
      const r = new Request(`${at}${to}`, { method: "POST", body: JSON.stringify(payload) });
      actingAs.set(r, by);
      onBehalfOf.set(r, req);
      return self(r);
    };
    if ("error" in await materialize(env, owner, repo, path)) {
      const res = await send("/files", { path, content: text });
      return res.ok ? { from: null, to: (await fileDoc(env, owner, repo, path, by)).rev } : res;
    }
    const doc = await readJson(await toFile(env, owner, repo, path, by, "file"), FileDoc);
    if (!doc) return fail("NoSuchFile", "that file can't be read");
    const ops = diffToOps(doc.lines, text.split("\n"));
    if (!ops.length) return { from: doc.rev, to: doc.rev };
    const res = await send(`/do/edit?path=${encodeURIComponent(path)}`, { ops, ifRev: doc.rev, task: "changing the game" });
    // Still in line behind someone's claim (202): nothing is saved yet, and the caller must hear that.
    if (res.status === 202) return fail("LinesChanged", "someone else is changing those lines right now: read the file again and save in a moment");
    if (!res.ok) return res;
    const { rev } = Edited(await res.json());
    return { from: doc.rev, to: rev };
  };
  if (p[4] === "play-guide" && !p[5] && req.method === "GET") {
    // It reads every source and needs no sign-in, so it gets the tighter count.
    const flood = await edgeLimit(req, env, "play-guide");
    if (flood) return flood;
    if (!(await plays(env, owner, repo))) return fail("NoSuchRepo", "only a public repo plays: make it public first");
    const [files, own] = await Promise.all([sources(env, owner, repo), textOf(env, owner, repo, "AGENTS.md")]);
    return json({ guide: guide(titleOf(files, repo), handleIn(files), own?.slice(0, AGENTS_MAX)), play: `${at}/play/`, files });
  }
  if (p[4] === "play" && req.method === "PUT") {
    if (!user) return fail("SignInFirst", "sign in first");
    if (!can.write) return fail("NoWriteAccess", "no write access");
    const body: unknown = p[5] ? { path: p.slice(5).join("/"), content: await req.text() } : await req.json().catch(() => null);
    const b = check(Save, body), path = b && gamePath(b.path.split("/"));
    if (!b || !path) return fail("BadInput", `path: a file of the game, like src/game.ts, and content: its whole text (up to ${TEXT_MAX / 1e6} MB)`);
    if (!SCRIPT.has(extOf(path)) && !TEXT[extOf(path)]) return fail("BadInput", "path: a text file (ts, js, json, css, html, svg, md, txt)");
    const next = b.content.replace(/\r\n/g, "\n").replace(/\n$/, "");
    const saved = await save(path, next, user);
    if (saved instanceof Response) return saved;
    // By hand, in World: the maker's own doing, so they aren't asked what they think of it.
    if (saved.to !== saved.from && !byToken(req) && !actingAs.has(req)) await keepOwn(env, owner, repo, path, saved.from, saved.to);
    return json({ path, changed: saved.to !== saved.from, problems: await problemsIn(env, owner, repo, path, next), play: `${at}/play/` });
  }
  if (p[4] === "play-kept" && !p[5] && (req.method === "GET" || req.method === "POST")) {
    // Whether a change stays is the maker's to say: an AI that could would be marking its own work.
    if (!user || byToken(req) || actingAs.has(req)) return fail("SignInFirst", "sign in first");
    if (!can.write) return fail("NoWriteAccess", "no write access");
    if (!(await plays(env, owner, repo))) return fail("NoSuchRepo", "only a public repo plays: make it public first");
    const since = await changedSince(env, owner, repo);
    if (req.method === "GET") return json({ kept: since !== null, changed: (since?.changed ?? []).map((c) => c.path), seen: since?.seen ?? "" });
    const b = check(Judge, parseJson(await req.text()));
    if (!b) return fail("BadInput", 'do: "keep" or "back", and seen: what GET said of the game they were looking at');
    if (!since) return fail("NoSuchFile", "nothing is kept of this game yet, so there is no before");
    // Said of the game they saw: a save that landed since hasn't been looked at.
    if (b.seen !== since.seen) return fail("LinesChanged", "The game changed again just now. Have another look first.");
    if (b.do === "back") {
      // The page last, so it never asks for a file that isn't back yet. A file that is new since stays, and nothing asks for it any more.
      for (const { path, was } of since.changed.toSorted((a, c) => Number(a.path === "index.html") - Number(c.path === "index.html"))) {
        if (was === undefined) continue;
        const text = await textAt(env, owner, repo, path, was, true);
        if (text === null) return fail("HistoryTrimmed", `${path} can't be read as it was any more, so it can't be put back`);
        const saved = await save(path, text, user);
        if (saved instanceof Response) return saved;
      }
    }
    await keep(env, owner, repo);
    return json({ kept: true });
  }
  if (p[4] === "play-now" && !p[5] && (req.method === "GET" || req.method === "PUT")) {
    if (!user) return fail("SignInFirst", "sign in first");
    if (!can.write) return fail("NoWriteAccess", "no write access");
    if (req.method === "PUT") {
      // Only the maker's own page says how the game is: an AI that could would be telling itself.
      if (byToken(req) || actingAs.has(req)) return fail("SignInFirst", "sign in first");
      const flood = await edgeLimit(req, env, "play-now", env.PLAY_LIMIT);
      if (flood) return flood;
      const b = check(Report, parseJson(await req.text()));
      if (!b) return fail("BadInput", "said: {version, running, state, errors}, or null when the game doesn't answer");
      await env.DB.prepare(`UPDATE api_tokens SET game_said = ? WHERE ${THEIR_KEY}`).bind(JSON.stringify({ at: Date.now(), said: b.said }), user, held, label).run();
      return json({ ok: true });
    }
    const game = await plays(env, owner, repo);
    if (!game) return fail("NoSuchRepo", "only a public repo plays: make it public first");
    const row = await env.DB.prepare(`SELECT game_said FROM api_tokens WHERE ${THEIR_KEY}`).bind(user, held, label).first<{ game_said: string | null }>();
    return json({ ...gameNow(row?.game_said ?? null, game.version, Date.now()), page: `${url.origin}/make.html?repo=${held}` });
  }
  if (p[4] === "play-agent" && !p[5] && (req.method === "GET" || req.method === "DELETE")) {
    if (!user || byToken(req) || actingAs.has(req)) return fail("SignInFirst", "sign in first");
    if (!can.write) return fail("NoWriteAccess", "no write access");
    if (req.method === "DELETE") {
      const { meta } = await env.DB.prepare(`DELETE FROM api_tokens WHERE ${THEIR_KEY}`).bind(user, held, label).run();
      if (meta.changes) await audit(env, req, { actor: user, action: "token.revoke", target: held, detail: label });
      return json({ key: null });
    }
    // bearer() stamps last_used_at on any call the key makes, so `heard` is an AI that really has it.
    const key = await env.DB.prepare(`SELECT created_at AS made, last_used_at AS heard, expires_at AS expires FROM api_tokens WHERE ${THEIR_KEY} AND expires_at > ?`).bind(user, held, label, Date.now()).first();
    return json({ key: key ?? null });
  }
  if (p[4] === "play-prompt" && !p[5] && req.method === "POST") {
    // A key for an AI is the person's to hand out, never a token's (tokens.ts keeps /api/tokens the same way).
    if (!user || byToken(req) || actingAs.has(req)) return fail("SignInFirst", "sign in first");
    if (!can.write) return fail("NoWriteAccess", "no write access");
    if (!(await plays(env, owner, repo))) return fail("BadInput", "only a public repo plays: make it public first");
    // One live key a game: a fresh prompt puts the last one out.
    await env.DB.prepare(`DELETE FROM api_tokens WHERE ${THEIR_KEY}`).bind(user, held, label).run();
    const t = await mint(env, user, label, "write", PROMPT_DAYS, held);
    await audit(env, req, { actor: user, action: "token.create", target: t.id, detail: `write on ${held}: ${label}` });
    // The game as it is before the agent's first change is what that change is held up against.
    if (!(await keptRevs(env, owner, repo))) await keep(env, owner, repo);
    const files = await sources(env, owner, repo), solo = `${at}/play/`, eqosys = eqosysAt(env), app = eqosysApp(files[EQOSYS_FILE] ?? "");
    // Started from eqosys, the game has a page there too, with friends and saves; else it is played here, alone.
    const there = eqosys && app && await reportPlay(env, user, { id: app, repo: held });
    const play = there ? `${eqosys}/play/${app}` : solo;
    return json({ prompt: makerPrompt({ origin: url.origin, owner, repo, title: titleOf(files, repo), play, token: t.token }), play, solo, expires: t.expires_at }, 201);
  }
  return null;
}
