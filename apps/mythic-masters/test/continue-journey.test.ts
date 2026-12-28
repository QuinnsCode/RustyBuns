// Where you stand, through the running app (#8482): Continue puts you back where you left the road, and a fight that
// puts the whole line-up down puts you beside the last stone you lit, not the next one along.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { pointAt, TRAILS } from "../src/world/trail.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

test.skipIf(!chromePath())("Continue puts you back where you left, and a loss beside the last stone you lit", async () => {
  const t = TRAILS.get(1)!, road = pointAt(t, t.stoneAt[0]! / 2), lit = t.stones[0]!, next = t.stones[1]!;
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    const off = async (p: { x: number; z: number }) => { const me = await tab.eval<{ x: number; z: number }>("mythicMasters.world.state()"); return Math.hypot(me.x - p.x, me.z - p.z); };
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval(`mythicMasters.director.skip(); mythicMasters.world.peace(true)`);
    expect(await tab.eval<boolean>(`mythicMasters.world.teleport(${road.x}, ${road.z})`)).toBe(true);

    // The page goes, and comes back to its title.
    await load(chrome.cdp, tab, new URL("/?draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "Continue", "!!window.mythicMasters && document.querySelector('#continue').checkVisibility()", 60_000);
    await tab.eval("document.querySelector('#continue').click()");
    await waitFor(tab, "the world again", "!!mythicMasters.world.state() && !document.querySelector('#worldHud').hidden", 60_000);
    const left = await off(road);

    // One stone lit, and the second keeper puts all three down.
    await tab.eval(`mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, 0); mythicMasters.world.teleport(${next.x + 20}, ${next.z}); mythicMasters.journey.fight("keeper", 1)`);
    const said = "document.querySelector('#result').checkVisibility() ? document.querySelector('#result').textContent : ''";
    for (let down = 0; down < 3; down++) {
      await waitFor(tab, `loss ${down + 1}`, `(mythicMasters.director.skip(), mythicMasters.journey.wear(0.01, 0), (${said}).includes(${JSON.stringify(down < 2 ? "This one can't fight" : "whole team is knocked out")}))`, 60_000, said);
      await tab.eval("document.querySelector('#back').click()");
    }
    await waitFor(tab, "back in the world", "!document.querySelector('#worldHud').hidden", 30_000);
    expect({ fromWhereYouLeft: left < 5, fromTheLitStone: (await off(lit)) < 20 }).toEqual({ fromWhereYouLeft: true, fromTheLitStone: true });
  } finally {
    chrome.stop(); vite.stop();
  }
});
