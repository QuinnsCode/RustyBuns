// The camera's keys (#6890), through the running page in headless Chrome with real key presses: Q turns the view,
// W pans it, and Z (where the torpedo run moved from Q) picks the first play.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(120_000);

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

type View = { x: number; z: number; yaw: number };

test("Q turns the view, W pans it, Z picks the torpedo run, and the last lesson has a key", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  await tab.eval("(fleetCommander.quick(1), fleetCommander.unlockAll(true), fleetCommander.pause(true), 0)");
  const view = () => tab.eval<View>("fleetCommander.state().view");
  const key = (type: "keyDown" | "keyUp", k: string) =>
    tab.call("Input.dispatchKeyEvent", { type, key: k.toLowerCase(), code: `Key${k}`, text: type === "keyDown" ? k.toLowerCase() : undefined });
  const hold = async (k: string, ms = 400) => { await key("keyDown", k); await new Promise((r) => setTimeout(r, ms)); await key("keyUp", k); };

  const a = await view();
  await hold("Q");
  const b = await view();
  expect(Math.abs(b.yaw - a.yaw)).toBeGreaterThan(0.1);

  await hold("W");
  const c = await view();
  expect(Math.hypot(c.x - b.x, c.z - b.z)).toBeGreaterThan(20);

  await hold("Z", 50);
  expect(await tab.eval<string | null>("fleetCommander.state().battle.aim")).toBe("Torpedo run");

  // The level list gives every lesson a key (#6922): the last one's starts it, Last Stand at seventeen.
  await tab.eval("(fleetCommander.pause(false), document.getElementById('levels').click(), 0)");
  await waitFor(tab, "the level list", "fleetCommander.state().screen === 'levels'", 10_000);
  const levels = await tab.eval<{ n: number; id: string }[]>("fleetCommander.levels()");
  const last = levels[levels.length - 1];
  const k = await tab.eval<string>(`document.querySelectorAll('#level-rows button')[${levels.length - 1}].getAttribute('data-key') ?? ''`);
  expect(k).toMatch(/^[A-Z0-9]$/);
  await hold(k, 50);
  await waitFor(tab, "the last lesson", `fleetCommander.state().level?.id === ${JSON.stringify(last.id)}`, 10_000);
});
