// Take it live (#8186) through the running app, in headless Chrome at phone size: a saved setup, pressed while signed out,
// then with eqosys's answer lost, then with the gear refused, then for real. It is one event all along, and a second person
// with nothing but the link stands among the same gear, once its host has opened the room and not before. The Worker, the
// rooms and the accounts are the real ones, in-process; eqosys is a stand-in on its own guards.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { draftOf, EVENT_ROLES, EventDraft, EventEdit, NewEvent, newEventId, type Event, type EventDoor } from "@rustybuns/util/events";
import { check } from "@rustybuns/util/guard";
import { guestList } from "@rustybuns/util/guests";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";
import { load, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";
import World from "../packages/desktop/world.ts";
import { APP } from "../src/account.ts";
import { DOOR } from "../src/paths.ts";
import Profile from "../src/profile.ts";
import worker from "../src/worker.ts";

setDefaultTimeout(240_000); // slow: two walks into the jam room, in software GL on CI's runners
useBrowser();

test.skipIf(!hasChrome)("a saved setup goes live in one press, once however often it fails, and the link leads to the same gear", async () => {
  const signer = { EQOSYS_SIGNING_KEY: await newKey() }, made = new Map<string, Event>();
  let losing = true, refusing = true, token = "";
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const eqosys = Bun.serve({ port: 0, async fetch(req) {
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    const path = new URL(req.url).pathname, say = (v: unknown, status = 200) => Response.json(v, { status, headers: cors });
    if (path === "/.well-known/jwks.json") return say(await jwksOf(signer));
    const [, q, what, id, more] = path.split("/"), host = req.headers.get("authorization") === `Bearer ${token}`, e = made.get(id ?? ""), now = Date.now();
    if (q !== "q" || what !== "events") return say({ error: "not here" }, 404);
    if (more === "door") return e ? say({ access: "anyone", in: true, role: host ? "owner" : "guest" } satisfies EventDoor) : say({ error: "gone" }, 404);
    if (!host) return say({ error: "whose?" }, 401);
    if (req.method === "GET") return say(id ? { event: e } : { events: [...made.values()] });
    const sent: unknown = await req.json();
    if (!id) {
      const asked = check(NewEvent, sent), draft = asked && check(EventDraft, draftOf(asked));
      if (!draft) return say({ error: "bad event" }, 400);
      const event: Event = { id: newEventId(), ...draft, guests: guestList("ada", "Ada", EVENT_ROLES), at: now, edited: now };
      made.set(event.id, event);
      return losing ? say({ error: "eqosys lost its place." }, 503) : say({ event });
    }
    if (!e) return say({ error: "gone" }, 404);
    const { id: _i, guests, at, edited: _e, ...was } = e, draft = check(EventDraft, { ...was, ...check(EventEdit, sent) });
    if (!draft) return say({ error: "bad change" }, 400);
    made.set(id, { id, ...draft, guests, at, edited: now });
    return say({ event: made.get(id) });
  } });
  const eq = `http://127.0.0.1:${eqosys.port}`;
  token = await sign(signer, eq, { app: APP, user: { id: "ada", email: "ada@b.test", name: "Ada" }, source: "password", access: [] }) ?? "";

  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const profiles = new Map<string, Profile>();
  const profile = (id: string) => {
    let p = profiles.get(id);
    if (!p) {
      const kept = new Map<string, unknown>();
      profiles.set(id, p = new Profile({ storage: { get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, structuredClone(v)); } } }));
    }
    return p;
  };
  const PROFILE = { idFromName: (n: string) => n, get: (id: unknown) => ({ fetch: async (req: Request) =>
    refusing && req.method === "PUT" && new URL(req.url).pathname === "/parties" ? new Response("", { status: 503 }) : profile(String(id)).fetch(req) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16", EQOSYS_URL: eq }), LOBBY: nothing, PROFILE, LISTEN: nothing, EQOSYS_URL: eq });

  const host = await openTab(chrome.cdp, { w: 390, h: 844 }, true, true), friend = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
  const press = (sel: string) => host.eval(`(document.querySelector(${JSON.stringify(`.qbuild ${sel}`)}).click(), 1)`);
  const shown = (sel: string) => host.eval<boolean>(`document.querySelector(${JSON.stringify(`.qbuild ${sel}`)}).checkVisibility()`);
  /** Signed in on every page from here on: a kept login carries its token over one load, where real eqosys renews it. */
  const signIn = () => host.call("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("qollab-studio.login", ${JSON.stringify(JSON.stringify({ name: "Ada", email: "ada@b.test", token }))})` });
  const picker = async () => {
    await load(chrome.cdp, host, `${shell.url}${DOOR}?map=1`, 0);
    await pageUntil(host, "!!window.qdoor", "the front door", 60_000);
    await host.eval(`(document.querySelector('.lane a[data-rooms]').click(), 1)`);
    await pageUntil(host, "!!window.qbuild && qbuild().loaded", "the picker", 60_000);
  };
  /** Press it, and what it says once it has an answer. */
  const takeIt = async () => {
    await press(".live");
    await pageUntil(host, `document.querySelector(".qbuild .live").getAttribute("aria-disabled") === "false" && qbuild().said !== ""`, "an answer", 30_000);
    return host.eval<string>("document.querySelector('.qbuild .say').textContent");
  };
  const want = ["desk", "drums", "guitar", "keys", "vocal"];
  const inside = async (tab: typeof host, who: string) => {
    await pageUntil(tab, `window.qjam?.state().net === "online" && qjam.state().spots.some((s) => s.id === "guitar")`, `${who} in the room`, 90_000);
    expect(await tab.eval<string[]>("qjam.state().spots.map((s) => s.id).sort()")).toEqual(want);
  };
  try {
    for (const tab of [host, friend]) {
      await noDraws(tab);
      await load(chrome.cdp, tab, `${shell.url}${DOOR}?map=1`, 0);
      await tab.eval(`(localStorage.setItem("qollab-studio.eqosys", ${JSON.stringify(eq)}), localStorage.setItem("qollab-studio:quality", "low"), 1)`);
    }
    // the barn with its bass out and a guitar in, saved; only a saved setup can go live
    await picker();
    for (const s of ['.room[data-key="barn"]', '[data-gear="bass"]', '[data-gear="guitar"]']) await press(s);
    expect(await shown(".live")).toBe(false);
    await press(".save");
    await host.eval(`(() => { document.querySelector(".qbuild .naming input").value = "Barn party"; document.querySelector(".qbuild .naming").requestSubmit(); return 1; })()`);
    await pageUntil(host, `qbuild().mine.includes("Barn party")`, "the setup is kept");
    expect(await takeIt()).toContain("Sign in with eqosys first");
    expect(made.size).toBe(0);

    // signed in: eqosys makes it and its answer is lost, then the account won't take the gear
    await signIn();
    await picker();
    await press(".yours .room");
    expect(await takeIt()).toContain("you won't get two");
    losing = false;
    expect(await takeIt()).toContain("your gear isn't in it yet");
    expect(await shown(".sent")).toBe(false);
    refusing = false;
    expect(await takeIt()).toContain("It's live");
    expect([...made.values()].map((e) => e.name)).toEqual(["Barn party"]);
    const link = await host.eval<string>("document.querySelector('.qbuild .sent input').value");
    expect([...made.values()][0]!.where.room).toBe(link);
    expect(await shown(".sent .copy")).toBe(true);
    expect(await host.eval<number>("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);

    // a friend who is early can't take the room: it is still its host's to open
    await load(chrome.cdp, friend, link, 0);
    await pageUntil(friend, `window.qjam?.state().net === "full"`, "the friend waiting", 90_000);
    await press(".go");
    await inside(host, "the host");
    await load(chrome.cdp, friend, link, 0);
    await inside(friend, "the friend");
    await pageUntil(friend, "qjam.state().others.length === 1", "the host in sight", 60_000);
  } finally {
    for (const tab of [host, friend]) { if (tab.noise.length) console.log(`noise:\n  ${tab.noise.slice(0, 10).join("\n  ")}`); await tab.close(); }
    await shell.stop();
    await eqosys.stop(true);
  }
});
