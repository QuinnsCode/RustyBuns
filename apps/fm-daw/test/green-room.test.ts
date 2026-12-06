// The Green Room (#green-room), the way a signed-in person meets it in headless Chrome: /door.html opens it instead of
// the three-lane door, every app is in the column, a star moves an app into Favorites and a reload keeps it, the column
// folds to its buttons, and Your realms flicks from record to record. ?map=1 still opens the door.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import { DOOR, PATHS } from "../src/paths.ts";

setDefaultTimeout(180_000);
useBrowser();

type Tab = Awaited<ReturnType<typeof openTab>>;
const until = (tab: Tab, ready: string) => pageUntil(tab, ready, ready, 60_000);
interface Green { sections: { id: string; folded: boolean; apps: string[] }[]; favorites: string[]; icons: boolean; jump: string[]; covers: { name: string; try: boolean }[]; focus: number; open: boolean[]; lesson: string | null }
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });

test.skipIf(!hasChrome)("signed in, the door is the Green Room: star an app, reload, it's still a favorite; the column folds and the crate flicks", async () => {
  const tab = await openTab(chrome.cdp, { w: 1440, h: 900 }, false);
  try {
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); localStorage.removeItem("qollab-studio:green-room")`);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await until(tab, "!!window.qgreen && !!document.querySelector('#green .gr-sec')");
    let g = await tab.eval<Green>("qgreen.state()");
    expect(await tab.eval<string>("document.querySelector('.gr-name').textContent")).toBe("Ada");
    expect(await tab.eval<boolean>("getComputedStyle(document.querySelector('#hero')).display === 'none'")).toBe(true);
    // every app once across its lane's section; Favorites starts empty
    expect(g.sections.map((s) => s.id)).toEqual(["favorites", "recent", "learn", "studio", "event"]);
    expect(g.sections.filter((s) => !["favorites", "recent"].includes(s.id)).flatMap((s) => s.apps).sort()).toEqual(PATHS.map((p) => p.id).sort());
    expect(g.favorites).toEqual([]);
    expect(g.jump[0]).toContain("/jam.html");

    // star the amps: into Favorites, and still there after a reload
    await tab.eval(`document.querySelector('[data-sec="studio"] [data-app="amps"]').parentElement.querySelector('.star').click()`);
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.sections[0]!.apps).toEqual(["amps"]);
    // the sign-in a test hands the page moves into IndexedDB in the background: hand it again so the reload is still signed in
    await tab.eval(`localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)})`);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await until(tab, "!!window.qgreen && !!document.querySelector('#green .gr-sec')");
    expect((await tab.eval<Green>("qgreen.state()")).sections[0]!.apps).toEqual(["amps"]);

    // Studio moves up, Learn folds, the column goes to its buttons
    await tab.eval(`document.querySelector('[data-sec="studio"] .mv').click()`);
    await tab.eval(`document.querySelector('[data-sec="learn"] .fold').click()`);
    await tab.eval(`document.querySelector('.gr-icons').click()`);
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.sections.map((s) => s.id)).toEqual(["favorites", "recent", "studio", "learn", "event"]);
    expect(g.sections.find((s) => s.id === "learn")!.folded).toBe(true);
    expect(g.icons).toBe(true);
    await until(tab, "document.querySelector('.gr-nav').getBoundingClientRect().width < 80"); // once it has slid shut

    // Your realms: nothing saved here, so a dare for each kind; one record stands open at a time and the pointer moves it
    expect(g.covers.every((c) => c.try)).toBe(true);
    expect(g.open.filter(Boolean)).toHaveLength(1);
    expect(await tab.eval<number>("qgreen.aim(2)")).toBe(2);
    g = await tab.eval<Green>("qgreen.state()");
    expect(g.open.indexOf(true)).toBe(2);

    // the full map is still the three-lane door
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}?map=1`, 0);
    await until(tab, "!!window.qdoor");
    expect(await tab.eval<boolean>("!document.querySelector('#green')")).toBe(true);
  } finally { await tab.close(); }
});
