// Your career through the running page in headless Chrome (scripts/chrome.ts): a new chase's first battle opens on
// the drill instructor's lesson and its debrief says Recruit; two systems on, the first battle is the leapfrog, and the
// debrief's rank and uniform have changed. Automation starts with scenes off, so the page is asked for them.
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

test("the chase opens your career on the drill lesson, and two systems on you leapfrog your instructor in a new uniform", async () => {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  await load(chrome.cdp, tab, `${vite.url}?scenes=on`, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const press = async (key: string, code: string, vk: number) => {
    await tab.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, windowsVirtualKeyCode: vk });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
  };
  const esc = () => press("Escape", "Escape", 27);
  /** Wait for `scene` to come up, then skip it. */
  const skip = async (scene: string) => {
    await waitFor(tab, scene, `window.__scenes.state().scene === ${JSON.stringify(scene)}`);
    await esc();
    await waitFor(tab, `${scene} skipped`, "!window.__scenes.state().scene", 3000);
  };
  /** Fight the chase's next battle, retreat at once, and read the debrief's rank line. */
  const retreat = async () => {
    // A Chase phase opens on the huddle (#7707) on a drawn frame once its scenes are done, and Esc waves that off
    // first: wait a moment for it, wave it off, then leave.
    const up = await tab.eval<boolean>(`new Promise((done) => { const t0 = performance.now(); const look = () => { const open = !document.getElementById("huddle").hidden; if (open || performance.now() - t0 > 3000) done(open); else setTimeout(look, 50); }; look(); })`);
    if (up) {
      await esc();
      await waitFor(tab, "the huddle waved off", "document.getElementById('huddle').hidden", 3000);
    }
    await esc();
    await esc();
    expect(await tab.eval<string>("fleetCommander.state().screen")).toBe("report");
    return tab.eval<string>(`document.getElementById("report-rank").textContent`);
  };

  await tab.eval("(fleetCommander.campaign(1), 0)");
  await skip("bridge-establish");
  await tab.eval("(fleetCommander.engage(), 0)");
  await skip("drill-lesson");
  const recruit = await retreat();
  expect(recruit).toContain("Recruit");
  expect(recruit).toContain("recruit fatigues");
  // The first lost battle's debrief carries the Commander's order (once a run); a scene still up when the next battle
  // starts would hold that battle's own.
  await skip("debrief-lost");

  await tab.eval("(fleetCommander.jump(), fleetCommander.engage(), 0)");
  expect((await tab.eval<{ played: string[] }>("fleetCommander.scenes()")).played).not.toContain("leapfrog");
  // A battle no other scene opens on opens at battle stations.
  await skip("orders-open");
  await retreat();
  await tab.eval("(fleetCommander.jump(), 0)");
  await skip("director-audience");
  await tab.eval("(fleetCommander.engage(), 0)");
  await skip("leapfrog");
  const engineer = await retreat();
  expect(engineer).toContain("Instructor in training");
  expect(engineer).toContain("combat engineer");
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
