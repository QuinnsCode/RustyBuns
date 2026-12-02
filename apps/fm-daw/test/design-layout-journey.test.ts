// Change a studio design's layout from the Design desk (#6742), in headless Chrome with two browsers in one studio on
// the real worker and World: the leader pins a design to the studio, presses Change layout on the desk, changes the
// layout in the Event Planner it opens and presses Put back in the studio; the other browser has the changed design.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";
import { YOURS } from "../src/studio/builder.ts";
import { newArena } from "../src/studio/stage-build.ts";

setDefaultTimeout(240_000); // two jam rooms and a planner in software GL
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

test.skipIf(!hasChrome)("the leader changes a studio design's layout in the planner and puts it back; the other browser sees it", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  const room = `${shell.url}/jam.html?room=layout-change&studio=live-room&quality=low`;
  const barn = { ...newArena({ outdoor: true, w: 60, d: 40 }), name: "Barn" };
  const tabs: Awaited<ReturnType<typeof openTab>>[] = [];
  const walkIn = async (yours?: unknown) => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    tabs.push(tab);
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: "for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) WebGL2RenderingContext.prototype[f] = () => {};" });
    if (yours) await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `if (!localStorage.getItem(${JSON.stringify(YOURS)})) localStorage.setItem(${JSON.stringify(YOURS)}, ${JSON.stringify(JSON.stringify(yours))})` });
    await load(chrome.cdp, tab, room, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 90_000, "window.qjam?.state().grants");
    await until("the room", `window.qjam?.state().net === "online"`);
    return { tab, page, until };
  };
  const atDesk = async (p: Awaited<ReturnType<typeof walkIn>>) => {
    await p.page("(qjam.start(), qjam.help(false), qjam.walkTo(qjam.seat().desk.x, qjam.seat().desk.z))");
    await p.page(`void document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }))`);
  };
  const button = (label: string) => `document.querySelector('[aria-label="${label}"]')`;
  try {
    const leader = await walkIn(barn), other = await walkIn();
    for (const p of [leader, other]) await p.until("the other in sight", "qjam.state().others.length === 1");

    // the leader pins the Barn to the studio from the desk; the other browser has it
    await atDesk(leader);
    await leader.until("the Barn among yours", `!!${button("Pin Barn to this studio")}`);
    await leader.page(`${button("Pin Barn to this studio")}.click()`);
    await other.until("the pinned Barn", `qjam.designs().length === 1`);
    const first = await other.page<{ id: string; at: number; def: unknown }>("qjam.designs()[0]");

    // Change layout on the desk opens the planner on that design (the desk's row, not the page's own list)
    await leader.page(`(window.open = (u) => { window.__planner = u; })`);
    await leader.until("the Change layout button", `!!${button("Change layout of Barn")}`);
    await leader.page(`${button("Change layout of Barn")}.click()`);
    const href = await leader.page<string>("window.__planner");
    expect(href).toBe(`/rooms.html?room=layout-change&design=${first.id}`);
    await load(chrome.cdp, leader.tab, `${shell.url}${href}`, 0);
    await leader.until("the planner with the design", `!!window.qrooms && !document.getElementById("put-back").hidden`);
    expect(await leader.page<boolean>("qrooms.edit({ t: 'stage', at: [0, -16], yaw: 0, w: 10, d: 7 }).ok")).toBe(true);
    const changed = await leader.page<unknown>("qrooms.state().def");
    expect(changed).not.toEqual(first.def);
    await leader.page(`document.getElementById("put-back").click()`);

    // the other browser has the changed layout, under the same id
    // (the World keeps the design as its guard rebuilds it, so the layout is compared as data, not as text)
    await other.until("the changed design", `qjam.designs()[0].at > ${first.at}`);
    expect(await other.page<unknown>("qjam.designs()[0].def")).toEqual(changed);
    expect(await other.page<string[]>("qjam.designs().map((d) => d.id)")).toEqual([first.id]);
  } finally {
    for (const t of tabs) await t.close();
    await shell.stop();
  }
});
