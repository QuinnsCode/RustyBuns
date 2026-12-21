// A night from the Green Room's Event tab, the way a host makes one in headless Chrome against a stand-in eqosys (its own
// guards and defaults): pick a date, name it, open the keys to VIPs, make it, copy a pass, change it after, and find it
// again on a reload. What the room does with it is test/event-door.test.ts.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { draftOf, EVENT_ROLES, EventDraft, EventEdit, NewEvent, newEventId, type Event } from "@rustybuns/util/events";
import { check } from "@rustybuns/util/guard";
import { guestList } from "@rustybuns/util/guests";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser();

/** A login whose token reads as good for a day; the stand-in checks no signature. */
const secs = Math.floor(Date.now() / 1000), part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
const TOKEN = `${part({ alg: "none" })}.${part({ iss: "x", aud: "fm-daw", sub: "ada", email: "ada@b.test", name: "Ada", source: "password", access: [], iat: secs, exp: secs + 86_400 })}.x`;
const kept = new Map<string, Event>(), FRI = newEventId();
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const eqosys = Bun.serve({ port: 0, async fetch(req) {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const [, q, what, id, more] = new URL(req.url).pathname.split("/"), say = (v: unknown, status = 200) => Response.json(v, { status, headers: cors });
  if (q !== "q" || what !== "events") return say({ error: "not here" }, 404);
  const e = id ? kept.get(id) : undefined, now = Date.now();
  if (req.method === "GET") return say(id ? { event: e } : { events: [...kept.values()] });
  const sent: unknown = await req.json();
  if (!id) {
    const asked = check(NewEvent, sent);
    if (!asked) return say({ error: "bad event" }, 400);
    const made: Event = { id: FRI, ...draftOf(asked), guests: guestList("ada", "Ada", EVENT_ROLES), at: now, edited: now };
    kept.set(made.id, made);
    return say({ event: made });
  }
  if (!e) return say({ error: "gone" }, 404);
  if (more === "invite") return say({ code: "pass-for-them" });
  const { id: _i, guests, at, edited: _e, ...was } = e, draft = check(EventDraft, { ...was, ...check(EventEdit, sent) });
  if (!draft) return say({ error: "bad change" }, 400);
  kept.set(id, { id, ...draft, guests, at, edited: now });
  return say({ event: kept.get(id) });
} });
afterAll(() => void eqosys.stop(true));

test.skipIf(!hasChrome)("host a night: when, who, what, make it, hand out a pass, change it, find it again", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 }, false), door = `${vite.url}door.html?in=1#event`;
  const click = (sel: string) => tab.eval(`document.querySelector(${JSON.stringify(`.gr-night ${sel}`)}).click()`);
  const set = (sel: string, v: string) => tab.eval(`{ const el = document.querySelector(${JSON.stringify(`.gr-night ${sel}`)}); el.value = ${JSON.stringify(v)}; el.dispatchEvent(new Event("change", { bubbles: true })); }`);
  const on = (js: string) => until(tab, js, js, 20_000);
  const signIn = () => tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:${eqosys.port}"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(JSON.stringify({ name: "Ada", email: "ada@b.test", token: TOKEN }))})`);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await signIn();
    await load(chrome.cdp, tab, door, 0);
    await on("!!window.qgreen && qgreen.event.state().plan.name === \"Ada's night\"");
    // nothing answered is already a night: now, in a room, anyone may come
    expect(await tab.eval<string>("document.querySelector('.ev-poster .go').textContent")).toBe("Go live now");
    expect(await tab.eval<boolean>("document.querySelector('.ladder .pass').disabled")).toBe(true);

    await click('[data-act="date"][data-v]:not([data-v=""])');
    await set('[data-k="name"]', "Low End Friday");
    await set('[data-k="ch-6"]', "1");
    await click('[data-act="make"]');
    await on("!!qgreen.event.state().open");
    const made = kept.get(FRI)!;
    expect(made).toMatchObject({ name: "Low End Friday", who: { access: "anyone" }, sound: { channels: ["artist", "artist", "artist", "artist", "artist", "artist", "vip", "artist", "artist", "artist", "artist", "artist"] } });
    expect(made.when.start).toBeGreaterThan(Date.now());
    const room = new URL(made.where.room!);
    expect([room.pathname, room.searchParams.get("room"), room.searchParams.get("event")]).toEqual(["/jam.html", `night-${FRI}`, FRI]);

    // a pass: copied, or shown to copy by hand where the browser won't
    await click('[data-act="pass"][data-v="vip"]');
    await on("/VIP pass/.test(qgreen.event.state().said)");
    expect(await tab.eval<string>("document.querySelector('.ladder [data-level=\"vip\"] small').textContent")).toBe("Plays 1 channel");

    // changed after it's made, it saves itself; a reload finds it with the same answers
    await click('[data-act="access"][data-v="invite"]');
    await tab.eval("qgreen.event.settled()");
    expect(kept.get(FRI)!.who.access).toBe("invite");
    await signIn(); // a kept login doesn't carry its token over a reload
    await load(chrome.cdp, tab, `${vite.url}door.html?again=1#event`, 0);
    await on("!!window.qgreen && qgreen.event.state().nights.length === 1");
    await click(`[data-act="night"][data-v="${FRI}"]`);
    await on(`qgreen.event.state().on === '${FRI}'`);
    expect(await tab.eval<unknown>("(({ name, access, channels }) => [name, access, channels[6]])(qgreen.event.state().plan)")).toEqual(["Low End Friday", "invite", "vip"]);
    // on a phone nothing runs off the side
    await tab.call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    expect(await tab.eval<number>("document.documentElement.scrollWidth - innerWidth")).toBeLessThanOrEqual(0);
  } finally { await tab.close(); }
});
