// TEMPORARY (#8479): evidence only, removed before review. A new app from the starter, started inside codeSplitter (#6841): your profile's repo bar has "From the starter",
// which asks for a name and title and makes the repo (POST /api/github/starter) from a faked GitHub. ⌘K has the
// same entry. The app is the real worker; the page is served from source, so this needs a browser (Bun.WebView)
// and skips without one.
import { afterAll, beforeAll, setDefaultTimeout, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildLucide } from "../src/lucide-subset.ts";
import { STARTER } from "../src/starter.ts";
import { dirs, fakeGitHub, git, local } from "./tarball-kit.ts";
import { closeView, openView, pageServer } from "./webview.ts";

setDefaultTimeout(30_000);

const browser = typeof Bun.WebView === "function";
const src = join(import.meta.dir, "../src");
const was = { ...STARTER };
let server: ReturnType<typeof Bun.serve>;
let view: InstanceType<typeof Bun.WebView>;
let call: Awaited<ReturnType<typeof local>>;
let restore = () => {};
let scratch = "";
let jitter = 0;

/** A GitHub repo "o/big" with a starter folder in it, and its tarball. */
function upstream() {
  const dir = mkdtempSync(join(tmpdir(), "cs-starter-ui-"));
  dirs.push(dir);
  // The real starter README, with its notes for the monorepo in it (#6989).
  const readme = readFileSync(join(import.meta.dir, "../../starter-game/README.md"), "utf8");
  const files = { "README.md": "the whole repo\n", "game/README.md": readme, "game/package.json": '{ "name": "starter-game" }\n', "game/src/main.ts": "// Starter Game\nwindow.starterGame = harness;\n" };
  for (const [p, c] of Object.entries(files)) { mkdirSync(join(dir, p, ".."), { recursive: true }); writeFileSync(join(dir, p), c); }
  git(dir, "init", "-q", "-b", "main"); git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "the tip");
  const sha = git(dir, "rev-parse", "HEAD"), tgz = join(dir, "..", `${sha}.tgz`);
  dirs.push(tgz);
  git(dir, "archive", "--format=tar.gz", `--prefix=o-big-${sha.slice(0, 7)}/`, "-o", tgz, "HEAD");
  return { dir, sha, tgz };
}

beforeAll(async () => {
  if (!browser) return;
  const { dir, sha, tgz } = upstream();
  call = await local({ GH_CLI: "off" });
  // The starter reads each file of its folder from raw.githubusercontent.com, which the fake serves from `dir`.
  restore = fakeGitHub(sha, tgz, { dir, limited: true });
  Object.assign(STARTER, { repo: "o/big", folder: "game" });
  await call("ana", "/api/login", { method: "POST", body: JSON.stringify({ name: "ana" }) });
  scratch = mkdtempSync(join(tmpdir(), "starter-journey-"));
  await buildLucide(src, join(scratch, "lucide.min.js"), join(scratch, ".lucide"));
  const cmds = await Bun.build({ entrypoints: [join(src, "commands-global.ts")], target: "browser", format: "iife" });
  const commands = await cmds.outputs[0].text();
  // The UI kit (ui.dialog) is its own script, /ui.js: without it the starter dialog never opens.
  const kit = await Bun.build({ entrypoints: [join(src, "ui-global.ts")], target: "browser", format: "iife" });
  const uiKit = await kit.outputs[0].text();
  const file = (path: string, type: string) => new Response(Bun.file(path), { headers: { "content-type": type } });
  server = pageServer(async (req) => {
    const { pathname, search } = new URL(req.url);
    if (pathname === "/") return file(join(src, "client.html"), "text/html");
    if (pathname === "/vendor/lucide.min.js") return file(join(scratch, "lucide.min.js"), "text/javascript");
    if (pathname === "/ui.js") return new Response(uiKit, { headers: { "content-type": "text/javascript" } });
    if (pathname === "/commands.js") return new Response(commands, { headers: { "content-type": "text/javascript" } });
    if (pathname.startsWith("/fonts/")) return file(join(src, pathname), "text/css");
    // The browser is ana, signed in.
    // This server is the site: the worker behind it is at another origin, so the browser's Origin would read as cross-site.
    if (jitter) await Bun.sleep(Math.random() * jitter); // sleep: the jitter being measured
    const headers = new Headers(req.headers); headers.delete("origin"); headers.delete("sec-fetch-site");
    return call("ana", pathname + search, { method: req.method, headers, body: req.body });
  });
  view = await openView(`http://localhost:${server.port}/#/u/ana`);
}, 60_000); // slow: builds the page and starts a browser
afterAll(() => {
  restore(); Object.assign(STARTER, was);
  if (browser) { closeView(view); server?.stop(true); rmSync(scratch, { recursive: true, force: true }); }
});

const ev = (js: string) => view.evaluate(js);
/** Where the page stood when a wait gave up: its route, the headings a person sees, and what any form said. */
const where = () => ev(`JSON.stringify({ hash: location.hash,
  headings: [...document.querySelectorAll("h1, h2, dialog[open] b")].filter((h) => h.getClientRects().length).map((h) => h.textContent.trim()).slice(0, 30),
  said: [...document.querySelectorAll(".formmsg")].map((m) => m.textContent.trim()).filter(Boolean) })`);
async function until(js: string, what: string, ms = 15_000) {
  for (let i = 0; i < ms / 100; i++) { if (await ev(js)) return; await Bun.sleep(100); } // sleep: the gap between polls of the page
  throw new Error(`never saw ${what}; the page: ${await where()}`);
}


test.skipIf(!browser)("TRACE #8479: the README's rows over many new apps", async () => {
  await until(`!!document.querySelector("#newrepo [data-starter]")`, "From the starter on the repo bar");
  await ev(`(() => {
    const t0 = performance.now(); window.__T = [];
    const log = (k, v) => window.__T.push([Math.round(performance.now() - t0), k, v]);
    let box = null, last = "";
    new MutationObserver(() => {
      const b = document.querySelector("#lines"), rows = [...document.querySelectorAll("#lines .ln .by")];
      const s = (b ? (b === box ? "same" : "new") : "no") + " box, " + rows.length + " rows, names " + JSON.stringify([...new Set(rows.map((x) => x.textContent))]);
      box = b; if (s !== last) { last = s; log("lines", s); }
    }).observe(document.body, { childList: true, subtree: true });
    addEventListener("hashchange", (e) => log("hashchange", e.newURL.split("#")[1]), true);
    const f = window.fetch;
    window.fetch = async (...a) => { const r = await f(...a), u = String(a[0]?.url ?? a[0]);
      if (u.includes("/do/file")) { const d = await r.clone().json(); log("file", r.status + " rev " + d.rev + ", " + d.lines?.length + " lines, by " + JSON.stringify([...new Set((d.lines ?? []).map((l) => l.by ?? null))])); }
      return r; };
  })()`);
  const odd: string[] = [];
  let n = 0;
  for (const ms of [0, 0, 0, 0, 5, 5, 5, 5, 40, 40, 40, 40]) {
    jitter = 0;
    const name = "trace-" + ++n;
    await ev(`(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); location.hash = "#/u/ana"; })()`);
    await until(`!document.querySelector("#lines") && !!document.querySelector("#newrepo [data-starter]")`, "the profile");
    await ev(`(() => { window.__T.length = 0; document.querySelector("#newrepo [data-starter]").click(); })()`);
    await until(`!!document.querySelector("#starterform")`, "the starter dialog");
    jitter = ms;
    await ev(`(() => { const f = document.querySelector("#starterform"); f.name.value = "${name}"; f.title.value = "T"; f.requestSubmit(); })()`);
    await until(`location.hash.includes("/ana/${name}")`, "the repo's page");
    await ev(`(() => { window.__T.push(["test sets the hash, it was", location.hash]); location.hash = "#/f/ana/${name}/README.md"; })()`);
    let names = "";
    for (let i = 0; i < 40; i++) {
      if (await ev(`document.querySelectorAll("#lines .ln .by").length > 5`)) { names = String(await ev(`[...new Set([...document.querySelectorAll("#lines .ln .by")].map((b) => b.textContent))].join(",")`)); break; }
      await Bun.sleep(i < 20 ? 5 : 100); // sleep: the gap between polls of the page
    }
    await Bun.sleep(400); // sleep: records late redraws
    const T = String(await ev("JSON.stringify(window.__T)"));
    console.log("TRACE8479 " + name + " jitter " + ms + " read " + JSON.stringify(names) + " " + T);
    if (names !== "ana") odd.push(name + ":" + JSON.stringify(names));
  }
  console.log("TRACE8479 odd " + JSON.stringify(odd));
  await ev(`(() => { window.__T.length = 0; dispatchEvent(new HashChangeEvent("hashchange", { newURL: location.href })); })()`);
  await Bun.sleep(600); // sleep: records late redraws
  console.log("TRACE8479 forced second route " + String(await ev("JSON.stringify(window.__T)")));
}, 120_000); // slow: 12 new apps

test("TRACE #8479: file and commits asked for together, on a file nobody opened yet", async () => {
  let empty = 0; const seen: string[] = [];
  for (let i = 0; i < 10; i++) {
    const made = await call("ana", "/api/github/starter", { method: "POST", body: JSON.stringify({ name: "race-" + i, title: "R" }) });
    if (!made.ok) { seen.push("made " + made.status + " " + await made.text()); continue; }
    const q = "?path=README.md", at = "/api/repos/ana/race-" + i + "/do/";
    const [, f] = await Promise.all([call("ana", at + "commits" + q), call("ana", at + "file" + q)]);
    const d = await f.json(); if (!d.lines?.length) empty++; seen.push(f.status + "/" + d.rev + "/" + d.lines?.length);
  }
  console.log("TRACE8479 race: " + empty + " of 10 empty " + JSON.stringify(seen));
}, 60_000); // slow: 10 new apps

test("TRACE #8479: a second read while the first is still writing the file's lines", async () => {
  const made = await call("ana", "/api/github/starter", { method: "POST", body: JSON.stringify({ name: "held-seed", title: "H" }) });
  const real = call.env.FILES.get.bind(call.env.FILES), held = Promise.withResolvers<void>(), go = Promise.withResolvers<void>();
  let first = true;
  call.env.FILES.get = (id: unknown) => ({ fetch: async (r: Request) => {
    if (first && new URL(r.url).pathname === "/ops") { first = false; held.resolve(); await go.promise; }
    return real(id).fetch(r);
  } });
  const at = "/api/repos/ana/held-seed/do/", q = "?path=README.md";
  const a = call("ana", at + "commits" + q);
  await held.promise;
  const b = await call("ana", at + "file" + q), during = await b.json();
  go.resolve(); await a;
  call.env.FILES.get = real;
  const after = await (await call("ana", at + "file" + q)).json();
  console.log("TRACE8479 forced race: made " + made.status + ", during the write " + b.status + " rev " + during.rev + " lines " + during.lines?.length + ", after " + after.lines?.length);
});
