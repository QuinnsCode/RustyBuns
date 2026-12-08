// The Speakers stop on Run the show (#7408), walked in headless Chrome at phone width: the lesson opens, its wonder
// mounts, linking two triple 21" subs on a rack amp channel reads under the floor, the same two in series read 5.33 Ω
// and 600 W each, and "Why does that happen?" links down to the speaker as a load.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: a vite page load and a canvas figure drawn in software on CI
useBrowser();

test.skipIf(!hasChrome)("wire two subs on one channel in parallel and then in series, and read the load", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 740 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const fig = `document.querySelector('[data-figure-id="stack-wiring"]')`;
  const press = (id: string) => page(`${fig}.querySelector('button[data-id="${id}"]').click()`);
  const readout = () => page<string>(`${fig}.querySelector(".lf-read").textContent`);
  try {
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=wire-a-stack`, 0);
    await until("the lesson page", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'wire-a-stack'");
    expect(await page<string>(`document.querySelector("h1").textContent`)).toBe("Wire a stack: the load an amp channel sees");
    await until("the wiring figure", `${fig}?.dataset.figure === "on"`);
    await press("triple-21-sub");
    await press("2");
    await press("parallel");
    await press("qsc-pld4-5");
    expect(await readout()).toContain("1.33 Ω");
    expect(await readout()).toContain("under its floor");
    await press("series");
    expect(await readout()).toContain("5.33 Ω");
    expect(await readout()).toContain("600 W; it is rated for 6000 W");
    expect(await page<string>(`document.querySelector(".lc-why a").getAttribute("href")`)).toBe("/learn.html?lesson=speaker-load");
    // nothing is wider than the phone
    expect(await page<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);
  } finally { await tab.close(); }
});
