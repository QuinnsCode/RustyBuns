// The front door as a level select (#6879, /door.html?menu=1), the way a person meets it, in headless Chrome over CDP:
// at phone and desktop sizes, real arrow keys walk Learn, Studio and Event and stop at the ends (left at Learn stays on
// Learn), Enter opens the level in front's landing, Esc goes back, and the three landings between them still link
// everywhere the old door's lane cards and flow table do.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import { DOOR, FLOWS, LESSONS, PATHS, SECTORS, stepHref } from "../src/paths.ts";

setDefaultTimeout(240_000); // two sizes of three dioramas in headless Chrome's software GL
useBrowser();

type Tab = Awaited<ReturnType<typeof openTab>>;
interface Menu { level: string; landing: string | null; links: string[]; ends: { prev: boolean; next: boolean }; webgl: boolean; scenes: { drawn: string[] } | null; overflowX: boolean }
const until = (tab: Tab, ready: string) => pageUntil(tab, ready, ready, 60_000);
const menu = (tab: Tab) => tab.eval<Menu>("qmenu.state()");
const KEYS = { ArrowLeft: 37, ArrowRight: 39, Enter: 13, Escape: 27 } as const;
async function press(tab: Tab, key: keyof typeof KEYS) {
  for (const type of ["keyDown", "keyUp"]) await tab.call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: KEYS[key] });
}

test.skipIf(!hasChrome)("arrow keys walk Learn, Studio and Event and stop at the ends, Enter opens the Event's landing, and the landings keep every link the door had", async () => {
  for (const [w, h, mobile] of [[390, 844, true], [1440, 900, false]] as const) {
    const tab = await openTab(chrome.cdp, { w, h }, mobile);
    try {
      // a local eqosys that isn't there, so this 127.0.0.1 page signs nobody in (front-door.test.ts does the same)
      await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}?menu=1`, 0);
      await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9")`);
      await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}?menu=1`, 0);
      await until(tab, "!!window.qmenu && qmenu.state().scenes?.drawn.length === 3 && qmenu.state().account.includes('Sign in')");
      let m = await menu(tab);
      expect([m.level, m.landing, m.ends, m.webgl, m.overflowX]).toEqual(["learn", null, { prev: true, next: false }, true, false]);
      // it stops at the ends: left at Learn stays on Learn
      await press(tab, "ArrowLeft");
      expect((await menu(tab)).level).toBe("learn");
      await press(tab, "ArrowRight");
      expect((await menu(tab)).level).toBe("studio");
      await press(tab, "ArrowRight");
      m = await menu(tab);
      expect([m.level, m.ends]).toEqual(["event", { prev: false, next: true }]);
      await press(tab, "ArrowRight");
      expect((await menu(tab)).level).toBe("event");
      // Enter opens the level in front's landing: its way in first (Host), Esc goes back to the levels
      await press(tab, "Enter");
      await until(tab, `qmenu.state().landing === "event" && qmenu.state().links.length > 0`);
      expect((await menu(tab)).links[0]).toBe(SECTORS.find((s) => s.id === "event")!.start.href);
      await press(tab, "Escape");
      await until(tab, `qmenu.state().landing === null`);
      expect((await menu(tab)).level).toBe("event");
      // nothing the old door linked to is lost: its lanes' ways in, its apps, Learn's lessons and every flow step
      const reached = new Set<string>();
      for (const s of SECTORS) {
        await tab.eval(`qmenu.open(${JSON.stringify(s.id)})`);
        for (const href of (await menu(tab)).links) reached.add(href);
        await tab.eval("qmenu.close()");
      }
      const door = [...SECTORS.map((s) => s.start.href), ...PATHS.map((p) => p.href), ...LESSONS.map((l) => l.href), ...FLOWS.flatMap((f) => f.steps.map((s) => stepHref(s)))];
      expect(door.filter((href) => !reached.has(href))).toEqual([]);
      expect(tab.noise.filter((n) => !n.includes("127.0.0.1:9") && !n.includes("favicon"))).toEqual([]);
    } finally { await tab.close(); }
  }
});
