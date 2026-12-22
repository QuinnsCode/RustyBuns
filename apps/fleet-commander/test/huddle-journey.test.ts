// The huddle through the running page (#7707): the sheet opens over a live battle with three plays, a key sends one
// out at once, Esc waves it off with nothing sent, and left alone it closes after about 6 s while the battle runs on.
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

test("the huddle: pick with a key, wave off with Esc, or let it burn down", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  await tab.eval("(fleetCommander.scenes(false), fleetCommander.quick(1), fleetCommander.unlockAll(true), fleetCommander.pause(true), 0)");
  const press = async (key: string, code: string) => {
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key, code, text: key.length === 1 ? key : undefined });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key, code });
  };
  const shown = "!document.getElementById('huddle').hidden";

  // Opened: three cards on the sheet, each with its one line.
  const calls = await tab.eval<{ play: string; line: string }[]>("fleetCommander.huddle().calls");
  expect(calls).toHaveLength(3);
  expect(await tab.eval<number>("document.querySelectorAll('#huddle [data-call]').length")).toBe(3);
  // 2 sends the second play on the picked wings, over the radio, and the sheet closes.
  const radio = await tab.eval<number>("fleetCommander.state().battle.radio");
  await press("2", "Digit2");
  await waitFor(tab, "the sheet to close on 2", "document.getElementById('huddle').hidden", 5_000);
  expect(await tab.eval<number>("fleetCommander.state().battle.radio")).toBe(radio + 1);
  expect(await tab.eval<number[]>("fleetCommander.state().battle.selected")).not.toHaveLength(0);

  // Esc waves it off: nothing sent, and the battle is still on.
  await tab.eval("(fleetCommander.huddle(), 0)");
  await press("Escape", "Escape");
  await waitFor(tab, "the sheet to close on Esc", "document.getElementById('huddle').hidden", 5_000);
  expect(await tab.eval<number>("fleetCommander.state().battle.radio")).toBe(radio + 1);
  expect(await tab.eval<string>("fleetCommander.state().screen")).toBe("battle");

  // Left alone, it burns down while the battle runs on under it (no pause). The battle running on can reach a turn of
  // its own and open the next sheet right after, so watch this sheet (its own why), not the sheet element.
  const why = "The bridge reads the burn-down.";
  await tab.eval(`(fleetCommander.pause(false), fleetCommander.huddle(${JSON.stringify(why)}), 0)`);
  const t0 = await tab.eval<number>("fleetCommander.state().battle.t");
  await waitFor(tab, "the sheet open", shown, 2_000);
  await waitFor(tab, "the sheet to burn down", `fleetCommander.state().battle?.huddle?.why !== ${JSON.stringify(why)}`, 20_000);
  // A frame moves the battle 0.1 s at most, so a slow runner (under 5 frames a second) fits under 3 s in the sheet's 6.
  expect(await tab.eval<number>("fleetCommander.state().battle.t")).toBeGreaterThan(t0 + 1);
});
