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
    // Each open head is a mugshot: your soldier wearing it, the black clay neck at the tile's bottom middle.
    const necks = await tab.eval<number[]>(`[...document.querySelectorAll("#heads button:not(:disabled) canvas")].map(c => {
      const [r, g, b] = c.getContext("2d").getImageData(c.width / 2, c.height - 4, 1, 1).data; return r + g + b; })`);
    expect(necks.length).toBeGreaterThan(2);
    for (const ink of necks) expect(ink).toBeLessThan(200);
    // Head and neck only: the plain ball head (the first tile) spans over 70% of the tile through its middle, which sits above the ID plate (the chest-up crop had it near 60%).
    const ball = await tab.eval<number>(`(() => { const c = document.querySelector("#heads button:not(:disabled) canvas"), y = Math.round(c.height * 0.4);
      const d = c.getContext("2d").getImageData(0, y, c.width, 1).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 300) n++; return n / c.width; })()`);
    expect(ball).toBeGreaterThan(0.7);
    // Each mugshot carries an inked ID plate across its foot (round 32): dark at both bottom corners, where the wall was paper.
    const plates = await tab.eval<number[]>(`[...document.querySelectorAll("#heads button:not(:disabled) canvas")].flatMap(c => {
      const g = c.getContext("2d"), at = (x) => { const [r, gg, b] = g.getImageData(x, c.height - 3, 1, 1).data; return r + gg + b; };
      return [at(2), at(c.width - 3)]; })`);
    for (const ink of plates) expect(ink).toBeLessThan(120);

    await tab.eval(`localStorage.setItem("git-recon:wins", JSON.stringify(["kitchen:rustybuns"])), 1`);
    await load(chrome.cdp, tab, `${vite.url}?screen=loadout`, 1500);
    const after = await locks();
    expect(after.length).toBe(fresh.length - 1);
    expect(after.slice(0, 2)).toEqual(["1 WIN", "2 WINS"]);
    await tab.close();
  } finally { chrome.stop(); vite.stop(); }
});
