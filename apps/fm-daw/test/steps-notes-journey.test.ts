// Steps | Notes is one click and never locks a note to the grid (#7277): a snare hit 1/64 of a beat late shows
// striped in Steps, sits exactly where it is in Notes (the drums as rows of a roll), and the stored notes are the
// same after Steps → Notes → Steps. In headless Chrome over CDP (scripts/chrome.ts).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("a snare 1/64 late survives Steps → Notes → Steps", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);

    await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
    // a real press: the sound only starts on a trusted gesture
    const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    const start = await page<{ x: number; y: number }>(`(() => { const b = document.querySelector(".gate .play").getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
    await mouse("mousePressed", start.x, start.y);
    await mouse("mouseReleased", start.x, start.y);
    await until("the desk", `!document.querySelector(".gate")`);

    const snare = await page<number>(`fmdaw.state().tracks.findIndex((t) => t.name === "Snare")`);
    expect(snare).toBeGreaterThanOrEqual(0);
    const late = [{ s: 4 + 1 / 64, l: 0.25, m: 38, v: 0.9 }];
    await page(`fmdaw.notes(${snare}, ${JSON.stringify(late)})`);
    const stored = () => page<unknown>(`fmdaw.notes(${snare})`);
    expect(await stored()).toEqual(late);

    await page(`document.querySelector('.track-name[data-track="${snare}"]').click()`);
    await until("Steps on the snare", `document.querySelector('.view-switch [aria-pressed="true"]')?.textContent === "Steps"`);
    await until("the hit striped off its step", `!!document.querySelector('.drum-row[data-track="${snare}"] .step.off-grid')`);

    await page(`[...document.querySelectorAll(".view-switch button")].find((b) => b.textContent === "Notes").click()`);
    await until("the drums as rows of a roll", `!!document.querySelector(".roll.lanes")`);
    expect(await page<boolean>(`[...document.querySelectorAll(".roll.lanes .note")].some((b) => b.getAttribute("aria-label").startsWith("Snare at beat 5.02"))`)).toBe(true);
    expect(await page<boolean>(`!!document.querySelector('.vel-lane [aria-label^="Velocity of Snare"][aria-valuenow="90"]')`)).toBe(true);
    expect(await stored()).toEqual(late);

    await page(`[...document.querySelectorAll(".view-switch button")].find((b) => b.textContent === "Steps").click()`);
    await until("Steps again", `!document.querySelector(".roll.lanes") && !!document.querySelector('.drum-row[data-track="${snare}"] .step.off-grid')`);
    expect(await stored()).toEqual(late);
  } finally {
    await tab.close();
  }
});
