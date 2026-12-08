// The roster you can reorder and highlight (#6865), through the running page in headless Chrome with a real mouse:
// drag a row to a new place and it stays there, and its number key follows; click a row and that wing is the one
// picked; Shift-click adds a second.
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

type Row = { id: number; key: string; x: number; y: number };

test("drag a roster row and its number key follows; click a row to pick that wing, Shift-click to add", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  await tab.eval("(fleetCommander.quick(1), fleetCommander.pause(true), 0)");
  const rows = () => tab.eval<Row[]>(`[...document.querySelectorAll("#roster [data-slot]")].map((r) => { const b = r.getBoundingClientRect(); return { id: Number(r.dataset.pick), key: r.querySelector("kbd").textContent, x: b.x + b.width / 2, y: b.y + b.height / 2 }; })`);
  const picked = () => tab.eval<number[]>("fleetCommander.state().battle.selected");
  const settle = () => new Promise((r) => setTimeout(r, 300)); // a HUD redraw
  const mouse = (type: string, p: { x: number; y: number }, modifiers = 0) =>
    tab.call("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, modifiers, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const click = async (p: { x: number; y: number }, modifiers = 0) => { await mouse("mousePressed", p, modifiers); await mouse("mouseReleased", p, modifiers); await settle(); };
  const key = async (k: string) => {
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: k, text: k, code: `Digit${k}` });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: k, code: `Digit${k}` });
    await settle();
  };

  // The HUD draws the roster on a later frame; on a loaded CI box that can take well past one settle (#7463).
  await waitFor(tab, "the roster's rows", `document.querySelectorAll("#roster [data-slot]").length >= 3`, 30_000);
  await settle();
  const before = await rows();
  expect(before.length).toBeGreaterThanOrEqual(3);
  expect(before.map((r) => r.key).slice(0, 3)).toEqual(["1", "2", "3"]);

  // Drag the first row down onto the third: it is third now, and 3 picks it.
  const [a, , c] = before;
  await mouse("mousePressed", a);
  for (let i = 1; i <= 12; i++) await mouse("mouseMoved", { x: a.x, y: a.y + ((c.y - a.y) * i) / 12 });
  await settle();
  await mouse("mouseReleased", c);
  await settle();
  const after = await rows();
  expect(after[2].id).toBe(a.id);
  expect(after[2].key).toBe("3");
  expect(after.map((r) => r.id).sort()).toEqual(before.map((r) => r.id).sort());
  await key("3");
  expect(await picked()).toEqual([a.id]);
  await key("1");
  expect(await picked()).toEqual([before[1].id]);

  // The order holds for the battle, through more redraws.
  await tab.eval("(fleetCommander.run(2), 0)");
  await settle();
  expect((await rows()).map((r) => r.id)).toEqual(after.map((r) => r.id));

  // Click a row: that wing alone is picked, and its row lights. Shift-click another: both.
  const now = await rows();
  await click(now[0]);
  expect(await picked()).toEqual([now[0].id]);
  expect(await tab.eval<boolean>(`document.querySelector('#roster [data-pick="${now[0].id}"]').classList.contains("sel")`)).toBe(true);
  await click(now[1], 8); // Shift
  expect((await picked()).sort()).toEqual([now[0].id, now[1].id].sort());

  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
