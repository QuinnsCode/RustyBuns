// A Video screen in a room (#7569, src/studio/video-screen.ts), in headless Chrome with two browsers in one room on the
// real worker and World: one at a laptop's size adds a Video screen from the Add panel, clicks it and puts a video file
// on it (the test fixture, so no network); the other walks in late at a phone's size and plays the same video at the
// same second. Then a pause on the first stops it on both.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, waitFor } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";

setDefaultTimeout(240_000); // slow: two jam rooms on the real worker, in software GL on CI
useBrowser("--disable-audio-output");

const BEEN = `localStorage.setItem("qs-keystrip-seen", "1"); localStorage.setItem("qs-help-seen", "1")`;
interface Screen { key: string; kind: string; src: string; playing: boolean; want: number; pos: number; moving: boolean }
type Added = { key: string; id: string; at: [number, number] };

test.skipIf(!hasChrome)("a Video screen plays the same video at the same second for a late arrival, and pauses for both", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname === "/" ? "/index.html" : u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  const room = `${shell.url}/jam.html?room=video-screen-journey&studio=live-room&quality=low`;
  const walkIn = async (w: number, h: number) => {
    const tab = await openTab(chrome.cdp, { w, h }, false, true); // its own browser: another person
    await noDraws(tab);
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: BEEN });
    await load(chrome.cdp, tab, `${room}&sit=keys`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 90_000, "window.qjam?.videos?.()");
    await until("the room", `window.qjam?.state().net === "online"`);
    await page("document.getElementById('play').click()");
    await until("in", `qjam.state().phase === "play"`);
    await page("qjam.stand()");
    await until("on your feet", "qjam.state().you.seat === null");
    return { tab, page, until };
  };
  {
    const a = await walkIn(1280, 800);
    // the logo menu's Add, then the Video screen
    await a.page(`document.querySelector(".qs-logo-menu").click()`);
    await a.until("the menu open", "qjam.screen().menu");
    await a.page(`document.querySelector('.qs-tile[data-tile="add"]').click()`);
    await a.until("the Add panel", "qjam.added().panel");
    await a.page(`document.querySelector('[data-add="video-screen"] .qs-shop-plus').click()`);
    await a.until("the screen in the room", `qjam.added().added.some((x) => x.id === "video-screen")`);
    await a.page(`document.querySelector("#qs-add .qs-add-close").click()`);
    const scr = (await a.page<{ added: Added[] }>("qjam.added()")).added.find((x) => x.id === "video-screen")!;

    // face it and click it: its panel opens; a video file goes on it
    const me = await a.page<{ x: number; z: number }>("qjam.state().you");
    await a.page(`qjam.look(${Math.atan2(-(scr.at[0] - me.x), -(scr.at[1] - me.z))}, 0)`);
    await a.until("the screen in view", `!!qjam.addedOnScreen(${JSON.stringify(scr.key)})`);
    const [x, y] = await a.page<[number, number]>(`qjam.addedOnScreen(${JSON.stringify(scr.key)})`);
    for (const type of ["mousePressed", "mouseReleased"]) await a.tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    await a.until("the video panel", "qjam.videos().panel");
    expect(await a.page<boolean>(`document.getElementById("qs-video").getBoundingClientRect().right <= innerWidth`)).toBe(true);
    await a.page(`(() => { const i = document.querySelector("#qs-video input"); i.value = "nothing to play"; document.querySelector(".qs-video-show").click(); })()`);
    expect(await a.page<string>(`document.querySelector("#qs-video .qs-add-said").textContent`)).toContain("YouTube link");
    await a.page(`(() => { const i = document.querySelector("#qs-video input"); i.value = "/test/fixtures/clip.mp4"; document.querySelector(".qs-video-show").click(); })()`);
    await a.until("the clip playing", `qjam.videos().screens.some((s) => s.kind === "file" && s.moving && s.pos > 0.3)`);

    // a late arrival at a phone's size: the same clip, at the same second
    const b = await walkIn(390, 844);
    await b.until("the clip playing here too", `qjam.videos().screens.some((s) => s.moving && s.pos > 0.3)`);
    const [sa, sb] = await Promise.all([a.page<{ screens: Screen[] }>("qjam.videos()"), b.page<{ screens: Screen[] }>("qjam.videos()")]);
    expect(sb.screens[0]!.src).toBe("/test/fixtures/clip.mp4");
    expect(sb.screens[0]!.key).toBe(scr.key);
    // the 4 s clip loops: compare round its loop
    const apart = (p: number, q: number) => { const d = Math.abs(p - q) % 4; return Math.min(d, 4 - d); };
    expect(apart(sa.screens[0]!.want, sb.screens[0]!.want)).toBeLessThan(2);
    await b.until("its player at the room's second", `qjam.videos().screens.every((s) => { const d = Math.abs(s.pos - s.want) % 4; return Math.min(d, 4 - d) < 1; })`);

    // a pause on the first stops it on both
    await a.page(`document.querySelector(".qs-video-play").click()`);
    await b.until("paused here too", `qjam.videos().screens.every((s) => !s.playing && !s.moving)`);
  }
});
