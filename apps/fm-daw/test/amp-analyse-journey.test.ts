// Q Amp in headless Chrome on /amp.html (#7570): the Analyse button on Q Dist opens its panel, the worker solves the
// pedal, and all four plots are drawn with their readouts, on a laptop and on a phone. Turning Q Dist's knob while it is
// open runs it again.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the page and the worker cold, twice (laptop and phone)
useBrowser();

type Analysed = { open: boolean; pedal: string | null; busy: boolean; why: string; plots: string[]; readouts: Record<string, string> };

test.skipIf(!hasChrome)("Analyse on Q Dist shows its four plots at laptop and phone size", async () => {
  for (const size of [{ w: 1280, h: 860 }, { w: 390, h: 844 }]) {
    const tab = await openTab(chrome.cdp, size);
    try {
      await load(chrome.cdp, tab, `${vite.url}/amp.html`, 0);
      await waitFor(tab, "Q Amp", "!!window.qamp && !!qamp.state().amp", 60_000);
      const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
      // The button on the pedal, as a player clicks it.
      expect(await page<boolean>(`(() => { const b = document.querySelector('.slot[data-slot="dist"] .analyse-btn'); b?.click(); return !!b; })()`)).toBe(true);
      await waitFor(tab, "Q Dist's four plots", "qamp.analysed().plots.length === 4", 60_000);
      const a = await page<Analysed>("qamp.analysed()");
      expect(a).toMatchObject({ open: true, pedal: "dist", busy: false, why: "" });
      expect(a.plots.sort()).toEqual(["harmonics", "response", "thd", "transfer"]);
      expect(a.readouts.harmonics).toMatch(/^THD \d/);
      // The panel fits the screen: nothing runs off the side.
      expect(await page<boolean>(`(() => { const r = document.querySelector(".analyse").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()`)).toBe(true);
      if (size.w > 600) {
        // A knob turn on the open pedal runs it again: more drive, more distortion.
        const before = a.readouts.harmonics;
        await page(`document.querySelector('.slot[data-slot="dist"] [role=slider]').dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }))`);
        await waitFor(tab, "Q Dist analysed again", `!qamp.analysed().busy && qamp.analysed().readouts.harmonics !== ${JSON.stringify(before)}`, 60_000);
      }
    } finally { await tab.close(); }
  }
});
