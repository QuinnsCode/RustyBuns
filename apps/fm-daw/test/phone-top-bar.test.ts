// QDAW's top bar on a narrow phone (#8589), in headless Chrome over CDP: at 360 and 390 px, with a long sesh name, every
// button is inside the bar, 44 px or more each way, and none lies over another; the same while the audio-load warning
// is up. "Walk in" is a symbol there and keeps its words for a screen reader; a laptop shows the words.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the QDAW page boots through vite, and the first look waits up to 45 s for it
useBrowser();

type Box = { name: string; l: number; r: number; w: number; h: number };
const BUTTONS = `[...document.querySelectorAll(".qs-shell :is(a, button)")].map((e) => { const b = e.getBoundingClientRect(); return { name: e.getAttribute("aria-label") ?? e.textContent, l: b.left, r: b.right, w: b.width, h: b.height, seen: getComputedStyle(e).visibility !== "hidden" && b.top < 64 }; }).filter((b) => b.seen && b.w && b.h).sort((a, b) => a.l - b.l)`;

test.skipIf(!hasChrome)("a phone's top bar: nothing cut off, nothing over anything else, every button 44 px", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 780 }, true, true);
  try {
    await load(chrome.cdp, tab, `${vite.url}desk?room=friday-night-jam-with-everyone`, 0);
    await until(tab, "!!document.querySelector('.room-back') && !!document.querySelector('.phone-invite')", "the bar", 45_000);
    for (const w of [360, 390]) for (const warned of [false, true]) {
      await tab.call("Emulation.setDeviceMetricsOverride", { width: w, height: 780, deviceScaleFactor: 2, mobile: true });
      await until(tab, `innerWidth === ${w}`, `${w} px`);
      await tab.eval(`document.querySelector("#q-load").toggleAttribute("data-show", ${warned})`);
      const bar = await tab.eval<Box[]>(BUTTONS), at = `${w} px${warned ? ", audio load up" : ""}`;
      expect(bar.map((b) => b.name), at).toContain("Walk in");
      expect(bar.length, at).toBe(warned ? 6 : 5);
      for (const [i, b] of bar.entries()) {
        expect(Math.min(b.w, b.h), `${b.name} at ${at}`).toBeGreaterThanOrEqual(44);
        expect(b.l, `${b.name} at ${at}`).toBeGreaterThanOrEqual(i ? bar[i - 1]!.r : 0);
        expect(b.r, `${b.name} at ${at}`).toBeLessThanOrEqual(w);
      }
    }
  } finally { await tab.close(); }

  const laptop = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, laptop, `${vite.url}desk?room=friday-night-jam-with-everyone`, 0);
    await until(laptop, "(document.querySelector('.room-back span')?.offsetWidth ?? 0) > 30", "the words on a laptop", 45_000);
  } finally { await laptop.close(); }
});
