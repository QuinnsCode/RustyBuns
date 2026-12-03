// The view over a big battle (#6823), through the running page in headless Chrome: zoomed all the way out the whole
// battle is on one screen and every hull is an icon; zoomed in on the flagship it is its model. The middle button
// dragged sideways turns the view, and the arrow keys then pan along the screen. A click on the minimap looks there.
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

type Ship = { id: number; side: string; kind: string; x: number; z: number; dead: boolean };
type View = { x: number; z: number; dist: number; yaw: number; most: number; models: number; icons: number; craftDots: boolean; dots: number };
type State = { view: View; battle: { ships: Ship[]; planet: { name: string } } };

test("zoom out to the whole battle in icons, in to a model, turn and pan the view, look from the minimap", async () => {
  const W = 1100, H = 760;
  const tab = await openTab(chrome.cdp, { w: W, h: H });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const state = () => tab.eval<State>("fleetCommander.state()");
  // Until the game has drawn a frame: what it draws (icons or models) is counted on a frame, and a slow runner may
  // draw none for a while (#6971). The game's own frame runs first in each, so two of ours are after one of its.
  const settle = () => tab.eval("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(0))))");
  await tab.eval("(fleetCommander.quick(1), fleetCommander.pause(true), fleetCommander.launch(), fleetCommander.run(15), 0)");
  const ships = (await state()).battle.ships.filter((s) => !s.dead);
  const xs = ships.map((s) => s.x), zs = ships.map((s) => s.z);
  const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };

  // All the way out: every hull is on the screen, nearly all of them icons (only the biggest may keep a model), and
  // the craft are dots.
  await tab.eval(`fleetCommander.camera(${mid.x}, ${mid.z}, 1e9, 0)`);
  await settle();
  let s = await state();
  expect(s.view.dist).toBe(s.view.most);
  for (const sh of ships) {
    const p = await tab.eval<{ x: number; y: number }>(`fleetCommander.screen(${sh.x}, ${sh.z})`);
    expect(p.x > 0 && p.x < W && p.y > 0 && p.y < H).toBe(true);
  }
  expect(s.view.icons + s.view.models).toBe(ships.length);
  expect(s.view.icons).toBeGreaterThan(ships.length * 0.8);
  expect(s.view.craftDots).toBe(true);

  // All the way in on the flagship: its model, not its icon.
  const fl = ships.find((x) => x.side === "navy" && (x.kind === "destroyer" || x.kind === "dreadnought"))!;
  await tab.eval(`fleetCommander.camera(${fl.x}, ${fl.z}, 1, 0)`);
  await settle();
  s = await state();
  expect(s.view.dist).toBe(500);
  expect(s.view.models).toBeGreaterThan(0);
  expect(s.view.icons).toBeLessThan(ships.length);

  // The middle button dragged sideways turns the view; the right arrow then pans to the screen's right, turned too.
  await tab.eval(`fleetCommander.camera(${fl.x}, ${fl.z}, 3000, 0)`);
  const mouse = (type: string, x: number, buttons: number) => tab.call("Input.dispatchMouseEvent", { type, x, y: H / 2, button: "middle", buttons, clickCount: 1 });
  await mouse("mousePressed", 500, 4);
  for (let i = 1; i <= 8; i++) await mouse("mouseMoved", 500 + i * 15, 4);
  await mouse("mouseReleased", 620, 0);
  s = await state();
  expect(Math.abs(s.view.yaw)).toBeGreaterThan(0.3);
  const before = s.view;
  await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await settle();
  await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  s = await state();
  const moved = { x: s.view.x - before.x, z: s.view.z - before.z }, len = Math.hypot(moved.x, moved.z);
  expect(len).toBeGreaterThan(50);
  // Along the screen's right as the view is turned: (cos yaw, sin yaw) on the table.
  expect((moved.x * Math.cos(before.yaw) + moved.z * Math.sin(before.yaw)) / len).toBeGreaterThan(0.95);

  // A click on the minimap looks there: its right side is further toward their planet than its left.
  const mm = await tab.eval<{ x: number; y: number; w: number; h: number }>("(() => { const r = document.getElementById('minimap').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()");
  expect(mm.w).toBeGreaterThan(0);
  const click = async (fx: number) => {
    const p = { x: mm.x + mm.w * fx, y: mm.y + mm.h / 2, button: "left", clickCount: 1 };
    await tab.call("Input.dispatchMouseEvent", { ...p, type: "mousePressed", buttons: 1 });
    await tab.call("Input.dispatchMouseEvent", { ...p, type: "mouseReleased", buttons: 0 });
    await settle();
    return (await state()).view.x;
  };
  const left = await click(0.15), right = await click(0.85);
  expect(right - left).toBeGreaterThan(8000);

  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
