// Region 1's dungeon through the running game (src/world/locks.ts, #8228): walk up to the Jersey Devil's lair and you go
// down into the cedar works, not into the fight. Walked with the keys all the way: every wheel, the log, the chimney; its
// last door is the lair's, and the fight starts. The first time down, the film of the way in plays (#8258), and a key skips
// it. Back in the world the way is open: walking up again is the fight itself.
import { expect, setDefaultTimeout, test } from "bun:test";
import { mythicOf } from "../src/journey.ts";
import { REGIONS } from "../src/regions.ts";
import { arenaOf } from "../src/world/world.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(240_000); // slow: vite serves the game cold, then about 200 m of dungeon is walked in real time in headless Chrome

/** Runs in the page: holds the keys and turns toward one spot after another, by the dungeon's own shortest way (`state().lock.way`). */
const WALK = `(async () => {
  const w = mythicMasters.world, key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  const frame = () => new Promise(requestAnimationFrame), end = Date.now() + 170000, used = [];
  const go = async (p, near) => { for (;;) { const s = w.state()?.lock; if (!s || Date.now() > end) return false; if (Math.hypot(p.x - s.x, p.z - s.z) < near) return true; w.faceLock(p.x, p.z); await frame(); } };
  key("keydown", "ShiftLeft"); key("keydown", "KeyW");
  try {
    for (;;) {
      const s = w.state()?.lock;
      if (!s || Date.now() > end) break;
      const mid = s.rooms[Math.max(0, s.room)], m = s.way?.[0];
      if (!await go(mid, 0.5)) break;
      if (!m) { await go(s.door, 0.4); continue; }
      if (m.wait) { key("keyup", "KeyW"); const was = JSON.stringify(s.state); while (w.state()?.lock && JSON.stringify(w.state().lock.state) === was && Date.now() < end) await frame(); key("keydown", "KeyW"); continue; }
      if (m.use) { used.push(m.use); await go(m, 1); await go(mid, 0.5); }
      else for (const p of [...m.by, s.rooms[m.walk]]) if (!await go(p, 0.5)) break;
    }
  } finally { key("keyup", "KeyW"); key("keyup", "ShiftLeft"); }
  return used;
})()`;
/** Runs in the page: from a few metres down the trail, walks at the lair until something other than the open ground is up. */
const APPROACH = `(async () => {
  const w = mythicMasters.world, a = ${JSON.stringify(arenaOf(REGIONS[0]!))}, key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyW", key: "w", bubbles: true }));
  w.peace(true); w.teleport(a.x + 9.5, a.z); mythicMasters.director.cut();
  key("keydown");
  for (let i = 0; i < 1500 && w.state() && !w.state().lock && !mythicMasters.journey.trip(); i++) { w.face(a.x, a.z); if (i % 20 === 0) mythicMasters.director.cut(); await new Promise(requestAnimationFrame); }
  key("keyup");
  return { lock: w.state()?.lock?.n ?? null, foe: mythicMasters.journey.trip()?.foe.id ?? null };
})()`;

test.skipIf(!chromePath())("the way to the Jersey Devil is the cedar works, once", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    // the lair opens only once the region's case is solved (#8224)
    await tab.eval("mythicMasters.journey.clearTo(1, 10); mythicMasters.cases.solve(1)");
    await waitFor(tab, "the cedar works' set", "mythicMasters.films.state().ready === 'cedar-works'", 90_000);
    expect(await tab.eval<unknown>(APPROACH)).toEqual({ lock: 1, foe: null });
    await waitFor(tab, "the film of the way in", "mythicMasters.films.state().playing?.id === 'cedar-works'", 10_000);
    await tab.eval("dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j', bubbles: true }))");
    await waitFor(tab, "the film to end", "mythicMasters.films.state().playing === null", 10_000);
    expect(await tab.eval<number>("mythicMasters.world.state().lock?.n")).toBe(1);

    const used = await tab.eval<string[]>(WALK);
    expect(used).toContain("bellows");
    expect(new Set(used).size).toBeGreaterThanOrEqual(5);
    await waitFor(tab, "the fight behind its door", "mythicMasters.journey.trip()?.foe.id === 'jersey-devil'", 10_000);
    expect(await tab.eval<unknown>("mythicMasters.journey.state().locks")).toEqual({ 1: 1 });

    await tab.eval("mythicMasters.world.enter()");
    await waitFor(tab, "the world again", "!!mythicMasters.world.state() && !mythicMasters.journey.trip()", 10_000);
    expect(await tab.eval<unknown>(APPROACH)).toEqual({ lock: null, foe: "jersey-devil" });
  } finally {
    chrome.stop(); vite.stop();
  }
});

test.skipIf(!chromePath())("the lairs of regions 2 to 8 are walked with the keys too, each to its own fight", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    // two pages at once, each with its own save. Walked one by one on a Mac, 2 to 8 took 31, 44, 46, 93, 35, 29 and 44 s
    await Promise.all([[2, 3, 4, 6], [5, 7, 8]].map(async (regions) => {
      const tab = await openTab(chrome.cdp, { w: 640, h: 400 }, false, true);
      await load(chrome.cdp, tab, new URL("/?world=1&a=jackalope&draw=0&quality=low", vite.url).href, 3000);
      await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
      for (const n of regions) {
        // as for region 1: until its case is solved a lair is empty, and its door leads to no fight (#8224)
        await tab.eval(`mythicMasters.cases.solve(${n})`);
        await waitFor(tab, `region ${n}'s dungeon`, `(mythicMasters.director.cut(), mythicMasters.world.peace(true), mythicMasters.world.state()?.lock || mythicMasters.world.enterLock(${n}), mythicMasters.world.state()?.lock?.n === ${n})`, 30_000);
        // watched, not awaited: one call to the page may take 60 s, and region 5 waits longer than that for its tides
        await tab.eval(`window.walked = false; void ${WALK}.then(() => { window.walked = true; })`);
        await waitFor(tab, `the walk through region ${n}`, "window.walked", 170_000, "mythicMasters.world.state()?.lock");
        await waitFor(tab, `the fight behind region ${n}'s door`, `mythicMasters.journey.trip()?.foe.id === "${mythicOf(REGIONS[n - 1]!).id}"`, 10_000, "mythicMasters.world.state()?.lock");
        await tab.eval("mythicMasters.world.enter()");
        await waitFor(tab, "the world again", "!!mythicMasters.world.state() && !mythicMasters.journey.trip()", 10_000);
      }
    }));
  } finally {
    chrome.stop(); vite.stop();
  }
}, 300_000); // slow: seven dungeons walked in real time, 321 s of walking shared by two pages
