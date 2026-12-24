// A city through the running app (#8225): walk up the trail into Quillpoint's gate, hear all six of its people, hear
// the barkeep say something else after dark, and walk out again onto the open ground. That every one of them can be
// reached on foot from the gate is cities.test.ts's.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { CITIES, cityToWorld, heard, WHO } from "../src/world/cities.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

test.skipIf(!chromePath())("walk in at Quillpoint's gate, talk to all six, and walk out", async () => {
  const c = CITIES.get(1)!, before = cityToWorld(c, { x: 0, z: 9 }), gate = cityToWorld(c, { x: 0, z: 0 }), CITY = "mythicMasters.world.state().city";
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.setHour(12)");
    const walk = (type: "keyDown" | "keyUp") => tab.call("Input.dispatchKeyEvent", { type, key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });

    // On foot, in through the gate.
    await tab.eval(`mythicMasters.world.teleport(${before.x}, ${before.z}); mythicMasters.world.face(${gate.x}, ${gate.z})`);
    await walk("keyDown");
    await waitFor(tab, "the city round you", `(mythicMasters.director.skip(), ${CITY}?.name === "Quillpoint")`, 60_000, CITY);
    await walk("keyUp");

    // Each of the six, by day, says their own line once you are beside them.
    const talk = async (who: (typeof WHO)[number], dark: boolean) => {
      expect(await tab.eval<boolean>(`mythicMasters.world.standCity("${who}")`)).toBe(true);
      await waitFor(tab, `${who} talking`, `${CITY}.near === "${who}:${dark}"`, 30_000, CITY);
      const said = (await tab.eval<string>(`${CITY}.said`))!.trim();
      expect(await tab.eval<string>("document.querySelector('#worldHud .toast').className")).toBe("toast bubble them"); // over their head, not a card
      // their own line, or a clue to the region's case (#8224), in their own name
      expect(said.split(":")[0]).toBe(heard(1, who, dark).split(":")[0]);
      return said;
    };
    const day: Partial<Record<(typeof WHO)[number], string>> = {};
    for (const who of WHO) day[who] = await talk(who, false);
    expect(new Set(Object.values(day)).size).toBe(6);
    expect((await tab.eval<string[]>(`${CITY}.met`)).toSorted()).toEqual([...WHO].toSorted());

    // After dark the barkeep has something else to say.
    await tab.eval("mythicMasters.world.setHour(22)");
    await waitFor(tab, "night", `${CITY}.dark`, 30_000, CITY);
    expect(await talk("barkeep", true)).not.toBe(day.barkeep!);

    // Out of the gate on foot, and the trail does not pull you straight back in.
    await tab.eval("mythicMasters.world.standCity(0, -3); mythicMasters.world.faceCity(Math.PI)");
    await walk("keyDown");
    await waitFor(tab, "the open ground", `${CITY} === null`, 60_000, CITY);
    await walk("keyUp");
    await Bun.sleep(800); // sleep: nothing to wait for: it must go on not happening
    expect(await tab.eval(CITY)).toBeNull();
  } finally {
    chrome.stop(); vite.stop();
  }
});
