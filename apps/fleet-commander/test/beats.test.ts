// The story scenes at their moments, through the running page in headless Chrome (scripts/chrome.ts): opening the
// chase plays the bridge and Esc skips it; a torpedo run that kills a drive plays the drive kill, and the battle
// waits under it. Automation starts with scenes off, so the page is asked for them (?scenes=on).
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, type Tab, waitFor } from "../../../scripts/chrome.ts";
import { CORE, CORE_PHASES } from "../src/chase/campaign.ts";
import { huddleOff } from "./huddle-off.ts";

setDefaultTimeout(120_000);

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

interface Story { on: boolean; played: string[]; playing: string | null }

/** Put a chase player on the page and answer the call that takes one step a look, true once `done` holds (`up` is the
 *  scene that is up, `s` the state). A step skips the scene that is up (a click while one loads would skip it unseen),
 *  fights on, or engages; the Director's order at the Core is answered with `pass`. window.__seen lists the scenes seen. */
async function stepper(tab: Tab, done: string, pass: "refuse" | "cover" = "refuse") {
  await tab.eval(`(window.__seen = [], window.__step = async () => {
    const s = fleetCommander.state(), up = s.story.playing;
    if (up && up !== "loading" && up !== window.__seen.at(-1)) window.__seen.push(up);
    if (${done}) return true;
    if (up && up !== "loading") document.getElementById("story").click();
    else if (!up && !s.chase.outcome) { if (s.screen === "battle") { fleetCommander.pass("${pass}"); fleetCommander.run(30); } else fleetCommander.engage(); }
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    return false;
  }, 0)`);
  return "window.__step()";
}

/** A new chase set down at the Core's last battle, its record clean. state().chase is the page's own chase, so this is
 *  the test's hand on it: the game has no such door, and a chase fought with no orders never gets here. */
const atTheDirector = (tab: Tab) => tab.eval(`(Object.assign(fleetCommander.campaign(1), { system: ${CORE}, phase: ${CORE_PHASES.indexOf("director")} }), 0)`);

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
  // Which film comes up, not its picture: a small window is quick to draw in software.
  const tab = await openTab(chrome.cdp, { w: 480, h: 320 });
  await load(chrome.cdp, tab, `${vite.url}?scenes=on`, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);

  // Seed 9, fought with no orders given: two battles won, and the flagship falls in the third, at the first system's
  // anchorage. Every scene on the way is skipped. Each battle is waited for by what it leaves behind, so a miss names it.
  await tab.eval("(fleetCommander.campaign(9), 0)");
  const seen: string[] = [];
  for (const [what, done] of [
    ["the first battle won", "s.chase.phase === 1"],
    ["the second battle won", "s.chase.phase === 2"],
    ["the flagship lost", "s.chase.outcome === 'lost'"],
    ["our death", "up === 'our-end'"],
  ] as const) {
    await waitFor(tab, what, await stepper(tab, done), 30_000);
    seen.push(...await tab.eval<string[]>("window.__seen"));
  }
  expect(seen).toContain("alkatra");
  expect(seen.at(-1)).toBe("our-end");
  expect(await tab.eval<string | null>("fleetCommander.state().chase.outcome")).toBe("lost");
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});

test("a chase won at the Core ends on the last order: blamed, that is all; with a clean record, the armada follows", async () => {
  // Which film comes up, not its picture: a small window is quick to draw in software, and both endings share the page.
  const tab = await openTab(chrome.cdp, { w: 480, h: 320 });
  await load(chrome.cdp, tab, `${vite.url}?scenes=on`, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const title = () => tab.eval<string>("document.getElementById('report-title').textContent");

  // Covering the pass and sending nothing to the star side is the slip that earns the blame.
  await atTheDirector(tab);
  await waitFor(tab, "the debrief with every scene done", await stepper(tab, "s.screen === 'report' && !up && !s.story.next.length", "cover"), 60_000);
  expect((await tab.eval<string[]>("window.__seen")).at(-1)).toBe("last-order");
  expect((await tab.eval<Story>("fleetCommander.scenes()")).played).not.toContain("the-armada");
  expect(await title()).toBe("Blamed");

  await atTheDirector(tab);
  await waitFor(tab, "the armada", await stepper(tab, "up === 'the-armada'"), 60_000);
  expect((await tab.eval<string[]>("window.__seen")).slice(-2)).toEqual(["last-order", "the-armada"]);
  expect(await title()).toBe("In command");
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
