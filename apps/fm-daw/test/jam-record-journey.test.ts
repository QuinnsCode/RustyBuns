// Jam | Record (src/studio/jam-take.ts), the owner's "easy to hop into Jam vs Record", in headless Chrome with two
// browsers in one room on the real worker and World: one walks in at the keys, one at the drums. Record counts in a
// bar, both play, Jam stops it and leaves the take; Open in QDAW shows each player's notes on their own track, and its
// Back to the room goes back to the same room.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";
import { demoProject } from "../src/presets.ts";

setDefaultTimeout(240_000); // two jam rooms and QDAW in software GL
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

interface Take { mode: "jam" | "rec"; from: number | null; beat: number; open: string | null }
const demo = demoProject(); // the room's groove before anyone plays (its keys and bass voices change no notes)
interface Daw { selected: number; tracks: { name: string; notes: number }[]; bars: number }

test.skipIf(!hasChrome)("two players record into one room's take, each on their own track, and QDAW opens it with the way back", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  // the built site's / is QDAW's index.html (the worker sends a bare / to the door before it gets here); vite's dev / is the door
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname === "/" ? "/index.html" : u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  const room = `${shell.url}/jam.html?room=jam-record-journey&studio=live-room&quality=low`;
  const tabs: Awaited<ReturnType<typeof openTab>>[] = [];
  const walkIn = async (seat: string) => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    tabs.push(tab);
    await noDraws(tab);
    await load(chrome.cdp, tab, `${room}&sit=${seat}`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 90_000, "window.qjam?.take?.()");
    await until("the room", `window.qjam?.state().net === "online"`);
    await page("(document.getElementById('play').click(), qjam.help(false))"); // Enter: sat where the link says
    await until(`sat at the ${seat}`, `qjam.state().you.seat === ${JSON.stringify(seat)}`);
    return { tab, page, until };
  };
  try {
    const keys = await walkIn("keys"), drums = await walkIn("drums");
    for (const p of [keys, drums]) await p.until("the other in the room", "qjam.state().others.length === 1");
    // the keys play one track; the kit a track a drum
    const keysTrack = await keys.page<number>("qjam.state().you.plays");
    const kit = demo.tracks.flatMap((t, i) => (t.kind === "drum" ? [i] : []));
    expect(kit).not.toContain(keysTrack);

    // Jam by default; Record on the keys player's \ shows on both, counting in to the next bar
    expect(await keys.page<string>("qjam.take().mode")).toBe("jam");
    await keys.page(`void document.dispatchEvent(new KeyboardEvent("keydown", { code: "Backslash" }))`);
    const rec = await keys.page<Take>("qjam.take()");
    expect(rec.mode).toBe("rec");
    await drums.until("Record on the other's control", `qjam.take().mode === "rec" && document.getElementById("take-bar").dataset.mode === "rec"`);
    await keys.until("past the count-in", `qjam.take().beat > ${rec.from! + 0.25}`);

    // both play a few notes, then Jam stops it and leaves the take
    await drums.until("past the count-in here too", `qjam.take().beat > ${rec.from! + 0.25}`);
    for (const k of ["KeyA", "KeyS", "KeyD"]) { await keys.page(`qjam.play("${k}", 120)`); await drums.page(`qjam.play("${k}", 120)`); await Bun.sleep(250); }
    // Jam lands what the keys page's own tape heard: the drums' three notes come over the socket, so wait for them there
    // (a fixed sleep let a slow runner stop the take before they came, and the kit's track got none)
    await keys.until("the drums' notes on the keys page's tape", `qjam.take().tape >= 6`);
    expect((await keys.page<Take>("qjam.jam()")).mode).toBe("jam");
    await drums.until("Jam again on the other's control", `qjam.take().mode === "jam"`);
    const open = await keys.page<string>("qjam.take().open");
    expect(open).toStartWith("/?room=jam-record-journey&back=");

    // Open in QDAW: the take is on the keys track and the kit's, and Back to the room goes back to this room
    await load(chrome.cdp, keys.tab, `${shell.url}${open}`, 0);
    // QDAW opens on the demo groove before the World's sesh comes in, so wait for the take's notes, not just any
    // and the take lands a track at a time (the keys' op, then a drum's at a time), so wait for all three of each
    const groove = (ts: number[]) => `(() => { const s = fmdaw.state(), k = s.bars / ${demo.bars}; return ${JSON.stringify(ts.map((t) => [t, demo.tracks[t].notes.length]))}.reduce((n, [t, g]) => n + s.tracks[t].notes - g * k, 0); })()`;
    await waitFor(keys.tab, "QDAW with the take", `!!window.fmdaw && ${groove([keysTrack])} >= 3 && ${groove(kit)} >= 3`, 90_000, `window.fmdaw && [fmdaw.state().bars, fmdaw.state().tracks.map((t) => t.notes)]`);
    const daw = await keys.page<Daw>("fmdaw.state()");
    expect(daw.selected).toBe(keysTrack); // the desk opens on the track you sat at
    // the groove repeats into a loop the take grew, so each track's own notes are the demo's times the copies
    const copies = daw.bars / demo.bars, added = (t: number) => daw.tracks[t].notes - demo.tracks[t].notes.length * copies;
    expect(added(keysTrack)).toBeGreaterThanOrEqual(3);
    expect(kit.reduce((n, t) => n + added(t), 0)).toBeGreaterThanOrEqual(3);
    const back = await keys.page<string>(`document.querySelector(".room-back")?.getAttribute("href") ?? ""`);
    expect(back).toStartWith("/jam.html?room=jam-record-journey&studio=live-room");
    expect(back).toContain("sit=keys");
  } finally { for (const t of tabs) await t.close(); }
});
