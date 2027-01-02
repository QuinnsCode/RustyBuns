// The lobby (/jam.html with no room), as someone with rooms meets it at phone and laptop size: every card shows its
// room's name with nothing over it, the star is a small square inside the card, and the logo menu shows
// the apps and the places where you can see and press them, with no scope or settings icons in it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: the studio page's first compile
useBrowser();

const now = Math.floor(Date.now() / 1000);
const claims = { iss: "http://127.0.0.1:9", aud: "qollab-studio", sub: "ada", email: "ada@b.test", name: "Ada", source: "password", access: [], iat: now, exp: now + 86_400 };
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` });
const ROOMS = JSON.stringify([
  { room: "dunes-abcd", name: "Dunes", studio: "desert-gathering", mine: true, at: 3 },
  { room: "friday-efgh", name: "Friday night with the whole band", studio: "console-room", mine: false, at: 2 },
  { room: "beats-ijkl", name: "Beats", studio: "live-room", mine: true, at: 1 },
]);
/** "seen" when the middle of `e` really is `e` (or inside it); else where it is and what is there instead: something drawn over it, or nothing (off the screen). */
const SEEN = `const seen = (e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 20 && !!at && (e === at || e.contains(at)) ? "seen" : [r.left, r.top, r.width, r.height].map(Math.round).join() + " under " + (at ? at.tagName + "#" + at.id + "." + at.className : "nothing"); };`;

for (const size of [{ name: "phone", w: 390, h: 844, mobile: true }, { name: "laptop", w: 1440, h: 900, mobile: false }]) {
  test.skipIf(!hasChrome)(`${size.name}: the lobby's rooms can be read and starred, and the logo menu's list is all there`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    await noDraws(tab);
    const jam = `${vite.url}jam.html`;
    await load(chrome.cdp, tab, jam, 0);
    await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); localStorage.setItem("qollab-studio:rooms", ${JSON.stringify(ROOMS)}); 1`);
    await load(chrome.cdp, tab, jam, 0);
    await waitFor(tab, "the lobby's rooms", `!!window.qjam && !document.getElementById("menu").hasAttribute("data-wait") && document.querySelectorAll("#rooms .home-star").length === 3`, 60_000);

    const cards = await tab.eval<{ name: string; nameIs: string; labelIs: string; starIn: boolean; starW: number; clear: boolean }[]>(`(() => { ${SEEN}
      return [...document.querySelectorAll("#rooms > li")].map((li) => {
        li.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        const name = li.querySelector("a span"), n = name.getBoundingClientRect(), s = li.querySelector(".home-star").getBoundingClientRect(), c = li.getBoundingClientRect();
        return { name: name.textContent, nameIs: seen(name), labelIs: seen(li.querySelector("a small")), starIn: s.left >= c.left && s.right <= c.right && s.bottom <= c.bottom, starW: s.width, clear: n.right <= s.left };
      }); })()`);
    expect(cards.map((c) => c.name)).toEqual(["Dunes", "Friday night with the whole band", "Beats"]);
    for (const c of cards) expect(c).toEqual({ name: c.name, nameIs: "seen", labelIs: "seen", starIn: true, starW: 44, clear: true });

    // however many rooms, the row scrolls in its card: Make a room is all on the screen
    expect(await tab.eval<{ button: string; inside: boolean }>(`(() => { ${SEEN} const b = document.querySelector("#make button"), r = b.getBoundingClientRect(), m = document.getElementById("menu").getBoundingClientRect(); return { button: seen(b), inside: r.right <= m.right }; })()`)).toEqual({ button: "seen", inside: true });

    // the logo opens the menu (it goes nowhere): the apps, the places, home and search, each in words and on the screen
    await tab.eval(`(document.querySelector(".qs-logo").click(), 1)`);
    const menu = await tab.eval<{ words: string; is: string }[]>(`(() => { ${SEEN} return [...document.querySelectorAll(".qs-panel :is(a, button)")].filter((e) => e.getClientRects().length).map((e) => ({ words: e.textContent.trim(), is: seen(e) })); })()`);
    expect(menu.length).toBeGreaterThan(10);
    expect(menu.filter((m) => m.is !== "seen" || !m.words)).toEqual([]);
    expect(menu.map((m) => m.words)).toContain("Green Room");
    // the apps stand on the Green Room's plates, and the lobby is the Playground
    expect(await tab.eval<string[]>(`[...document.querySelectorAll("#qs-pm-apps section")].map((s) => s.querySelector("h3").textContent + ": " + [...s.querySelectorAll("a")].map((a) => a.dataset.app ?? a.querySelector(".w").textContent).join())`))
      .toEqual(["Learn: learn", "3D Sandbox: planner,speakers,playground,event", "Make Music: daw,instruments", "Circuit Sandbox: amps,builder,eurorack", "Yours: My studio", "Remotes: QDAW Remote,Decks Remote"]);
    expect(await tab.eval<string[]>(`[...document.querySelectorAll("#qs-pm-apps [aria-current]")].map((a) => a.dataset.app)`)).toEqual(["playground"]);
    expect(await tab.eval<number>(`[...document.querySelectorAll("#q-scope")].filter((e) => e.getClientRects().length).length`)).toBe(0);
  });
}
