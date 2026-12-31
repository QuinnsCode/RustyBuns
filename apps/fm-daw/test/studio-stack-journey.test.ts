// The 3D studio plays a track's whole stack (#8284), in headless Chrome with real audio on the real worker and World: an
// effect, an amp and an effect on a track are joined in that order, and turn it up or down by what QDAW's bounce of the
// same project says they do. A guitar plugged into that track goes through all three as well.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";
import { TrackAmp } from "../src/amp/track-amp.ts";
import { demoProject } from "../src/presets.ts";
import type { Op } from "../src/project.ts";
import type { StackDevice } from "../src/stack.ts";
import { paramId } from "../src/ui/wam.ts";

setDefaultTimeout(180_000); // slow: the jam room and QDAW, in software GL
useBrowser("--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required");

const gain = (id: string, v: number): StackDevice => ({ id, on: true, kind: "web", plugin: { path: "builtin:gain", web: true, index: 0, name: "Gain (web)", values: [{ id: paramId("gain"), v }] } });
// each turns the sound by far more than the test allows for, so leaving one out shows
const STACK = [gain("before", 0.1), { id: "amp", on: true, kind: "amp", amp: TrackAmp({ amp: "clean", gain: 3 }) }, gain("after", 0.3)] satisfies StackDevice[];
const IDS = STACK.map((d) => d.id);
const db = (ratio: number) => 20 * Math.log10(ratio);

test.skipIf(!hasChrome)("an effect, an amp and an effect play in the studio as QDAW bounces them, for the track and for a guitar in it", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname === "/" ? "/index.html" : u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  const tabs: Awaited<ReturnType<typeof openTab>>[] = [];
  const open = async (path: string) => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    tabs.push(tab);
    await noDraws(tab);
    await load(chrome.cdp, tab, `${shell.url}${path}`, 0);
    return { page: <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`), until: (what: string, expr: string) => waitFor(tab, what, expr, 60_000) };
  };
  try {
    const room = await open("/jam.html?room=studio-stack&studio=live-room&quality=low&sit=keys");
    await room.until("the room", `window.qjam?.state().net === "online"`);
    await room.page("(document.getElementById('play').click(), qjam.help(false))");
    await room.until("sat at the keys", `qjam.state().you.seat === "keys"`);
    const track = await room.page<number>("qjam.state().you.plays");
    const { bars, bpm } = demoProject(), beats = bars * 4;
    const edit = (...ops: Op[]) => room.page(`void qjam.stacks(...${JSON.stringify(ops)})`);

    // that track alone, holding one note round the loop, as QDAW's `mix` has it
    await edit({ t: "track", track, solo: true }, { t: "auto", track, lanes: [] }, { t: "global", space: 0, squash: 0, warmth: 0 }, { t: "notes", track, notes: [{ s: 0, l: beats, m: 60, v: 1 }] });
    await room.until("the studio's sound, on the shared beat", "qjam.clock().transport.synced");
    await room.page("void qjam.groove(true, false)");
    const at = `(qjam.clock().transport.abs % ${beats})`;
    // a groove started just past beat 0 has missed the note until it comes round: be playing before the loop starts, with time for Play to reach the audio thread
    await room.until("the end of a loop", `qjam.clock().transport.playing && ${at} > ${beats * 0.75} && ${at} < ${beats * 0.95}`);
    /** How loud the room's band is over the middle half of the loop: the same stretch of the note `mix` measures. */
    const heard = async () => {
      await room.until("the loop's start", `qjam.clock().transport.playing && ${at} < ${beats / 8}`);
      return room.page<number>(`(async () => { let e = 0, n = 0; for (;;) {
        const b = ${at}; if (b > ${beats * 0.75}) return Math.sqrt(e / n);
        if (b > ${beats * 0.25}) { e += qjam.stacks().level ** 2; n++; }
        await new Promise((r) => setTimeout(r, 25)); // sleep: the gap between readings of a level that is averaged
      } })()`);
    };
    const dry = await heard();
    expect(dry).toBeGreaterThan(0.001);
    const desk = await open("/?room=studio-stack");
    await desk.until("QDAW", "!!window.fmdaw");
    await desk.page("fmdaw.start()");
    await desk.until("QDAW's sound", `fmdaw.state().audio === "running"`);
    const mix = () => desk.page<{ l: number; r: number; missed: string[] }>(`fmdaw.mix(${track}, ${(beats * 60) / bpm})`);
    const flat = await mix();

    await edit(...STACK.map((device): Op => ({ t: "device", track, device })));
    await room.until("all three joined, in order", `qjam.stacks().tracks[${track}].join() === "${IDS.join()}"`);
    await desk.until("the stack in QDAW", `fmdaw.state().tracks[${track}].stack.length === 3`);
    const wet = await heard(), bounced = await mix();
    expect(bounced.missed).toEqual([]);
    const bounce = db(Math.hypot(bounced.l, bounced.r) / Math.hypot(flat.l, flat.r));
    expect(Math.abs(db(wet / dry) - bounce)).toBeLessThan(1);

    // a guitar plugged in at that seat goes the same way, and out again takes its devices with it
    await room.page("void qjam.guitar()");
    await room.until("the guitar through all three", `qjam.guitars().mine === ${track} && qjam.stacks().guitar.join() === "${IDS.join()}"`);
    await edit({ t: "undevice", track, id: "before" });
    await room.until("the amp at its front now, one device after it", `qjam.stacks().guitar.join() === "after"`);
    await room.page("void qjam.guitar()");
    await room.until("the guitar out", `qjam.guitars().mine === null && qjam.stacks().guitar.length === 0`);
  } finally { for (const t of tabs) await t.close(); }
});
