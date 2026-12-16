// Build your own, from the first visit's "Pick your studio" (#8095), in headless Chrome over CDP: the studio builder
// opens on the empty room, picked first in Start from with nothing standing in it, and Enter walks into that room.
// Without the link the builder still opens on the room it always did.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(240_000); // slow: vite serves cold, then the builder's 3D view and the jam room are built in software GL
useBrowser();

type Tab = Awaited<ReturnType<typeof openTab>>;

// signed in as a new account, as test/join-journey.test.ts is: the door asks the join only then. A token the page reads
// as fresh for a day, and the account's /you answered from this browser (a fresh record until the page puts one).
const now = Math.floor(Date.now() / 1000);
const claims = { iss: "http://127.0.0.1:9", aud: "qollab-studio", sub: "ada", email: "ada@b.test", name: "Ada", source: "password", access: [], iat: now, exp: now + 86_400 };
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` });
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
const until = (tab: Tab, ready: string) => pageUntil(tab, ready, ready, 60_000, 50);

const SIZES = [{ name: "phone", w: 390, h: 844, mobile: true }, { name: "laptop", w: 1440, h: 900, mobile: false }];

for (const size of SIZES) {
  test.skipIf(!hasChrome)(`${size.name}: Build your own opens the builder on an empty room, and Enter walks into it`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const click = (sel: string) => tab.eval(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`);
    try {
      await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: FAKE });
      await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
      await tab.eval("localStorage.clear(); 1");
      // with no link the builder opens on the live room, as before
      await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
      await until(tab, "!!window.qrooms");
      expect(await tab.eval<string>("qrooms.state().room")).toBe("live-room");

      // a new account's first visit: the questions, to step 3's rooms, then Build your own
      await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); 1`);
      await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
      await until(tab, "!!window.qjoin && qjoin.state().decided && qjoin.state().open");
      await click('#qjoin [data-interest="beats"]');
      await click("#qjoin .next");
      await click('#qjoin [data-who="friends"]');
      await click("#qjoin .next");
      expect(await tab.eval<string>("document.querySelector('#qjoin .room.scratch small').textContent")).toBe("An empty room: put in only what you want");
      await click("#qjoin .room.scratch");
      await until(tab, "location.pathname === '/rooms.html' && !!window.qrooms");

      // the empty room, first in Start from and picked there: walls, floor and door, nothing standing in it
      const built = await tab.eval<{ preset: string | null; first: string; chosen: string; seats: number; props: number; walls: number }>(`(() => {
        const s = qrooms.state(), sel = document.getElementById("preset");
        return { preset: s.preset, first: sel.options[1].textContent, chosen: sel.value, seats: s.def.spots.length, props: (s.def.props ?? []).length + (s.def.added ?? []).length, walls: s.def.walls.length };
      })()`);
      expect(built).toEqual({ preset: "empty", first: "Empty room", chosen: "empty", seats: 0, props: 0, walls: 0 });

      // Enter walks into that empty room
      expect(await tab.eval<string>("document.getElementById('walk').getAttribute('href')")).toBe("/jam.html?studio=empty");
      // (the door names the room and carries the studio in, as inviteLink does)
      await load(chrome.cdp, tab, `${vite.url}jam.html?room=empty-walk&studio=empty&quality=low`, 0);
      await until(tab, "!!window.qjam");
      const inside = await tab.eval<{ here: string; room: string; spots: number; props: number }>(
        "(() => { const s = qjam.state(); return { here: s.studio.here, room: s.room, spots: s.spots.length, props: s.props.length }; })()");
      expect(inside).toEqual({ here: "empty", room: "empty", spots: 0, props: 0 });
    } finally { await tab.close(); }
  });
}
