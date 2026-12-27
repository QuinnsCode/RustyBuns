// The world under the world through the running app (#8482): in past the rope, on foot out of the passage with the keys, the
// three lamps, Granny Tallow's tape kept in the journey, a wild one met, and back out to the open.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { caveOf } from "../src/world/caves.ts";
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

    // region 8's show cave: its tape first, then the rope at the back lets you by
    const cave = caveOf(8)!, last = cave.chambers.at(-1)!, inCave = (p: { x: number; z: number }) => tab.eval<boolean>(`mythicMasters.world.standCave(${p.x}, ${p.z})`);
    expect(await tab.eval<boolean>("mythicMasters.journey.goTo(8, 0)")).toBe(true);
    await waitFor(tab, "in the show cave", `(${quiet}, mythicMasters.world.enterCave("${cave.id}"))`, 30_000);
    expect(await inCave(cave.cache.at)).toBe(true);
    await waitFor(tab, "the show cave's tape", `JSON.stringify(mythicMasters.journey.state()).includes("${cave.cache.tape.id}")`, 30_000);
    await tab.eval(quiet);
    expect(await inCave({ x: last.x, z: last.z - last.r + 2.8 })).toBe(true);
    await waitFor(tab, "in past the rope", `(${quiet}, !!${at})`, 60_000);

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
    // the cave's mouth is right behind you, and does not take you in again
    await waitFor(tab, "the open drawn for a second", "(window.outAt ??= performance.now(), performance.now() - window.outAt > 1000)", 10_000);
    expect(await tab.eval("mythicMasters.world.state().cave")).toBeNull();

    // in again, and up to a wild one: a fight with that beast
    await waitFor(tab, "in again", `(${quiet}, mythicMasters.world.inner.enter(), !!${at})`, 60_000);
    await tab.eval(`mythicMasters.world.inner.stand(${WILDS[0]!.x}, ${WILDS[0]!.z})`);
    await waitFor(tab, "the fight", `(${quiet}, mythicMasters.state()?.fighters?.some((f) => f.id === "${WILDS[0]!.id}"))`, 60_000, "mythicMasters.state()?.fighters?.map((f) => f.id)");

    // won: back where you stood down there, with the lamps still lit
    await tab.eval("mythicMasters.fall(1)");
    await waitFor(tab, "the fight won", `(${quiet}, mythicMasters.book.close(), !document.querySelector("#result").hidden)`, 90_000);
    await tab.eval(`document.querySelector("#result #back").click()`);
    await waitFor(tab, "back under the world", `(${quiet}, mythicMasters.book.close(), !!${at})`, 60_000);
    const back = await tab.eval<{ x: number; z: number; lamps: number }>(at);
    expect(Math.hypot(back.x - WILDS[0]!.x, back.z - WILDS[0]!.z)).toBeLessThan(2.3);
    expect(back.lamps).toBe(LAMPS.length);
  } finally {
    chrome.stop(); vite.stop();
  }
});
