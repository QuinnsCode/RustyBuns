// The world under the world through the running app (#8482): in past the rope, on foot out of the passage with the keys, the
// three lamps, Granny Tallow's tape kept in the journey, a wild one met, and back out to the open.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { LAMPS, PEOPLE, WILDS } from "../src/world/inner.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold and the world builds in headless Chrome

test.skipIf(!chromePath())("light the three lamps under the world, get the tape, and walk back out", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.world.peace(true)");
    const quiet = "mythicMasters.director.skip()", at = "mythicMasters.world.inner.state()";
    await waitFor(tab, "in past the rope", `(${quiet}, mythicMasters.world.inner.enter(), !!${at})`, 60_000);

    // forward is a real key: the passage goes by underfoot
    const from = await tab.eval<number>(`${at}.z`), key = (type: string) => tab.eval(`dispatchEvent(new KeyboardEvent("${type}", { code: "KeyW", key: "w" }))`);
    await key("keydown");
    await waitFor(tab, "a few steps on", `${at}.z < ${from - 2}`, 60_000, at);
    await key("keyup");

    const stand = async (p: { x: number; z: number }) => expect(await tab.eval<boolean>(`mythicMasters.world.inner.stand(${p.x}, ${p.z})`)).toBe(true);
    for (const [i, l] of LAMPS.entries()) { await stand({ x: l.x, z: l.z + 1.5 }); await waitFor(tab, `lamp ${i + 1} lit`, `${at}.lamps === ${i + 1}`, 30_000, at); }
    await stand({ x: PEOPLE.granny.x, z: PEOPLE.granny.z + 2 });
    await waitFor(tab, "Granny Tallow's tape kept", `JSON.stringify(mythicMasters.journey.state()).includes("8:inner")`, 30_000, at);

    await tab.eval("mythicMasters.world.inner.leave()");
    expect(await tab.eval(at)).toBeNull();
    expect(await tab.eval<number>("mythicMasters.world.state().region")).toBe(8);

    // in again, and up to a wild one: a fight with that beast
    await waitFor(tab, "in again", `(${quiet}, mythicMasters.world.inner.enter(), !!${at})`, 60_000);
    await tab.eval(`mythicMasters.world.inner.stand(${WILDS[0]!.x}, ${WILDS[0]!.z})`);
    await waitFor(tab, "the fight", `(${quiet}, mythicMasters.state()?.fighters?.some((f) => f.id === "${WILDS[0]!.id}"))`, 60_000, "mythicMasters.state()?.fighters?.map((f) => f.id)");
  } finally {
    chrome.stop(); vite.stop();
  }
});
