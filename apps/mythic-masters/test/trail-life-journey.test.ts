// Life along the trail through the running app (#7207): on the Pine Barrens trail's first section a deer stands at the
// tree line, watches you come, and bolts off when you get close; a piece of litter tells you what it is when you walk
// up to it. The same spots the page draws come from trail-life.ts, so the test knows where to walk.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { BOLT_R, lifeOf, WATCH_R } from "../src/world/trail-life.ts";

setDefaultTimeout(180_000); // vite serves the game cold, then the world builds in headless Chrome

type Near = { id: string; kind: string; x: number; z: number; mode: string };

test.skipIf(!chromePath())("a deer on the first section watches you come, then bolts; litter says what it is when you walk up", async () => {
  const deer = lifeOf(1).find((s) => s.kind === "deer" && s.k === 0)!, litter = lifeOf(1).find((s) => s.kind === "litter" && s.k === 0)!;
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true)");
    const it = `(mythicMasters.director.skip(), mythicMasters.world.state().trailLife.near.find((n) => n.id === ${JSON.stringify(deer.id)}))`;
    const stand = (x: number, z: number) => tab.eval<boolean>(`mythicMasters.world.teleport(${x}, ${z})`);

    // Inside watching range but outside bolting range: it turns to watch you, standing where it was.
    expect(await stand(deer.x + (WATCH_R + BOLT_R) / 2, deer.z)).toBe(true);
    await waitFor(tab, "the deer watching", `${it}?.mode === "watch"`, 30_000, it);
    const watching = (await tab.eval<Near>(it))!;
    expect(Math.hypot(watching.x - deer.x, watching.z - deer.z)).toBeLessThan(0.5);

    // Too close: it runs, away from you.
    expect(await stand(deer.x + BOLT_R / 2, deer.z)).toBe(true);
    await waitFor(tab, "the deer bolting", `["flee", "gone"].includes(${it}?.mode)`, 30_000, it);
    await Bun.sleep(1500);
    const fled = (await tab.eval<Near>(it))!;
    expect(fled.x).toBeLessThan(deer.x - 3);

    // Walk onto a piece of litter and the page has looked at it.
    expect(await stand(litter.x, litter.z)).toBe(true);
    await waitFor(tab, "the litter looked at", "mythicMasters.world.state().trailLife.looked >= 1", 30_000, "mythicMasters.world.state().trailLife");
  } finally {
    chrome.stop(); vite.stop();
  }
});
