// Learn's paths (#7356), on the front door's Learn shelf in headless Chrome over CDP: a first visit is asked the short
// tune-your-view quiz, one tap per question; "build a pedal", grown up, has set up gear puts Electrical engineering on
// top, with its Circuit basics lessons, and leaves some paths hidden. "See everything" shows every path, a reload keeps the
// view, and "Tune my view again" asks again. A wrong shape in the key reads as a first visit.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { LEARN_PATHS } from "../src/paths.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("the tune-your-view quiz puts the chosen path on top, and See everything shows them all", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000, undefined, 100);
  const shown = () => page<string[]>(`[...document.querySelectorAll(".lb .lb-path")].map((p) => p.dataset.path)`);
  const tap = (q: string, pick: string) => page(`document.querySelector('.lb-pick[data-q="${q}"][data-pick="${pick}"]').click()`);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.setItem("qollab-studio:learn-view", '["ee"]')`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the door's Learn shelf", "!!window.qdoor && !!document.querySelector('.sector[data-sector=learn] .lb')");
    // a first visit (the wrong shape in the key counts as one): the quiz, question one of three
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("1 of 3");
    await tap("want", "pedal");
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("2 of 3");
    await tap("age", "adult");
    await tap("gear", "yes");
    // the chosen path on top, with its first lesson (Circuit basics, #7358); the ones that don't fit are hidden
    const tuned = await shown();
    expect(tuned[0]).toBe("ee");
    expect(await page<boolean>(`!!document.querySelector('.lb-path[data-path="ee"]:not(.soon) a[data-lesson="voltage-current"]')`)).toBe(true);
    expect(tuned.length).toBeLessThan(LEARN_PATHS.length);
    expect(tuned).not.toContain("explore-boards");
    // See everything: every path, the chosen one still first
    await page(`document.querySelector(".lb-all").click()`);
    expect(await page<string>(`document.querySelector(".lb-all").getAttribute("aria-checked")`)).toBe("true");
    const all = await shown();
    expect(all[0]).toBe("ee");
    expect([...all].sort()).toEqual(LEARN_PATHS.map((p) => p.id).sort());
    // each path's lessons in ladder order (#7414): physics from the electron, boards from the schematic
    const first = (path: string) => page<string>(`document.querySelector('.lb-path[data-path="${path}"] a[data-lesson]')?.dataset.lesson`);
    expect([await first("physics"), await first("boards")]).toEqual(["electron", "schematic-netlist"]);
    // the set-up course is a path with its 13 lessons, each a link that starts it
    expect(await page<number>(`document.querySelectorAll('.lb-path[data-path="setup"] a[data-lesson]').length`)).toBe(13);
    // kept in this browser
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the board again", "!!document.querySelector('.lb .lb-path')");
    expect(await shown()).toEqual(all);
    // the book: every lesson of a path finished takes it off the shelf and into Finished; a spine opens its path
    const physics = LEARN_PATHS.find((p) => p.id === "physics")!.groups.flatMap((g) => g.lessons.map((l) => l.id));
    await tab.eval(`localStorage.setItem("qollab-studio:lessons-done", ${JSON.stringify(JSON.stringify(physics))})`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the shelf", "!!document.querySelector('.lb .lb-spine')");
    expect(await page<string[]>(`[...document.querySelectorAll(".lb-finished .lb-path")].map((p) => p.dataset.path)`)).toEqual(["physics"]);
    expect(await page<boolean>(`!!document.querySelector('.lb-spine[data-spine="physics"]')`)).toBe(false);
    await page(`document.querySelector('.lb-spine[data-spine="boards"]').click()`);
    expect(await page<boolean>(`document.querySelector('details.lb-path[data-path="boards"]').open`)).toBe(true);
    // and asked again on request
    await page(`document.querySelector(".lb-tune").click()`);
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("1 of 3");
  } finally { await tab.close(); }
});
