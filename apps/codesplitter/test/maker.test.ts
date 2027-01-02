// Making a game (src/make.html, src/maker/): the page a maker lands on. The light says an agent is here only once one has used the
// key; the line that holds the key is never on the page; and it can be taken back. The app is the real worker, the page is served
// from source, so the journey needs a browser (Bun.WebView) and skips without one.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { arr, bool, field, nul, num, obj, str } from "@rustybuns/util/guard";
import { asksIn, HELP_MS, light, QUIET_MS } from "../src/maker/light.ts";
import { begun, edit, readWorld } from "../src/maker/world.ts";
import { buildPlayKit } from "../src/play-kit.ts";
import { local } from "./app-kit.ts";
import { closeView, openView, pageServer } from "./webview.ts";

setDefaultTimeout(30_000);

const STARTER = join(import.meta.dir, "../../starter-game"), src = join(import.meta.dir, "../src");
const read = (path: string) => readFileSync(join(STARTER, path), "utf8");

test("the light never says an agent is here from silence", () => {
  const made = 1_000_000, week = made + 7 * 86_400_000, key = (heard: number | null) => ({ made, heard, expires: week });
  expect(light(null, made)).toBe("none");
  // However long nothing is heard, it is waiting, then help: never here.
  expect(light(key(null), made + 1)).toBe("waiting");
  expect(light(key(null), made + HELP_MS)).toBe("help");
  expect(light(key(null), week - 1)).toBe("help");
  expect(light(key(made + 5), made + 10)).toBe("here");
  expect(light(key(made + 5), made + 5 + QUIET_MS)).toBe("quiet");
  // A key past its week opens nothing, so nobody is here with it.
  expect(light(key(week - 1), week)).toBe("none");
});

test("the first asks are the game's own: three from a new game's AGENTS.md, none once its maker takes them out", () => {
  const asks = asksIn(read("AGENTS.md"));
  expect(asks).toHaveLength(3);
  expect(asks[0]).toBe("Make it snow at night");
  expect(asksIn('# Moon Golf\n\n**"Shout"** is what the moon does.\n\n## Friends\n\nnone')).toEqual([]);
});

test("an edit in World keeps all that the panel doesn't know, and never moves the wrong thing", () => {
  // A new game's own file: a place with nothing in it yet, so World stays out of sight.
  const fresh = read("content/world.json");
  expect(begun(readWorld(fresh))).toBe(false);
  // Its agent gave it weather, a boat and a name; the maker moves the boat.
  const text = JSON.stringify({ kinds: ["house", "boat"], weather: { snow: 2 }, things: [{ kind: "house", x: 0.2 }, { kind: "boat", x: 0.5, name: "Gran's" }] });
  const moved = edit(text, { do: "change", at: 1, was: "boat", to: { x: 0.9 } })!;
  expect(JSON.parse(moved)).toEqual({ kinds: ["house", "boat"], weather: { snow: 2 }, things: [{ kind: "house", x: 0.2 }, { kind: "boat", x: 0.9, name: "Gran's" }] });
  // The agent took the house out meanwhile, so what was second is first: nothing is changed.
  const since = edit(moved, { do: "remove", at: 0, was: "house" })!;
  expect(edit(since, { do: "remove", at: 0, was: "house" })).toBeNull();
  // A file nobody can read is left as it is.
  expect(edit("{ things: oops", { do: "hour", hour: 3 })).toBeNull();
});

const browser = typeof Bun.WebView === "function";
let call: Awaited<ReturnType<typeof local>>, server: ReturnType<typeof Bun.serve>, view: InstanceType<typeof Bun.WebView>, dir = "";
const at = "/api/repos/ana/moon-golf";
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "maker-"));
  await buildPlayKit(join(dir, "play-kit"));
  const ASSETS = { fetch: async (r: Request) => { const f = Bun.file(join(dir, new URL(r.url).pathname)); return await f.exists() ? new Response(f) : new Response(null, { status: 404 }); } };
  call = await local({ GH_CLI: "off", LOADER: true, ASSETS });
  const send = (path: string, body: unknown) => call("ana", path, { method: "POST", body: JSON.stringify(body) });
  await send("/api/login", { name: "ana" });
  await send("/api/repos", { name: "moon-golf", visibility: "public" });
  for (const path of ["AGENTS.md", "index.html", "package.json", "content/first-screen.json", "content/world.json", "src/eqosys.ts", "src/game.ts", "src/main.ts", "src/scene.ts", "src/style.css"])
    await send(`${at}/files`, { path, content: read(path).replaceAll("Starter Game", "Moon Golf").replaceAll("starterGame", "moonGolf") });
  if (!browser) return;
  const built = await Bun.build({ entrypoints: [join(src, "make-page.ts")], target: "browser", format: "esm" });
  const script = await built.outputs[0]!.text();
  // What the page copies is kept here, since a test's browser may refuse the clipboard.
  const page = readFileSync(join(src, "make.html"), "utf8").replace("<head>", () => `<head><script>Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.copied = t; } } });</script>`);
  server = pageServer((req) => {
    const { pathname, search } = new URL(req.url);
    if (pathname === "/make.html") return new Response(page, { headers: { "content-type": "text/html" } });
    if (pathname === "/make-page.js") return new Response(script, { headers: { "content-type": "text/javascript" } });
    if (pathname.startsWith("/fonts/")) return new Response("", { headers: { "content-type": "text/css" } });
    // This server is the site: the worker behind it is at another origin, so the browser's Origin would read as cross-site.
    const headers = new Headers(req.headers); headers.delete("origin"); headers.delete("sec-fetch-site");
    return call("ana", pathname + search, { method: req.method, headers, body: req.body });
  });
  view = await openView(`http://localhost:${server.port}/make.html?repo=ana/moon-golf`);
}, 60_000); // slow: builds the play kit and the page, and starts a browser
afterAll(() => { if (browser) { closeView(view); server?.stop(true); } rmSync(dir, { recursive: true, force: true }); });

const ev = (js: string) => view.evaluate(js);
const State = obj({ title: str(100), light: str(20), heard: nul(num(0, 1e15)), asks: arr(str(80), 3) });
const state = async () => State(JSON.parse(str(5_000)(await ev("JSON.stringify(window.maker?.state() ?? null)"))));
async function until(js: string, what: string, ms = 12_000) {
  for (let i = 0; i < ms / 100; i++) { if (await ev(js)) return; await Bun.sleep(100); } // sleep: the gap between polls of the page's own condition
  throw new Error(`never saw ${what}; the page: ${await ev("document.body.innerText.slice(0, 600)")}`);
}
const press = (words: string) => ev(`[...document.querySelectorAll("#next button")].find((b) => b.textContent === ${JSON.stringify(words)}).click()`);

test.skipIf(!browser)("a maker's first minutes: the game plays, one line to copy, the light turns on when the agent opens the game, and the key can be taken back", async () => {
  await until(`window.maker?.state().light === "none"`, "the game's page");
  expect((await state()).title).toBe("Moon Golf");
  expect(await ev(`document.querySelector("#game").getAttribute("src")`)).toBe(`${at}/play/`);
  // One thing to do, and nothing about code (the name of the maker's own AI aside).
  expect(await ev(`[...document.querySelectorAll("#next button")].map((b) => b.textContent).join()`)).toBe("Copy the line");
  expect(await ev(`/\\b(code|repo|git|commit|branch|token)\\b/i.test(document.body.innerText.replaceAll("Claude Code", ""))`)).toBe(false);

  await press("Copy the line");
  await until(`window.maker.state().light === "waiting" && !!window.copied`, "waiting for the agent");
  const line = str(20_000)(await ev("window.copied")), key = /Bearer (cst_[\w-]+)/.exec(line)![1]!;
  // It holds the key, so it is nowhere on the page.
  expect(await ev(`document.documentElement.outerHTML.includes("cst_")`)).toBe(false);
  // Copied again, it is the same line: an agent already reading keeps its key.
  await press("Copy it again");
  await until(`document.querySelector(".said").textContent.startsWith("Copied")`, "copied again");
  expect(await ev("window.copied")).toBe(line);
  // Someone else opening the public game is not your agent.
  expect((await call(null, `${at}/play-guide`)).status).toBe(200);
  await ev("window.maker.look()");
  expect((await state()).light).toBe("waiting");

  const auth = { headers: { authorization: `Bearer ${key}` } };
  expect((await call(null, `${at}/play-guide`, auth)).status).toBe(200);
  await until(`window.maker.state().light === "here"`, "the agent here");
  expect(await ev(`[...document.querySelectorAll("#next .ask")].map((b) => b.textContent)[0]`)).toBe("Make it snow at night");
  // An agent can't ask after the key, or take it back.
  expect((await call(null, `${at}/play-agent`, auth)).ok).toBe(false);
  expect(await ev(`window.__commands.list().map((c) => c.name).includes("maker_code")`)).toBe(true);

  expect((await call("ana", `${at}/play-agent`, { method: "DELETE" })).status).toBe(200);
  await ev("window.maker.look()");
  expect((await state()).light).toBe("none");
  expect((await call(null, `${at}/play-guide`, auth)).status).toBe(401);
  // Ended somewhere else, so the line kept on the page is dead: the next press makes one that works.
  await press("Copy the line");
  await until(`window.maker.state().light === "waiting" && !!window.copied && !window.copied.includes(${JSON.stringify(key)})`, "a line with a new key");
  const next = /Bearer (cst_[\w-]+)/.exec(str(20_000)(await ev("window.copied")))![1]!;
  expect((await call(null, `${at}/play-guide`, { headers: { authorization: `Bearer ${next}` } })).status).toBe(200);
});

test.skipIf(!browser)("World shows itself when the game has a place: put a house in, move it, and what the agent added since stays", async () => {
  const file = async () => JSON.parse(await (await call(null, `${at}/play/content/world.json?source`)).text());
  await until("!!window.maker?.state().world.things", "the game's page, and its place read");
  await ev("window.maker.look()");
  // Nothing in the place yet, so there is only Play, and Cmd+K opens World early.
  expect(await ev(`document.querySelector("nav").hidden`)).toBe(true);
  await ev(`window.__commands.run("maker_world")`);
  await until(`!document.querySelector("nav").hidden && window.maker.state().space === "world"`, "World");
  await press("house");
  await until(`document.querySelector("#next h2")?.textContent === "The house"`, "the house, picked");
  // Its agent saves a tree at the same moment.
  const now = await file();
  expect((await call("ana", `${at}/play/content/world.json`, { method: "PUT", body: JSON.stringify({ ...now, things: [...now.things, { kind: "tree", x: 0.8 }] }) })).status).toBe(200);
  await ev(`(() => { const s = document.querySelector('#next input[type="range"]'); s.value = "0.1"; s.dispatchEvent(new Event("change")); })()`);
  await until(`window.maker.state().world.things.length === 2`, "both of them");
  await until(`document.querySelector(".said").textContent.startsWith("Saved")`, "saved");
  expect((await file()).things).toEqual([{ kind: "house", x: 0.1 }, { kind: "tree", x: 0.8 }]);
  await press("Done");
  // Two buttons say tree now: one puts another in, and this one is the tree that stands there.
  await until(`document.querySelectorAll("#next .row button:not(.add)").length === 2`, "what is there");
  await ev(`[...document.querySelectorAll("#next .row button:not(.add)")][1].click()`);
  await until(`document.querySelector("#next h2")?.textContent === "The tree"`, "the tree, picked");
  await press("Take it out");
  await until(`window.maker.state().world.things.length === 1`, "the tree gone");
  expect((await file()).things).toEqual([{ kind: "house", x: 0.1 }]);
});

test.skipIf(!browser)("the agent saves a file that breaks the game, reads the error from the open game with one call, and fixes it", async () => {
  const { prompt } = await (await call("ana", `${at}/play-prompt`, { method: "POST" })).json() as { prompt: string };
  const headers = { authorization: `Bearer ${/Bearer (cst_[\w-]+)/.exec(prompt)![1]!}` };
  const Now = obj({ open: bool(), latest: bool(), state: (v) => v, errors: arr(str(1_000), 5), say: str(500) });
  const now = async () => Now(await (await call(null, `${at}/play-now`, { headers })).json());
  const save = (text: string) => call(null, `${at}/play/src/main.ts`, { method: "PUT", headers, body: text }).then((r) => r.status);
  const see = async (what: string, ok: (n: Awaited<ReturnType<typeof now>>) => boolean) => {
    let n = await now();
    for (let i = 0; i < 100 && !ok(n); i++) { await Bun.sleep(250); n = await now(); } // sleep: the open game asks for a new version every few seconds, and the page asks the game
    if (!ok(n)) throw new Error(`never heard ${what}: ${JSON.stringify(n).slice(0, 600)}`);
    return n;
  };
  await ev("window.maker.look()");
  await see("the game on its menu", (n) => n.open && n.latest && field(n.state, "phase") === "menu" && !n.errors.length);
  const good = await (await call(null, `${at}/play/src/main.ts?source`)).text();
  expect(await save(`${good}\nthrow new Error("the moon <b>fell</b> down");`)).toBe(200);
  const broken = await see("the error", (n) => n.latest && n.errors.length > 0);
  expect(broken.errors[0]).toContain("the moon <b>fell</b> down");
  expect(broken.errors[0]).toContain("src/main.ts");
  expect(await save(good)).toBe(200);
  await see("the game well again", (n) => n.latest && field(n.state, "phase") === "menu" && !n.errors.length);
}, 60_000); // slow: two reloads of the open game, each up to 15 s after the save

test.skipIf(!browser)("the agent changes the game: the maker sees it beside the game as it was, puts the old one back, and keeps the next one", async () => {
  const { prompt } = await (await call("ana", `${at}/play-prompt`, { method: "POST" })).json() as { prompt: string };
  const headers = { authorization: `Bearer ${/Bearer (cst_[\w-]+)/.exec(prompt)![1]!}` }, page = "index.html";
  const text = async () => (await call(null, `${at}/play/${page}?source`)).text(), good = await text(), snow = good.replace("<title>", "<title>Snowy ").trimEnd();
  const save = async () => { expect((await call(null, `${at}/play/${page}`, { method: "PUT", headers, body: snow })).status).toBe(200); };
  // The page asks by itself every 20 s; here it is asked each time.
  const heading = (words: string) => until(`window.maker.look().then(() => document.querySelector("#next h2")?.textContent === ${JSON.stringify(words)})`, words);
  await ev("window.maker.look()");
  expect(await ev(`document.querySelector("#before") === null && window.maker.state().changed.length`)).toBe(0);

  // Busy in World, the maker still hears of it, and is taken to it.
  await ev(`window.__commands.run("maker_world")`);
  await until(`window.maker.state().space === "world"`, "World");
  await save();
  const told = "Your game changed. See before and after";
  await until(`window.maker.look().then(() => [...document.querySelectorAll("#next button")].some((b) => b.textContent === ${JSON.stringify(told)}))`, "the change, told in World");
  await press(told);
  await heading("Which one stays?");
  // Two games, and the one that was playing is still the same one.
  expect(await ev(`[...document.querySelectorAll("iframe")].map((f) => f.getAttribute("src").split("#")[0]).join()`)).toBe(`${at}/play-before/,${at}/play/`);
  expect(await ev(`[...document.querySelectorAll("figcaption")].every((c) => c.getBoundingClientRect().height > 0)`)).toBe(true);
  await press("Put the old one back");
  await until(`document.querySelector(".said").textContent.startsWith("It's back")`, "the old one back");
  expect(await ev(`document.querySelector("#before") === null`)).toBe(true);
  expect(await text()).toBe(good);

  await save();
  await heading("Your game changed");
  await press("See before and after");
  await press("Keep the new one");
  await until(`document.querySelector(".said").textContent.startsWith("Kept")`, "the new one kept");
  expect(await text()).toBe(snow);
  expect(await ev("window.maker.state().changed.length")).toBe(0);
});

test("someone who can't change the game is told so, not shown a key", async () => {
  await call("bo", "/api/login", { method: "POST", body: JSON.stringify({ name: "bo" }) });
  expect((await call("bo", `${at}/play-agent`)).status).toBe(403);
  expect((await call("bo", `${at}/play-agent`, { method: "DELETE" })).status).toBe(403);
  expect((await call(null, `${at}/play-agent`)).ok).toBe(false);
});
