// The whole walk, as a person takes it, through the running app (scripts/dev.ts, a stand-in eqosys, headless Chrome):
// land on the one-screen landing, Create your world, sign in, back on your world (at /world, the room's link never in
// the address bar) with Copy focused, your artist connects over MCP and the console says Connected (Pick your land is
// offered; keep the desert), it says what it is doing and edits the starter (an edit alone makes the world, as a
// write does), the world is up, the
// Galaxy tile unlocks and is the bright one, pointing at it gets the galaxy ready before any click, you sign for your
// land and walk east onto the next plot; on the next visit the page gets it ready by itself with your plot, and the
// click only shows it; back at the root you go straight to your world. Plus: signed out, a locked tile gets nothing ready.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { freePort, launchChrome, load, openTab, type Tab, waitFor } from "../../../scripts/chrome.ts";
import { fakeEqosys, scrawlOnPad, signIn } from "./eqosys-kit.ts";

setDefaultTimeout(120_000); // Bun bundles the page cold, then the AI's world loads three.js

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let server: ReturnType<typeof Bun.spawn>;
let base = "";
const eqosys = await fakeEqosys();
beforeAll(async () => {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = Bun.spawn(["bun", "scripts/dev.ts", "--port", String(port), "--with-parent"], { cwd: join(import.meta.dir, ".."), env: { ...process.env, EQOSYS_URL: eqosys.url }, stdout: "ignore", stderr: "inherit" });
  chrome = await launchChrome();
  for (let i = 0; i < 300; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await Bun.sleep(100); }
});
afterAll(() => { chrome?.stop(); server?.kill(); eqosys.stop(); });

/** What the page has asked of the galaxy's routes so far. */
const galaxyFetches = (tab: Tab) => tab.eval<string[]>(`performance.getEntriesByType("resource").map((e) => new URL(e.name).pathname).filter((p) => p.startsWith("/api/galaxy/"))`);
const pointAt = (tab: Tab) => tab.eval(`document.querySelector("[data-galaxy-tile]").dispatchEvent(new PointerEvent("pointerover", { bubbles: true }))`);
const tool = (tab: Tab, name: string, args: object) => tab.eval(`(async () => __commands.run(${JSON.stringify(name)}, ${JSON.stringify(args)}))()`);

test("landing to world to galaxy: one bright next step on each screen, and the galaxy ready before the click", async () => {
  const tab = await openTab(chrome.cdp, { w: 1024, h: 720 }, false, true);
  await load(chrome.cdp, tab, base, 0);
  await waitFor(tab, "the landing", `!!document.querySelector(".landing")`, 60_000);
  expect(await tab.eval<string[]>(`[...document.querySelectorAll(".landing .bright")].map((b) => b.textContent)`)).toEqual([expect.stringContaining("Create your world")]);

  // Create your world, signed in at the stand-in eqosys: back on your world, on the first screen, Copy focused, and
  // no Roam tile yet.
  eqosys.as({ id: "u_ada", email: "ada@example.com", name: "Ada" });
  const room = await signIn(tab, eqosys.url);
  await waitFor(tab, "Copy focused", `document.activeElement?.matches(".dock button.big")`);
  expect(await tab.eval<string>(`document.querySelector(".dock").dataset.state`)).toBe("need-agent");
  expect(await tab.eval<boolean>(`!!document.querySelector("[data-galaxy-tile], .pick")`)).toBe(false);
  // Streaming this: the room shows nowhere on screen or in the address bar until the eye is pressed.
  expect(await tab.eval<boolean>(`location.href.includes(${JSON.stringify(room)}) || document.body.innerText.includes(${JSON.stringify(room)})`)).toBe(false);
  expect(await tab.eval<boolean>(`!!document.querySelector(".landing")`)).toBe(false);

  // The agent starts with the room's MCP line: Claude Code's initialize, and the console says Connected, by name.
  await waitFor(tab, "the relay", `!!document.querySelector(".live.on")`, 20_000);
  const mcp = await fetch(`${base}/api/r/${room}/mcp`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", version: "2" } } }) });
  expect(mcp.ok).toBe(true);
  await waitFor(tab, "Connected", `document.querySelector(".dock").dataset.state === "connected" && document.querySelector(".link-card")?.textContent.includes("Claude Code")`);
  // Signed in, world not made: the tile is there now, locked, and pointing at it gets nothing ready.
  await pointAt(tab);
  await Bun.sleep(1500);
  expect(await galaxyFetches(tab)).toEqual([]);
  expect([...eqosys.unlocked]).toEqual([]);
  // Connected: Pick your land is offered; the desert kept.
  await waitFor(tab, "Pick your land", `!!document.querySelector(".pick-keep")`);
  await tab.eval(`document.querySelector(".pick-keep").click()`);
  // Then it looks, says what it's doing, and changes the starter with one edit (no whole-file write).
  await tool(tab, "page_read", {});
  await tool(tab, "page_status", { text: "Asking about your world" });
  expect(await tab.eval<string>(`document.querySelector(".feed .t-say")?.textContent`)).toContain("Asking about your world");
  // Its words are the caption over the world too (#6911).
  await waitFor(tab, "the status caption", `document.querySelector(".caption .cap-text")?.textContent === "Asking about your world"`);
  // A note typed in the console goes to the agent with the reply to its next call.
  await tab.eval(`(() => { const i = document.querySelector(".note input"); i.value = "add a pond"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await tab.eval(`document.querySelector(".note button").click()`);
  await waitFor(tab, "the note waiting", `document.querySelector(".note-says")?.textContent.includes("add a pond")`);
  expect(await tool(tab, "page_edit_file", { path: "world.js", find: "cactus(18,", replace: "cactus(30," })).toMatchObject({ ok: true, user_note: "add a pond" });
  await waitFor(tab, "the note taken", `document.querySelector(".note-says")?.textContent.includes("got your note")`);
  // The edit takes the caption over: the file it changed, by name.
  await waitFor(tab, "the build caption", `document.querySelector(".caption .cap-text")?.textContent === "Changing world.js"`);

  // The world is up: the console says made, and Roam unlocks and is the one bright control.
  await waitFor(tab, "the galaxy unlocked", `!!document.querySelector("[data-galaxy-tile].next")`, 45_000);
  // The focus goes on to Roam, the next step.
  await waitFor(tab, "the Galaxy tile focused", `document.activeElement?.matches("[data-galaxy-tile].next")`);
  expect(await tab.eval<string>(`document.querySelector(".dock").dataset.state`)).toBe("made");
  // Made, it is kept on the eqosys account, and eqosys's toast says so.
  await waitFor(tab, "the achievement toast", `document.querySelector(".eq-toasts")?.textContent.includes("world-builder")`);
  expect([...eqosys.unlocked]).toEqual(["played", "world-builder"]);
  expect(await tab.eval<boolean>(`!document.querySelector(".dock button.big")`)).toBe(true);

  // Pointing at it gets the galaxy ready. Not signed for your land yet, so no plot is claimed, but three.js, the scene
  // and your own land are ready before any click.
  await pointAt(tab);
  await waitFor(tab, "the galaxy ready", `agentGalaxy.state().preload.now === "ready"`, 45_000, "agentGalaxy.state()");
  const first = await galaxyFetches(tab);
  expect(first).toContain("/api/galaxy/sign");
  expect(first.includes("/api/galaxy/claim")).toBe(false);
  expect(await tab.eval<boolean>(`agentGalaxy.state().preload.early`)).toBe(true);

  // The click: sign for your land on the pad, and you're in on your own land, drawn in 3D.
  type In = { ready: boolean; me: { id: string; x: number; y: number }; live: { kind: string }; shows: Record<string, string> };
  await tab.eval(`document.querySelector("[data-galaxy-tile]").click()`);
  await waitFor(tab, "the sign pad", `agentGalaxy.state().signing`, 10_000, "agentGalaxy.state()");
  await scrawlOnPad(tab);
  await tab.eval(`document.querySelector(".sign-done").click()`);
  const yours = `(() => { const s = agentGalaxy.state(); return s.ready && s.shows[s.me.x + "," + s.me.y] === "land"; })()`;
  await waitFor(tab, "your land", yours, 15_000, "agentGalaxy.state()");
  const s = await tab.eval<In>(`agentGalaxy.state()`);
  expect(s.live.kind).toBe("mine");

  // East off your plot, onto the one next door.
  const east = await tab.eval<{ plot: { x: number; y: number } }>(`agentGalaxy.walk(0.6, 0)`);
  expect(east.plot).toEqual({ x: s.me.x + 1, y: s.me.y });

  // Next visit, signed: the page gets the galaxy ready by itself (your plot claimed, the plots around it and your land
  // read), and the click only shows it.
  await load(chrome.cdp, tab, `${base}/r/${room}`, 0);
  await waitFor(tab, "the galaxy ready again", `agentGalaxy.state().preload.now === "ready"`, 45_000, "agentGalaxy.state()");
  expect(await galaxyFetches(tab)).toEqual(expect.arrayContaining(["/api/galaxy/claim", "/api/galaxy/plots"]));
  expect(await tab.eval<string[]>(`agentGalaxy.state().preload.lands`)).toContain(s.me.id);
  await tab.eval(`document.querySelector("[data-galaxy-tile]").click()`);
  await waitFor(tab, "your land at once", yours, 2_000, "agentGalaxy.state()");
  // Back to your world and in again, twice: the layer goes with the galaxy's element and comes back, one at a time.
  for (const n of [1, 2]) {
    await tab.eval(`document.querySelector(".galaxy-back").click()`);
    await waitFor(tab, `the layer gone (${n})`, `!document.querySelector(".galaxy-layer") && !!document.querySelector(".dock")`);
    await tab.eval(`document.querySelector("[data-galaxy-tile]").click()`);
    await waitFor(tab, `your land again (${n})`, yours, 15_000, "agentGalaxy.state()");
    expect(await tab.eval<number>(`document.querySelectorAll(".galaxy-layer").length`)).toBe(1);
  }

  // Back at the root another day, signed in: the landing, on your world's room, and My world opens it.
  await load(chrome.cdp, tab, base, 0);
  const atRoot = `location.pathname === "/world" && sessionStorage.getItem("agentworld:tab") === "${room}" && !!document.querySelector(".landing .l-mine")`;
  await waitFor(tab, "the landing", atRoot, 30_000);
  // A ready-made world tried from it opens in a room of its own: your saved world stays as it was.
  const theirs = await fetch(`${base}/api/r/${room}/world`).then((r) => r.text());
  await tab.eval(`document.querySelector(".landing [data-try]").click()`);
  await waitFor(tab, "the sample in its own room", `!!sessionStorage.getItem("agentworld:tab") && sessionStorage.getItem("agentworld:tab") !== "${room}" && !!document.querySelector(".dock")`, 30_000);
  expect(await fetch(`${base}/api/r/${room}/world`).then((r) => r.text())).toBe(theirs);
  await load(chrome.cdp, tab, base, 0);
  await waitFor(tab, "the landing again", atRoot, 30_000);
  await tab.eval(`document.querySelector(".landing .l-mine").click()`);
  await waitFor(tab, "your world", `!document.querySelector(".landing") && document.querySelector(".dock")?.dataset.state === "made"`);
  // Made: how it is built, and exactly two buttons, Edit it and the galaxy.
  expect(await tab.eval<number>(`document.querySelectorAll(".stage.won .parts li").length`)).toBeGreaterThan(0);
  expect(await tab.eval<string[]>(`[...document.querySelectorAll(".stage.won button")].map((b) => b.dataset.copy ?? (b.hasAttribute("data-galaxy-tile") ? "galaxy" : "other"))`)).toEqual(["edit", "galaxy"]);
  // Start over and Undo are in Cmd+K: the starter world comes back, and Undo brings yours back.
  const worldJs = `__commands.run("page_read_file", { path: "world.js" }).then((r) => r.text)`;
  const made = await tab.eval<string>(worldJs);
  await tab.eval(`void __commands.run("page_start_over", {})`);
  await waitFor(tab, "the starter world", `${worldJs}.then((t) => t !== ${JSON.stringify(made)})`);
  await tab.eval(`void __commands.run("page_undo_last", {})`);
  await waitFor(tab, "your world back", `${worldJs}.then((t) => t === ${JSON.stringify(made)})`);
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
});

test("an agent that started first shows as connected, and a bot's build with the page closed is there when it opens", async () => {
  const room = "headlessroom2345", api = `${base}/api/r/${room}`;
  // The agent connects before any page is open.
  await fetch(`${api}/mcp`, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { clientInfo: { name: "codex-mcp-client" } } }) });
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false, true);
  await load(chrome.cdp, tab, `${base}/r/${room}`, 0);
  await waitFor(tab, "Connected", `document.querySelector(".dock")?.dataset.state === "connected" && document.querySelector(".link-card")?.textContent.includes("Codex")`, 60_000);
  expect(await tab.eval<string>(`document.querySelector(".mcp-pill").textContent`)).toBe("MCP: active");
  // The console is a window now: the arrow keys on its title bar move it, and this tab keeps the spot.
  const left = () => tab.eval<number>(`document.querySelector(".dock").getBoundingClientRect().left`);
  const was = await left();
  await tab.eval(`document.querySelector(".term-bar").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }))`);
  expect(await left()).toBeLessThan(was);
  expect(await tab.eval<string>(`sessionStorage.getItem("agentworld:console:${room}")`)).toStartWith(`${Math.round(await left())},`);
  // A write while you watch lands on the construction site: its block and its line.
  await fetch(`${api}/tools/page_write_file`, { method: "POST", body: JSON.stringify({ path: "notes.txt", text: "a pond to the east" }) });
  await waitFor(tab, "the site", `document.querySelector(".feed")?.textContent.includes("+ notes.txt 18 B") && !!document.querySelector('.block[title^="notes.txt "]')`);
  // The page keeps what it has on the server a second later.
  for (let i = 0; i < 100 && !(await fetch(`${api}/world`).then((r) => r.ok)); i++) await Bun.sleep(100);

  // Closed: a bot builds with curl, on its schedule.
  await load(chrome.cdp, tab, "about:blank", 0);
  await Bun.sleep(300);
  const built = await fetch(`${api}/build`, { method: "POST", body: `document.body.textContent = "the bot was here";` });
  expect(await built.text()).toContain("ok\nnote: no page is open");
  await load(chrome.cdp, tab, `${base}/r/${room}`, 0);
  await waitFor(tab, "the bot's build", `__commands.run("page_read_file", { path: "world.js" }).then((r) => r.text?.includes("the bot was here"))`, 30_000);
  expect(await tab.eval<string>(`__commands.run("world_connect", {}).then((r) => r.mcp)`)).toBe(`${api}/mcp`);
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
});

test("signed out, pointing at or touching the Galaxy tile gets nothing ready", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true, true);
  await load(chrome.cdp, tab, base, 0);
  await waitFor(tab, "the landing", `!!document.querySelector(".l-skip")`, 60_000);
  await tab.eval(`document.querySelector(".l-skip").click()`);
  await waitFor(tab, "the relay", `!!document.querySelector(".live.on")`, 20_000);
  const room = await tab.eval<string>(`sessionStorage.getItem("agentworld:tab")`);
  await fetch(`${base}/api/r/${room}/status`, { method: "POST", body: "connected" });
  await waitFor(tab, "the console", `!!document.querySelector("[data-galaxy-tile].locked")`);
  await tab.eval(`document.querySelector("[data-galaxy-tile]").dispatchEvent(new Event("touchstart", { bubbles: true }))`);
  await pointAt(tab);
  await Bun.sleep(1500);
  expect(await galaxyFetches(tab)).toEqual([]);
  expect(await tab.eval<string>(`agentGalaxy.state().preload.now`)).toBe("none");
});

test("a pasted prompt needs no setup: the agent's first curl says it is connected", async () => {
  const room = "pastedroom234567";
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false, true);
  await load(chrome.cdp, tab, `${base}/r/${room}`, 0);
  await waitFor(tab, "the page", `!!document.querySelector(".l-skip, .dock")`, 60_000);
  await tab.eval(`document.querySelector(".l-skip")?.click()`);
  await waitFor(tab, "the relay", `!!document.querySelector(".live.on")`, 20_000);
  expect((await fetch(`${base}/api/r/${room}/status`, { method: "POST", body: "connected" })).ok).toBe(true);
  await waitFor(tab, "Connected", `document.querySelector(".dock").dataset.state === "connected" && document.querySelector(".feed .t-say")?.textContent.includes("connected")`);
});
