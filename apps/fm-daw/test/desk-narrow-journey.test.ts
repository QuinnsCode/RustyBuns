// The desk outlives its window being narrowed, in headless Chrome over CDP: opened at 1280px, then taken to 820 and 390,
// it is still there, and the timeline's ruler still lies along the roll's area, inside the frame (#8216: the ruler's old
// width held the frame's column open, so each measure moved the next one until React took the whole desk down).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor, warmPage } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser();
warmPage("desk", `!!document.querySelector(".timeline .roll-area")`);

test.skipIf(!hasChrome)("narrowing the window leaves the desk up and its ruler on the roll", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    // the ruler over the area to the pixel it rounds to, and neither past the frame's right edge
    const lined = `(() => {
      const [frame, ruler, area] = [".timeline", ".timeline .tl-ruler", ".timeline .roll-area"].map((q) => document.querySelector(q)?.getBoundingClientRect());
      return !!frame && !!ruler && !!area && area.width > 100 && Math.abs(ruler.left - area.left) <= 1 && Math.abs(ruler.width - area.width) <= 1 && area.right <= frame.right + 1;
    })()`;
    await waitFor(tab, "the desk at 1280", lined, 20_000);
    for (const width of [820, 390, 1280]) {
      await tab.call("Emulation.setDeviceMetricsOverride", { width, height: 720, deviceScaleFactor: 1, mobile: false });
      await waitFor(tab, `the page at ${width}`, `innerWidth === ${width}`, 10_000);
      // two frames on, the resize's observers have run and React has drawn (or thrown the desk away)
      await tab.eval(`new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`);
      expect(await tab.eval<number>(`document.querySelector("#root").childElementCount`)).toBeGreaterThan(0);
      await waitFor(tab, `the ruler on the roll at ${width}`, lined, 10_000);
    }
  } finally { await tab.close(); }
});
