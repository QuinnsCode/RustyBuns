// Earned plays, through the running page in headless Chrome (scripts/chrome.ts): a fresh save has Pincer locked, on
// the Table too; Split Shields won with its own plan opens it, the debrief shows its card, and the Table has it open.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { EARNS, STARTER } from "../src/sim/earned.ts";
import { levelById } from "../src/sim/levels.ts";
import { PLAYS } from "../src/sim/plays.ts";
import { SHAPES } from "../src/sim/shape.ts";
import { TRIGGERS } from "../src/sim/world.ts";

setDefaultTimeout(120_000);

test("every play, shape and press trigger is a starter or opened by exactly one level that exists", () => {
  for (const level of Object.keys(EARNS)) expect([level, !!levelById(level)]).toEqual([level, true]);
  const doors = (k: string, id: string) => Object.values(EARNS).flat().filter((e) => e.k === k && e.id === id).length;
  for (const p of PLAYS) expect([p.id, doors("play", p.id) + Number(STARTER.includes(p.id))]).toEqual([p.id, 1]);
  for (const s of SHAPES) expect([s, doors("shape", s)]).toEqual([s, 1]);
  for (const t of TRIGGERS) expect([t, doors("press", t)]).toEqual([t, 1]);
});

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

test("winning Split Shields opens Pincer: a card on the debrief, open on the Table", async () => {
  const tab = await openTab(chrome.cdp, { w: 1200, h: 800 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  await tab.eval("(localStorage.clear(), 0)");
  type Earned = { plays: string[]; all: boolean };
  type Row = { id: string; locked: boolean };
  const pincerOnTable = async () => (await tab.eval<{ plays: Row[] }>("fleetCommander.table()")).plays.find((p) => p.id === "pincer");

  const fresh = await tab.eval<Earned>("fleetCommander.earned()");
  expect(fresh.plays.sort()).toEqual(["recall", "screen", "torpedo-run", "zone"]);
  expect(await pincerOnTable()).toEqual({ id: "pincer", locked: true });

  // The level lends what it teaches: its Pincer button is up while you fight it.
  await tab.eval(`(fleetCommander.level("split-shields", 1), 0)`);
  expect(await tab.eval<boolean>(`!!document.querySelector('#plays [data-play="pincer"]')`)).toBe(true);
  const outcome = await tab.eval<string | null>("fleetCommander.run(300, true).outcome");
  expect(outcome).toBe("win");
  await waitFor(tab, "the debrief", `fleetCommander.state().screen === "report"`, 10_000);
  expect(await tab.eval<string[]>(`[...document.querySelectorAll("#earned [data-earn]")].map((e) => e.dataset.earn)`)).toEqual(["pincer"]);

  expect((await tab.eval<Earned>("fleetCommander.earned()")).plays).toContain("pincer");
  expect(await pincerOnTable()).toEqual({ id: "pincer", locked: false });
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
