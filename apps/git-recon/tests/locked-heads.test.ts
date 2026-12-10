// One journey through the loadout: every locked head knows how many more wins open it, the next one shows it and the
// rest fold into one sealed strip, and winning a level opens the next head and counts every other one down.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";

setDefaultTimeout(120_000); // vite serves the game cold

test.skipIf(!chromePath())("a locked head shows the wins still to go, and a win counts them down", async () => {
  const vite = await startVite(new URL("..", import.meta.url).pathname);
  const chrome = await launchChrome();
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 900 }, false, true);
    const locks = () => tab.eval<string[]>(`[...document.querySelectorAll("#heads button:disabled")].map(b => b.dataset.need ?? "")`);

    await load(chrome.cdp, tab, `${vite.url}?screen=loadout`, 1500);
    const fresh = await locks();
    expect(fresh.length).toBeGreaterThan(2);
    expect(fresh.slice(0, 3)).toEqual(["1 WIN", "2 WINS", "3 WINS"]);
    // Only the next one shows; the rest fold into one strip.
    expect(await tab.eval<string>(`document.querySelector("#heads .sealed")?.textContent ?? ""`)).toBe(`+${fresh.length - 1} sealed`);
    // Each open head is a mugshot: your soldier wearing it, the black clay chest along the tile's bottom middle.
    const chests = await tab.eval<number[]>(`[...document.querySelectorAll("#heads button:not(:disabled) canvas")].map(c => {
      const [r, g, b] = c.getContext("2d").getImageData(c.width / 2, c.height - 4, 1, 1).data; return r + g + b; })`);
    expect(chests.length).toBeGreaterThan(2);
    for (const ink of chests) expect(ink).toBeLessThan(200);

    await tab.eval(`localStorage.setItem("git-recon:wins", JSON.stringify(["kitchen:rustybuns"])), 1`);
    await load(chrome.cdp, tab, `${vite.url}?screen=loadout`, 1500);
    const after = await locks();
    expect(after.length).toBe(fresh.length - 1);
    expect(after.slice(0, 2)).toEqual(["1 WIN", "2 WINS"]);
    await tab.close();
  } finally { chrome.stop(); vite.stop(); }
});
