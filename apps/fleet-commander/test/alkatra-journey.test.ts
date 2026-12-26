// Alkatra through the running page: start it from the menu, see their cover, keep two wings home, make a call with a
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
  const text = (sel: string) => `document.querySelector('#callpanel ${sel}').textContent`;
  await tab.eval("(fleetCommander.scenes(false), 0)");
  await press("1"); // the menu's first tile
  await waitFor(tab, "the call panel", "!document.getElementById('callpanel').hidden", 5_000);
  expect(await tab.eval<string>(text(".cover"))).toContain("Reading");
  await tab.eval("(fleetCommander.run(6), 0)");
  await waitFor(tab, "their cover", `/Hold ground|Shadow|Hand-off/.test(${text(".cover b")})`, 5_000);

  await tab.eval("(document.querySelector('[data-home=\"2\"]').click(), 0)");
  await press("1");
  await waitFor(tab, "the cards to go out", "document.querySelector('[data-side=hammer]').disabled", 5_000);
  expect(await tab.eval<number>("fleetCommander.state().battle.wings.filter((g) => g.side === 'navy').length")).toBe(6);

  // The strike flies, comes home and rearms: the next call is open.
  await tab.eval("(fleetCommander.run(150), 0)");
  await waitFor(tab, "the next call", "document.getElementById('callpanel').hidden || !document.querySelector('[data-side=hammer]').disabled", 5_000);
});
