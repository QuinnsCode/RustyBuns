// Whose land you are on, through the running app (#8262): on the way in to the first region's fourth keeper the birds go
// quiet ring by ring and the Book says so, by day a sign can be read, after dark the same land reaches further, and out
// again the birds come back. Where to stand comes from ground-of.ts, which the page draws from too.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { DENS, RINGS, spotsOf, WORDS } from "../src/world/ground-of.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

type Land = { hush: number };

test.skipIf(!chromePath())("a keeper's land goes quiet ring by ring, reads by day, reaches further by night, and the birds come back", async () => {
  const den = DENS.get(1)![3]!, clue = spotsOf(den).find((s) => s.clue)!;
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval(`mythicMasters.director.skip(); mythicMasters.journey.clearTo(1, ${den.k - 1}); mythicMasters.world.peace(true); mythicMasters.world.setHour(12)`);
    const land = "(mythicMasters.director.skip(), mythicMasters.world.state().land)";
    const book = "mythicMasters.book.state()", lines = JSON.stringify(WORDS.creatures[den.creature]!.lines);
    const at = async (metres: number, ring: number) => {
      expect(await tab.eval<boolean>(`mythicMasters.world.ground("${den.id}", ${metres})`)).toBe(true);
      await waitFor(tab, `ring ${ring}`, `${land}.den?.id === "${den.id}" && ${land}.den.ring === ${ring}`, 30_000, land);
      return (await tab.eval<Land>(land)).hush;
    };

    // In, ring by ring: quieter each time, what stands there is built, and the Book says something about it.
    const edge = await at(RINGS[0] - 20, 0), signs = await at(RINGS[1] - 20, 1), deep = await at(RINGS[2] - 20, 2);
    expect(edge).toBeLessThan(signs);
    expect(signs).toBeLessThan(deep);
    await waitFor(tab, "the den built", `${land}.built.includes("${den.id}")`, 30_000, land);
    // It calls you to its pages (the wheel buzzes), and the line is written there; shut it and the walk goes on.
    await waitFor(tab, "the Book's line", `${book}.told.some((l) => ${lines}.includes(l)) && !!document.querySelector("#openJournal").dataset.buzz`, 30_000, book);
    await tab.eval("document.querySelector('#openJournal').click()");
    const page = "[...document.querySelectorAll('#journalBody .living .says p')].map((p) => p.textContent)";
    await waitFor(tab, "the line on the Journal's page", `!document.querySelector("#journal").hidden && ${page}.some((l) => ${lines}.includes(l))`, 30_000, page);
    await tab.eval("document.querySelector('#closeJournal').click()");
    await waitFor(tab, "the Book shut", "document.querySelector('#journal').hidden", 30_000, book);

    // By day a sign can be read from beside it.
    expect(await tab.eval<boolean>(`mythicMasters.world.teleport(${clue.x + 2}, ${clue.z})`)).toBe(true);
    await waitFor(tab, "the sign read", `${land}.read.length === 1`, 30_000, land);

    // Out again: the birds come back. After dark the same spot is its land.
    expect(await tab.eval<boolean>(`mythicMasters.world.ground("${den.id}", ${RINGS[0] + 20})`)).toBe(true);
    await waitFor(tab, "the birds back", `${land}.homes === 1 && !${land}.den`, 30_000, land);
    await tab.eval("mythicMasters.world.setHour(23)");
    await waitFor(tab, "its land by night", `${land}.den?.id === "${den.id}"`, 30_000, land);
  } finally {
    chrome.stop(); vite.stop();
  }
});
