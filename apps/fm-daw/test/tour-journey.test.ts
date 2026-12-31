// The Tour (#7509), walked in headless Chrome over CDP: the Learn board's "Take the Tour" opens the index, the index
// lists "Quantum to stage", its card opens the page, the page runs hero, its trailer (silent until a tap), its stops, who
// it's for and Try it in that order, a stop's figure mounts once it is on screen and is freed once it leaves,
// and Try it goes into the studio.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: three page loads and a three.js scene drawn in software on CI
useBrowser();

test.skipIf(!hasChrome)("from the Learn board into the Tour index, then Quantum to stage top to bottom", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.removeItem("qollab-studio:learn-view")`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the Learn board's quiz", "!!document.querySelector('.sector[data-sector=learn] .lb-skip')");
    await page(`document.querySelector(".lb-skip").click()`);
    await until("the Tour link", "!!document.querySelector('a.lb-tour')");
    expect(await page<string>(`document.querySelector("a.lb-tour").getAttribute("href")`)).toBe("/tour.html");

    await load(chrome.cdp, tab, `${vite.url}tour.html`, 0);
    await until("the index", "!!window.qtour");
    const index = await page<{ page: string | null; pages: string[] }>("qtour.state()");
    expect(index.page).toBeNull();
    expect(index.pages).toContain("quantum-to-stage");
    const href = await page<string>(`document.querySelector('a[data-tour="quantum-to-stage"]').getAttribute("href")`);
    expect(href).toBe("/tour.html?page=quantum-to-stage");

    await load(chrome.cdp, tab, `${vite.url}${href.slice(1)}`, 0);
    await until("the page", "window.qtour?.state().page === 'quantum-to-stage'");
    expect(await page<string>(`document.querySelector("h1").textContent`)).toBe("Quantum to stage");
    expect(await page<string>("document.title")).toBe("Quantum to stage · Showcase · Qollab Studio");
    // "others" (More of the Tour) shows only once there is a second page
    expect((await page<{ parts: string[] }>("qtour.state()")).parts.filter((p) => p !== "others"))
      .toEqual(["hero", "trailer", "drift", "atom", "doping", "junction", "transistor", "clip", "pedal", "speaker", "who", "try"]);
    // the trailer (#7534): nothing loads and nothing sounds until its Play is tapped, then the lead cut loads, with sound
    type Reel = { cut: string; loaded: boolean; muted: boolean } | null;
    expect(await page<Reel>("qtour.state().trailer")).toMatchObject({ cut: "out", loaded: false });
    expect(await page<string | null>(`document.querySelector(".tr-video").getAttribute("src")`)).toBeNull();
    await page(`document.querySelector(".tr-reel-play").click()`);
    expect(await page<Reel>("qtour.state().trailer")).toMatchObject({ cut: "out", loaded: true, muted: false });
    expect(await page<string>(`document.querySelector(".tr-video").getAttribute("src")`)).toBe("/tour/trailer/quantum-out.mp4");
    await page(`document.querySelectorAll(".tr-reel-cut")[1].click()`);
    expect(await page<Reel>("qtour.state().trailer")).toMatchObject({ cut: "in", loaded: false });
    // the gain stage you hear: on screen it mounts with its own Play, and no sound starts before that tap
    await page(`(document.querySelector('[data-part="clip"]').scrollIntoView({ block: "center" }), 0)`);
    await until("the gain stage", `document.querySelector('[data-figure-id="toy-gain"]').dataset.figure !== "off"`);
    expect(await page<boolean>(`!!document.querySelector('[data-figure-id="toy-gain"] [data-play]')`)).toBe(true);
    // walk to the end: the hero's zoom is freed off screen, and Try it goes into the studio
    await page(`(window.scrollTo(0, document.body.scrollHeight), 0)`);
    await until("the zoom freed", `document.querySelector('[data-figure-id="electron-zoom"]').dataset.figure === "off"`);
    expect(await page<string>(`document.querySelector("a[data-try]").getAttribute("href")`)).toBe("/jam.html?start=keys");
    expect(await page<number>("document.documentElement.scrollWidth - innerWidth")).toBe(0);
  } finally { await tab.close(); }
});
