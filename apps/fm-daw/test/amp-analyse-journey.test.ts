// Q Amp in headless Chrome on /amp.html (#7570, #7582): a Learn lesson's link, /amp.html?analyse=dist, opens Q Dist's
// Analyse panel, the worker solves the pedal, and all four plots are drawn with their readouts, on a laptop and on a
// phone. On the phone it is opened from the button on Q Dist instead. Turning Q Dist's knob while it is open runs it
// again, and the amp tile's button plots the head's tone stack.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the page and the worker cold, twice (laptop and phone)
useBrowser();

type Analysed = { open: boolean; pedal: string | null; busy: boolean; why: string; plots: string[]; readouts: Record<string, string> };

test.skipIf(!hasChrome)("Analyse on Q Dist shows its four plots at laptop and phone size", async () => {
  for (const size of [{ w: 1280, h: 860 }, { w: 390, h: 844 }]) {
    const laptop = size.w > 600;
    const tab = await openTab(chrome.cdp, size);
    try {
      // The laptop comes in by the Learn lesson's link; the phone clicks the button on the pedal, as a player does.
      await load(chrome.cdp, tab, `${vite.url}/amp.html${laptop ? "?analyse=dist" : ""}`, 0);
      await waitFor(tab, "Q Amp", "!!window.qamp && !!qamp.state().amp", 60_000);
      const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
      if (!laptop) expect(await page<boolean>(`(() => { const b = document.querySelector('.slot[data-slot="dist"] .analyse-btn'); b?.click(); return !!b; })()`)).toBe(true);
      await waitFor(tab, "Q Dist's four plots", "qamp.analysed().pedal === 'dist' && qamp.analysed().plots.length === 4", 60_000);
      const a = await page<Analysed>("qamp.analysed()");
      expect(a).toMatchObject({ open: true, pedal: "dist", busy: false, why: "" });
      expect(a.plots.sort()).toEqual(["harmonics", "response", "thd", "transfer"]);
      expect(a.readouts.harmonics).toMatch(/^THD \d/);
      // The panel fits the screen: nothing runs off the side.
      expect(await page<boolean>(`(() => { const r = document.querySelector(".analyse").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()`)).toBe(true);
      if (laptop) {
        // A knob turn on the open pedal runs it again: more drive, more distortion.
        const before = a.readouts.harmonics;
        await page(`document.querySelector('.slot[data-slot="dist"] [role=slider]').dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }))`);
        await waitFor(tab, "Q Dist analysed again", `!qamp.analysed().busy && qamp.analysed().readouts.harmonics !== ${JSON.stringify(before)}`, 60_000);
        // The amp tile's button: the head's tone stack, a passive network, so it never breaks up.
        await page(`document.querySelector('.slot[data-slot="amp"] .analyse-btn').click()`);
        await waitFor(tab, "the amp's tone stack", "qamp.analysed().pedal === 'amp' && !qamp.analysed().busy && qamp.analysed().plots.length === 4", 60_000);
        expect((await page<Analysed>("qamp.analysed()")).readouts.thd).toMatch(/clean/);
      }
    } finally { await tab.close(); }
  }
});
