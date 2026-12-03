// A world near the cap loads (#6758): the seeded 5 MB town (scripts/heavy-world.ts) sent the way an agent with curl
// sends it, a file a call, to a room open in headless Chrome on a phone, and world_build hears its frame load it clean.
// Its frame document is about twice the world (each script a data: URL); scripts/measure-heavy.ts times it on a
// throttled phone in Agent Galaxy.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { arr, bool, obj, opt, str } from "@rustybuns/util/guard";
import { freePort, launchChrome, load, openTab } from "../../../scripts/chrome.ts";
import { heavyWorld } from "../scripts/heavy-world.ts";
import { UNCHECKED } from "../src/home.ts";
import { WORLD_MAX } from "../src/page.ts";

setDefaultTimeout(180_000); // Bun bundles the page cold, then 10 MB of frame document and three.js load

const ROOM = `heavy${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`;
const Reply = obj({ ok: opt(bool()), error: opt(str(2000)), errors: opt(arr(str(600), 20)), said: opt(arr(str(600), 20)) });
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

test("a world 20,000 characters under the cap is taken, a file a call, and its frame loads it clean on a phone", async () => {
  const { "world.js": code, ...rest } = heavyWorld();
  const chars = [code!, ...Object.values(rest)].reduce((n, t) => n + t.length, 0);
  expect(chars).toBeGreaterThan(WORLD_MAX * 0.99);
  expect(chars).toBeLessThanOrEqual(WORLD_MAX);

  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true, true);
  await load(chrome.cdp, tab, `${base}/r/${ROOM}`, 0);
  // A fresh room nobody signed into shows the landing, which has no relay dot: ask the relay itself. Until the page's
  // socket is up the room answers by itself (with UNCHECKED), and a write then races the page coming up and can be
  // lost (#7136): wait for the page's own answer, as kit.test.ts does.
  for (const end = Date.now() + 60_000; !(await call("page_read")).said?.every((s) => s !== UNCHECKED); await Bun.sleep(200)) {
    if (Date.now() > end) throw new Error("the page never reached the relay");
  }
  for (const [path, text] of Object.entries(rest)) expect(await call("page_write_file", { path, text })).toMatchObject({ ok: true });
  expect(await call("world_build", { code })).toEqual({ ok: true, errors: [] });
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
});
