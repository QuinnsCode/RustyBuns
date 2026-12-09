// A secret society's lodge through the running app (#7566): in the Pine Barrens, light the Salt and Ember Society's
// lanterns in the order its sign shows, walk in at the cellar, hear each member out, and find the society's token on
// the region's page of the compendium. The spots come from lodges.ts, so the test knows where to walk.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { lodgeIn } from "../src/world/lodges.ts";
import { poiById } from "../src/world/poi.ts";

setDefaultTimeout(240_000); // vite serves the game cold, then the world builds in headless Chrome

test.skipIf(!chromePath())("solve the Pine Barrens lodge's lanterns, go in, hear them out, and the compendium keeps the token", async () => {
  const l = lodgeIn(1)!, k = poiById(l.id)!.k;
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval(`mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, ${k})`);
    const lodge = `(mythicMasters.director.skip(), mythicMasters.world.state().lodges?.find((x) => x.id === ${JSON.stringify(l.id)}))`;
    const stand = (x: number, z: number) => tab.eval<boolean>(`mythicMasters.world.teleport(${x}, ${z})`);

    // Shut until the lanterns are lit in the sign's order: walk up to each in turn.
    expect(await tab.eval(`${lodge}?.open`)).toBe(false);
    for (const [i, id] of l.society.puzzle.order.entries()) {
      const t = l.things.find((x) => x.id === id)!;
      expect(await stand(t.x, t.z)).toBe(true);
      await waitFor(tab, `the ${id} lantern lit`, `${lodge}?.lit.length === ${i + 1} || ${lodge}?.open`, 30_000, lodge);
    }
    await waitFor(tab, "the lodge open", `${lodge}?.open`, 30_000, lodge);

    // Its front now takes you in.
    expect(await stand(l.door.x, l.door.z)).toBe(true);
    await waitFor(tab, "inside the lodge", "mythicMasters.world.state().lodge?.society === 'salt-ember'", 30_000, "mythicMasters.world.state().lodge");

    // A word with each member; the last hands over the token.
    for (const [i, m] of l.members.entries()) {
      expect(await tab.eval<boolean>(`mythicMasters.world.standLodge(${m.at.x}, ${m.at.z + 1})`)).toBe(true);
      await waitFor(tab, `a word with the ${m.who}`, `mythicMasters.world.state().lodge?.heard.length === ${i + 1}`, 30_000, "mythicMasters.world.state().lodge");
    }

    // The compendium's Pine Barrens page keeps it.
    await tab.eval(`mythicMasters.journey.journal(true); mythicMasters.journey.tab("regions")`);
    await waitFor(tab, "the token in the compendium", `document.querySelector("#journalBody")?.textContent.includes(${JSON.stringify(l.society.token.name)})`, 30_000, `document.querySelector("#journalBody")?.textContent.slice(0, 400)`);
  } finally {
    chrome.stop(); vite.stop();
  }
});
