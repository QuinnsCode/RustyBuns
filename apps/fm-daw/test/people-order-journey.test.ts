// The People panel's queue order (#8022, #8040), in headless Chrome over CDP: three people, each in their own browser,
// open one sesh through the real World (world-kit.ts, behind a socket as in sesh-strip-journey). The maker moves people
// up and down, and every page's list reads back the new order. On a laptop that's the grip's arrow keys and its drag;
// on a touch screen (tablet, phone), where HTML5 drag never fires, the grip is gone and the up and down buttons are tapped.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import { setup, useWorld, type Sock } from "./world-kit.ts";

setDefaultTimeout(180_000); // slow: three Chrome tabs boot the QDAW page through vite and share one World, twice
useBrowser();
useWorld();

/** Each test's sesh behind a real socket: a page's /ws is sent to the World its ?room= names. */
const rooms = new Map<string, ReturnType<typeof setup>>();
let joined: Promise<unknown> = Promise.resolve(), people = 0;
type Data = { query: string; room: string; sock: Promise<Sock> | null };
const bridge = Bun.serve<Data, never>({
  port: 0, hostname: "127.0.0.1",
  fetch: (req, server) => {
    const query = new URL(req.url).search.slice(1), room = new URLSearchParams(query).get("room") ?? "";
    return server.upgrade(req, { data: { query, room, sock: null } }) ? undefined : new Response("no", { status: 400 });
  },
  websocket: {
    open(ws) {
      // one join at a time: the newest socket the World holds is this one
      ws.data.sock = joined.then(async () => {
        const at = rooms.get(ws.data.room) ?? setup({ LEAVE_GRACE_MS: "0" }, ws.data.room);
        rooms.set(ws.data.room, at);
        const { join } = await at, { ws: sock } = await join({ "X-User-Id": `u${++people}` }, "", ws.data.query);
        for (const m of sock.sent) ws.send(JSON.stringify(m));
        sock.send = (m: string) => void ws.send(m);
        return sock;
      });
      joined = ws.data.sock;
    },
    async message(ws, raw) { const sock = await ws.data.sock, at = rooms.get(ws.data.room); if (sock && at) (await at).world.webSocketMessage(sock, typeof raw === "string" ? raw : new Uint8Array(raw).buffer); },
    async close(ws) { const sock = await ws.data.sock, at = rooms.get(ws.data.room); if (sock && at) (await at).leave(sock); },
  },
});
afterAll(() => void bridge.stop(true));

const ROWS = "[...document.querySelectorAll('.people .person')].map((p) => p.dataset.who)";
type Box = { x: number; y: number };

for (const size of [{ name: "laptop", w: 1440, h: 900, mobile: false }, { name: "tablet", w: 820, h: 1180, mobile: true }, { name: "phone", w: 390, h: 844, mobile: true }]) {
  test.skipIf(!hasChrome)(`${size.name}: the maker reorders the queue and every page's People list shows the new order`, async () => {
    const room = `people-order-${size.name}`;
    const tabs = [] as Awaited<ReturnType<typeof openTab>>[];
    type Tab = (typeof tabs)[number];
    const page = <T>(tab: Tab, expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    /** A real press where this element is (a tap on a phone, a click on a laptop): sound starts only on a trusted gesture. */
    const press = async (tab: Tab, sel: string) => {
      const at = await page<Box & { w: number; h: number }>(tab, `(() => { const el = ${sel}; el.scrollIntoView({ block: "nearest" }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
      // nothing lies over it
      expect(await page<string>(tab, `(() => { const e = document.elementFromPoint(${at.x}, ${at.y}); return e?.closest('button, [role=button]') === ${sel} ? "it" : (e?.outerHTML ?? "nothing").slice(0, 200); })()`)).toBe("it");
      if (size.mobile) {
        const timestamp = Date.now() / 1000;
        await tab.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at.x, y: at.y, id: 1 }], timestamp });
        await tab.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: timestamp + 0.05 });
      } else for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
      return at;
    };
    const open = async () => {
      const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile, true);
      tabs.push(tab);
      await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `{ const W = WebSocket; window.WebSocket = class extends W { constructor(u, p) { const url = new URL(u); if (url.pathname === "/ws") url.host = "127.0.0.1:${bridge.port}"; super(url, p); } }; }` });
      await load(chrome.cdp, tab, `${vite.url}desk?room=${room}`, 0);
      // past the start card, as a person taps Play
      await until(tab, "!!window.fmdaw && !!document.querySelector('.gate .play')", "the start card", 60_000);
      await press(tab, "document.querySelector('.gate .play')");
      await until(tab, "!document.querySelector('.gate')", "the desk", 30_000);
      // People sits in the Session pop
      await until(tab, "!!document.querySelector('.rail-btn[data-pop=session]')", "the Session button", 60_000);
      await page(tab, "(document.querySelector('.rail-btn[data-pop=session]').click(), true)");
      await until(tab, "!!document.querySelector('.people-wrap > button')", "the People button", 60_000);
      return tab;
    };
    /** Every page's list, once it has caught up with this order. */
    const allShow = async (want: string[], why: string) => {
      for (const [i, tab] of tabs.entries()) await until(tab, `JSON.stringify(${ROWS}) === ${JSON.stringify(JSON.stringify(want))}`, `${why} on page ${i + 1}`, 30_000);
    };
    try {
      // the first in brings the first key: the maker
      const maker = await open();
      await open();
      await open();
      for (const tab of tabs) await page(tab, "(document.querySelector('.people-wrap > button').click(), true)");
      for (const [i, tab] of tabs.entries()) await until(tab, "document.querySelectorAll('.people .person').length === 3", `three people on page ${i + 1}`, 30_000);
      const [a, b, c] = await page<string[]>(maker, ROWS);
      await allShow([a, b, c], "the same first order");
      // only a leader sorts: the others get no grip and no buttons
      for (const tab of tabs.slice(1)) expect(await page<number>(tab, "document.querySelectorAll('.person-grip, .person-move').length")).toBe(0);

      const grip = (row: number) => `document.querySelectorAll('.people .person')[${row}].querySelector('.person-grip')`;
      if (!size.mobile) {
        // the grip shows, the buttons don't
        expect(await page<string>(maker, `getComputedStyle(${grip(0)}).display`)).not.toBe("none");
        expect(await page<string>(maker, "getComputedStyle(document.querySelector('.person-move')).display")).toBe("none");
        // the last one up a step: a click on their grip, then the arrow key
        await press(maker, grip(2));
        for (const type of ["keyDown", "keyUp"]) await maker.call("Input.dispatchKeyEvent", { type, key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 });
        await allShow([a, c, b], "the arrow key's step up");
        // the top one dragged onto the bottom row goes to the bottom
        await page(maker, `(() => {
          const rows = document.querySelectorAll('.people .person'), dt = new DataTransfer();
          const fire = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
          const g = rows[0].querySelector('.person-grip');
          fire(g, 'dragstart');
          return new Promise((r) => requestAnimationFrame(() => { fire(rows[2], 'dragover'); requestAnimationFrame(() => { fire(rows[2], 'drop'); fire(g, 'dragend'); r(true); }); }));
        })()`);
        await allShow([c, b, a], "the drag to the bottom");
      } else {
        // touch: no grip, the up and down buttons instead, big enough to hit and on screen
        expect(await page<string>(maker, `getComputedStyle(${grip(0)}).display`)).toBe("none");
        const button = (row: number, dir: "up" | "down") => `document.querySelectorAll('.people .person')[${row}].querySelectorAll('.person-move button')[${dir === "up" ? 0 : 1}]`;
        expect(await page<boolean[]>(maker, `[${button(0, "up")}.disabled, ${button(2, "down")}.disabled, ${button(1, "up")}.disabled]`)).toEqual([true, true, false]);
        const tap = async (row: number, dir: "up" | "down") => {
          // on screen, big enough for a finger, and nothing lies over it
          const at = await press(maker, button(row, dir));
          expect(at.w).toBeGreaterThanOrEqual(28);
          expect(at.h).toBeGreaterThanOrEqual(28);
          expect(at.x > 0 && at.x < size.w && at.y > 0 && at.y < size.h).toBe(true);
        };
        await tap(0, "down");
        await allShow([b, a, c], "a tap down");
        await tap(2, "up");
        await allShow([b, c, a], "a tap up");
      }
      expect(await page<number>(maker, "document.documentElement.scrollWidth - innerWidth")).toBe(0);
    } finally { for (const tab of tabs) await tab.close(); }
  });
}
