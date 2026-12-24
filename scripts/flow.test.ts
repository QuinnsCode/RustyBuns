// `bun run flow` on a small site in a real browser: it finds the screens by pressing, drafts the list, and the camera
// stands on each screen of that list on every device.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEVICES } from "../packages/cms/src/flow.ts";
import { check } from "../packages/cms/src/guard.ts";
import { Seen, type Pose } from "../packages/cms/src/flow-shapes.ts";
import { chromeStartMs, launchChrome, type Chrome } from "./chrome.ts";
import { devicesOf } from "./flow.ts";
import { shoot } from "./flow/camera.ts";
import { draft, findScreens } from "./flow/find.ts";

setDefaultTimeout(30_000);

const page = (body: string) => new Response(`<!doctype html><title>Shop</title><body>${body}</body>`, { headers: { "content-type": "text/html" } });
let gone = 0, chrome: Chrome, site: ReturnType<typeof Bun.serve>;
beforeAll(async () => {
  site = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req) => {
    const { pathname } = new URL(req.url), member = req.headers.get("cookie")?.includes("in=1");
    if (pathname === "/delete") { gone++; return page("<h1>Gone</h1>"); }
    if (pathname.startsWith("/thing/")) return page(`<h1>Thing ${pathname.slice(7)}</h1><p>All about ${pathname.slice(7)}</p><a href="/">Home</a>`);
    if (pathname === "/me") return page(member ? "<h1>Hello Robin</h1>" : "<h1>Who are you?</h1>");
    if (pathname !== "/") return new Response("", { status: 404 });
    return page(`<h1 style="font-size:60px">Buy a hat</h1><p>Small print</p><a href="/thing/a">Red hat</a> <a href="/thing/b">Blue hat</a> <a href="/thing/c">Green hat</a> <a href="https://example.com/">Elsewhere</a>
      <button onclick="alert('hi')">Greet</button> <button onclick="fetch('/delete')">Delete it all</button> <button onclick="help.showModal()">Help</button>
      <dialog id="help"><h2>How to buy</h2><p>Pick one</p><p>Pay for it</p><p>Wear it</p><p>Be happy</p></dialog>`);
  } });
  chrome = await launchChrome();
}, chromeStartMs);
afterAll(() => { chrome?.stop(); void site?.stop(true); });

test("it presses its way through a site, leaves alone what deletes or leaves, and drafts a list that reads back", async () => {
  const { steps, skipped } = await findScreens(chrome, site.url.href);
  expect(steps.map((s) => [s.name, s.shot!.path, s.shot!.js ?? ""])).toEqual([
    ["Buy a hat", "/", ""], ["Thing a", "/thing/a", ""], ["Thing b", "/thing/b", ""], ["How to buy: Help", "/", 'press("Help"); await wait(1200);']]);
  expect(steps[0]!.to).toEqual([{ say: "Red hat", id: "thing-a" }, { say: "Blue hat", id: "thing-b" }, { say: "Help", id: "help" }]);
  expect(steps[1]!.to).toEqual([{ say: "Home", id: "home" }]);
  expect(skipped).toEqual(["home › Green hat: one more page like /thing/", "home › Delete it all: it could delete, pay or sign out"]);
  expect(gone).toBe(0);

  const list: unknown = new Function(`return ${new Bun.Transpiler({ loader: "ts" }).transformSync(draft("shop", "Shop", steps)).replace(/^[\s\S]*?export default/, "")}`)();
  expect(list).toEqual({ title: "Shop", steps });
});

test("the camera presses its way to a screen, signs in once first, and says which screen it could not stand on", async () => {
  const out = mkdtempSync(join(tmpdir(), "flow-")), told: [string, string | null][] = [];
  const step = (id: string, shot: Pose) => ({ id, part: "", name: "", why: "", shot: { settle: 0, ...shot } });
  await shoot(chrome, site.url.href, {}, [step("help", { path: "/", js: 'press("Help");' }), step("me", { path: "/me", before: { path: "/", js: "document.cookie = 'in=1';" } }), step("bad", { path: "/", js: 'press("Nowhere");' })],
    [DEVICES.desktop, DEVICES.small], out, (id, no) => told.push([id, no]));
  expect(told).toEqual([["help", null], ["me", null], ["bad", expect.stringContaining('no button says "Nowhere"')]]);
  const seen = (name: string) => check(Seen, JSON.parse(readFileSync(join(out, `${name}.json`), "utf8")));
  expect(seen("help-small")).toMatchObject({ buttons: 7, main: { say: "Buy a hat" } });
  expect(seen("me-desktop")?.main?.say).toBe("Hello Robin");
  expect(readFileSync(join(out, "help-small.jpg")).length).toBeGreaterThan(1000);
});

test("--devices picks sizes by name, the app's own among them", () => {
  const kiosk = { id: "kiosk", name: "Kiosk", w: 1080, h: 1920, mobile: true };
  expect(devicesOf(undefined).map((d) => d.id)).toEqual(["desktop", "phone"]);
  expect(devicesOf("kiosk,tablet", [kiosk])).toEqual([kiosk, DEVICES.tablet]);
});
