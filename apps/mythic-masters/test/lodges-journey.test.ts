// A secret society's lodge through the running game (src/world/lodges.ts, #7617): in the Pine Barrens the door of the
// Salt and Ember Society stays shut, its things lit in the order its sign gives open it, walking up to the door takes
// you in, each member has a word for you, and the token the first one hands over is in the Book.
import { expect, setDefaultTimeout, test } from "bun:test";
import { lodgeIn } from "../src/world/lodges.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(240_000); // slow: vite serves the game cold, then the world builds in headless Chrome

test.skipIf(!chromePath())("light the Pine Barrens lodge's things in order, go in, hear them out, and the Book keeps the token", async () => {
  const l = lodgeIn(1)!;
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await waitFor(tab, "the world again", "!!mythicMasters.world.state()", 30_000);
    await tab.eval("mythicMasters.world.peace(true)");
    // every look cuts whatever scene is up and shuts the Book, so the world runs on under it
    const now = `(mythicMasters.book.close(), mythicMasters.director.cut(), mythicMasters.world.lodges().find((x) => x.id === ${JSON.stringify(l.id)}))`, room = "(mythicMasters.director.cut(), mythicMasters.world.state()?.lodge)";
    const stand = (p: { x: number; z: number }) => tab.eval<boolean>(`mythicMasters.world.teleport(${p.x}, ${p.z})`);
    const seen = await tab.eval<{ stage: number; door: { x: number; z: number }; order: string[]; pieces: { id: string; x: number; z: number }[] }>(now);

    // shut: each thing lit in the sign's order is kept, and only the last one opens it
    expect(seen.stage).toBe(0);
    for (const [i, id] of seen.order.entries()) {
      expect(await stand(seen.pieces.find((p) => p.id === id)!)).toBe(true);
      const last = i === seen.order.length - 1;
      await waitFor(tab, `${id} used`, last ? `${now}.stage === 1` : `${now}.pressed.length === ${i + 1} && ${now}.stage === 0`, 30_000, now);
    }

    // now its door takes you in
    expect(await tab.eval<unknown>(`${room} ?? null`)).toBeNull();
    expect(await stand(seen.door)).toBe(true);
    await waitFor(tab, "inside the lodge", `${room}?.id === ${JSON.stringify(l.id)}`, 30_000, room);

    // a word with each member; the first hands over the token
    for (const m of l.s.members) {
      expect(await tab.eval<boolean>(`mythicMasters.world.standLodge(${m.at.x}, ${m.at.z + 0.9})`)).toBe(true);
      await waitFor(tab, `a word with the ${m.who}`, `${room}?.near === ${JSON.stringify(m.id)} && ${now}.stage === 2`, 30_000, room);
    }

    // out again, and the Book's chapter on the factions keeps it
    await tab.eval(`mythicMasters.world.leaveLodge(); mythicMasters.journey.journal(true); mythicMasters.journey.tab("factions")`);
    await waitFor(tab, "the token in the Book", `!!document.querySelector("#journal")?.textContent.includes(${JSON.stringify(l.s.token.name)})`, 30_000, `document.querySelector("#journal")?.textContent.slice(0, 400)`);
  } finally {
    chrome.stop(); vite.stop();
  }
});
