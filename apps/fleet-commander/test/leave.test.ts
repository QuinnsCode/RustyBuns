// Leaving a chase battle by keyboard, through the running page in headless Chrome (scripts/chrome.ts): Esc twice is a
// retreat, its debrief stays up, the campaign has the outcome, and the keys lead back to the chase screen.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { huddleOff } from "./huddle-off.ts";

setDefaultTimeout(120_000);

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

test("Esc twice in a chase battle shows the debrief, and the chase has the retreat", async () => {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  await load(chrome.cdp, tab, vite.url, 0);
  // The handle is there before boot() is done; the menu's backdrop battle comes after the chase is mounted and the keys are wired.
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const press = async (key: string, code: string, vk: number) => {
    await tab.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, windowsVirtualKeyCode: vk });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
  };
  const screen = () => tab.eval<string>("fleetCommander.state().screen");

  await tab.eval("(fleetCommander.campaign(1), fleetCommander.engage(), 0)");
  expect(await screen()).toBe("battle");
  await huddleOff(tab);
  await press("Escape", "Escape", 27);
  await press("Escape", "Escape", 27);
  expect(await screen()).toBe("report");
  const chased = await tab.eval<{ between: boolean; last: string | null }>("fleetCommander.state().chase");
  expect([chased.between, chased.last]).toEqual([true, "escaped"]); // a retreat: they jumped whole

  await press("Enter", "Enter", 13); // the debrief's way on: the Table
  await press("g", "KeyG", 71); // and the Table's: back to the chase
  expect(await screen()).toBe("sector");
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
