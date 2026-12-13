// The yards (#7705), through the running page in headless Chrome: pick the flagship, press 2 and a Maul wing goes on
// its queue, paid in supply; its ring shows on the flagship's card; after its build time it waits on deck.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { YARD } from "../src/sim/world.ts";

setDefaultTimeout(120_000); // slow: vite serves the game cold in headless Chrome

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

type ShipRow = { id: number; side: string; name: string; queue: { role: string; left: number }[] };
type WingRow = { id: number; side: string; role: string; order: string };
type Battle = { supply: number; ships: ShipRow[]; wings: WingRow[] };

test("queue a Maul wing on the flagship: supply drops, its ring shows, and it is on deck after its build time", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  await tab.eval("(fleetCommander.scenes(false), fleetCommander.quick(1), fleetCommander.pause(true), 0)");
  const battle = () => tab.eval<Battle>("fleetCommander.state().battle");
  const start = await battle();
  const fl = start.ships.find((s) => s.side === "navy" && s.name === "Relentless")!;
  const maulsBefore = start.wings.filter((g) => g.side === "navy" && g.role === "bomber").map((g) => g.id);
  expect(start.supply).toBeGreaterThanOrEqual(YARD.bomber.cost);

  // With the flagship picked on its own, 2 is a Maul on its yard, not the second row of the roster.
  await tab.eval(`(fleetCommander.select(${fl.id}), 0)`);
  for (const type of ["keyDown", "keyUp"] as const) await tab.call("Input.dispatchKeyEvent", { type, key: "2", code: "Digit2", text: type === "keyDown" ? "2" : undefined });
  const queued = await battle();
  expect(queued.supply).toBe(start.supply - YARD.bomber.cost);
  expect(queued.ships.find((s) => s.id === fl.id)!.queue.map((b) => b.role)).toEqual(["bomber"]);
  await waitFor(tab, "the queue's ring on the flagship's card", "!!document.querySelector('#roster .yard .yq')", 10_000);

  await tab.eval(`(fleetCommander.run(${YARD.bomber.time + 1}), 0)`);
  const built = await battle();
  expect(built.ships.find((s) => s.id === fl.id)!.queue).toEqual([]);
  const fresh = built.wings.filter((g) => g.side === "navy" && g.role === "bomber" && !maulsBefore.includes(g.id));
  expect(fresh.map((g) => g.order)).toEqual(["on deck"]);
});
