// The first-visit join (src/join-flow.ts, #7528), the way a new account meets it in headless Chrome at phone, tablet and
// laptop size: the Green Room opens on "What are you into?", two picks and Who with lead to rooms that fit, each with its
// picture, and the best one walks you into a room of your own there; the answers are on your account, so the next visit
// asks nothing and You > Interests shows them. Skip on step 1 closes it for good. The account's /you is played by the
// page's own fetch (the Worker isn't under vite): a new account's record, then whatever the page put there.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(180_000); // slow: three Green Room visits and a walk into the jam room, in software GL on CI's runners
useBrowser();

// a token the page reads as fresh for a day (eqosys.ts `fresh` peeks its exp; nothing here checks the signature), so
// the page asks the account: a bare "x" reads as expired and the join never hears from it
const now = Math.floor(Date.now() / 1000);
const claims = { iss: "http://127.0.0.1:9", aud: "qollab-studio", sub: "ada", email: "ada@b.test", name: "Ada", source: "password", access: [], iat: now, exp: now + 86_400 };
const TOKEN = `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x`;
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: TOKEN });
const ACCOUNT = "test:you-account", WALKED = "test:walked";
// before every page: the account's /you (a fresh record until the page puts one), and a walk into the jam room noted, not loaded
const FAKE = `(() => {
  if (location.pathname === "/jam.html") { localStorage.setItem(${JSON.stringify(WALKED)}, location.href); window.stop(); return; }
  const real = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!new URL(url, location.href).pathname.startsWith("/you")) return real(input, init);
    if ((init?.method ?? "GET") === "PUT") localStorage.setItem(${JSON.stringify(ACCOUNT)}, String(init.body));
    return Promise.resolve(new Response(localStorage.getItem(${JSON.stringify(ACCOUNT)}) ?? "{}", { headers: { "content-type": "application/json" } }));
  };
})();`;

interface Join { decided: boolean; open: boolean; step: number; picked: string[]; who: string; rooms: { id: string; name: string; best: boolean; picture: boolean }[] }
const SIZES = [{ name: "phone", w: 390, h: 844, mobile: true }, { name: "tablet", w: 820, h: 1180, mobile: true }, { name: "laptop", w: 1440, h: 900, mobile: false }];

for (const size of SIZES) {
  test.skipIf(!hasChrome)(`${size.name}: a new account picks what it's into and walks into a room that fits; Skip closes it for good`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const door = `${vite.url}${DOOR.slice(1)}`;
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
    await click("#qjoin .see-all");
    expect((await state()).rooms.length).toBe(8);
    await click("#qjoin .see-all");
    // walk into the best one: a room of your own in the live room, and the answers on the account
    await click("#qjoin .room.best");
    await pageUntil(tab, `!!localStorage.getItem(${JSON.stringify(WALKED)})`, "walked into the jam room", 30_000);
    const walked = new URL(await tab.eval<string>(`localStorage.getItem(${JSON.stringify(WALKED)})`));
    expect(walked.searchParams.get("studio")).toBe("live-room");
    expect(walked.searchParams.get("room")).toBeTruthy();
    const kept = JSON.parse(await tab.eval<string>(`localStorage.getItem(${JSON.stringify(ACCOUNT)})`));
    expect(kept).toMatchObject({ interests: ["beats", "guitar"], who: "friends" });
    expect(kept.joined).toBeGreaterThan(0);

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
