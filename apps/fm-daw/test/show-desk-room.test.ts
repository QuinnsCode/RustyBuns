// The show desk shared with the room (#6565), in headless Chrome with two browsers in one sesh on the real worker and
// World: a lamp one desk sets burns the same in the other's room, the room's Dark is a desk control too and dims only
// the lamps the desk leaves alone, and letting the lamp go gives it back to the room, dark. A room light setting with
// lamps that aren't channels doesn't get in.
import { expect, setDefaultTimeout, test } from "bun:test";
import { check } from "@rustybuns/util/guard";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";
import { StageLights } from "../src/studio/stage-lights.ts";

setDefaultTimeout(240_000); // two jam rooms in software GL

test("a room light setting takes the desk's lamps only as DMX channels", () => {
  const ok = { level: "dim", beam: -1, lasers: true };
  expect(check(StageLights, { ...ok, lamps: [255, 10, 20, 30, 128, 128] })?.lamps).toEqual([255, 10, 20, 30, 128, 128]);
  expect(check(StageLights, { ...ok, lamps: [256] })).toBeNull();
  expect(check(StageLights, { ...ok, lamps: "on" })).toBeNull();
  expect(check(StageLights, { ...ok, lamps: Array(513).fill(1) })).toBeNull();
});

useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

test.skipIf(!hasChrome)("one desk's lamp burns the same in the other's room; the room's Dark leaves it lit", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  const room = `${shell.url}/jam.html?room=show-share&studio=live-room&quality=low`;
  const tabs: Awaited<ReturnType<typeof openTab>>[] = [];
  const walkIn = async () => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    tabs.push(tab);
    // nothing here looks at the picture, and two rooms share one software GL
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: "for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) WebGL2RenderingContext.prototype[f] = () => {};" });
    await load(chrome.cdp, tab, room, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 90_000, "window.qjam?.state().grants");
    await until("the room", `window.qjam?.state().net === "online"`);
    return { page, until };
  };
  try {
    const desk = await walkIn(), seen = await walkIn();
    for (const p of [desk, seen]) await p.until("the other in sight", "qjam.state().others.length === 1");
    await desk.until("the lights grant", "qjam.state().grants.may.lights");
    const lamp = (i: number) => `qjam.show().state().fixtures[${i}].level`;
    expect(await seen.page<number>("qjam.show().state().fixtures.length")).toBeGreaterThan(1);

    // the desk sets lamp 1 half up: the other room's lamp 1 follows, through the World
    expect(await desk.page<{ ok: boolean }>(`qjam.show().drive("light.1.dimmer", 0.5)`)).toMatchObject({ ok: true });
    await seen.until("the desk's lamp", `Math.abs(${lamp(0)} - 128 / 255) < 0.01`);

    // the room's Dark, from the desk's own control map: the held lamp stays, the others go dark, in both rooms
    expect(await desk.page<{ ok: boolean }>(`qjam.show().drive("room.lights.dark")`)).toMatchObject({ ok: true });
    for (const p of [desk, seen]) {
      await p.until("the room dark", `qjam.state().lights.level === "dark" && Math.abs(${lamp(1)} - 0.03) < 0.005`);
      expect(await p.page<number>(lamp(0))).toBeCloseTo(128 / 255, 2);
    }

    // let it go: lamp 1 is the room's again, and the room is dark
    await desk.page(`qjam.show().drive("scene.release")`);
    await seen.until("the lamp given back", `Math.abs(${lamp(0)} - 0.03) < 0.005 && !qjam.state().lights.lamps`);
  } finally {
    for (const t of tabs) await t.close();
    await shell.stop();
  }
});
