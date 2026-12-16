// Your home studio (#8094), the way a returning account meets it in headless Chrome at phone and laptop size: nothing
// starred, the Green Room's picker, the join's "Pick your studio" and the door's rooms keep today's order and "Back to"
// opens the last room; star the console room and, after a reload, it is first in each list and "Back to" opens your room
// there; press its star again and the old order is back. The account's /you is played by the page's own fetch, as in
// join-journey.test.ts.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(240_000); // slow: Green Room visits and, at laptop size, the jam room's lobby (three.js, in software GL on CI's runners)
useBrowser();

const now = Math.floor(Date.now() / 1000);
const claims = { iss: "http://127.0.0.1:9", aud: "qollab-studio", sub: "ada", email: "ada@b.test", name: "Ada", source: "password", access: [], iat: now, exp: now + 86_400 };
const TOKEN = `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x`;
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: TOKEN });
const ACCOUNT = "test:you-account";
const FAKE = `(() => {
  const real = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!new URL(url, location.href).pathname.startsWith("/you")) return real(input, init);
    if ((init?.method ?? "GET") === "PUT") localStorage.setItem(${JSON.stringify(ACCOUNT)}, String(init.body));
    return Promise.resolve(new Response(localStorage.getItem(${JSON.stringify(ACCOUNT)}) ?? "{}", { headers: { "content-type": "application/json" } }));
  };
})();`;
// an account that has joined, was last in Friday jam (the live room), and this browser's rooms: one in the desert, one in the console room
const t = Date.now();
const YOU = JSON.stringify({ joined: t - 86_400_000, last: { room: "friday-jam", studio: "live-room", name: "Friday jam", at: t - 3_600_000 }, at: t - 3_600_000 });
const ROOMS = JSON.stringify([
  { room: "dunes-abcd", name: "Dunes", studio: "desert-gathering", mine: true, at: t - 1000 },
  { room: "beats-efgh", name: "Beats", studio: "console-room", mine: true, at: t - 2000 },
]);

interface Group { group: string; names: string[]; home: string[] }
const SIZES = [{ name: "phone", w: 390, h: 844, mobile: true }, { name: "laptop", w: 1440, h: 900, mobile: false }];

for (const size of SIZES) {
  test.skipIf(!hasChrome)(`${size.name}: star a studio and it is first in every list and Back to opens it; clear it and the old order is back`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const door = `${vite.url}${DOOR.slice(1)}`;
    const signIn = () => tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); 1`);
    const greenRoom = async () => {
      await signIn();
      await load(chrome.cdp, tab, door, 0);
      await pageUntil(tab, "!!window.qgreen && qgreen.state().backReady && qjoin.state().decided", "the Green Room heard from the account", 60_000);
    };
    /** The Green Room's picker, open: each group's names in order, and the studio whose star is pressed. */
    const picker = () => tab.eval<Group[]>("qgreen.picker()");
    const group = (gs: Group[], name: string) => gs.find((g) => g.group === name)!;
    const backStudio = async () => new URL((await tab.eval<{ href: string } | null>("qgreen.state().back"))!.href, vite.url).searchParams.get("studio");
    /** The join's step 3 with every studio shown: its rooms' ids, in order. */
    const pickStep = async () => {
      await tab.eval("document.querySelector('.gr-pick').close(); qjoin.open(); 1");
      for (const sel of ['#qjoin [data-interest="beats"]', "#qjoin .next", '#qjoin [data-who="friends"]', "#qjoin .next", "#qjoin .see-all"]) await tab.eval(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`);
      return tab.eval<{ id: string; home: boolean }[]>("qjoin.state().rooms.map((r) => ({ id: r.id, home: r.home }))");
    };
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: FAKE });
    await load(chrome.cdp, tab, door, 0);
    await tab.eval(`localStorage.clear(); localStorage.setItem(${JSON.stringify(ACCOUNT)}, ${JSON.stringify(YOU)}); localStorage.setItem("qollab-studio:rooms", ${JSON.stringify(ROOMS)}); 1`);

    // nothing starred: today's order, and Back to opens the last room
    await greenRoom();
    expect(await backStudio()).toBe("live-room");
    const before = await picker();
    expect(group(before, "Studios").names[0]).toBe("Desert Gathering");
    expect(group(before, "Your rooms").names).toEqual(["Dunes", "Beats"]);
    expect(group(before, "Studios").home).toEqual([]);
    const pickBefore = (await pickStep()).map((r) => r.id);

    // star the console room in the picker: kept on the account
    await tab.eval(`(document.querySelector('.gr-pick .home-star[data-home="console-room"]').click(), 1)`);
    await pageUntil(tab, `JSON.parse(localStorage.getItem(${JSON.stringify(ACCOUNT)}) ?? "{}").home === "console-room"`, "home kept on the account", 30_000);

    // a reload: the console room is first everywhere, and Back to opens your room there
    await greenRoom();
    expect(await tab.eval<string>("qgreen.state().homeStudio")).toBe("console-room");
    expect(await backStudio()).toBe("console-room");
    expect(new URL((await tab.eval<{ href: string }>("qgreen.state().back")).href, vite.url).searchParams.get("room")).toBe("beats-efgh");
    const after = await picker();
    expect(group(after, "Studios").names[0]).toBe("The console room");
    expect(group(after, "Studios").home).toEqual(["console-room"]);
    expect(group(after, "Your rooms").names).toEqual(["Beats", "Dunes"]);
    const pickAfter = await pickStep();
    expect(pickAfter[0]).toEqual({ id: "console", home: true });
    if (!size.mobile) {
      await signIn();
      await load(chrome.cdp, tab, `${vite.url}jam.html`, 0);
      await pageUntil(tab, "!!window.qjam && document.querySelectorAll('#rooms li .home-star').length === 2", "the door's rooms", 90_000);
      expect(await tab.eval<string[]>(`[...document.querySelectorAll("#rooms li a span")].map((s) => s.textContent)`)).toEqual(["Beats", "Dunes"]);
      // clear it from the door: one star, pressed again
      await tab.eval(`(document.querySelector('#rooms .home-star[data-home="console-room"]').click(), 1)`);
      expect(await tab.eval<string[]>(`[...document.querySelectorAll("#rooms li a span")].map((s) => s.textContent)`)).toEqual(["Dunes", "Beats"]);
    } else {
      await greenRoom();
      await picker();
      await tab.eval(`(document.querySelector('.gr-pick .home-star[data-home="console-room"]').click(), 1)`);
    }
    await pageUntil(tab, `JSON.parse(localStorage.getItem(${JSON.stringify(ACCOUNT)}) ?? "{}").home === ""`, "home cleared on the account", 30_000);

    // cleared: the old order is back, and Back to the last room
    await greenRoom();
    expect(await backStudio()).toBe("live-room");
    const cleared = await picker();
    expect(group(cleared, "Studios").names).toEqual(group(before, "Studios").names);
    expect(group(cleared, "Your rooms").names).toEqual(["Dunes", "Beats"]);
    expect((await pickStep()).map((r) => r.id)).toEqual(pickBefore);
  });
}
