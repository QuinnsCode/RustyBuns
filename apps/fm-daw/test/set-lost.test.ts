// A performer's set that can't reach a guest (#8436), in headless Chrome over CDP: two people in one jam room, joined through
// the real World, where every route their computers offer each other is lost on the way. The performer plays, and the guest's
// page says so in one line, on a phone; then the routes come through, the set connects and the line goes.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { decodeRtcServer } from "../src/guitar.ts";
import { TRY_MS } from "../src/studio/pa-line.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";
import { worldBridge } from "./world-bridge.ts";
import { useWorld } from "./world-kit.ts";

setDefaultTimeout(180_000); // slow: two jam rooms in software GL on CI's runners
useBrowser("--autoplay-policy=no-user-gesture-required");
useWorld();

let noRoute = true;
/** What a network with no way through does: the calls are made, and no route in them can be used. */
const bridge = worldBridge((m) => {
  if (!noRoute || !m.includes('"rtc"')) return m;
  const rtc = decodeRtcServer(JSON.parse(m));
  if (rtc?.s.k === "ice") return null;
  return rtc?.s.k === "sdp" ? JSON.stringify({ ...rtc, s: { ...rtc.s, sdp: rtc.s.sdp.replace(/a=candidate:.*\r\n/g, "") } }) : m;
});

test.skipIf(!hasChrome)("a guest is told when a set can't reach them, until it does", async () => {
  const dj = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true), guest = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  try {
    for (const [tab, name] of [[dj, "Bo"], [guest, "Amy"]] as const) {
      await noDraws(tab);
      // the page's socket goes to the World here, and a try that hangs is over in 1 s, not 16
      await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("fm-daw:me", JSON.stringify({ name: "${name}" })); { const W = WebSocket; window.WebSocket = class extends W { constructor(u, p) { const url = new URL(u); if (url.pathname === "/ws") url.host = "127.0.0.1:${bridge.port}"; super(url, p); } };
        const later = window.setTimeout; window.setTimeout = (f, ms, ...a) => later(f, ms === ${TRY_MS} ? 1000 : ms, ...a); }` });
      await load(chrome.cdp, tab, `${vite.url}jam.html?room=set-lost&studio=desert-gathering&quality=low`, 0);
      await until(tab, "!!window.qjam && !!window.qjam.state().me.wearing && qjam.state().net === 'online'", "the room", 90_000);
      await tab.eval("(qjam.start(), true)");
      await until(tab, "qjam.state().audio", "the speakers", 60_000);
    }
    const line = "document.querySelector('#set-lost').textContent";
    await dj.eval("(void qjam.pa(true), true)");
    await until(guest, "(async () => Object.keys((await qjam.pa()).on).length === 1)()", "the set on", 30_000);
    expect(await guest.eval<string>(line)).toBe("");
    await until(guest, `${line}.startsWith("Bo's set can't reach you")`, "the guest told", 60_000);
    const at = await guest.eval<{ left: number; right: number; top: number; h: number }>("(() => { const r = document.querySelector('#set-lost').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, h: r.height }; })()");
    expect(at.h).toBeGreaterThan(0);
    expect(at.left).toBeGreaterThanOrEqual(0);
    expect(at.right).toBeLessThanOrEqual(390);
    expect(await dj.eval<string>(line)).toBe("");

    noRoute = false;
    await until(guest, `${line} === ""`, "the line gone", 60_000);
    expect(await guest.eval<string>("(async () => (await qjam.pa()).calls.map((c) => c.state).join())()")).toBe("connected");
  } finally {
    await dj.close();
    await guest.close();
  }
});
