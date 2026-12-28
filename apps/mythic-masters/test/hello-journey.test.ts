// You see who is talking before their page covers them (#8542), through the running app: walk up to the Office's agent and
// the camera turns to them, then the page opens beside them. Come back and the second hello is quick.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

test.skipIf(!chromePath())("the camera turns to a person on the trail before their page, and quickly the second time", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.cut(); mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, 10)");
    const quiet = "mythicMasters.director.cut(), mythicMasters.book.close()", who = `mythicMasters.factions.figures().find((f) => f.id === "stage:office")`;
    await waitFor(tab, "the agent on the trail", `(${quiet}, !!${who})`);
    const { x, z } = await tab.eval<{ x: number; z: number }>(who);

    /** Walks up and times the turn on the page's own frames: ms from the camera starting to the page opening, and whether it opened beside them. */
    const meet = async () => {
      await tab.eval(`mythicMasters.world.teleport(${x + 30}, ${z})`);
      await waitFor(tab, "a quiet trail, well away from them", `(${quiet}, Math.hypot(mythicMasters.world.state().x - ${x}, mythicMasters.world.state().z - ${z}) > 20)`);
      // twenty quiet frames of the world out here, so that you have left them
      await tab.eval(`new Promise((ok) => { let n = 0; const on = () => { ${quiet.replace(",", ";")}; if (++n < 20) requestAnimationFrame(on); else ok(true); }; on(); })`);
      await tab.eval(`(() => {
        const g = mythicMasters, met = window.__met = { from: 0, ms: 0, beside: false };
        ${quiet.replace(",", ";")}; g.world.teleport(${x + 3}, ${z});
        const look = () => {
          if (!met.from && g.director.state().beat?.id === "turn") met.from = performance.now();
          if (!g.factions.sheet()) return requestAnimationFrame(look);
          met.ms = met.from && performance.now() - met.from; met.beside = document.querySelector("#factionTalk").classList.contains("beside"); met.open = true;
        };
        look();
      })()`);
      await waitFor(tab, "their page", "(mythicMasters.book.close(), window.__met.open === true)", 40_000, "({ met: window.__met, beat: mythicMasters.director.state().beat, book: mythicMasters.book.state().open })");
      const met = await tab.eval<{ ms: number; beside: boolean }>("window.__met");
      // a wild creature's tag stays off them while the page is open, and comes back after
      const wild = (o: number) => `+getComputedStyle(document.querySelector("#worldHud > .tag:not(.t-rival, .t-friend)")).opacity === ${o}`;
      await waitFor(tab, "the wild one's tag gone", wild(0));
      await tab.eval("mythicMasters.factions.close()");
      await waitFor(tab, "the wild one's tag back", wild(1));
      return met;
    };
    const first = await meet(), second = await meet();
    expect({ turned: first.ms > 0, beside: first.beside, again: second.beside }).toEqual({ turned: true, beside: true, again: true });
    expect(second.ms).toBeLessThan(first.ms * 0.6);
  } finally { chrome.stop(); vite.stop(); }
});
