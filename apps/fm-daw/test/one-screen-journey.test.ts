// QDAW is one screen at a laptop's 1280×720, in headless Chrome over CDP (scripts/chrome.ts): past the start card the
// page never scrolls, Play starts the groove, the rail's Perform opens the performance pad in the panel under the grid
// (still no page scroll) and a second press closes it again.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000);
useBrowser();

test.skipIf(!hasChrome)("open QDAW, play, open and close the performance pad, and the page never scrolls", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000);
    const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    const scrolls = () => page<boolean>(`document.scrollingElement.scrollHeight > innerHeight || document.scrollingElement.scrollWidth > innerWidth`);

    await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
    const start = await page<{ x: number; y: number }>(`(() => { const b = document.querySelector(".gate .play").getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
    await mouse("mousePressed", start.x, start.y);
    await mouse("mouseReleased", start.x, start.y);
    await until("the desk", `!document.querySelector(".gate") && fmdaw.state().audio === "running"`);
    expect(await scrolls()).toBe(false);

    await page(`document.querySelector(".transport .play").click()`);
    await until("the groove playing", `fmdaw.state().playing`);

    await page(`document.querySelector('.rail [aria-label="Perform"]').click()`);
    await until("the performance pad", `!!document.querySelector(".panel-body .perform")`);
    expect(await scrolls()).toBe(false);

    await page(`document.querySelector('.rail [aria-label="Perform"]').click()`);
    await until("the pad closed", `!document.querySelector(".perform")`);
    expect(await scrolls()).toBe(false);
    expect(await page<boolean>("fmdaw.state().playing")).toBe(true);
  } finally {
    await tab.close();
  }
});
