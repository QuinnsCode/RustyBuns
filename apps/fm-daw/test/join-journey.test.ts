// The first-visit join (src/join-flow.ts, #7528, #7531), the way a new account meets it in headless Chrome at phone, tablet and
// laptop size: the Green Room opens on "Pick your interests", two picks and "Who is playing with you?" lead to rooms that fit, each with its
// picture, and Build your own last; the best one opens "Edit <the room>", a checklist ticked from the picks with 3D or App on each, and Done
// walks you into a room of your own there; at laptop size the room itself opens, the ticked things stand in it, and the
// "add anything" card shows on that first visit only. The answers are on your account, so the next visit
// asks nothing and You > Interests shows them. Skip on step 1 closes it for good. The account's /you is played by the
// page's own fetch (the Worker isn't under vite): a new account's record, then whatever the page put there.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { DOOR } from "../src/paths.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";

setDefaultTimeout(300_000); // slow: three Green Room visits, a walk into the jam room and (at laptop size) two visits to it, in software GL on CI's runners
useBrowser();

// a token the page reads as fresh for a day (eqosys.ts `fresh` peeks its exp; nothing here checks the signature), so
// the page asks the account: a bare "x" reads as expired and the join never hears from it
const now = Math.floor(Date.now() / 1000);
const claims = { iss: "http://127.0.0.1:9", aud: "qollab-studio", sub: "ada", email: "ada@b.test", name: "Ada", source: "password", access: [], iat: now, exp: now + 86_400 };
const TOKEN = `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x`;
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: TOKEN });
const ACCOUNT = "test:you-account", WALKED = "test:walked", INTO = "test:into-room";
// before every page: the account's /you (a fresh record until the page puts one), and a walk into the jam room noted, not loaded (unless INTO says go in)
const FAKE = `(() => {
  if (location.pathname === "/jam.html" && !localStorage.getItem(${JSON.stringify(INTO)})) { localStorage.setItem(${JSON.stringify(WALKED)}, location.href); window.stop(); return; }
  const real = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!new URL(url, location.href).pathname.startsWith("/you")) return real(input, init);
    if ((init?.method ?? "GET") === "PUT") localStorage.setItem(${JSON.stringify(ACCOUNT)}, String(init.body));
    return Promise.resolve(new Response(localStorage.getItem(${JSON.stringify(ACCOUNT)}) ?? "{}", { headers: { "content-type": "application/json" } }));
  };
})();`;

interface Join { decided: boolean; open: boolean; step: number; picked: string[]; who: string; rooms: { id: string; name: string; best: boolean; picture: boolean }[]; room: string | null; list: { id: string; on: boolean; form: string; forms: string[] }[] }
// the laptop pass goes into the room itself, which needs the World behind the Worker (as test/jam-record-journey.test.ts
// mounts it): vite alone has no /ws, so the room would never come online. Its pages come from vite through ASSETS.
let site = "";
function withWorld(): string {
  if (site) return site;
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname === "/" ? "/index.html" : u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  return (site = `${shell.url}/`);
}

const SIZES = [{ name: "phone", w: 390, h: 844, mobile: true }, { name: "tablet", w: 820, h: 1180, mobile: true }, { name: "laptop", w: 1440, h: 900, mobile: false }];

for (const size of SIZES) {
  test.skipIf(!hasChrome)(`${size.name}: a new account picks what it's into and walks into a room that fits; Skip closes it for good`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const door = `${size.mobile ? vite.url : withWorld()}${DOOR.slice(1)}`;
    const state = () => tab.eval<Join>("qjoin.state()");
    const click = (sel: string) => tab.eval(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`);
    /** A fresh visit: signed in, and the join has heard from the account. */
    const visit = async () => {
      await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); 1`);
      await load(chrome.cdp, tab, door, 0);
      await pageUntil(tab, "!!window.qjoin && qjoin.state().decided", "the join heard from the account", 60_000);
    };
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: FAKE });
    await load(chrome.cdp, tab, door, 0);
    await tab.eval("localStorage.clear(); 1");

    // a new account: the join opens over the Green Room, on step 1, with Next off until something is picked
    await visit();
    expect(await state()).toMatchObject({ open: true, step: 1, picked: [] });
    expect(await tab.eval<boolean>("document.querySelector('#qjoin .next').disabled")).toBe(true);
    // the interests an even grid: every one the same width
    expect(new Set(await tab.eval<number[]>(`[...document.querySelectorAll("#qjoin .chip")].map((c) => Math.round(c.getBoundingClientRect().width))`)).size).toBe(1);
    await click('#qjoin [data-interest="beats"]');
    await click('#qjoin [data-interest="guitar"]');
    expect((await state()).picked).toEqual(["beats", "guitar"]);
    await click("#qjoin .next");
    await click('#qjoin [data-who="friends"]');
    await click("#qjoin .next");
    // rooms for you: two or three that fit, each with its picture, the best one first; the whole box on screen
    const j = await state();
    expect(j.step).toBe(3);
    expect(j.rooms.length).toBeGreaterThanOrEqual(2);
    expect(j.rooms.length).toBeLessThanOrEqual(3);
    expect(j.rooms.map((r) => r.id)).toEqual(expect.arrayContaining(["console", "live"]));
    expect(j.rooms[0]).toMatchObject({ id: "live", best: true });
    await pageUntil(tab, "[...document.querySelectorAll('#qjoin .room img')].every((i) => i.complete && i.naturalWidth > 0)", "the rooms' pictures", 30_000);
    expect(await tab.eval<boolean>("document.querySelector('#qjoin .box').getBoundingClientRect().width <= innerWidth")).toBe(true);
    // or none of them: Build your own, the last choice
    expect(await tab.eval<string>("document.querySelector('#qjoin .rooms > :last-child b').textContent")).toBe("Build your own");
    await click("#qjoin .see-all");
    expect((await state()).rooms.length).toBe(8);
    await click("#qjoin .see-all");
    // the best one: "Edit the live room", every thing the picks name ticked, each in its first form
    await click("#qjoin .room.best");
    const list = await state();
    expect(list).toMatchObject({ step: 4, room: "live" });
    expect(list.list.map((x) => [x.id, x.on, x.form])).toEqual([["drum-machine", true, "3d"], ["sampler", true, "3d"], ["qdaw-screen", true, "app"], ["amp-pedals", true, "3d"], ["qamps-screen", true, "app"]]);
    expect(await tab.eval<boolean>("document.querySelector('#qjoin .box').getBoundingClientRect().right <= innerWidth && document.querySelector('#qjoin .done').getBoundingClientRect().right <= innerWidth")).toBe(true);
    // untick the sampler and two of the screens, put the amp in as its app: two things left, the Done button says so
    await click('#qjoin [data-add="sampler"] .tick');
    await click('#qjoin [data-add="qdaw-screen"] .tick');
    await click('#qjoin [data-add="qamps-screen"] .tick');
    await click('#qjoin [data-add="amp-pedals"] [data-form="app"]');
    expect((await state()).list.filter((x) => x.on).map((x) => [x.id, x.form])).toEqual([["drum-machine", "3d"], ["amp-pedals", "app"]]);
    expect(await tab.eval<string>("document.querySelector('#qjoin .done').textContent.trim()")).toBe("Add 2 and walk in");
    // Done: a room of your own in the live room, and the answers and your gear list on the account
    await click("#qjoin .done");
    await pageUntil(tab, `!!localStorage.getItem(${JSON.stringify(WALKED)})`, "walked into the jam room", 30_000);
    const walked = new URL(await tab.eval<string>(`localStorage.getItem(${JSON.stringify(WALKED)})`));
    expect(walked.searchParams.get("studio")).toBe("live-room");
    expect(walked.searchParams.get("room")).toBeTruthy();
    const kept = JSON.parse(await tab.eval<string>(`localStorage.getItem(${JSON.stringify(ACCOUNT)})`));
    expect(kept).toMatchObject({ interests: ["beats", "guitar"], who: "friends", gear: ["drum-machine", "amp-pedals"], addSeen: 0 });
    expect(kept.joined).toBeGreaterThan(0);

    if (!size.mobile) {
      // the room itself: on Enter the two ticked things stand in it, and the card says you can add anything. Signed out:
      // the World checks a token's signature, which this test's can't pass, and the card reads this browser's record then
      const into = `localStorage.removeItem("qollab-studio.login"); localStorage.setItem(${JSON.stringify(INTO)}, "1"); localStorage.setItem("qs-keystrip-seen", "1"); localStorage.setItem("qs-help-seen", "1"); 1`;
      await tab.eval(into);
      await noDraws(tab); // nothing here reads pixels
      const enter = async () => {
        await load(chrome.cdp, tab, walked.href, 0);
        await pageUntil(tab, `!!window.qjam && qjam.state().net === "online" && !!document.getElementById("play")`, "the room, online", 90_000);
        await tab.eval(`document.getElementById("play").click(), 1`);
      };
      await enter();
      await pageUntil(tab, `qjam.added().drawn === 2`, "the ticked things in the room", 30_000);
      const inRoom = await tab.eval<{ added: { id: string; form: string }[]; card: boolean }>("qjam.added()");
      expect(inRoom.added.map((a) => [a.id, a.form])).toEqual([["drum-machine", "3d"], ["amp-pedals", "app"]]);
      await pageUntil(tab, "qjam.added().card", "the add-anything card", 20_000);
      expect(await tab.eval<string>("document.getElementById('qs-add-tip').textContent")).toContain("Logo menu > Add, or Cmd+K add");
      // its Open Add opens the Add panel, your list first
      await tab.eval(`document.exitPointerLock?.(); document.querySelector("#qs-add-tip .qs-add-tip-go").click(), 1`);
      expect(await tab.eval<{ panel: boolean; card: boolean }>("qjam.added()")).toMatchObject({ panel: true, card: false });
      expect(await tab.eval<string[]>(`[...document.querySelectorAll("#qs-add .qs-shop-card")].slice(0, 3).map((c) => c.dataset.add + (c.closest("section").querySelector("h4").textContent === "Your list" ? "*" : ""))`)).toEqual(["drum-machine*", "amp-pedals*", "sampler"]);
      await pageUntil(tab, `JSON.parse(localStorage.getItem("qollab-studio:you") ?? "{}").addSeen > 0`, "the card kept as shown on your You record", 10_000);
      // the next time in: nothing added twice, and no card
      await enter();
      await pageUntil(tab, `qjam.added().drawn === 2`, "the room as it was", 30_000);
      await Bun.sleep(1500); // sleep: proving the card stays away, and a card that doesn't come has no moment to wait for
      expect(await tab.eval<{ card: boolean; added: unknown[] }>("qjam.added()")).toMatchObject({ card: false, added: [{}, {}] });
      await tab.eval(`localStorage.removeItem(${JSON.stringify(INTO)}); 1`);
    }

    // the next visit, even from a fresh browser on the same account: no questions; You > Interests shows the picks
    await tab.eval(`(() => { const a = localStorage.getItem(${JSON.stringify(ACCOUNT)}); localStorage.clear(); localStorage.setItem(${JSON.stringify(ACCOUNT)}, a); return 1; })()`);
    await visit();
    expect((await state()).open).toBe(false);
    await click("#qs-you");
    await click("#qs-you-interests");
    expect(await tab.eval<string[]>(`[...document.querySelectorAll('#qs-you-panel [data-interest][aria-pressed="true"]')].map((b) => b.dataset.interest)`)).toEqual(["beats", "guitar"]);

    // Skip: a new account again, Skip on step 1 closes the join and it never asks again
    await tab.eval("localStorage.clear(); 1");
    await visit();
    expect((await state()).open).toBe(true);
    await click("#qjoin .skip");
    expect((await state()).open).toBe(false);
    await pageUntil(tab, `JSON.parse(localStorage.getItem(${JSON.stringify(ACCOUNT)}) ?? "{}").joined > 0`, "the skip kept on the account", 10_000);
    await visit();
    expect((await state()).open).toBe(false);
  });
}
