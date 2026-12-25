// The Green Room (#green-room), the way a signed-in person meets it in headless Chrome: /door.html opens it instead of
// the three-lane door, on the tours: the apps you've opened and the room you played in are ticked, the next one says Start here,
// and a tick shows once an app was opened by any door; every app is in the column and on a plate on News, a star moves an app into Favorites and a reload
// keeps it; a place pins from the picker onto the Yours plate, each lane's tab opens on its journeys, Learn becomes the
// tab you land on; the column goes to icons alone with every app still there and no row moving. ?map=1 still opens the door.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import { DOOR, FLOWS, LEARN_PATHS, pathLessons, PATHS, stepHref } from "../src/paths.ts";
import { FINGERNAILS } from "../../../scripts/fingernails.ts";

setDefaultTimeout(180_000);
useBrowser();

type Tab = Awaited<ReturnType<typeof openTab>>;
const until = (tab: Tab, ready: string) => pageUntil(tab, ready, ready, 60_000);
interface Green { column: string[]; sections: { id: string; folded: boolean; apps: string[] }[]; favorites: string[]; icons: boolean; arranging: boolean;
  destinations: { id: string; word: string; line: string }[]; here: string | null; tools: string[]; lesson: string | null;
  plates: { title: string; steps: boolean; blocks: { name: string; href: string }[] }[];
  tours: { id: string; state: string; href: string | null }[]; sub: string;
  tab: string; land: string; shown: string[]; places: { kind: string; id: string; name: string }[] }
/** An account from before the tours (it lands on "home") that has opened Gear setup and QDAW. */
const OPENED = { favorites: [], recent: ["learn", "daw"], order: ["favorites", "recent", "learn", "studio", "event"], folded: [], icons: false, places: [], land: "home" };
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });

test.skipIf(!hasChrome)("signed in, the door is the Green Room: star an app, pin a place, land on Learn, reload, all kept; the column goes to icons", async () => {
  const tab = await openTab(chrome.cdp, { w: 1440, h: 900 }, false);
  try {
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); localStorage.setItem("qollab-studio:green-room", JSON.stringify(${JSON.stringify(OPENED)}))`);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await until(tab, "!!window.qgreen && !!document.querySelector('#green .gr-sec')");
    let g = await tab.eval<Green>("qgreen.state()");
    // the tours first, even for an account that kept the old Home: QDAW is ticked, the DJ decks are next, a festival waits
    expect(await tab.eval<string>("document.querySelector('.qs-name h1').textContent")).toBe("Green Room");
    expect([g.tab, g.shown]).toEqual(["tours", ["tours"]]);
    expect(g.tours.map((t) => t.state)).toEqual(["done", "next", ...Array(9).fill("todo"), "soon"]);
    expect(g.tours.map((t) => t.href === null)).toEqual([...Array(11).fill(false), true]);
    // every card has its own picture, and it loads
    const pics = await tab.eval<string[]>(`Promise.all([...document.querySelectorAll(".ask img")].map(async (i) => { i.loading = "eager"; await i.decode(); return i.getAttribute("src"); }))`);
    expect(new Set(pics).size).toBe(12);
    expect(g.sub).toBe("Your tours: 1 of 11 done");
    await tab.eval("qgreen.tab('news')");
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.sub).toBe("Qollab Studio News + Your Feed");
    expect(await tab.eval<boolean>("getComputedStyle(document.querySelector('#hero')).display === 'none'")).toBe(true);
    // every app once across its lane's section; Favorites starts empty
    expect(g.sections.map((s) => s.id)).toEqual(["favorites", "recent", "learn", "sandbox", "music", "circuits"]);
    expect(g.sections.filter((s) => !["favorites", "recent"].includes(s.id)).flatMap((s) => s.apps).sort()).toEqual(PATHS.map((p) => p.id).sort());
    expect(g.favorites).toEqual([]);
    // nothing twice: Gear setup and QDAW show in their own sections below, so Recent and the empty Favorites stay out of
    // the column; no counts on the heads, and a row's star only shows on an app you starred (or the row pointed at)
    expect(g.column).toEqual(["learn", "sandbox", "music", "circuits"]);
    // the gear room is named for what it opens, so nobody takes it for the Book's lessons (those are the Learn tab)
    expect(await tab.eval<string>(`document.querySelector('[data-sec="learn"] [data-app="learn"]').textContent.trim()`)).toBe("Gear Setup");
    // and the logo menu's card, which adds what it does under the name, says the same name
    expect(await tab.eval<string>(`document.querySelector('#qs-pm-apps [data-app="learn"] .nm').textContent`)).toBe("Gear Setup");
    expect(await tab.eval<string[]>("[...document.querySelectorAll('.gr-head .fold')].map((b) => b.textContent.trim())")).toEqual(["Learn", "3D Sandbox", "Make Music", "Circuit Sandbox"]);
    expect(await tab.eval<string>("getComputedStyle(document.querySelector('.gr-sec .star')).opacity")).toBe("0");
    // one row of tabs, News open: a plate per group with every app on it once, then yours, then what to carry on with
    expect(g.destinations.map((d) => d.word)).toEqual(["Tours", "News", "Learn", "Build", "Event"]);
    expect([g.here, g.tab, g.shown]).toEqual(["news", "news", ["news"]]);
    expect(g.plates.map((p) => p.title)).toEqual(["Learn", "3D Sandbox", "Make Music", "Circuit Sandbox", "Yours"]);
    expect(g.plates.slice(0, 4).flatMap((p) => p.blocks.map((b) => b.href)).sort()).toEqual(PATHS.map((p) => p.href).sort());
    expect(g.plates[4]!.blocks.map((b) => b.name)).toEqual(["My studio"]);
    expect(g.lesson).toContain("lesson=guitar");
    // each lane's tab opens on its own journeys, in order; Build lists every tool of its lane under them
    for (const lane of ["learn", "studio", "event"] as const) {
      const at = lane === "studio" ? "build" : lane;
      await tab.eval(`document.querySelector('.gr-tab[data-tab="${at}"]').click()`);
      g = await tab.eval<Green>("qgreen.state()");
      expect(g.here).toBe(at);
      expect(g.plates.map((p) => [p.title, p.blocks.map((b) => b.href)])).toEqual(FLOWS.filter((x) => x.lane === lane).map((x) => [x.who, x.steps.map((st) => stepHref(st))]));
    }
    expect(g.tools.length).toBe(PATHS.filter((p) => p.sector === "studio" && p.id !== "playground").length + 1);
    await tab.eval("qgreen.tab('news')");

    // star the amps: into Favorites, and still there after a reload
    await tab.eval(`document.querySelector('[data-sec="circuits"] [data-app="amps"]').parentElement.querySelector('.star').click()`);
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.sections[0]!.apps).toEqual(["amps"]);
    expect(g.column).toEqual(["favorites", "learn", "sandbox", "music", "circuits"]);
    // pin the barn from the picker (a room of your own there), and land on Learn from now on
    await tab.eval("document.querySelector('.gr-custom').click()");
    await until(tab, "[...document.querySelectorAll('.gr-pick h3')].some((h) => h.textContent === 'Studios')");
    await tab.eval(`[...document.querySelectorAll('.gr-pick li')].find((li) => li.querySelector('b').textContent === 'The barn').querySelector('.pin').click(); document.querySelector('.gr-pick').close()`);
    await tab.eval("qgreen.tab('learn'); document.querySelector('.gr-land').click()");
    // the sign-in a test hands the page moves into IndexedDB in the background: hand it again so the reload is still signed in
    await tab.eval(`localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)})`);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await until(tab, "!!window.qgreen && !!document.querySelector('#green .gr-sec')");
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.sections[0]!.apps).toEqual(["amps"]);
    expect([g.tab, g.land, g.shown]).toEqual(["learn", "learn", ["learn"]]);
    expect(g.places).toEqual([{ kind: "room", id: expect.stringMatching(/^the-barn-/), name: "The barn" }]);
    await tab.eval("qgreen.tab('news')");
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.plates.find((p) => p.title === "Yours")!.blocks.map((b) => b.name)).toEqual(["My studio", "The barn"]);
    expect(g.plates.find((p) => p.title === "Yours")!.blocks[1]!.href).toContain("studio=barn");

    // the column opens locked: no grips or arrows until Arrange; Done puts them away again
    expect([g.arranging, await tab.eval<number>("document.querySelectorAll('.gr-head .mv, .gr-head .grip').length")]).toEqual([false, 0]);
    await tab.eval(`document.querySelector('.gr-arrange').click()`);
    // the 3D Sandbox moves up, Learn folds
    await tab.eval(`document.querySelector('[data-sec="sandbox"] .mv').click()`);
    await tab.eval(`document.querySelector('.gr-arrange').click()`);
    g = await tab.eval<Green>("qgreen.state()");
    expect([g.arranging, await tab.eval<number>("document.querySelectorAll('.gr-head .mv').length")]).toEqual([false, 0]);
    await tab.eval(`document.querySelector('[data-sec="learn"] .fold').click()`);
    // Learn folded, its Gear setup is listed nowhere else, so Recent comes back with it (QDAW is still in Make Music)
    g = await tab.eval<Green>("qgreen.state()");
    expect([g.column, g.sections.find((s) => s.id === "recent")!.apps]).toEqual([["favorites", "recent", "sandbox", "learn", "music", "circuits"], ["learn"]]);
    await tab.eval(`document.querySelector('[data-sec="learn"] .fold').click()`);
    // to icons: the same apps on the same rows, the slider where it was, and the column a third as wide
    const rows = () => tab.eval<number[][]>(`[...document.querySelectorAll(".gr-view, .gr-sec .app")].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; })`);
    const full = await rows();
    await tab.eval(`document.querySelector('.gr-view [data-view="icons"]').click()`);
    expect((await tab.eval<Green>("qgreen.state()")).icons).toBe(true);
    expect(await rows()).toEqual(full);
    await until(tab, "document.querySelector('.gr-nav').getBoundingClientRect().width < 60"); // once it has slid shut
    expect(await tab.eval<string[]>(FINGERNAILS)).toEqual([]); // no rounded box with a one-sided border
    await tab.eval(`document.querySelector('.gr-view [data-view="words"]').click()`);
    expect((await tab.eval<Green>("qgreen.state()")).icons).toBe(false);

    // the decks opened by their own address, not from here: their tour is ticked when you're back
    await load(chrome.cdp, tab, `${vite.url}decks.html`, 0);
    await until(tab, "(localStorage.getItem('qollab-studio:visits') ?? '').includes('instruments')");
    await tab.eval(`localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)})`);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}#tours`, 0);
    await until(tab, "!!window.qgreen && qgreen.state().tours.length > 0");
    expect((await tab.eval<Green>("qgreen.state()")).tours.slice(0, 3).map((t) => t.state)).toEqual(["done", "done", "next"]);

    // the full map is still the three-lane door
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}?map=1`, 0);
    await until(tab, "!!window.qdoor");
    expect(await tab.eval<boolean>("!document.querySelector('#green')")).toBe(true);
    // each lane's app list rings its card on all four sides, no fingernail under the button (#7364)
    await until(tab, "document.querySelectorAll('.lane .apps li').length > 0");
    expect(await tab.eval<string[]>(FINGERNAILS)).toEqual([]);
  } finally { await tab.close(); }
});

test.skipIf(!hasChrome)("a path opened on the Learn tab fits one desktop window: a row per lesson, Start and the certificate beside them, no scroll", async () => {
  const tab = await openTab(chrome.cdp, { w: 1440, h: 800 }, false);
  try {
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); localStorage.setItem("qollab-studio:green-room", JSON.stringify(${JSON.stringify({ ...OPENED, land: "learn" })}))`);
    for (const p of LEARN_PATHS) {
      await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}?path=${p.id}`, 0);
      await until(tab, `!!document.querySelector('#gr-learn:not([hidden]) .lb-volume[data-path="${p.id}"]')`);
      await tab.eval("document.fonts.ready.then(() => 1)");
      const got = await tab.eval<{ tops: number[]; hidden: string[] }>(`(() => {
        const rows = [...document.querySelectorAll(".lb-lessons a[data-lesson]")];
        const inView = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; };
        return { tops: rows.map((r) => Math.round(r.getBoundingClientRect().top)),
          hidden: [...rows, ...document.querySelectorAll(".lb-back, .lb-start, .lb-side .lbc-tile")].filter((e) => !inView(e)).map((e) => e.textContent) };
      })()`);
      expect(got.hidden).toEqual([]);
      expect(got.tops.length).toBe(pathLessons(p).length);
      expect(new Set(got.tops).size).toBe(got.tops.length); // one lesson to a row
    }
  } finally { await tab.close(); }
});
