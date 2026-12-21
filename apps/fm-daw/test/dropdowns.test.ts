// Every dropdown has one arrow with room round it, in headless Chrome: shell.css draws it, and no page's own `background`
// or `padding` on its selects takes the arrow or its room away.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(180_000); // slow: vite serves each page cold
useBrowser();

test.skipIf(!hasChrome)("every dropdown's arrow is drawn by us, clear of its words and its edge", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  try {
    for (const page of ["desk", "eurorack.html", "speakers.html"]) {
      await load(chrome.cdp, tab, `${vite.url}${page}`, 0);
      if (page === "desk") { // its dropdowns are in the panel's devices
        await waitFor(tab, "the desk's panel", `[...document.querySelectorAll("button")].some((b) => b.textContent === "Sound" && b.title.startsWith("Sound:"))`, 60_000);
        await tab.eval(`[...document.querySelectorAll("button")].find((b) => b.textContent === "Sound" && b.title.startsWith("Sound:")).click()`);
      }
      await waitFor(tab, `a dropdown on ${page}`, `!!document.querySelector("select")`, 60_000);
      const wrong = await tab.eval<string[]>(`[...document.querySelectorAll("select:not([multiple], [size])")].flatMap((s) => {
        const c = getComputedStyle(s), em = parseFloat(c.fontSize);
        const ok = c.appearance === "none" && c.backgroundImage.split("linear-gradient").length === 3 && parseFloat(c.paddingRight) >= em * 2 && parseFloat(c.paddingLeft) >= em * 0.7;
        return ok ? [] : [(s.getAttribute("aria-label") || s.className || s.parentElement.className) + ": " + c.appearance + ", " + c.paddingLeft + " and " + c.paddingRight];
      })`);
      expect({ page, wrong }).toEqual({ page, wrong: [] });
    }
  } finally { await tab.close(); }
});
