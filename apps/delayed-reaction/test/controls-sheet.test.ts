// The Controls sheet in the running page, in headless Chrome over CDP (scripts/chrome.ts), every channel open: on a desktop
// it shows down to Reset without a scroll, and on a phone held upright its header stays pinned at the top while it scrolls.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(90_000); // vite serves the page cold in headless Chrome
let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

/** The sheet open at a size with every channel open, and a way to read numbers from it. */
async function sheet(w: number, h: number, mobile: boolean) {
  const tab = await openTab(chrome.cdp, { w, h }, mobile, true);
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the cog", `!!document.querySelector("#controls-host button")`);
  await tab.eval(`document.querySelector("#controls-host button").click()`);
  await waitFor(tab, "the sheet", `!!document.querySelector(".gc-dialog:not([hidden]) .gc-reset")`);
  await tab.eval(`document.querySelectorAll(".gc-dialog .gc-sec.shut .gc-sec-h").forEach((b) => b.click())`);
  return { read: <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`), close: tab.close };
}

test("on a desktop the sheet shows down to Reset without a scroll", async () => {
  const s = await sheet(1280, 720, false);
  const m = await s.read<{ bottom: number; vh: number; scroll: number }>(`(() => {
    const card = document.querySelector(".gc-dialog .gc-card");
    return { bottom: document.querySelector(".gc-dialog .gc-reset").getBoundingClientRect().bottom, vh: innerHeight, scroll: card.scrollHeight - card.clientHeight };
  })()`);
  expect(m.bottom).toBeLessThanOrEqual(m.vh);
  expect(m.scroll).toBe(0);
  await s.close();
});

test("on a phone held upright the header stays pinned at the top while the sheet scrolls", async () => {
  const s = await sheet(390, 844, true);
  const m = await s.read<{ scrolled: number; top: number }>(`(async () => {
    const card = document.querySelector(".gc-dialog .gc-card");
    card.scrollTop = 1e5;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { scrolled: card.scrollTop, top: document.querySelector(".gc-dialog .gc-head").getBoundingClientRect().top - card.getBoundingClientRect().top - card.clientTop };
  })()`);
  expect(m.scrolled).toBeGreaterThan(100);
  expect(Math.abs(m.top)).toBeLessThan(1);
  await s.close();
});
