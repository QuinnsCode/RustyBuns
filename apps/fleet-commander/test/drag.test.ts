// Drag orders (#6822), through the running page in headless Chrome with a real mouse: drag a wing onto a Lumidian
// ship and it attacks that ship, drag it to open space and it moves there, drag it back to where it began and
// nothing changes. Each drag says what it will order before you let go, and the order shows at once.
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

type Wing = { id: number; side: string; name: string; state: string; x: number; z: number; order: string };
type Ship = { id: number; side: string; kind: string; name: string; x: number; z: number; dead: boolean };
type Battle = { wings: Wing[]; ships: Ship[]; radio: number; drag: string | null };

test("drag a wing onto their ship to attack it, to open space to move, back to the start for nothing", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const battle = () => tab.eval<Battle>("fleetCommander.state().battle");
  const mouse = (type: string, p: { x: number; y: number }) =>
    tab.call("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  /** Press at `a`, move to `b` in steps, and say what the screen shows the drag will order before letting go. */
  const drag = async (a: { x: number; y: number }, b: { x: number; y: number }) => {
    // A slow frame lands between the press and the first move (as on a busy CI runner): still a plain drag, not a held one.
    await mouse("mousePressed", a);
    await Promise.all([tab.eval("(() => { const t = performance.now() + 500; while (performance.now() < t); return 0; })()"), mouse("mouseMoved", { x: a.x + (b.x - a.x) / 10, y: a.y + (b.y - a.y) / 10 })]);
    for (let i = 2; i <= 10; i++) await mouse("mouseMoved", { x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 });
    const shown = (await battle()).drag;
    await mouse("mouseReleased", b);
    return shown;
  };
  const at = (x: number, z: number) => tab.eval<{ x: number; y: number }>(`fleetCommander.screen(${x}, ${z})`);
  /** The camera over both ends of the next drag, so the mouse lands on the table, turned `yaw`. The big map (#6823)
   *  puts their carrier far off: the first drag is made zoomed far out, the view turned. */
  const frame = async (a: { x: number; z: number }, b: { x: number; z: number }, yaw = 0) => {
    await tab.eval(`fleetCommander.camera(${(a.x + b.x) / 2}, ${(a.z + b.z) / 2}, ${Math.hypot(a.x - b.x, a.z - b.z) * 1.4 + 1200}, ${yaw})`);
    await new Promise((r) => setTimeout(r, 300)); // a frame, so the camera is where it was put
  };

  // A quick battle with the wings out of the hangar, held still, and the camera over a wing and their carrier.
  await tab.eval("(fleetCommander.quick(1), fleetCommander.pause(true), fleetCommander.launch(), fleetCommander.run(15), 0)");
  let b = await battle();
  const g = b.wings.find((g) => g.side === "navy" && g.state === "out")!;
  const carrier = b.ships.find((s) => s.side === "rim" && s.kind === "carrier" && !s.dead)!;
  expect(g && carrier).toBeTruthy();
  await frame(g, carrier, 0.7);

  // Onto their carrier: the screen says so before the release, the order is on the radio at once, then it's an attack.
  expect(await drag(await at(g.x, g.z), await at(carrier.x, carrier.z))).toBe(`Attack the ${carrier.name}`);
  b = await battle();
  expect(b.radio).toBe(1);
  b = await tab.eval<Battle>("fleetCommander.run(1.2)");
  expect(b.wings.find((w) => w.id === g.id)!.order).toBe(`attacking ${carrier.name}`);

  // To open space, away from every ship and wing: it moves there.
  let w = b.wings.find((w) => w.id === g.id)!;
  const clear = (p: { x: number; z: number }) => b.ships.every((s) => s.dead || Math.hypot(s.x - p.x, s.z - p.z) > 700) && b.wings.every((o) => o.id === g.id || Math.hypot(o.x - p.x, o.z - p.z) > 450);
  const open = Array.from({ length: 16 }, (_, i) => ({ x: w.x + Math.cos(i * Math.PI / 8) * 600, z: w.z + Math.sin(i * Math.PI / 8) * 600 })).find(clear)!;
  expect(open).toBeTruthy();
  await frame(w, open);
  expect(await drag(await at(w.x, w.z), await at(open.x, open.z))).toBe("Move here");
  b = await tab.eval<Battle>("fleetCommander.run(1.2)");
  w = b.wings.find((w) => w.id === g.id)!;
  expect(w.order).toBe("patrolling");

  // Out and back to where it began: the screen says nothing will happen, and nothing does.
  await frame(w, carrier);
  const start = await at(w.x, w.z), far = await at(carrier.x, carrier.z);
  await Promise.all([mouse("mousePressed", start), mouse("mouseMoved", { x: start.x + (far.x - start.x) / 6, y: start.y + (far.y - start.y) / 6 })]);
  for (let i = 2; i <= 6; i++) await mouse("mouseMoved", { x: start.x + ((far.x - start.x) * i) / 6, y: start.y + ((far.y - start.y) * i) / 6 });
  expect((await battle()).drag).toBe(`Attack the ${carrier.name}`);
  for (let i = 5; i >= 0; i--) await mouse("mouseMoved", { x: start.x + ((far.x - start.x) * i) / 6, y: start.y + ((far.y - start.y) * i) / 6 });
  expect((await battle()).drag).toBe("Let go: no order");
  await mouse("mouseReleased", start);
  b = await battle();
  expect(b.radio).toBe(0);
  expect(b.wings.find((x) => x.id === g.id)!.order).toBe("patrolling");

  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
