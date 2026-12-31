// The pens under the caves (#7701, src/under-roads.ts). One journey through region 2's cave on the keys: off the ledge at
// the bottom Foreman Grist's crew stops you before a full pen; you fight both of their creatures, and you are back down
// there with the pen open and Burr by the cache.
import { expect, setDefaultTimeout, test } from "bun:test";
import { loadJourney, newJourney, STARTERS } from "../src/journey.ts";
import { crewOf, HELD, penFought, readCrews } from "../src/under-roads.ts";
import { caveOf } from "../src/world/caves.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then a cave is walked in real time in headless Chrome

test("a being held sacred is never penned nor fielded, and only a win opens a pen", () => {
  const crew = crewOf(2)!, j = newJourney(STARTERS.slice(0, 3))!;
  for (const bad of [{ ...crew, pen: ["skinwalker"] }, { ...crew, team: ["skinwalker"] }]) expect(() => readCrews({ crews: [bad] })).toThrow("held sacred");
  expect(() => readCrews({ crews: [crew, crew] })).toThrow("one crew a cave");
  expect(HELD.every((n) => !!caveOf(n)?.pen)).toBe(true);
  expect([penFought(j, crew, false), j.pens]).toEqual([crew.lost, undefined]);
  expect([penFought(j, crew, true), loadJourney(JSON.stringify(j))?.pens]).toEqual([crew.won, { 2: 1 }]);
});

test.skipIf(!chromePath())("region 2's cave: down to the crew, their team beaten, the pen open and Burr by the cache", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true), crew = crewOf(2)!, cave = caveOf(2)!;
    const quiet = "mythicMasters.world.peace(true), mythicMasters.book.close(), mythicMasters.director.skip()";
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval("mythicMasters.journey.clearTo(1, 10); mythicMasters.journey.clearTo(2, 10)");
    await waitFor(tab, "in the coal seam", `(${quiet}, mythicMasters.world.enterCave("${cave.id}"))`, 30_000);
    // from the last chamber but one, along the ledge and off its end, holding the forward key
    const drop = cave.tunnels.find((t) => t.kind === "drop")!, deep = cave.chambers.at(-1)!;
    expect(await tab.eval<unknown>(`(async () => {
      const w = mythicMasters.world, key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyW", key: "w", bubbles: true })), end = Date.now() + 60000;
      w.standCave(${drop.pts[0]!.x}, ${drop.pts[0]!.z}); key("keydown");
      for (const p of ${JSON.stringify([drop.pts[1], { x: deep.x, z: deep.z }])}) for (;;) {
        const s = w.state().cave; if (!s || mythicMasters.pens.state().sheet || Date.now() > end || Math.hypot(p.x - s.x, p.z - s.z) < 0.4) break;
        ${quiet}; w.faceCave(p.x, p.z); await new Promise(requestAnimationFrame);
      }
      key("keyup"); const s = mythicMasters.pens.state(); return { who: s.sheet?.who, said: s.sheet?.said, here: s.here.length, chamber: w.state().cave?.chamber };
    })()`)).toEqual({ who: `${crew.leader}, ${crew.crew}`, said: [crew.hail], here: 3, chamber: cave.chambers.length - 1 });

    await tab.eval("document.querySelector('#factionTalk [data-fight]').click()");
    for (const id of crew.team) {
      await waitFor(tab, `${id} beaten`, `(${quiet}, mythicMasters.journey.trip()?.foe.id === "${id}" && (mythicMasters.journey.wear(0, 1), /is beaten/.test(document.querySelector("#result")?.textContent ?? "")))`, 40_000);
      await tab.eval("document.querySelector('#back').click(); document.querySelector('#result').textContent = ''");
    }
    await waitFor(tab, "back at the bottom, Burr there", `(${quiet}, mythicMasters.pens.state().here.map((f) => f.name).join() === "${crew.kin}")`, 20_000);
    expect(await tab.eval<number>("mythicMasters.world.state().cave.chamber")).toBe(cave.chambers.length - 1);
    // nobody to fight a second time: the Underkin have the floor
    await tab.eval(`mythicMasters.world.standCave(${cave.pen!.kin.x}, ${cave.pen!.kin.z})`);
    await waitFor(tab, "Burr's word", `mythicMasters.pens.state().sheet?.said[0] === ${JSON.stringify(crew.thanks)}`, 10_000);
    expect(await tab.eval<unknown>("[mythicMasters.pens.state().sheet.team, mythicMasters.pens.state().kept]")).toEqual([null, { 2: 1 }]);
  } finally {
    chrome.stop(); vite.stop();
  }
});
