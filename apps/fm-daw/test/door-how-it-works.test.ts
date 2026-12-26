// The front door's Learn landing reaches "How it works" (#7429), walked in headless Chrome over CDP at phone width:
// open the level select, Enter Learn's landing, and under the course sit the four paths (physics, EE, the boards, mixing) and
// the Explore track, in the ladder's order; clicking Solid-state physics, as a person does, opens its first lesson.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(90_000); // slow: the door's dioramas and a lesson page in headless Chrome's software GL
useBrowser();

test.skipIf(!hasChrome)("the door's Learn landing opens a How it works path on its first lesson", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 760 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 60_000, undefined, 100);
  try {
    // a local eqosys that isn't there, so nobody is signed in (front-door-menu.test.ts does the same)
    await load(chrome.cdp, tab, `${vite.url}door.html?menu=1`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9")`);
    await load(chrome.cdp, tab, `${vite.url}door.html?menu=1`, 0);
    await until("the level select", "!!window.qmenu && qmenu.state().level === 'learn'");
    // Enter on Learn opens its landing, as a person does
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await until("the paths on Learn's landing", "qmenu.state().landing === 'learn' && !!document.querySelector('#menu a[data-path]')");
    const groups = await page<{ say: string; paths: string[] }[]>(`[...document.querySelectorAll("#menu .group")].map((g) => ({
      say: g.querySelector("h3").textContent, paths: [...g.querySelectorAll("a[data-path]")].map((a) => a.dataset.path) })).filter((g) => g.paths.length)`);
    expect(groups[0]).toEqual({ say: "How it works", paths: ["physics", "ee", "boards", "mix"] });
    expect(groups[1]?.say).toBe("Explore");
    expect(groups[1]?.paths).toContain("explore-physics");
    expect(await page<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);
    // (a beat later, so this call returns before the page goes)
    await page(`(setTimeout(() => document.querySelector('#menu a[data-path="physics"]').click(), 0), 0)`);
    await until("the electron lesson", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'electron'");
    expect(await page<string>("location.pathname + location.search")).toBe("/learn.html?lesson=electron");
  } finally { await tab.close(); }
});
