// The anomalies through the running page in headless Chrome: a contact is unknown until a Scob built on the flagship's
// yard flies out and reads it, its salvage comes aboard, and a flare is counted down on the HUD and then blinds you.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, until, waitFor } from "../../../scripts/chrome.ts";
import { FLARE, SALVAGE } from "../src/sim/anomalies.ts";
import { YARD } from "../src/sim/world.ts";

setDefaultTimeout(120_000); // slow: vite serves the game cold in headless Chrome

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

type Contact = { kind: string | null; nature: string | null; x: number; z: number; taken: string | null };
type Battle = { supply: number; ground: { anomalies: Contact[] }; wings: { id: number; side: string; role: string }[]; ships: { id: number; side: string }[] };

test("a Scob reads a contact and brings its salvage in, and a flare is counted down before it blinds the table", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const battle = () => tab.eval<Battle>("fleetCommander.state().battle"), run = (s: number) => tab.eval(`(fleetCommander.run(${s}), 0)`);
  // Seed 14 lays a nebula with salvage in it, a storm and a black hole.
  await tab.eval("(fleetCommander.scenes(false), fleetCommander.quick(14), fleetCommander.pause(true), fleetCommander.queue('scout'), 0)");
  const start = await battle();
  expect(start.ground.anomalies.map((a) => a.kind)).toEqual([null, null, null]);
  await run(YARD.scout.time + 1);
  const scob = (await battle()).wings.find((g) => g.side === "navy" && g.role === "scout")!, at = start.ground.anomalies[0]!;
  await tab.eval(`(fleetCommander.select(${scob.id}), fleetCommander.orderAt(${at.x}, ${at.z}), 0)`);
  const contact = "fleetCommander.state().battle.ground.anomalies[0]";
  await until(tab, `(fleetCommander.run(2), !!${contact}.kind)`, "the Scob to read it");
  const read = await battle();
  expect(read.ground.anomalies[0]).toMatchObject({ kind: "nebula", nature: "salvage", taken: null });
  await until(tab, `(fleetCommander.run(2), !!${contact}.taken)`, "the salvage aboard");
  const after = await battle();
  expect([after.ground.anomalies[0]!.taken, after.supply - read.supply]).toEqual(["navy", SALVAGE.supply]);

  // Seed 1's sun: once you have read it, ten seconds' warning, then nothing of theirs is on the table.
  await tab.eval("(fleetCommander.quick(1), fleetCommander.pause(true), fleetCommander.read(), 0)");
  const chip = (cls: string) => tab.eval<string>(`document.querySelector("#jump .odd.${cls}")?.textContent ?? ""`);
  await until(tab, `!!document.querySelector("#jump .odd.warn") || (fleetCommander.run(1), false)`, "the flare's warning", 60_000, 200);
  expect(await chip("warn")).toContain("Flare in");
  await run(FLARE.warn + 1);
  await waitFor(tab, "the blind chip", "document.querySelector('#jump .odd.bad')?.textContent.includes('Sensors blind')", 10_000);
  expect(await tab.eval<number>("fleetCommander.state().battle.ground.hidden.theirs")).toBeGreaterThan(0);
});
