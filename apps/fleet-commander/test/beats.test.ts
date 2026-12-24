// The story scenes at their moments, through the running page in headless Chrome (scripts/chrome.ts): opening the
// chase plays the bridge and Esc skips it; a torpedo run that kills a drive plays the drive kill, and the battle
// waits under it. Automation starts with scenes off, so the page is asked for them (?scenes=on).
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

test("a quick battle runs on the bridge's orders: battle stations once the launch has played, and the next turn of the battle holds it", async () => {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  await load(chrome.cdp, tab, `${vite.url}?scenes=on`, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const playing = () => tab.eval<string | null>("fleetCommander.scenes().playing");
  const skip = async (name: string) => {
    await waitFor(tab, name, `window.__scenes.state().scene === "${name}"`);
    await tab.eval(`(document.getElementById("story").click(), 0)`);
    await waitFor(tab, `${name} skipped`, `window.__scenes.state().scene !== "${name}"`, 3000);
  };

  // The first quick battle opens on the carrier's launch; the next one, with that seen, at battle stations.
  await tab.eval("(fleetCommander.quick(1), 0)");
  await skip("launch-reveal");
  await tab.eval("(fleetCommander.quick(2), 0)");
  await skip("orders-open");

  // Launch and go at their first capital ship: the first turn of the battle (shields down, our hull at half or a wing
  // lost) stops the run on its order, and the battle waits under it.
  const rim = await tab.eval<number>(`fleetCommander.launch(), fleetCommander.state().battle.ships.find((s) => s.side === "rim" && s.kind === "carrier").id`);
  await tab.eval(`(fleetCommander.play("torpedo-run", ${rim}), 0)`);
  const t = await tab.eval<number>("fleetCommander.run(400).t");
  await waitFor(tab, "an order scene", `/^orders-(shields|hurt|wing-lost)$/.test(window.__scenes.state().scene ?? "")`);
  expect(await playing()).toMatch(/^orders-(shields|hurt|wing-lost)$/);
  await Bun.sleep(1000); // sleep: proving the battle clock stays frozen under the order scene; nothing happens to wait on
  expect(await tab.eval<number>("fleetCommander.state().battle.t")).toBe(t);
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});

test("the story by system: at Corvanth the flag captain's first question comes ten seconds into the battle, and holds it", async () => {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  await load(chrome.cdp, tab, `${vite.url}?scenes=on`, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const esc = async () => {
    await tab.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  };
  const skip = async (name: string) => {
    await waitFor(tab, name, `window.__scenes.state().scene === "${name}"`);
    await esc();
    await waitFor(tab, `${name} skipped`, `window.__scenes.state().scene !== "${name}"`, 3000);
  };
  /** Retreat from the battle at once: Esc to the menu of the battle, Esc again to the debrief. */
  const retreat = async () => { await huddleOff(tab); await esc(); await esc(); };

  // Two systems on, retreating from each battle at once, so no system's own beat plays before Corvanth's.
  await tab.eval("(fleetCommander.campaign(1), 0)");
  await skip("bridge-establish");
  await tab.eval("(fleetCommander.engage(), 0)");
  await skip("drill-lesson");
  await skip("alkatra");
  await retreat();
  await skip("debrief-lost");
  await tab.eval("(fleetCommander.jump(), fleetCommander.engage(), 0)");
  await skip("byrne");
  await retreat();
  await tab.eval("(fleetCommander.jump(), 0)");
  await skip("director-audience");
  await tab.eval("(fleetCommander.engage(), 0)");
  await skip("leapfrog");
  await skip("corvanth");

  const t = await tab.eval<number>("fleetCommander.run(30).t");
  expect(t).toBeGreaterThanOrEqual(10);
  expect(t).toBeLessThan(11);
  await waitFor(tab, "the flag captain's question", `window.__scenes.state().scene === "corvanth-question"`);
  expect((await tab.eval<{ played: string[] }>("fleetCommander.scenes()")).played).not.toContain("byrne-book");
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});

test("a chase plays its first system's film, and the battle that loses your flagship ends it on our death", async () => {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  await load(chrome.cdp, tab, `${vite.url}?scenes=on`, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);

  // Seed 9, fought with no orders given: the flagship falls at the first system's anchorage. Every scene on the way is skipped.
  await tab.eval("(fleetCommander.campaign(9), 0)");
  const seen: string[] = [];
  for (let i = 0; i < 900 && !seen.includes("our-end"); i++) {
    const at = await tab.eval<{ up: string | null; screen: string; over: boolean }>("(() => { const s = fleetCommander.state(); return { up: s.story.playing, screen: s.screen, over: !!s.chase?.outcome }; })()");
    // A click while a scene loads skips it unseen.
    if (at.up === "loading") await Bun.sleep(30); // sleep: the page is loading a scene; the loop looks again
    else if (at.up) { if (at.up !== seen.at(-1)) seen.push(at.up); if (at.up !== "our-end") await tab.eval(`(document.getElementById("story")?.click(), 0)`); }
    else if (at.over) break;
    else await tab.eval(at.screen === "battle" ? "(fleetCommander.run(30), 0)" : "(fleetCommander.engage(), 0)");
    await tab.eval("new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(0))))");
  }
  expect(seen).toContain("alkatra");
  expect(seen.at(-1)).toBe("our-end");
  expect(await tab.eval<string | null>("fleetCommander.state().chase.outcome")).toBe("lost");
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
