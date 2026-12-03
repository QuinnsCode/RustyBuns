// On a phone the cog (top right) and the Cmd+K button (bottom right) float over the page. In every look, the menu's
// card must sit clear of both: their boxes don't intersect the card's, measured in the running page (#6414 round 16).
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(120_000);

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

const overlaps = `(() => {
  const box = (s) => document.querySelector(s)?.getBoundingClientRect();
  const card = box(".main .console");
  const hit = (b) => !!b && b.left < card.right && b.right > card.left && b.top < card.bottom && b.bottom > card.top;
  return { cog: hit(box(".gc-cog")), commands: hit(box(".rb-pal-btn")), found: !!box(".gc-cog") && !!box(".rb-pal-btn") };
})()`;

for (const look of ["a", "b", "c", "d"]) {
  test(`look ${look}: on a phone the cog and the Cmd+K button sit clear of the menu card`, async () => {
    const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
    await load(chrome.cdp, tab, `${vite.url}?look=${look}`, 0);
    await waitFor(tab, "the menu, the cog and the Cmd+K button", `!!document.querySelector(".main .console") && !!document.querySelector(".gc-cog") && !!document.querySelector(".rb-pal-btn")`, 60_000);
    expect(await tab.eval<{ cog: boolean; commands: boolean; found: boolean }>(overlaps)).toEqual({ cog: false, commands: false, found: true });
  });
}
