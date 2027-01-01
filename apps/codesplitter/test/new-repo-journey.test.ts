import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildLucide } from "../src/lucide-subset.ts";
import { push } from "../src/git.ts";
import { local, post } from "./app-kit.ts";
import { closeView, openView, pageServer } from "./webview.ts";

setDefaultTimeout(60_000);

// The new-repo journey in the page (#6843 #6844 #6846 #6848 #6849 #6850): eqosys's New game link opens the dialog, which
// says it's making the game while it waits; the game's file lists its commit from git; a commit from the file page reads
// the Deploy panel afresh; and the flow bar's Deploy brings up the dock tab the panel is on. The app is the real worker
// (local()); only POST /api/github/starter is stood in for, since it reads GitHub: it waits for the test, then makes the
// repo and pushes its first file over git, the way a starter's files arrive. Needs Bun.WebView; skips without one.
const browser = typeof Bun.WebView === "function";
const src = join(import.meta.dir, "../src");
let server: ReturnType<typeof Bun.serve>;
let view: InstanceType<typeof Bun.WebView>;
let scratch = "";
let call: Awaited<ReturnType<typeof local>>;
let release = () => {};
const held = new Promise<void>((r) => (release = r));
let deployReads = 0;

const sh = async (cmd: string, cwd: string) => {
  const p = Bun.spawn(["sh", "-c", cmd], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, GIT_CONFIG_GLOBAL: join(scratch, "gitconfig") } });
  const [code, out, err] = await Promise.all([p.exited, new Response(p.stdout).text(), new Response(p.stderr).text()]);
  if (code) throw new Error(`${cmd}: ${out}${err}`);
};

/** What the starter route leaves: a repo of ryan's whose game.ts came in over git, with no commit made in the app. */
async function makeStarter() {
  await post(call, "ryan", "/api/repos", { name: "moon-golf", visibility: "public" });
  await post(call, "ryan", "/api/repos/ryan/moon-golf/files", { path: "README.md", content: "# Moon Golf" });
  await post(call, "ryan", "/api/repos/ryan/moon-golf/do/commit?path=README.md", { message: "readme" });
  const repo = (await (await call("ryan", "/api/repos/ryan/moon-golf")).json()) as { clone: string; push: string };
  const work = join(scratch, "work");
  await sh(`git clone -q ${repo.clone.split(" ")[2]} ${work} && cd ${work} && ${repo.push}`, scratch);
  writeFileSync(join(work, "game.ts"), "export const hole = 1;\n");
  await sh(`git add -A && git commit -qm "from the starter" && git push -q codesplitter main`, work);
  for (let i = 0; i < 100 && (await call("ryan", "/api/repos/ryan/moon-golf/do/file?path=game.ts")).status !== 200; i++) await Bun.sleep(20);
}

beforeAll(async () => {
  if (!browser) return;
  call = await local();
  scratch = mkdtempSync(join(tmpdir(), "new-repo-journey-"));
  writeFileSync(join(scratch, "gitconfig"), "[user]\n\tname = Ryan\n\temail = ryan@example.com\n[init]\n\tdefaultBranch = main\n");
  await post(call, "ryan", "/api/login", { name: "ryan" });
  await buildLucide(src, join(scratch, "lucide.min.js"), join(scratch, ".lucide"));
  const iife = async (entry: string) => (await (await Bun.build({ entrypoints: [join(src, entry)], target: "browser", format: "iife" })).outputs[0]!.text());
  const [ui, commands] = await Promise.all([iife("ui-global.ts"), iife("commands-global.ts")]);
  // The file page imports its live socket (build.ts makes it an ES module); this server only answers HTTP, so the
  // socket itself is turned away and the page works the way it does with the connection down.
  const sock = await (await Bun.build({ entrypoints: [join(src, "page-socket.ts")], target: "browser", format: "esm" })).outputs[0]!.text();
  const js = (body: string) => new Response(body, { headers: { "content-type": "text/javascript" } });
  server = pageServer(async (req) => {
    const { pathname, search } = new URL(req.url);
    if (pathname === "/") return new Response(Bun.file(join(src, "client.html")), { headers: { "content-type": "text/html" } });
    if (pathname === "/make.html") return new Response("<p>the game, being made", { headers: { "content-type": "text/html" } });
    if (pathname === "/vendor/lucide.min.js") return new Response(Bun.file(join(scratch, "lucide.min.js")), { headers: { "content-type": "text/javascript" } });
    if (pathname === "/ui.js") return js(ui);
    if (pathname === "/commands.js") return js(commands);
    if (pathname === "/page-socket.js") return js(sock);
    if (req.headers.get("upgrade")?.toLowerCase() === "websocket") return new Response("no sockets here", { status: 503 });
    if (pathname === "/api/github/starter" && req.method === "POST") { await held; await makeStarter(); return Response.json({ owner: "ryan", name: "moon-golf" }); }
    if (pathname === "/api/repos/ryan/moon-golf/deploy" && req.method === "GET") deployReads++;
    // This server is the site: the worker behind it is at another origin, so the browser's Origin would read as cross-site.
    const headers = new Headers(req.headers); headers.delete("origin"); headers.delete("sec-fetch-site");
    return call("ryan", pathname + search, { method: req.method, headers, body: req.body });
  }, { idleTimeout: 60 });
  view = await openView(`http://localhost:${server.port}/?starter=moon-golf&title=Moon%20Golf`);
}, 90_000);
afterAll(() => { if (browser) { closeView(view); server?.stop(true); rmSync(scratch, { recursive: true, force: true }); } });

const ev = (js: string) => view.evaluate(js);
/** Where the page stood when a wait gave up: its route, the headings a person sees, every side panel drawn, the last toast, the connection banner, and what the page says (an error, say). */
const where = () => ev(`JSON.stringify({ hash: location.hash, user: typeof me === "function" ? me() : "?",
  headings: [...document.querySelectorAll("h1, h2, .dtab.on")].filter((h) => h.getClientRects().length).map((h) => h.textContent.trim() || h.getAttribute("aria-label")).slice(0, 30),
  panels: [...document.querySelectorAll(".sec[data-key]")].map((s) => s.dataset.key), told: document.querySelector("#live")?.textContent, net: document.querySelector("#net")?.textContent.trim(), says: document.querySelector("#app")?.innerText.trim().slice(0, 400) })`);
async function until(js: string, what: string, ms = 15_000) {
  // A page mid-navigation drops the reply; that's "not yet", not an answer.
  const now = () => ev(js).catch((e) => { if (/navigated|closed|context/i.test(String(e))) return false; throw e; });
  for (let i = 0; i < ms / 100; i++) { if (await now()) return; await Bun.sleep(100); } // sleep: the gap between polls of the page's own condition
  throw new Error(`never saw ${what}; the page: ${await where()}`);
}
const asking = `!!document.querySelector(".guide")?.textContent.includes("Want to add a repo")`;

test.skipIf(!browser)("a new game: the dialog says it's making it, its commit shows, a commit reads Deploy afresh, and Deploy opens its tab", async () => {
  // An empty account: Getting started asks for a repo, and the New game dialog is up.
  await until(`!!document.querySelector("#starter-yes") && ${asking}`, "the New game dialog and Getting started asking");
  // Its name came with the link, so who sees it is folded away: the line above the button says it, and follows the choice.
  const who = () => ev(`document.querySelector("#starter-who").textContent`);
  const pick = (v: string) => ev(`(() => { const s = document.querySelector("#starterform").visibility; s.value = "${v}"; s.dispatchEvent(new Event("change")); })()`);
  expect(await who()).toContain("anyone can see it");
  await pick("private");
  expect(await who()).toContain("Only you can see it");
  await pick("public");
  expect(await who()).toContain("anyone can see it");
  await ev(`document.querySelector("#starter-yes").click()`);
  await until(`document.querySelector("#startermsg")?.textContent.includes("Making Moon Golf")`, "the dialog saying it's making the game");
  release();
  // The game opens where it is made, playing; its files are a page away, for whoever asks.
  await until(`location.pathname + location.search === "/make.html?repo=ryan/moon-golf"`, "the game, being made");
  await view.navigate(`http://localhost:${server.port}/#/r/ryan/moon-golf`);
  await until(`/^#\\/[rf]\\/ryan\\/moon-golf(\\/|$)/.test(location.hash)`, "the new repo's page");
  // The repo it just made answers Getting started's question.
  await until(`!!document.querySelector(".guide-fab") && !${asking}`, "Getting started no longer asking for a repo");

  // The file that came in over git lists that commit, not "Not committed yet".
  await ev(`location.hash = "#/f/ryan/moon-golf/game.ts"`);
  await until(`document.querySelector("#commits")?.textContent.includes("from the starter")`, "the file's commit from git");
  expect(await ev(`document.querySelector("#commits").textContent`)).not.toContain("Not committed yet");

  // A commit from the file page reads the Deploy panel again.
  await until(`!!document.querySelector("#deploy")`, "the Deploy panel");
  const doc = (await (await call("ryan", "/api/repos/ryan/moon-golf/do/file?path=game.ts")).json()) as { lines: { id: string; rev: number }[] };
  const l = doc.lines[0]!;
  expect((await post(call, "ryan", "/api/repos/ryan/moon-golf/do/ops?path=game.ts", { ops: [{ kind: "set", line: l.id, base: l.rev, text: "export const hole = 2;" }] })).status).toBe(200);
  await Bun.sleep(300);
  const before = deployReads;
  await ev(`(() => { document.querySelector("#msg").value = "tee off"; document.querySelector("#commit-form").requestSubmit(); })()`);
  await until(`document.querySelector("#commits")?.textContent.includes("tee off")`, "the commit listed");
  // It shows git's sha, the one git and the Backups panel show, not codeSplitter's own id (#7044).
  const tip = Bun.spawnSync(["git", "--git-dir", call.artifacts.path("ryan--moon-golf"), "rev-parse", "main"]).stdout.toString().trim();
  expect(tip).toMatch(/^[0-9a-f]{40}$/);
  expect(await ev(`document.querySelector("#commits .commit code").textContent`)).toBe(tip.slice(0, 7));
  for (let i = 0; i < 50 && deployReads === before; i++) await Bun.sleep(100);
  expect(deployReads).toBeGreaterThan(before);

  // The flow bar's Deploy brings up the Features tab the panel sits on.
  expect(await ev(`!!document.getElementById("deploy").closest("[hidden]")`)).toBe(true);
  await ev(`document.querySelector('[data-flow="deploy"]').click()`);
  await until(`!document.getElementById("deploy").closest("[hidden]")`, "the Deploy panel shown");
});

test.skipIf(!browser)("eqosys's Make door, for a game already made, opens it instead of asking to make it again", async () => {
  // The first test made ryan's moon-golf. The Studio's Make door sends the maker to the same New game address later on.
  // Leave a tick later, so this evaluate's reply comes back before the page goes ("Inspected target navigated").
  await ev(`(() => { window.oldPage = true; setTimeout(() => { location.href = "/?starter=moon-golf&title=Moon%20Golf"; }); })()`);
  await until(`!window.oldPage && document.readyState === "complete"`, "the page loaded afresh");
  await until(`location.pathname + location.search === "/make.html?repo=ryan/moon-golf"`, "the game, being made");
  // Back in the app for the tests after this one.
  await view.navigate(`http://localhost:${server.port}/#/r/ryan/moon-golf`);
});

test.skipIf(!browser)("a file opened while its repo is still being copied in says so, and shows by itself once it lands (#8518)", async () => {
  const artifact = "ryan--slow-copy", landed = Promise.withResolvers<void>();
  const art = await call.artifacts.create(artifact);
  await push(art.remote, art.token, { changes: { "notes.md": "landed at last\n" }, message: "upstream", author: "upstream" });
  // The row a dig leaves, made after the push, so no file of it is open here yet.
  await call.env.DB.prepare("INSERT INTO repos (owner, name, visibility, created_at, artifact, artifact_remote, branch) VALUES ('ryan', 'slow-copy', 'public', ?, ?, ?, 'main')").bind(Date.now(), artifact, art.remote).run();
  const copy = call.artifacts.forking(artifact, () => landed.promise);
  await ev(`location.hash = "#/f/ryan/slow-copy/notes.md"`);
  await until(`document.querySelector("#app").innerText.includes("still being copied in")`, "the page saying the repo is still being copied in");
  expect(await ev(`document.querySelector("#app").innerText`)).not.toContain("Something went wrong");
  landed.resolve();
  await copy;
  await until(`document.querySelector("#lines")?.textContent.includes("landed at last")`, "the file, with no reload");
});
