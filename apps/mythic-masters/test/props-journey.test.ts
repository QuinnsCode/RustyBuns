// The things only one region has, through the running app (#8268): walk up to the charcoal pit in the pines and the Book
// speaks of it once; come close to a heron and it takes to the air.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

test.skipIf(!chromePath())("the Book speaks of the charcoal pit, and a heron lifts off as you come", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true)");
    const props = "(mythicMasters.director.skip(), mythicMasters.world.state().props)";
    expect(await tab.eval<string[]>(`${props}.read`)).toEqual([]);

    expect(await tab.eval<boolean>(`mythicMasters.world.toProp("charcoal-kiln", 1.5)`)).toBe(true);
    await waitFor(tab, "the models", `${props}.ready && ${props}.shown > 0`, 60_000, props);
    await waitFor(tab, "the Book's line", `${props}.read.includes("charcoal-kiln")`, 30_000, props);

    expect(await tab.eval<boolean>(`mythicMasters.world.toProp("heron", 4)`)).toBe(true);
    await waitFor(tab, "the heron in the air", `${props}.near.some((p) => p.kind === "heron" && p.mode === "air")`, 30_000, `${props}.near.slice(0, 4)`);
  } finally {
    chrome.stop(); vite.stop();
  }
});
