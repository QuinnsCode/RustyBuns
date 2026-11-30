// The story scenes at their moments, through the running page in headless Chrome (scripts/chrome.ts): opening the
// chase plays the bridge and Esc skips it; a torpedo run that kills a drive plays the drive kill, and the battle
// waits under it. Automation starts with scenes off, so the page is asked for them (?scenes=on).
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

interface Story { on: boolean; played: string[]; playing: string | null }

test("the chase opens on the bridge scene, Esc skips it, and the first drive kill plays its scene with the battle held", async () => {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  await load(chrome.cdp, tab, `${vite.url}?scenes=on`, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const story = () => tab.eval<Story>("fleetCommander.scenes()");

  await tab.eval("(fleetCommander.campaign(1), 0)");
  await waitFor(tab, "the bridge scene", `window.__scenes.state().scene === "bridge-establish"`);
  expect((await story()).played).toEqual(["bridge-establish"]);
  await tab.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor(tab, "the skip", "!window.__scenes.state().scene", 3000);
  // The key was the scene's: the chase screen didn't hear it as "back to the menu".
  expect(await tab.eval<string>("fleetCommander.state().screen")).toBe("sector");

  // A carrier battle opens on her launch; a click skips that one.
  await tab.eval(`(fleetCommander.level("torpedo-run", 1), 0)`);
  await waitFor(tab, "the launch scene", `window.__scenes.state().scene === "launch-reveal"`);
  await tab.eval(`(document.getElementById("story").click(), 0)`);
  await waitFor(tab, "the click skip", "!window.__scenes.state().scene", 3000);

  // The stern torpedo run (test/takedown.test.ts) kills the drive; the run stops where the scene starts.
  const rim = await tab.eval<number>(`fleetCommander.run(6), fleetCommander.state().battle.ships.find((s) => s.side === "rim").id`);
  await tab.eval(`(fleetCommander.play("hammer-anvil", ${rim}), 0)`);
  const at = await tab.eval<{ t: number; drive: number }>(`(() => { const b = fleetCommander.run(120); return { t: b.t, drive: b.ships.find((s) => s.id === ${rim}).core.drive }; })()`);
  expect(at.drive).toBe(0);
  expect((await story()).played).toContain("drive-kill");
  await waitFor(tab, "the drive kill scene", `window.__scenes.state().scene === "drive-kill"`);
  // Held: a second of real time under the scene moves the battle not at all.
  await Bun.sleep(1000);
  expect(await tab.eval<number>("fleetCommander.state().battle.t")).toBe(at.t);
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
