// Two phones share a sesh (an iPhone XR's Safari, 414 × 719): Invite hands the phone's share sheet this sesh's own link, and
// a friend who opens it is in the same sesh. Before that, QDAW's "In the sesh" strip (#7276, #7272), in headless Chrome over CDP: two people, each in their own browser, open
// one sesh through the real World (world-kit.ts, behind a socket here: plain vite has none). Both are listed, the
// track one picks shows their dot on the other's track list, and a line said in the strip reaches the other's strip. The
// sesh's maker names themself at the top of the chat box, deletes a line for both, and finds the box as wide as they left it.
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

    // the same line is in both chat boxes (open on a desktop); Amy made the sesh, so only she can delete it, for both
    const box = (words: string) => `document.querySelector('#chat:not([hidden]) .chat-lines')?.textContent.includes(${JSON.stringify(words)})`;
    await until(amy, box("try the 1/8 wobble on bass"), "the line in Amy's chat box", 30_000);
    expect(await page<number>(bo, "document.querySelectorAll('#chat .chat-del').length")).toBe(0);
    await page(amy, "(document.querySelector('#chat .chat-del').click(), true)");
    await until(bo, box("message deleted"), "the line gone from Bo's", 30_000);
    expect(await page<boolean>(bo, box("wobble"))).toBe(false);

    // Amy's name goes in at the top of the box, and Bo's lines carry it
    await page(amy, "(document.querySelector('#chat .chat-name').focus(), true)");
    await amy.call("Input.insertText", { text: "Amy" });
    await page(amy, "(document.querySelector('#chat .chat-name').blur(), document.querySelector('#chat form input').focus(), true)");
    await amy.call("Input.insertText", { text: "hello Bo" });
    await page(amy, "(document.querySelector('#chat form').requestSubmit(), true)");
    await until(bo, box("Amy hello Bo"), "Amy's name on her line", 30_000);

    // wide, then dragged taller by its top edge: the same after a reload
    const press = async (sel: string, dy = 0) => {
      const at = await page<{ x: number; y: number }>(amy, `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const [type, y] of [["mousePressed", at.y], ["mouseMoved", at.y + dy], ["mouseReleased", at.y + dy]] as const) await amy.call("Input.dispatchMouseEvent", { type, x: at.x, y, button: "left", buttons: 1, clickCount: 1 });
    };
    // the gate is over the whole page until Start
    await press(".gate-card .play.big");
    await until(amy, "!document.querySelector('.gate')", "Amy past Start", 30_000);
    type Size = { w: number; h: number };
    const size = () => page<Size>(amy, "(() => { const r = document.querySelector('#chat').getBoundingClientRect(); return { w: r.width, h: r.height }; })()");
    const was = await size();
    await press("#chat .chat-grip", -120);
    await page(amy, "(document.querySelector('#chat [aria-label=Wider]').click(), true)");
    await until(amy, "document.querySelector('#chat').offsetWidth === 480", "the wide box", 10_000);
    const now = await size();
    expect(now.h).toBeCloseTo(was.h + 120, 0);
    await open(amy);
    await until(amy, "!!document.querySelector('#chat:not([hidden])')", "the chat open again", 30_000);
    expect(await size()).toEqual(now);
    expect(await page<string>(amy, "document.querySelector('#chat .chat-name').value")).toBe("Amy");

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
    await tap(amy, ".gate-card .play.big"); // a real touch: the sound waits for one
    await until(amy, "!document.querySelector('.gate')", "Amy past Start", 30_000);
    await tap(amy, ".phone-invite");
    await until(amy, "!!window.shared", "the share sheet", 10_000);
    const link = await amy.eval<string>("window.shared");
    expect(link).toBe(`${vite.url}desk?room=sesh-strip`);
    await open(bo, link);
    // the friend's own dot joins hers on her first track
    await until(amy, "document.querySelectorAll('.track-name[data-track=\"0\"] .track-who').length === 2", "Bo on Amy's first track", 30_000);
    // the chat starts closed (it would cover the grid), and nothing hangs off the side
    expect(await amy.eval<boolean>("document.querySelector('#chat').hidden && document.querySelector('#chat-open').offsetWidth >= 44")).toBe(true);
    expect(await amy.eval<number>("document.documentElement.scrollWidth")).toBe(414);
    // a tap slides it up over half the screen, and its X puts it away
    await tap(amy, "#chat-open");
    await until(amy, "!document.querySelector('#chat').hidden", "the sheet", 10_000);
    const sheet = await amy.eval<{ top: number; bottom: number; left: number; right: number }>("(() => { const r = document.querySelector('#chat').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; })()");
    expect(sheet).toMatchObject({ bottom: 719, left: 0, right: 414 });
    expect(sheet.top).toBeCloseTo(359.5, 0);
    await tap(amy, "#chat [aria-label='Close chat']");
    await until(amy, "document.querySelector('#chat').hidden", "the sheet away", 10_000);
  } finally { await amy.close(); await bo.close(); }
});
