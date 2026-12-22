// Two phones share a sesh (an iPhone XR's Safari, 414 × 719): Invite hands the phone's share sheet this sesh's own link, and
// a friend who opens it is in the same sesh. Before that, QDAW's "In the sesh" strip (#7276, #7272), in headless Chrome over CDP: two people, each in their own browser, open
// one sesh through the real World (world-kit.ts, behind a socket here: plain vite has none). Both are listed, the
// track one picks shows their dot on the other's track list, and a line said in the strip reaches the other's strip.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import { setup, useWorld, type Sock } from "./world-kit.ts";

setDefaultTimeout(120_000); // slow: two Chrome tabs boot the QDAW page through vite and share one World
useBrowser();
useWorld();

/** The sesh's World behind a real socket: each page's /ws is sent here. */
let room: ReturnType<typeof setup> | null = null;
let joined: Promise<unknown> = Promise.resolve(), people = 0;
const bridge = Bun.serve<{ query: string; sock: Promise<Sock> | null }, never>({
  port: 0, hostname: "127.0.0.1",
  fetch: (req, server) => (server.upgrade(req, { data: { query: new URL(req.url).search.slice(1), sock: null } }) ? undefined : new Response("no", { status: 400 })),
  websocket: {
    open(ws) {
      // one join at a time: the newest socket the World holds is this one
      ws.data.sock = joined.then(async () => {
        const { join } = await (room ??= setup({ LEAVE_GRACE_MS: "0" }, "sesh-strip")), { ws: sock } = await join({ "X-User-Id": `u${++people}` }, "", ws.data.query);
        for (const m of sock.sent) ws.send(JSON.stringify(m));
        sock.send = (m: string) => void ws.send(m);
        return sock;
      });
      joined = ws.data.sock;
    },
    async message(ws, raw) { const sock = await ws.data.sock; if (sock && room) (await room).world.webSocketMessage(sock, typeof raw === "string" ? raw : new Uint8Array(raw).buffer); },
    async close(ws) { const sock = await ws.data.sock; if (sock && room) (await room).leave(sock); },
  },
});
afterAll(() => void bridge.stop(true));

test.skipIf(!hasChrome)("two people in one sesh: both listed, one's track shows their dot on the other's, and a line reaches the other", async () => {
  const amy = await openTab(chrome.cdp, { w: 1440, h: 900 }, false, true), bo = await openTab(chrome.cdp, { w: 1440, h: 900 }, false, true);
  type Tab = typeof amy;
  const page = <T>(tab: Tab, expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const open = async (tab: Tab) => {
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `{ const W = WebSocket; window.WebSocket = class extends W { constructor(u, p) { const url = new URL(u); if (url.pathname === "/ws") url.host = "127.0.0.1:${bridge.port}"; super(url, p); } }; }` });
    await load(chrome.cdp, tab, `${vite.url}desk?room=sesh-strip`, 0);
    await until(tab, "!!document.querySelector('.sesh')", "the strip", 60_000);
  };
  const count = (tab: Tab) => page<number>(tab, "document.querySelectorAll('.sesh-people li').length");
  try {
    await open(amy);
    await open(bo);
    await until(amy, "document.querySelectorAll('.sesh-people li').length === 2", "both listed on Amy's", 30_000);
    // Bo's page hears the join on its own socket, a moment after Amy's (#7341)
    await until(bo, "document.querySelectorAll('.sesh-people li').length === 2", "both listed on Bo's", 30_000);
    expect(await count(bo)).toBe(2);
    expect(await page<string>(amy, "document.querySelector('.sesh-head .silk').textContent")).toBe("In the sesh · 2");

    // Amy picks the 6th track: Bo's list puts a dot on it (and only there) that isn't Bo's own, and Bo's strip says the track
    const amyId = await page<string>(amy, "document.querySelector('.sesh-people li').dataset.who");
    await page(amy, "(document.querySelector('.track-name[data-track=\"5\"]').click(), true)");
    await until(bo, `!!document.querySelector('.track-name[data-track="5"] .track-who')`, "Amy's dot on Bo's 6th track", 30_000);
    const picked = await page<string>(amy, "document.querySelector('.toolbar .track-now').textContent");
    expect(await page<string>(bo, `document.querySelector('.sesh-people li[data-who="${amyId}"] .sesh-on').textContent`)).toBe(picked);
    // two dots in all: Amy's on the 6th track and Bo's own on the first, the one he has selected
    expect(await page<number[]>(bo, "[...document.querySelectorAll('.track-who')].map((d) => Number(d.closest('.track-name').dataset.track))")).toEqual([0, 5]);

    // Bo says something in the strip: it lands in Amy's strip
    await until(bo, "!document.querySelector('.sesh-say input').disabled", "Bo may speak", 30_000);
    await page(bo, "(document.querySelector('.sesh-say input').focus(), true)");
    await bo.call("Input.insertText", { text: "try the 1/8 wobble on bass" });
    await page(bo, "(document.querySelector('form.sesh-say').requestSubmit(), true)");
    await until(amy, "document.querySelector('.sesh-last')?.textContent.includes('try the 1/8 wobble on bass')", "Bo's line in Amy's strip", 30_000);

    // Bo leaves: Amy's strip lists one
    await bo.close();
    await until(amy, "document.querySelectorAll('.sesh-people li').length === 1", "Bo gone from Amy's", 30_000);
  } finally { await amy.close(); }
});

test.skipIf(!hasChrome)("two phones: Invite shares the sesh's link, and the friend who opens it is in the same sesh", async () => {
  const size = { w: 414, h: 719 };
  const amy = await openTab(chrome.cdp, size, true, true), bo = await openTab(chrome.cdp, size, true, true);
  type Tab = typeof amy;
  const open = async (tab: Tab, url: string) => {
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `{ const W = WebSocket; window.WebSocket = class extends W { constructor(u, p) { const url = new URL(u); if (url.pathname === "/ws") url.host = "127.0.0.1:${bridge.port}"; super(url, p); } }; navigator.share = async (d) => { window.shared = d.url; }; }` });
    await load(chrome.cdp, tab, url, 0);
    await until(tab, "!!document.querySelector('.phone-invite')", "Invite in the top bar", 60_000);
  };
  const tap = async (tab: Tab, sel: string) => {
    const at = await tab.eval<{ x: number; y: number }>(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await tab.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await tab.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  try {
    await open(amy, `${vite.url}desk?room=sesh-strip`);
    await amy.eval(`[...document.querySelectorAll(".gate-card button")].find((b) => b.textContent.trim() === "Start").click()`);
    await until(amy, "!document.querySelector('.gate')", "Amy past Start", 30_000);
    await tap(amy, ".phone-invite");
    await until(amy, "!!window.shared", "the share sheet", 10_000);
    const link = await amy.eval<string>("window.shared");
    expect(link).toBe(`${vite.url}desk?room=sesh-strip`);
    await open(bo, link);
    // the friend's own dot joins hers on her first track
    await until(amy, "document.querySelectorAll('.track-name[data-track=\"0\"] .track-who').length === 2", "Bo on Amy's first track", 30_000);
    // the chat starts closed (it would cover the grid), and nothing hangs off the side
    expect(await amy.eval<boolean>("!document.querySelector('aside.chat') && !!document.querySelector('.chat-tab')")).toBe(true);
    expect(await amy.eval<number>("document.documentElement.scrollWidth")).toBe(414);
  } finally { await amy.close(); await bo.close(); }
});
