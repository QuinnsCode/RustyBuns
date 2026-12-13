// The decks' remote (#7465): a DJ in a room has a track on deck A; a phone opens the room's deck remote
// (/surface.html), sees the track, and its PLAY press goes over the room socket to the DJ's page, where the deck plays.
// Both pages are one person's (one browser, so one key), in headless Chrome on the real worker and World. Then the
// remote at a phone, a tablet and a laptop: every pad on the screen, none on another.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, waitFor } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";

setDefaultTimeout(240_000); // slow: a jam room in software GL
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

test.skipIf(!hasChrome)("a phone's deck remote presses PLAY and the DJ's deck plays", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname === "/" ? "/index.html" : u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });

  // the DJ: into the room, the demo tracks on the decks, stopped
  const dj = await openTab(chrome.cdp, { w: 1280, h: 720 });
  await noDraws(dj);
  await load(chrome.cdp, dj, `${shell.url}/jam.html?room=deck-remote&studio=live-room&quality=low`, 0);
  const djPage = <T>(expr: string) => dj.eval<T>(`(async () => (${expr}))()`);
  await waitFor(dj, "the room", `window.qjam?.state().net === "online"`, 90_000);
  await djPage("(document.getElementById('play').click(), qjam.help(false))");
  await waitFor(dj, "in", `qjam.state().phase === "play"`, 90_000);
  await djPage("qjam.booth({ demos: true })");
  await waitFor(dj, "a track on deck A", `(await qjam.booth()).decks[0].name`, 60_000);
  expect((await djPage<{ decks: { playing?: boolean }[] }>("qjam.booth()")).decks[0]!.playing).toBe(false);

  // the phone: the same person's browser (one context with the DJ's tab, so the same key), the room's deck remote
  const phone = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  await load(chrome.cdp, phone, `${shell.url}/surface.html?room=deck-remote`, 0);
  await waitFor(phone, "the remote online, deck A heard", `window.qsurface?.state().net === "online" && qsurface.state().decks[0]?.name`, 60_000, "window.qsurface?.state()");
  await waitFor(phone, "PLAY ready", `!document.querySelector(".sf-play").disabled`, 10_000);
  await phone.eval(`(() => { const b = document.querySelector(".sf-play"), r = b.getBoundingClientRect(), at = { pointerId: 3, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true }; b.dispatchEvent(new PointerEvent("pointerdown", at)); b.dispatchEvent(new PointerEvent("pointerup", at)); })()`);
  await waitFor(dj, "deck A playing on the DJ's page", `(await qjam.booth()).decks[0].playing === true`, 20_000, "qjam.booth()");
  await waitFor(phone, "the remote shows it playing", `qsurface.state().decks[0].playing === true`, 10_000);

  // every screen size: each pad whole on the screen, none on another
  for (const [w, h, mobile] of [[390, 844, true], [820, 1180, true], [1440, 900, false]] as const) {
    await phone.call("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
    await waitFor(phone, `the remote at ${w}`, `innerWidth === ${w}`, 5_000);
    const boxes = await phone.eval<{ id: string; l: number; t: number; r: number; b: number }[]>(`[...document.querySelectorAll(".dj-slot")].map((s) => { const r = s.getBoundingClientRect(); return { id: s.dataset.signal, l: r.left, t: r.top + scrollY, r: r.right, b: r.bottom + scrollY }; })`);
    expect(boxes.length).toBe(13);
    for (const x of boxes) { expect(x.l).toBeGreaterThanOrEqual(0); expect(x.r).toBeLessThanOrEqual(w + 0.5); }
    for (const a of boxes) for (const b of boxes) if (a !== b) expect(a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5, `${a.id} over ${b.id} at ${w}`).toBe(true);
    const play = boxes.find((x) => x.id === "play")!;
    expect(play.r - play.l, `PLAY a thumb's size at ${w}`).toBeGreaterThanOrEqual(120);
  }
});
