// The Green Room (#green-room), the way a signed-in person meets it in headless Chrome: /door.html opens it instead of
// the three-lane door, every app is in the column, a star moves an app into Favorites and a reload keeps it; Home shows
// your studio and places with their pictures, a place pins from the picker, Learn becomes the tab you land on; the
// column folds to a button per section, with nothing moving up or down, which opens that section's apps. ?map=1 still opens the door.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import { DOOR, PATHS } from "../src/paths.ts";
import { FINGERNAILS } from "../../../scripts/fingernails.ts";

setDefaultTimeout(180_000);
useBrowser();

type Tab = Awaited<ReturnType<typeof openTab>>;
const until = (tab: Tab, ready: string) => pageUntil(tab, ready, ready, 60_000);
interface Green { column: string[]; sections: { id: string; folded: boolean; apps: string[] }[]; masters: string[]; fly: { section: string; apps: string[] } | null; favorites: string[]; icons: boolean; arranging: boolean;
  destinations: { id: string; word: string; line: string }[]; here: string | null; next: string[]; featured: string[]; tools: string[];
  tab: string; land: string; shown: string[]; places: { kind: string; id: string; name: string }[]; home: { name: string; href: string; suggest: boolean; pinned: boolean; picture: boolean }[] }
/** A fresh account that has opened Gear setup and QDAW. */
const OPENED = { favorites: [], recent: ["learn", "daw"], order: ["favorites", "recent", "learn", "studio", "event"], folded: [], icons: false, places: [], land: "home" };
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });

test.skipIf(!hasChrome)("signed in, the door is the Green Room: star an app, pin a place, land on Learn, reload, all kept; the column folds to section buttons", async () => {
  const tab = await openTab(chrome.cdp, { w: 1440, h: 900 }, false);
  try {
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); localStorage.setItem("qollab-studio:green-room", JSON.stringify(${JSON.stringify(OPENED)}))`);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await until(tab, "!!window.qgreen && !!document.querySelector('#green .gr-sec')");
    let g = await tab.eval<Green>("qgreen.state()");
    expect(await tab.eval<string>("document.querySelector('.gr-name').textContent")).toBe("Ada");
    expect(await tab.eval<boolean>("getComputedStyle(document.querySelector('#hero')).display === 'none'")).toBe(true);
    // every app once across its lane's section; Favorites starts empty
    expect(g.sections.map((s) => s.id)).toEqual(["favorites", "recent", "learn", "studio", "event"]);
    expect(g.sections.filter((s) => !["favorites", "recent"].includes(s.id)).flatMap((s) => s.apps).sort()).toEqual(PATHS.map((p) => p.id).sort());
    expect(g.favorites).toEqual([]);
    // nothing twice: Gear setup and QDAW show in their own sections below, so Recent and the empty Favorites stay out of
    // the column; no counts on the heads, and a row's star only shows on an app you starred (or the row pointed at)
    expect(g.column).toEqual(["learn", "studio", "event"]);
    // the gear room is named for what it opens, so nobody takes it for the Book's lessons (those are the Learn tab)
    expect(await tab.eval<string>(`document.querySelector('[data-app="learn"]').textContent.trim()`)).toBe("Gear setup");
    expect(await tab.eval<string[]>("[...document.querySelectorAll('.gr-head .fold')].map((b) => b.textContent.trim())")).toEqual(["Learn", "Studio", "Event"]);
    expect(await tab.eval<string>("getComputedStyle(document.querySelector('.gr-sec .star')).opacity")).toBe("0");
    // the whole world along the top, each with its line, "You are here" on Home, Where next pointing at the rest;
    // Home opens on Featured, above your own feed
    expect(g.destinations.map((d) => d.word)).toEqual(["Home", "Learn", "Studio", "Build", "Event"]);
    expect(g.destinations.every((d) => d.line.length > 0)).toBe(true);
    expect([g.here, g.next]).toEqual(["home", ["learn", "studio", "build", "event"]]);
    expect(g.featured.length).toBeGreaterThanOrEqual(3);
    expect(await tab.eval<boolean>("document.querySelector('.gr-featured').getBoundingClientRect().top < document.querySelector('.gr-places').getBoundingClientRect().top")).toBe(true);
    // Studio lists every studio tool; Where next takes you there
    await tab.eval(`document.querySelector('.gr-next [data-tab="studio"]').click()`);
    g = await tab.eval<Green>("qgreen.state()");
    expect([g.tab, g.here, g.shown]).toEqual(["studio", "studio", ["studio"]]);
    expect(g.tools.length).toBe(PATHS.filter((p) => p.sector === "studio" && p.id !== "playground").length + 1);
    await tab.eval("qgreen.tab('home')");
    g = await tab.eval<Green>("qgreen.state()");
    // Home: your studio first, with its picture, then a few places to pin (nothing pinned yet)
    expect(g.tab).toBe("home");
    expect(g.home[0]).toMatchObject({ name: "My studio", picture: true });
    expect(g.home[0]!.href).toContain("/jam.html");
    expect(g.home.slice(1).every((h) => h.suggest && !h.pinned)).toBe(true);

    // star the amps: into Favorites, and still there after a reload
    await tab.eval(`document.querySelector('[data-sec="studio"] [data-app="amps"]').parentElement.querySelector('.star').click()`);
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.sections[0]!.apps).toEqual(["amps"]);
    expect(g.column).toEqual(["favorites", "learn", "studio", "event"]);
    // pin the barn from the picker (a room of your own there), and land on Learn from now on
    await tab.eval("qgreen.picker()");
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
    await tab.eval("qgreen.tab('home')");
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.home.map((h) => [h.name, h.pinned, h.picture])).toEqual([["My studio", false, true], ["The barn", true, true]]);
    expect(g.home[1]!.href).toContain("studio=barn");

    // the column opens locked: no grips or arrows until Arrange; Done puts them away again
    expect([g.arranging, await tab.eval<number>("document.querySelectorAll('.gr-head .mv, .gr-head .grip').length")]).toEqual([false, 0]);
    await tab.eval(`document.querySelector('.gr-arrange').click()`);
    // Studio moves up, Learn folds, the column goes to its buttons
    await tab.eval(`document.querySelector('[data-sec="studio"] .mv').click()`);
    await tab.eval(`document.querySelector('.gr-arrange').click()`);
    g = await tab.eval<Green>("qgreen.state()");
    expect([g.arranging, await tab.eval<number>("document.querySelectorAll('.gr-head .mv').length")]).toEqual([false, 0]);
    await tab.eval(`document.querySelector('[data-sec="learn"] .fold').click()`);
    // Learn folded, its Gear setup is listed nowhere else, so Recent comes back with it (QDAW is still in Studio)
    g = await tab.eval<Green>("qgreen.state()");
    expect([g.column, g.sections.find((s) => s.id === "recent")!.apps]).toEqual([["favorites", "recent", "studio", "learn", "event"], ["learn"]]);
    // every section folded, nothing in the column moves up or down when it goes to icons: each section's button is its
    // head's row, and the bar's logo, the saved line and the toggle stay put
    await tab.eval(`for (const s of ["favorites", "recent", "studio", "event"]) document.querySelector('[data-sec="' + s + '"] .fold').click()`);
    const rows = (each: string) => tab.eval<number[][]>(`["${each}", ".qs-logo", ".gr-saved", ".gr-icons"].flatMap((q) => [...document.querySelectorAll(q)])
      .map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; })`);
    const full = await rows(".gr-head");
    expect(full).toHaveLength(8);
    await tab.eval(`document.querySelector('.gr-icons').click()`);
    const icons = await rows(".gr-master");
    const shift = icons.map(([top, h], i) => Math.max(Math.abs(top! - full[i]![0]!), Math.abs(h! - full[i]![1]!)));
    expect(Math.max(...shift), JSON.stringify({ full, icons })).toBeLessThanOrEqual(1);
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.sections.map((s) => s.id)).toEqual(["favorites", "recent", "studio", "learn", "event"]);
    expect(g.icons).toBe(true);
    await until(tab, "document.querySelector('.gr-nav').getBoundingClientRect().width < 80"); // once it has slid shut
    // a button per section, in the column's order, and Studio's opens its apps
    expect(g.masters).toEqual(["favorites", "recent", "studio", "learn", "event"]);
    const fly = await tab.eval<Green["fly"]>("qgreen.fly('studio')");
    expect(fly!.apps).toContain("amps");
    expect(await tab.eval<string[]>(FINGERNAILS)).toEqual([]); // no rounded box with a one-sided border, pop-up open
    await tab.eval("document.querySelector('.gr-fly').close(); document.querySelector('.gr-icons').click()");
    expect((await tab.eval<Green>("qgreen.state()")).sections.find((s) => s.id === "learn")!.folded).toBe(true);

    // the full map is still the three-lane door
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}?map=1`, 0);
    await until(tab, "!!window.qdoor");
    expect(await tab.eval<boolean>("!document.querySelector('#green')")).toBe(true);
    // each lane's app list rings its card on all four sides, no fingernail under the button (#7364)
    await until(tab, "document.querySelectorAll('.lane .apps li').length > 0");
    expect(await tab.eval<string[]>(FINGERNAILS)).toEqual([]);
  } finally { await tab.close(); }
});
