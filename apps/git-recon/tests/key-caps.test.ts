// One journey through the Controls sheet: orange on a key cap means only "changed". Rebinding Reload and gun slot 3
// gives those two caps the orange top tick; every key still on its own default shows no orange at all.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";

setDefaultTimeout(120_000); // vite serves the game cold

const ORANGE = "rgb(232, 89, 12)";

test.skipIf(!chromePath())("only a rebound key cap carries the orange tick", async () => {
  const vite = await startVite(new URL("..", import.meta.url).pathname);
  const chrome = await launchChrome();
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 900 });
    await load(chrome.cdp, tab, `${vite.url}?screen=settings`, 1500);
    // No pointer lock in automation: click the cap, then press the new key on it.
    const rebind = (name: string, code: string) => tab.eval(`(async () => {
      const b = document.querySelector('.gc-key[name="${name}"]'); b.click(); await new Promise(r => setTimeout(r, 100));
      b.dispatchEvent(new KeyboardEvent("keydown", { code: "${code}", bubbles: true })); await new Promise(r => setTimeout(r, 150)); })()`);
    const orange = () => tab.eval<Record<string, boolean>>(`Object.fromEntries([...document.querySelectorAll(".gc-binds > .gc-key[name]")]
      .map(b => [b.name, getComputedStyle(b).backgroundImage.includes("${ORANGE}")]))`);

    const fresh = await orange();
    expect(Object.keys(fresh).length).toBeGreaterThan(10);
    expect(Object.entries(fresh).filter(([, on]) => on)).toEqual([]);

    await rebind("bind-reload", "KeyT");
    await rebind("bind-gun3", "KeyY");
    const after = await orange();
    expect(Object.entries(after).filter(([, on]) => on).map(([n]) => n).sort()).toEqual(["bind-gun3", "bind-reload"]);
    await tab.close();
  } finally { chrome.stop(); vite.stop(); }
});
