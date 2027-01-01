// A friend whose page can't run a track's web instrument (they never said its site is fine, or it wouldn't load) hears its
// player's, and hears it through the track's stack (#8596): two people in one sesh, Test Tone on a track with a Gain after
// it, and a friend who can't load Test Tone. Turned down to a tenth, the track drops 20 dB on both pages. Headless Chrome on the real worker and World, as stamped-sesh-journey.test.ts.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, type Tab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";
import { paramId } from "../src/ui/wam.ts";

setDefaultTimeout(90_000); // slow: two desks on the real worker, each with its audio running
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

const TRACK = 7; // Pad: long notes
const LOOK = `(({ playing, out, tracks }) => ({ playing, out, tracks: tracks.map((t) => [t.name, t.mute, t.notes].join(" ")), it: { ...tracks[${TRACK}], clips: undefined } }))(fmdaw.state())`;
const gain = (v: number) => `{ id: "g", on: true, kind: "web", plugin: { path: "builtin:gain", index: 0, name: "Gain (web)", web: true, values: [{ id: ${paramId("gain")}, v: ${v} }] } }`;

test.skipIf(!hasChrome)("a friend hears a web instrument through its player's stack: a Gain at a tenth is 20 dB down on both pages", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname === "/" ? "/index.html" : u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  try {
    const sit = async (without: string[] = []) => {
      const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false, true); // a browser of their own
      await tab.call("Network.enable");
      await tab.call("Network.setBlockedURLs", { urls: without });
      await load(chrome.cdp, tab, `${shell.url}/?room=web-stack`, 0);
      await waitFor(tab, "the desk", "!!window.fmdaw", 60_000);
      await tab.eval("(async () => { await fmdaw.start(); })()");
      await waitFor(tab, "the sound on", `fmdaw.state().audio === "running"`, 30_000);
      return tab;
    };
    const player = await sit(), friend = await sit(["*wam/tone*"]);
    // only the web instrument's track plays
    await player.eval(`fmdaw.state().tracks.forEach((_, t) => fmdaw.mute(t, t !== ${TRACK}))`);
    await waitFor(friend, "the same tracks muted for the friend", `fmdaw.state().tracks.every((t, i) => t.mute === (i !== ${TRACK}))`, 10_000);
    await player.eval(`fmdaw.plays(${TRACK}, { path: "builtin:tone", index: 0, name: "Test Tone (web)", web: true, values: [] })`);
    const put = (v: number) => player.eval(`fmdaw.device(${TRACK}, ${gain(v)})`);
    await put(1);
    await waitFor(player, "the Gain in the track's stack", `fmdaw.state().tracks[${TRACK}].joined.length === 1`, 30_000);
    await waitFor(friend, "the friend's page without the instrument", `!!fmdaw.state().tracks[${TRACK}].plays.error`, 10_000, LOOK);
    await player.eval(`document.querySelector(".transport .play").click()`);

    /** The loudest the page plays in a pass of the loop, once it has settled. */
    const loudest = (tab: Tab) => tab.eval<number>(`(async () => { let top = 0; for (const end = performance.now() + 4_500; performance.now() < end; await new Promise((r) => setTimeout(r, 15))) top = Math.max(top, fmdaw.state().out); return top; })()`); // sleep: samples a level that keeps moving for one pass of the loop
    const both = async () => { const [p, f] = await Promise.all([loudest(player), loudest(friend)]); return { player: p, friend: f }; };
    for (const [tab, who] of [[player, "player"], [friend, "friend"]] as const) await waitFor(tab, `the ${who} hearing it`, "fmdaw.state().out > 0.01", 10_000, LOOK);
    const open = await both();
    await put(0.1);
    // the friend hears each beat a loop after the player, so the pass before the turn comes round once more
    let down = await both();
    for (let pass = 0; pass < 2 && down.friend > open.friend / 2; pass++) down = await both();
    const db = (a: number, b: number) => 20 * Math.log10(b / a);
    expect(db(open.player, down.player)).toBeCloseTo(-20, 0);
    expect(db(open.friend, down.friend)).toBeCloseTo(-20, 0);
    expect(Math.abs(db(down.player, down.friend))).toBeLessThan(1); // through the stack once, not twice or never
  } finally { await shell.stop(); }
});
