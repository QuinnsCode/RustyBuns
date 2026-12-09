// Tour page "The whole chain on one page" (#7509, brief 14), in headless Chrome: the map is silent until Play the chain
// is tapped, every other Tour page is on it, the buttons zoom it and a stop's name flies into it, and its links open a
// Tour page and a lesson.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: one journey that loads the map page twice and opens a Tour page and a lesson on CI
useBrowser();

test.skipIf(!hasChrome)("The whole chain: zoom the map, fly to a stop, open a Tour page and a lesson from it", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const map = `document.querySelector('[data-part="hero"] [data-figure-id="chain-map"]')`;
  const open = async () => {
    await load(chrome.cdp, tab, `${vite.url}tour.html?page=whole-chain`, 0);
    await until("the page", "window.qtour?.state().page === 'whole-chain'");
    await until("the map", `${map}.dataset.figure === "on" && !!${map}.querySelector("[data-play]")`);
  };
  try {
    await open();
    expect(await page<string>(`${map}.dataset.sound`)).toBe("off");
    // every other Tour page is a link on the map, found by itself
    const pages = (await page<{ pages: string[] }>("qtour.state()")).pages.filter((p) => p !== "whole-chain");
    expect(await page<string[]>(`[...${map}.querySelectorAll('.cm-place[data-kind="tour"]')].map((a) => a.dataset.place.slice(5)).sort()`)).toEqual([...pages].sort());

    const zoom = () => page<number>(`Number(${map}.dataset.zoom)`);
    const before = await zoom();
    await page(`${map}.querySelector('[data-zoom="in"]').click()`);
    expect(await zoom()).toBeGreaterThan(before);
    await page(`${map}.querySelector('[data-zoom="whole"]').click()`);
    expect(await zoom()).toBeCloseTo(before, 2);
    await page(`${map}.querySelector('[data-stop="crowd"] .cm-head').click()`);
    expect(await page<string>(`${map}.dataset.stop`)).toBe("crowd");
    expect(await page<string>(`${map}.dataset.far`)).toBe("0");

    await page(`${map}.querySelector("[data-play]").click()`);
    await until("the chain sounding", `${map}.dataset.sound === "on"`);
    await page(`${map}.querySelector("[data-play]").click()`);
    await until("the chain stopped", `${map}.dataset.sound === "off"`);

    await page(`${map}.querySelector('[data-place="tour-bedroom-to-stage"]').click()`);
    await until("the Tour page it links", "window.qtour?.state().page === 'bedroom-to-stage'");

    await open();
    await page(`${map}.querySelector('[data-stop="electron"] .cm-head').click()`);
    await page(`${map}.querySelector('[data-place="lesson-electron"]').click()`);
    await until("the lesson it links", "window.qlearn?.state().lesson === 'electron'");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
