// A write made while the page connects is kept (#7137): an agent writes a.js with no page open, the person opens the
// page, and the moment its socket is up the agent writes ten more, while the room is still handing the page the world
// built without it. Every write the room said ok to is in the page's world afterwards, and in the room's.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { arr, bool, int, obj, opt, rec, str } from "@rustybuns/util/guard";
import { freePort, launchChrome, load, openTab } from "../../../scripts/chrome.ts";
import { UNCHECKED } from "../src/home.ts";
import { KEEP_AFTER_MS } from "../src/saved.ts";

setDefaultTimeout(150_000); // Bun bundles the page cold, after the room keeps its world

const ROOM = `conn${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`;
const Reply = obj({ ok: opt(bool()), error: opt(str(2000)), said: opt(arr(str(600), 20)), files: opt(arr(obj({ path: str(200), bytes: int(0, 10_000_000) }), 200)) });
let chrome: Awaited<ReturnType<typeof launchChrome>>;
let server: ReturnType<typeof Bun.spawn>;
let base = "";
beforeAll(async () => {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = Bun.spawn(["bun", "scripts/dev.ts", "--port", String(port), "--with-parent"], { cwd: join(import.meta.dir, ".."), stdout: "ignore", stderr: "inherit" });
  chrome = await launchChrome();
  for (let i = 0; i < 300; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await Bun.sleep(100); }
});
afterAll(() => { chrome?.stop(); server?.kill(); });

const call = async (name: string, args: unknown = {}) =>
  Reply(await (await fetch(`${base}/api/r/${ROOM}/tools/${name}`, { method: "POST", body: JSON.stringify(args) })).json());
const World0 = obj({ files: rec(str(6_000_000), 200) });
const fromPage = (r: ReturnType<typeof Reply>) => r.said !== undefined && r.said.every((s) => s !== UNCHECKED);

test("files written while the page opens and connects are all in its world", async () => {
  expect(await call("page_write_file", { path: "a.js", text: "export const a = 1;\n" })).toMatchObject({ ok: true });

  // The room keeps its world in its repo a while after the last change, and from then on reads it from there: real
  // time, during which the page's socket is open but its greeting (the world built without it) not yet sent.
  await Bun.sleep(KEEP_AFTER_MS + 2000);

  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false, true);
  const t0 = Date.now(); const urls = new Map<unknown, unknown>();
  chrome.cdp.on((m) => { if (m.sessionId !== tab.sessionId) return; const p = m.params as { requestId?: unknown; url?: unknown } | undefined;
    if (m.method === "Network.webSocketCreated") { urls.set(p?.requestId, p?.url); console.error("DIAG ws created", Date.now() - t0, p?.url); }
    if (m.method === "Network.webSocketHandshakeResponseReceived") console.error("DIAG ws up", Date.now() - t0, urls.get(p?.requestId));
    if (m.method === "Network.requestWillBeSent") console.error("DIAG req", Date.now() - t0, JSON.stringify(m.params).match(/"url":"([^"]+)"/)?.[1]);
    if (m.method === "Runtime.consoleAPICalled") console.error("DIAG console", JSON.stringify(m.params).slice(0, 300)); });
  const socketUp = new Promise<void>((ok) => chrome.cdp.on((m) => { if (m.sessionId === tab.sessionId && m.method === "Network.webSocketHandshakeResponseReceived") ok(); }));
  const opened = load(chrome.cdp, tab, `${base}/r/${ROOM}`, 0);
  await socketUp;
  // The agent doesn't wait for the page: the moment its socket is up, ten files at once.
  const paths = Array.from({ length: 10 }, (_, i) => `b${i}.js`);
  const replies = await Promise.all(paths.map((path, i) => call("page_write_file", { path, text: `export const b = ${i};\n` })));
  console.error("DIAG writes done", Date.now() - t0, JSON.stringify(replies.map((r) => r.said ?? r.error ?? "ok")));
  console.error("DIAG world after writes", Object.keys(World0(await (await fetch(`${base}/api/r/${ROOM}/world`)).json()).files));
  const wrote = paths.filter((_, i) => replies[i]!.ok);
  expect(wrote).toEqual(paths);
  await opened;
  for (const end = Date.now() + 60_000; !fromPage(await call("page_read")); await Bun.sleep(200)) {
    if (Date.now() > end) throw new Error("the page never reached the relay");
  }

  const seen = await call("page_read");
  console.error("DIAG page_read", Date.now() - t0, JSON.stringify(seen).slice(0, 600));
  expect(fromPage(seen)).toBe(true);
  const has = (seen.files ?? []).map((f) => f.path);
  expect(wrote.filter((p) => !has.includes(p))).toEqual([]);
  expect(has).toContain("a.js");
  // And the room keeps what the page has: a reload would open the same world.
  // The page sends its world a second after its last change (galaxyView.ts): look until it has, or 15 s pass.
  const World = obj({ files: rec(str(6_000_000), 200) });
  let missing: string[] = wrote;
  for (const end = Date.now() + 15_000; missing.length && Date.now() < end; await Bun.sleep(250)) {
    const kept = Object.keys(World(await (await fetch(`${base}/api/r/${ROOM}/world`)).json()).files);
    missing = wrote.filter((p) => !kept.includes(p));
  }
  expect(missing).toEqual([]);
});
