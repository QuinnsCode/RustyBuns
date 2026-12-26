// Alkatra through the running page: start it from the menu, pick a carrier, keep two wings home, make a call with a
// key, and the wings come back for the next one.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(120_000); // slow: boots vite cold and drives a live battle in headless Chrome

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

test("Alkatra: read the cover, make a call, and call again", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const press = async (key: string) => {
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key, code: `Digit${key}`, text: key });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key, code: `Digit${key}` });
  };
  const plays = "document.querySelector('#callpanel .plays')";
  await tab.eval("(fleetCommander.scenes(false), 0)");
  await press("1"); // the menu's first tile
  await waitFor(tab, "the battle", "!document.getElementById('callpanel').hidden", 5_000);
  expect(await tab.eval<boolean>(`${plays}.hidden`)).toBe(true); // nothing picked, no controls
  await tab.eval("(fleetCommander.run(6), 0)");

  // Click a carrier: the plays show.
  const at = await tab.eval<{ x: number; y: number }>("(() => { const s = fleetCommander.state().battle.ships.find((s) => s.name === 'Relentless'); return fleetCommander.screen(s.x, s.z); })()");
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, ...at, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
  await waitFor(tab, "the plays", `!${plays}.hidden`, 5_000);

  await press("4"); // one wing home, now two
  await waitFor(tab, "two wings home", "document.querySelectorAll('#callpanel .stay i.on').length === 2", 5_000);
  await press("1");
  await waitFor(tab, "the plays to go out", "document.querySelector('[data-side=hammer]').disabled", 5_000);

  // The strike flies, comes home and rearms: the next call is open.
  await tab.eval("(fleetCommander.run(150), 0)");
  await waitFor(tab, "the next call", "document.getElementById('callpanel').hidden || !document.querySelector('[data-side=hammer]').disabled", 5_000);
});
