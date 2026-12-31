// A new app from the starter, started inside codeSplitter (#6841): your profile's repo bar has "From the starter",
// which asks for a name and title and makes the repo (POST /api/github/starter) from a faked GitHub. ⌘K has the
// same entry. The app is the real worker; the page is served from source, so this needs a browser (Bun.WebView)
// and skips without one.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arr, int, obj, str } from "@rustybuns/util/guard";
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
/** Whether the live-updates script fails to load. */
let sockGone = false;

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
  // The file page imports its live socket (build.ts makes it an ES module). This server only answers HTTP, so the socket
  // itself is turned away. With `sockGone` the script is a 404 (#8517).
  const sock = await (await Bun.build({ entrypoints: [join(src, "page-socket.ts")], target: "browser", format: "esm" })).outputs[0]!.text();
  const file = (path: string, type: string) => new Response(Bun.file(path), { headers: { "content-type": type } });
  server = pageServer((req) => {
    const { pathname, search } = new URL(req.url);
    if (pathname === "/") return file(join(src, "client.html"), "text/html");
    if (pathname === "/vendor/lucide.min.js") return file(join(scratch, "lucide.min.js"), "text/javascript");
    if (pathname === "/ui.js") return new Response(uiKit, { headers: { "content-type": "text/javascript" } });
    if (pathname === "/commands.js") return new Response(commands, { headers: { "content-type": "text/javascript" } });
    if (pathname === "/page-socket.js") return sockGone ? new Response("not found", { status: 404 }) : new Response(sock, { headers: { "content-type": "text/javascript", "cache-control": "no-store" } });
    // The terminal without its Linux: the page around it is what is tested.
    if (pathname === "/terminal.js") return new Response('export const unkernelBase = "/"; export const openTerminal = async () => ({ stop() {} });', { headers: { "content-type": "text/javascript" } });
    if (req.headers.get("upgrade")?.toLowerCase() === "websocket") return new Response("no sockets here", { status: 503 });
    if (pathname.startsWith("/fonts/")) return file(join(src, pathname), "text/css");
    // The browser is ana, signed in.
    // This server is the site: the worker behind it is at another origin, so the browser's Origin would read as cross-site.
    const headers = new Headers(req.headers); headers.delete("origin"); headers.delete("sec-fetch-site");
    return call("ana", pathname + search, { method: req.method, headers, body: req.body });
  });
  view = await openView(`http://localhost:${server.port}/#/u/ana`);
}, 60_000);
afterAll(() => {
  restore(); Object.assign(STARTER, was);
  if (browser) { closeView(view); server?.stop(true); rmSync(scratch, { recursive: true, force: true }); }
});

const ev = (js: string) => view.evaluate(js);
/** What a file page shows: its lines, who wrote each, the connection line ("" for none), error toasts and the page's first words. */
const filePage = obj({ text: str(5_000, { min: 0 }), by: arr(str(100), 100), net: str(200, { min: 0 }), failed: int(0, 100), app: str(300) });
/** Where the page stood when a wait gave up: its route, the headings a person sees, and what any form said. */
const where = () => ev(`JSON.stringify({ hash: location.hash,
  headings: [...document.querySelectorAll("h1, h2, dialog[open] b")].filter((h) => h.getClientRects().length).map((h) => h.textContent.trim()).slice(0, 30),
  said: [...document.querySelectorAll(".formmsg")].map((m) => m.textContent.trim()).filter(Boolean) })`);
async function until(js: string, what: string, ms = 15_000) {
  for (let i = 0; i < ms / 100; i++) { if (await ev(js)) return; await Bun.sleep(100); }
  throw new Error(`never saw ${what}; the page: ${await where()}`);
}

test.skipIf(!browser)("From the starter on your repo bar makes a new app of yours holding the starter's files", async () => {
  await until(`!!document.querySelector("#newrepo [data-starter]")`, "From the starter on the repo bar");
  // ⌘K finds it too: the palette loads its commands when it opens (onOpen), so do what opening does
  await ev(`webTools(true).then(() => (window.__tools = true))`);
  await until(`window.__tools === true`, "the palette's commands");
  expect(await ev(`rbCommands.listCommands().some((c) => c.title === "New app from the starter")`)).toBe(true);
  await ev(`document.querySelector("#newrepo [data-starter]").click()`);
  await until(`!!document.querySelector("#starterform")`, "the starter dialog");
  // the words people see say nothing of git
  expect(await ev(`/\\b(git|commit|branch|clone|push|pull|fork)\\b/i.test(document.querySelector("#starterform").closest("dialog, [role=dialog]")?.textContent ?? document.querySelector("#starterform").textContent)`)).toBe(false);
  await ev(`(() => { const f = document.querySelector("#starterform"); f.name.value = "rocket-golf"; f.title.value = "Rocket Golf!"; f.requestSubmit(); })()`);
  // A new repo opens on its README, so its page is "#/r/…" for a moment and then "#/f/…/README.md": either is the new repo's page.
  await until(`/^#\\/[rf]\\/ana\\/rocket-golf(\\/|$)/.test(location.hash)`, "the new repo's page");

  const repo = await call.artifacts.get("ana--rocket-golf"), read = async (path: string) => (await repo.readFile({ ref: "main", path }))!.text();
  expect(await read("src/main.ts")).toBe("// Rocket Golf!\nwindow.rocketGolf = harness;\n");
  expect(JSON.parse(await read("package.json")).name).toBe("rocket-golf");

  // Its README is about this game in the maker's own repo: Deploy is how it goes online, nothing of the monorepo (#6989).
  const md = await read("README.md");
  expect(md).toStartWith("# Rocket Golf!\n");
  expect(md).toContain("**Deploy** in codeSplitter");
  expect(md).not.toMatch(/monorepo|Run it yourself|bun run probe|<!--|-->/);

  // Opened, its lines are the maker's first commit: blame names ana, not "upstream" (#6995).
  await ev(`location.hash = "#/f/ana/rocket-golf/README.md"`);
  // Once the page has finished drawing, not on its first paint: a page that fails after that takes the lines away (#8479).
  await until(`(() => { if (window.__route !== routing) { window.__route = routing; window.__drawn = false; routing.then(() => (window.__drawn = window.__route === routing)); }
    const by = [...document.querySelectorAll("#lines .ln .by")].map((b) => b.textContent);
    return window.__drawn && by.length > 5 && by.every((b) => b === "ana"); })()`, "every line of the README by ana on the finished page");
});

test.skipIf(!browser)("a file stays on the page when its live-updates script won't load, and one line says updates are off (#8517)", async () => {
  const send = async (url: string, body: unknown) => expect((await call("ana", url, { method: "POST", body: JSON.stringify(body) })).ok).toBe(true);
  await send("/api/repos", { name: "notes", visibility: "public" });
  await send("/api/repos/ana/notes/files", { path: "todo.md", content: "buy rope\nfix the winch\nring Bo\n" });
  sockGone = true;
  try {
    // A fresh load: a script the page already has is never asked for again.
    await view.navigate(`http://localhost:${server.port}/?fresh#/f/ana/notes/todo.md`);
    await until(`typeof routing !== "undefined" && !!routing && routing.then(() => true)`, "the page finished drawing");
    const page = filePage(JSON.parse(str(10_000)(await ev(`JSON.stringify({ text: document.querySelector("#lines")?.innerText ?? "", by: [...document.querySelectorAll("#lines .ln .by")].map((b) => b.textContent),
      net: document.querySelector("#net")?.innerText.trim() ?? "", failed: document.querySelectorAll(".fail").length, app: document.querySelector("#app").innerText.slice(0, 300) })`))));
    expect(page.app).not.toContain("page-socket");
    expect(page.text).toContain("fix the winch");
    expect(page.by.length).toBeGreaterThan(2);
    expect(page.by.every((b) => b === "ana")).toBe(true);
    expect(page.net).toBe("Live updates are off. Reload to retry.");
    expect(page.failed).toBe(0);
    // A file that can't be read still says so.
    await ev(`location.hash = "#/f/ana/notes/gone.md"`);
    await until(`document.querySelector("#app h1")?.textContent === "Couldn't open this page"`, "the missing file's error");
  } finally { sockGone = false; }
});

test.skipIf(!browser)("an agent's thread stays on the page when its live-updates script won't load, and still works (#8522)", async () => {
  const send = async (url: string, body: unknown) => { const res = await call("ana", url, { method: "POST", body: JSON.stringify(body) }); expect(res.ok).toBe(true); return res.json(); };
  await send("/api/repos", { name: "crew", visibility: "public" });
  await send("/api/repos/ana/crew/files", { path: "todo.md", content: "buy rope\n" });
  // An agent that works until it is stopped.
  let done = () => {};
  call.env.AGENT_EXEC = () => new Promise((r) => { done = () => r({ code: 0, out: "done" }); });
  const { id } = obj({ id: int(1, 1e9) })(await send("/api/repos/ana/crew/agents", { path: "todo.md", harness: "claude", task: "coil the rope" }));
  const thread = `/repos/ana/crew/agents/${id}/thread`, page = `http://localhost:${server.port}/?thread`, msgs = `(document.querySelector(".t-msgs")?.innerText ?? "")`;
  const drawn = `typeof routing !== "undefined" && !!routing && routing.then(() => true)`;
  sockGone = true;
  try {
    await view.navigate(`${page}1#/t/ana/crew/${id}`);
    await until(drawn, "the page finished drawing");
    expect(await ev(msgs)).toContain("coil the rope");
    expect(await ev(`document.querySelector("#net")?.innerText.trim()`)).toBe("Live updates are off. Reload to retry.");
    // What you say goes in, and comes back in the answer.
    await ev(`(() => { const f = document.querySelector(".t-say"); f.text.value = "the red one"; f.requestSubmit(); })()`);
    await until(`${msgs}.includes("the red one") && !document.querySelector(".t-msg.sending")`, "what ana said, from the server");
    // This browser kept the thread; what was said since is read when it opens again.
    await until(`(localStorage.getItem("cs_thread:ana/crew/${id}") ?? "").includes("the red one")`, "the thread kept in the browser");
    await send(`/api${thread}`, { text: "and the blue one" });
    await view.navigate(`${page}2#/t/ana/crew/${id}`);
    await until(drawn, "the page finished drawing again");
    expect(await ev(msgs)).toContain("and the blue one");
    // Stop says so without a push.
    await ev(`document.querySelector(".t-runs [data-stop]").click()`);
    await until(`!!document.querySelector(".t-runs .st") && !document.querySelector(".t-runs .st.running")`, "the run stopped");
    // In the app it opens as a modal, which stays open too.
    await ev(`void openThread("ana", "crew", "${id}")`);
    await until(`!!threadOpen && !!document.activeElement?.matches("dialog.tdlg[open] input")`, "the thread finished opening in a modal");
    expect(await ev(`document.querySelector("dialog.tdlg .t-msgs").innerText`)).toContain("and the blue one");
    await ev("threadOpen()");
    // The same link with no run in it is the repo's terminal.
    await ev(`location.hash = "#/t/ana/crew"`);
    await until(`!!document.querySelector("#term") && !document.querySelector(".t-msgs")`, "the terminal");
    // A thread that can't be read still says so.
    await ev(`location.hash = "#/t/ana/crew/999"`);
    await until(`document.querySelector("#app h1")?.textContent === "Couldn't open this page"`, "the missing thread's error");
  } finally { sockGone = false; done(); }
});
