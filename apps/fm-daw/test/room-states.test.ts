// What shows over the gear room once you are in (src/room-states.ts): Esc is the pause menu, not the start card again,
// and a sesh's socket that closes puts up the connection banner over the pause menu, which comes back once the line
// does. In headless Chrome over CDP, with a World of its own behind the page (as event-world.test.ts runs one).
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite, waitFor } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";

setDefaultTimeout(240_000); // the gear room is a 3D scene, drawn in software on CI's runners
useBrowser();

type States = { phase: string; line: string; paused: boolean; away: boolean; lineLost: boolean; tries: number; shown: string | null };
const shown = (sel: string) => `!!document.querySelector("${sel}") && !document.querySelector("${sel}").hidden`;

test.skipIf(!hasChrome)("Esc in the gear room is the pause menu, and a dropped line is its own banner", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  await noDraws(tab); // nothing here reads pixels
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 60_000, "window.qstudio?.states()", 100);
  try {
    // while window.dropLine is on, the sesh's socket closes as soon as it opens: a line that keeps dropping
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `{
      const Real = WebSocket;
      window.dropLine = false; window.socks = [];
      window.WebSocket = class extends Real { constructor(u, p) { super(u, p); if (String(u).includes("/ws")) window.socks.push(this), this.addEventListener("open", () => { if (window.dropLine) this.close(); }); } };
    }` });
    await load(chrome.cdp, tab, `${shell.url}/studio.html?room=states-check&quality=low`, 0);
    await until("the gear room", "!!window.qstudio");
    // in, then Esc: the pause menu, and not the start card
    await page("qstudio.start()");
    expect(await page<States>("qstudio.pause()")).toMatchObject({ phase: "pause", paused: true, shown: "paused" });
    expect(await page<boolean>(shown(".rs-pause"))).toBe(true);
    expect(await page<boolean>(shown("#menu"))).toBe(false);
    expect(await page<string>(`document.querySelector(".rs-pause h2").textContent`)).toBe("Paused");
    // Esc again resumes, and Esc in the room pauses again
    await page(`document.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }))`);
    expect(await page<States>("qstudio.states()")).toMatchObject({ phase: "play", paused: false, shown: null });
    await page("qstudio.pause()");
    await until("the line in", `qstudio.states().line === "online"`);
    // the line drops: the banner says so with its try and clock, over the pause menu
    await page("(window.dropLine = true, window.socks.forEach((s) => s.close()))");
    await until("the connection banner", `qstudio.states().lineLost && ${shown(".rs-line")}`);
    expect(await page<string>(`document.querySelector(".rs-line-head").textContent`)).toContain("Connection lost");
    expect(await page<boolean>(shown(".rs-pause"))).toBe(false);
    expect(await page<boolean>(shown("#menu"))).toBe(false);
    // back: Try now, the World answers, the banner clears itself and the pause menu is where it was
    await page("(window.dropLine = false, document.querySelector('.rs-try').click())");
    await until("the banner gone", `!qstudio.states().lineLost && !(${shown(".rs-line")})`);
    expect(await page<States>("qstudio.states()")).toMatchObject({ phase: "pause", shown: "paused" });
    expect(await page<boolean>(shown(".rs-pause"))).toBe(true);
  } finally { await tab.close(); await shell.stop(); }
});
