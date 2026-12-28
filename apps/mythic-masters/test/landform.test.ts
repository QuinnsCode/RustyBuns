// The landforms (src/world/landform.ts, #8230): they stand on the ground every save knows without moving, drowning or
// walling off any of it, and you can climb one of the high places in the running game and be told where the trail goes.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { ALL } from "../src/world/poi.ts";
import { pointAt, TRAILS, WORLD } from "../src/world/trail.ts";
import { densOf } from "../src/world/tracks.ts";
import { newJourney } from "../src/journey.ts";
import { ARCHES, feetOf, FORMS, GIANTS, GREATS, inGreat, LAKES, landscape, LANDFORM, LOOKOUTS, offTrail } from "../src/world/landform.ts";
import { REGIONS } from "../src/regions.ts";
import { toWater } from "../src/world/flora.ts";
import { arenaOf, dry, heightAt, onLake, ownerAt, pace, riverAt, waterAt, type World } from "../src/world/world.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

const plain: World = { ...WORLD, land: undefined }, land = landscape({ ...WORLD });

test("every trail is as easy to walk as it was, and every place on it is dry and level", () => {
  for (const t of TRAILS.values()) {
    const climb = (w: World) => { let most = 0, last = NaN; for (let s = 0; s <= t.length; s += 4) { const p = pointAt(t, s), y = heightAt(w, p.x, p.z); if (s) most = Math.max(most, Math.abs(y - last) / 4); last = y; } return most; };
    expect([t.n, climb(land) <= climb(plain) + 0.05]).toEqual([t.n, true]);
    for (let s = 0; s < t.length; s += 10) { const p = pointAt(t, s); if (dry(plain, p.x, p.z)) expect(dry(land, p.x, p.z)).toBe(true); }
  }
  for (const p of ALL) {
    expect([p.id, dry(land, p.x, p.z)]).toEqual([p.id, true]);
    expect([p.id, Math.abs(LANDFORM.rise(p.x + 6, p.z) - LANDFORM.rise(p.x - 6, p.z)) < 1.5]).toEqual([p.id, true]);
  }
});

test("nothing is a wall: the land has no breaks in it, and the steepest cliff is a slow climb", () => {
  for (const [n, g] of GIANTS) for (let a = 0; a < 12; a++) {
    let last = NaN;
    for (let d = 0; d < 1600; d++) { const y = LANDFORM.rise(g.x + Math.cos(a * 0.524) * d, g.z + Math.sin(a * 0.524) * d); if (d) expect([n, a, d, Math.abs(y - last) < 25]).toEqual([n, a, d, true]); last = y; }
  }
  expect(pace(5, 0, 20)).toMatchObject({ gait: "climb" });
  expect(pace(5, 0, 20).v).toBeGreaterThan(0.5);
  expect(pace(5, 0, 0.5)).toEqual({ v: 5, gait: "walk" });
});

test("from the trail something huge stands far off; lakes hold water, clear of the trail; arches stand on dry land", () => {
  for (const t of TRAILS.values()) {
    const g = GIANTS.get(t.n)!, up = t.stones.map((s) => (heightAt(land, g.x, g.z) - heightAt(land, s.x, s.z)) / Math.hypot(g.x - s.x, g.z - s.z));
    // The bayou stays low, and the pines nearly so; everywhere else it is over 5 degrees high from most of the trail.
    expect([t.n, up.filter((v) => v > (t.n === 7 ? 0.015 : t.n === 1 ? 0.03 : 0.09)).length >= 6]).toEqual([t.n, true]);
  }
  expect(LAKES.length).toBeGreaterThan(20);
  for (const l of LAKES) {
    expect(offTrail(ownerAt(l.x, l.z), l.x, l.z)).toBeGreaterThan(l.r + 100);
    expect(heightAt(land, l.x + l.r * 0.6, l.z)).toBeLessThan(l.level);
    for (let a = 0; a < 12; a++) { const x = l.x + Math.cos(a) * l.r * 1.08, z = l.z + Math.sin(a) * l.r * 1.08; expect(onLake(l, x, z)).toBe(false); expect(heightAt(land, x, z)).toBeGreaterThan(l.level); }
  }
  for (const f of ARCHES.flatMap(feetOf)) expect(dry(land, f.x, f.z)).toBe(true);
});

test("a region with no trail yet shows its huge thing from its arena, over open ground", () => {
  for (const g of REGIONS.filter((r) => FORMS[r.n] && !TRAILS.has(r.n))) {
    const a = arenaOf(g), t = GIANTS.get(g.n)!, d = Math.hypot(t.x - a.x, t.z - a.z), eye = heightAt(land, a.x, a.z) + 5, top = (heightAt(land, t.x, t.z) - eye) / d;
    expect([g.n, top > 0.09]).toEqual([g.n, true]);
    for (let s = 40; s < d - t.r; s += 20) { const u = s / d; expect([g.n, s, (heightAt(land, a.x + (t.x - a.x) * u, a.z + (t.z - a.z) * u) - eye) / s < top]).toEqual([g.n, s, true]); }
  }
});

test("the bayou's great cypresses stand along the whole trail, on dry land, off it and off every place", () => {
  const near = TRAILS.get(7)!.stones.filter((s) => GREATS.some((g) => Math.hypot(g.x - s.x, g.z - s.z) < 450));
  expect(near.length).toBeGreaterThanOrEqual(10);
  for (const g of GREATS) { expect(dry(land, g.x, g.z)).toBe(true); expect(offTrail(7, g.x, g.z)).toBeGreaterThan(50); expect(inGreat(g.x, g.z)).toBe(true); }
  for (const p of ALL) expect([p.id, inGreat(p.x, p.z)]).toEqual([p.id, false]);
});

test("a tree on a river bank finds the water its roots hang to", () => {
  const yAt = (x: number, z: number) => heightAt(land, x, z), wAt = (x: number, z: number) => waterAt(land, x, z);
  let banks = 0;
  for (let x = 11000; x < 12600; x += 5) for (let z = 7400; z < 8400; z += 5) {
    const w = toWater(yAt, wAt, x, z);
    if (!w) continue;
    banks++;
    expect(riverAt(x + w.dx * w.far, z + w.dz * w.far)).toBeGreaterThan(0);
    expect(w.level).toBeGreaterThan(yAt(x + w.dx * w.far, z + w.dz * w.far));
  }
  expect(banks).toBeGreaterThan(50);
});

test("asking where a cryptid dens leaves the shared ground plain, so no test hangs on which ran first (#8510)", () => {
  const j = newJourney(["hodag", "squonk", "agropelter"], 1000)!;
  expect(densOf(j, "wampus-cat", 1).length).toBeGreaterThan(0);
  expect(WORLD.land).toBeUndefined();
});

test.skipIf(!chromePath())("walk up a lookout in the Pine Barrens and you are told which way the trail goes on", async () => {
  const l = LOOKOUTS.find((q) => q.n === 1)!, foot = { x: l.x + 24, z: l.z };
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true)");
    expect(await tab.eval<boolean>(`mythicMasters.world.teleport(${foot.x}, ${foot.z})`)).toBe(true);
    await tab.eval(`mythicMasters.world.face(${l.x}, ${l.z})`);
    const low = await tab.eval<number>("mythicMasters.world.landform().rise");
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });
    const top = `(mythicMasters.director.skip(), document.body.textContent.includes(${JSON.stringify(`From ${l.name}: the trail goes on to the`)}))`;
    await waitFor(tab, "the view from the top", top, 60_000, "mythicMasters.world.landform()");
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });
    expect(await tab.eval<number>("mythicMasters.world.landform().rise")).toBeGreaterThan(low + 2);
  } finally {
    chrome.stop(); vite.stop();
  }
});
