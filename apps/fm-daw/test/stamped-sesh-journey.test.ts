// The phone remote and the gear room keep the sesh's shared clock and stamp their edits (#8038, #8046). Three people,
// each in a browser of their own: the maker at the desk (/?room=), who leads the clock; a phone on /remote.html; and
// someone in the gear room (/studio.html). Each guest's page pings the maker and hears answers, and a fader edit leaves
// carrying `s: { at, rank }`. Then one fader is turned on the remote and on the gear room's desk at once, and all three
// screens end on the same value. Headless Chrome on the real worker and World, as deck-remote-journey.test.ts runs them.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, type Tab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { faderLevel, levelFader, trackId } from "../src/mixer.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";

setDefaultTimeout(240_000); // slow: the gear room is a 3D scene, drawn in software on CI's runners
useBrowser("--autoplay-policy=no-user-gesture-required");

const SESH = "stamp-check";
// every message the sesh's socket sends or hears, parsed, on window.wire (out) and window.heard (in)
const WIRE = `{
  const Real = WebSocket;
  window.wire = []; window.heard = [];
  window.WebSocket = class extends Real {
    constructor(u, p) {
      super(u, p);
      if (!String(u).includes("/ws")) return;
      this.addEventListener("message", (e) => { try { if (typeof e.data === "string") window.heard.push(JSON.parse(e.data)); } catch {} });
    }
    send(d) { if (typeof d === "string") { try { window.wire.push(JSON.parse(d)); } catch {} } return super.send(d); }
  };
}`;
/** How a page's clock stands on the wire: pings sent, the maker's answers heard (not the World standing in), its last fader edit's stamp. */
const CLOCK = `({
  ticks: wire.filter((m) => m.t === "tick").length,
  tocks: heard.filter((m) => m.t === "tock" && m.by === "leader").length,
  stamp: wire.filter((m) => m.t === "op" && m.op?.t === "param").map((m) => m.op.s ?? null).at(-1) ?? null,
})`;
type Clock = { ticks: number; tocks: number; stamp: { at: number; rank: number } | null };

async function person(url: string, size: { w: number; h: number }, mobile = false): Promise<Tab> {
  const tab = await openTab(chrome.cdp, size, mobile, true); // a browser of their own: their own key, so not the maker
  await noDraws(tab);
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: WIRE });
  await load(chrome.cdp, tab, url, 0);
  return tab;
}

test.skipIf(!hasChrome)("the remote and the gear room keep the sesh's clock and stamp their edits; two hands on one fader end the same", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname === "/" ? "/index.html" : u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  try {
    // the maker first: the sesh is theirs, so their clock is everyone's
    const desk = await person(`${shell.url}/?room=${SESH}`, { w: 1280, h: 800 });
    await waitFor(desk, "the desk in the sesh", `!!window.fmdaw && heard.some((m) => m.t === "chat")`, 60_000);
    const phone = await person(`${shell.url}/remote.html?room=${SESH}`, { w: 390, h: 844 }, true);
    await waitFor(phone, "the remote online", `window.qremote?.state().net === "online"`, 60_000, "window.qremote?.state()");
    const gear = await person(`${shell.url}/studio.html?room=${SESH}&quality=low`, { w: 1280, h: 800 });
    await waitFor(gear, "the gear room in the sesh", `!!window.qstudio && qstudio.state().sesh?.joined`, 90_000, "window.qstudio?.state().sesh");
    await gear.eval("qstudio.start()");

    // each guest pings the maker, and the maker answers: the guest's clock is the sesh's
    for (const [tab, who] of [[phone, "remote"], [gear, "gear room"]] as const)
      await waitFor(tab, `the ${who}'s clock answered`, `(${CLOCK}).tocks > 0`, 30_000, CLOCK);
    // and an edit from each leaves stamped
    await phone.eval(`(() => { const r = document.querySelector('.strip[data-track="1"] input[type=range]'); r.value = "0.33"; r.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await gear.eval(`qstudio.channel(${JSON.stringify(trackId(1))}, { fader: ${levelFader(0.6)} })`);
    for (const [tab, who] of [[phone, "remote"], [gear, "gear room"]] as const) {
      await waitFor(tab, `the ${who}'s edit sent`, `wire.some((m) => m.t === "op" && m.op?.t === "param")`, 10_000, CLOCK);
      const c = await tab.eval<Clock>(CLOCK);
      expect(c.ticks, `the ${who} pinged`).toBeGreaterThan(0);
      expect(c.stamp, `the ${who}'s edit stamped`).toMatchObject({ at: expect.any(Number), rank: expect.any(Number) });
    }

    // two hands on track 1's fader at once: the remote and the gear room's desk, then every screen ends the same
    await Promise.all([
      phone.eval(`(() => { const r = document.querySelector('.strip[data-track="0"] input[type=range]'); r.value = "0.2"; r.dispatchEvent(new Event("input", { bubbles: true })); })()`),
      gear.eval(`qstudio.channel(${JSON.stringify(trackId(0))}, { fader: ${levelFader(0.7)} })`),
    ]);
    const levels = async () => ({
      desk: await desk.eval<number>("fmdaw.state().tracks[0].level"),
      phone: await phone.eval<number>("qremote.state().strips[0].level"),
      gear: faderLevel(await gear.eval<number>(`qstudio.state().desk.channels.find((c) => c.id === ${JSON.stringify(trackId(0))}).fader`)),
    });
    let seen = await levels();
    for (const until = Date.now() + 15_000; Date.now() < until; seen = await levels()) {
      if (Math.abs(seen.desk - seen.phone) < 1e-6 && Math.abs(seen.desk - seen.gear) < 1e-3 && [0.2, 0.7].some((v) => Math.abs(seen.desk - v) < 1e-3)) break;
      await Bun.sleep(100); // sleep: the condition spans three tabs, and waitFor reads one
    }
    expect(seen.phone, JSON.stringify(seen)).toBeCloseTo(seen.desk, 6);
    expect(seen.gear, JSON.stringify(seen)).toBeCloseTo(seen.desk, 3);
    expect([0.2, 0.7].some((v) => Math.abs(seen.desk - v) < 1e-3), JSON.stringify(seen)).toBe(true);
  } finally { await shell.stop(); }
});
