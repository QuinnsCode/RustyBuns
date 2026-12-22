// The battle's own films in the running page: a big battle played on until a moment comes up by itself, the war stage
// drawing it over the battle, the battle holding still under it, and a key that both cuts it and does its own work.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, until, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(240_000); // slow: boots vite cold and plays a big battle to its first moment

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => { [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]); });
afterAll(() => { chrome?.stop(); vite?.stop(); });

type Up = { scene: string | null; t?: number };

test("a moment of the battle cuts in by itself, holds the battle, and gives way to a key that still works", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, `${vite.url.replace(/\/$/, "")}/?moments=on`, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  await tab.eval("(fleetCommander.scenes(false), fleetCommander.armada(1), fleetCommander.pause(true), 0)");
  await until(tab, "(() => { if (!fleetCommander.state().story.playing) fleetCommander.run(2); return !!window.__scenes.state().scene; })()", "a set piece", 180_000, 0);
  const up = await tab.eval<Up>("window.__scenes.state()"), held = await tab.eval<number>("fleetCommander.state().battle.t");
  expect(up.scene).toMatch(/^live-\d+-(lost|mine|charge|crippled)$/);
  // It runs on its own clock while the battle, running again, does not tick.
  await tab.eval("(fleetCommander.pause(false), 0)");
  await waitFor(tab, "the film playing on", `(window.__scenes.state().t ?? 0) > ${(up.t ?? 0) + 0.5}`, 30_000);
  expect(await tab.eval<number>("fleetCommander.state().battle.t")).toBe(held);
  // The picture is a picture: not one flat colour.
  const { data } = await tab.call<{ data: string }>("Page.captureScreenshot", { format: "png" });
  expect(data.length).toBeGreaterThan(60_000);
  // F goes back to the flagship and picks her: the film goes, and the key does that.
  await tab.eval("(fleetCommander.pause(true), fleetCommander.select(), 0)");
  await tab.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "f", code: "KeyF", windowsVirtualKeyCode: 70 });
  await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "f", code: "KeyF", windowsVirtualKeyCode: 70 });
  await waitFor(tab, "the film gone", "!window.__scenes.state().scene && document.getElementById('story').hidden", 5000);
  expect(await tab.eval<number>("fleetCommander.state().battle.selected.length")).toBe(1);
  expect(tab.noise.filter((l) => /set piece|shader|WebGL/i.test(l))).toEqual([]);
});
