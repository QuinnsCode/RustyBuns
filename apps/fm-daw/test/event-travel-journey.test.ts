// event_travel and event_routine (#7978) in the running app, two browsers in one event's room (#7983): A's agent walks
// A to the farthest place by name through window.__commands, and B, who hears one `go` and a body a second, sees A walk
// there with no jumps and stand where A stands. W in A's page takes over from a trip; a routine from one call runs out.
// The real worker and room Durable Object run in-process on shell-bun; the pages come from vite.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import type { EventDoor } from "@rustybuns/util/events";
import { load, waitFor } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";

setDefaultTimeout(240_000); // slow: two jam rooms in software GL
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

type Where = { you: { at: [number, number] }; trip: { to: string } | null; routine: { log: string[] } | null };

test.skipIf(!hasChrome)("an agent walks A across an event by name, and B sees A walk there smoothly; W takes over", async () => {
  const eqosys = Bun.serve({ port: 0, fetch: () => Response.json({ access: "anyone", in: true } satisfies EventDoor) });
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16", EQOSYS_URL: `http://127.0.0.1:${eqosys.port}` }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  const room = `${shell.url}/jam.html?room=event-travel&studio=desert-gathering&quality=low`;
  const tabs: Awaited<ReturnType<typeof openTab>>[] = [];
  const walkIn = async (url: string) => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    tabs.push(tab);
    await noDraws(tab);
    await load(chrome.cdp, tab, url, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 90_000, `window.__commands?.run("event_state")`);
    await until("the room", `window.qjam?.state().net === "online"`);
    return { tab, page, until, cmd: <T>(name: string, args: object = {}) => page<T>(`window.__commands.run(${JSON.stringify(name)}, ${JSON.stringify(args)})`) };
  };
  try {
    const a = await walkIn(`${room}&event=gig`), b = await walkIn(room);
    for (const p of [a, b]) { await p.until("the other in the room", "qjam.state().others.length === 1"); await p.page("(qjam.start(), 1)"); }

    // the farthest place from A, by name: A walks there, and B's figure of A moves a little each tenth of a second
    const marks = await a.cmd<{ id: string; m: number }[]>("event_marks");
    const far = marks.at(-1)!;
    expect(far.m).toBeGreaterThan(5);
    // B's page notes where it has A every tenth of a second, with the time, for the whole trip
    await b.page(`(window.seenA = [], window.seenTimer = setInterval(() => seenA.push([performance.now(), ...qjam.state().others[0].at]), 100), 1)`);
    expect(await a.cmd("event_travel", { to: far.id, wait: false })).toMatchObject({ ok: true });
    await a.until(`at ${far.id}`, `(await window.__commands.run("event_state")).trip === null`);
    const there = await a.cmd<Where>("event_state");
    // fastest B saw A go between two notes, m/s: a run is 4.6, a jump to a body is far more
    const fastest = await b.page<number>(`(clearInterval(seenTimer), seenA.slice(1).reduce((m, [t, x, z], i) => { const [t0, x0, z0] = seenA[i]; return Math.max(m, Math.hypot(x - x0, z - z0) / Math.max(0.05, (t - t0) / 1000)); }, 0))`);
    expect(fastest).toBeLessThan(9);
    await b.until("A where A stands", `(([x, z]) => Math.hypot(x - ${there.you.at[0]}, z - ${there.you.at[1]}) < 0.5)(qjam.state().others[0].at)`);

    // a trip back to the door, then W in A's page: A takes over and the trip ends
    await a.cmd("event_travel", { to: "door", wait: false });
    await a.until("on the way", `!!(await window.__commands.run("event_state")).trip`);
    await a.page(`(document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w" })), 1)`);
    await a.until("the trip handed over", `(await window.__commands.run("event_state")).trip === null`);
    await a.page(`(document.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", key: "w" })), 1)`);

    // a routine from one call: there and back, run out in A's page
    expect(await a.cmd("event_routine", { steps: [{ tool: "event_travel", args: { to: far.id } }, { tool: "event_travel", args: { to: "door" } }] })).toMatchObject({ ok: true, started: true });
    await a.until("the routine done", `((await window.__commands.run("event_state")).routine?.log ?? []).includes("finished")`);
    expect((await a.cmd<Where>("event_state")).routine?.log).toEqual(["1.1 event_travel: done", "1.2 event_travel: done", "finished"]);
  } finally {
    for (const t of tabs) await t.close();
    eqosys.stop(true);
  }
});
