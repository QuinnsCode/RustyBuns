import { describe, expect, test } from "bun:test";
import { SECTIONS } from "../src/journey.ts";
import { POIS } from "../src/world/poi.ts";
import { cleared, inBuilding, lineDist, neonHum, PINE_N, PUDDLES, RUTS, SIGHTS } from "../src/world/pines.ts";
import { newTrek, TRAILS, trek } from "../src/world/trail.ts";
import { spawn, type Walker } from "../src/world/world.ts";
import { DAY, weather } from "../src/world/nature.ts";

const trail = TRAILS.get(PINE_N)!;

describe("the Pine Barrens' landmarks", () => {
  test("Batsto, the glassworks, Atsion Lake, the Harrisville ruins, the fire tower, the diner and the bogs stand by their own sections, off the trail and clear of the other places and each other", () => {
    expect(SIGHTS.map((s) => [s.id, s.k])).toEqual([["batsto", 0], ["glassworks", 1], ["atsion", 2], ["harrisville", 3], ["fire-tower", 4], ["diner", 5], ["bogs", 6]]);
    for (const s of SIGHTS) {
      for (const o of SIGHTS) if (o !== s) expect([s.id, o.id, Math.hypot(s.x - o.x, s.z - o.z) > s.r + o.r]).toEqual([s.id, o.id, true]);
      const stone = trail.stones[s.k]!;
      expect([s.id, Math.hypot(s.x - stone.x, s.z - stone.z) < 250]).toEqual([s.id, true]);
      expect([s.id, lineDist(trail.pts, s.x, s.z) > s.r]).toEqual([s.id, true]);
      expect(POIS.get(PINE_N)!.every((p) => Math.hypot(p.x - s.x, p.z - s.z) > s.r)).toBe(true);
      // the trees stand back from it
      expect(cleared(s.x, s.z)).toBe(true);
    }
    expect(cleared(trail.stones[2]!.x, trail.stones[2]!.z)).toBe(false);
    expect(PUDDLES.length).toBeGreaterThan(40);
    // two wheel ruts run the length of the sand road: a stretch every few metres on each side
    expect(RUTS.length).toBeGreaterThan((trail.length / 3) * 1.5);
    // Atsion's white cedars stand round its lake, none in the water
    const atsion = SIGHTS.find((s) => s.id === "atsion")!, lake = atsion.parts.find((p) => p.kind === "lake")!, cedars = atsion.parts.filter((p) => p.kind === "cedar");
    expect(cedars.length).toBeGreaterThan(20);
    const co = Math.cos(lake.yaw), sn = Math.sin(lake.yaw);
    const ring = (p: { x: number; z: number }) => { const dx = p.x - lake.x, dz = p.z - lake.z; return Math.hypot((dx * co - dz * sn) / (lake.w / 2), (dx * sn + dz * co) / (lake.d / 2)); };
    for (const c of cedars) expect(ring(c)).toBeGreaterThan(1);
    // the pitch pines make the skyline across the water: behind the cedars, none on the beach side you look from
    const pitch = atsion.parts.filter((p) => p.kind === "pitch");
    expect(pitch.length).toBeGreaterThan(10);
    for (const p of pitch) { expect(ring(p)).toBeGreaterThan(1.2); expect((p.x - lake.x) * sn + (p.z - lake.z) * co).toBeLessThan(0); }
    // and its sedge lines the waterline, a little in and a little out, all round but the beach
    const sedge = atsion.parts.filter((p) => p.kind === "sedge");
    expect(sedge.length).toBeGreaterThan(60);
    for (const s of sedge) { expect(ring(s)).toBeGreaterThan(0.9); expect(ring(s)).toBeLessThan(1.1); }
  });

  test("the diner's neon hums under its sign and is out of earshot from the road's other sights; the ghost town's pines grow inside its walls", () => {
    const diner = SIGHTS.find((s) => s.id === "diner")!, sign = diner.parts.find((p) => p.kind === "neon")!;
    expect(neonHum(sign.x, sign.z)).toBeGreaterThan(0.95);
    for (const s of SIGHTS) if (s !== diner) expect([s.id, neonHum(s.x, s.z)]).toEqual([s.id, 0]);
    // you walk round the dining car, not through it
    const car = diner.parts.find((p) => p.kind === "diner")!;
    expect(inBuilding(car.x, car.z)).toBe(true);
    const town = SIGHTS.find((s) => s.id === "harrisville")!, mill = town.parts.find((p) => p.kind === "ruin")!;
    const co = Math.cos(mill.yaw), sn = Math.sin(mill.yaw), inMill = (p: { x: number; z: number }) => { const dx = p.x - mill.x, dz = p.z - mill.z; return Math.abs(dx * co - dz * sn) < mill.w / 2 && Math.abs(dx * sn + dz * co) < mill.d / 2; };
    expect(town.parts.filter((p) => p.kind === "pitch" && inMill(p)).length).toBeGreaterThan(2);
    expect(town.parts.filter((p) => p.kind === "cellar").length).toBe(4);
  });

  test("the glassworks' furnace stands inside its roofless walls and you walk round it; the bogs' scoops lie by the pump shed", () => {
    const works = SIGHTS.find((s) => s.id === "glassworks")!, walls = works.parts.find((p) => p.kind === "ruin")!, kiln = works.parts.find((p) => p.kind === "furnace")!;
    expect(Math.hypot(kiln.x - walls.x, kiln.z - walls.z)).toBeLessThan(Math.min(walls.w, walls.d) / 2 - kiln.w / 2);
    expect(inBuilding(kiln.x, kiln.z)).toBe(true);
    // the cullet heaps lie out in the open, not in the walls, and you can walk onto them
    const heaps = works.parts.filter((p) => p.kind === "cullet");
    expect(heaps.length).toBe(2);
    for (const h of heaps) { expect(Math.hypot(h.x - walls.x, h.z - walls.z)).toBeGreaterThan(walls.w / 2); expect(inBuilding(h.x, h.z)).toBe(false); }
    const bogs = SIGHTS.find((s) => s.id === "bogs")!, shed = bogs.parts.find((p) => p.kind === "shed")!, scoops = bogs.parts.find((p) => p.kind === "scoops")!;
    expect(Math.hypot(scoops.x - shed.x, scoops.z - shed.z)).toBeLessThan(6);
  });

  test("walking at Batsto's mansion, you stop at its wall", () => {
    const batsto = SIGHTS.find((s) => s.id === "batsto")!, house = batsto.parts.find((p) => p.kind === "mansion")!;
    // from its side (its own +x), the tower being on its front
    const sx = Math.cos(house.yaw), sz = -Math.sin(house.yaw), me: Walker = { ...spawn(PINE_N), x: house.x + 20 * sx, z: house.z + 20 * sz }, t = newTrek(me);
    for (let i = 0; i < 80; i++) trek(me, t, -0.4 * sx, -0.4 * sz, new Set(), () => SECTIONS, inBuilding);
    const d = Math.hypot(me.x - house.x, me.z - house.z);
    expect(d).toBeGreaterThan(house.w / 2);
    expect(d).toBeLessThan(house.w / 2 + 2);
  });

  test("on some evenings a thunderstorm rolls in at dusk, and it is gone by night", () => {
    const days = Array.from({ length: 20 }, (_, i) => i * DAY);
    const stormy = days.filter((t) => weather(t, "pine-barrens", 19.5).rain > 0.9);
    expect(stormy.length).toBeGreaterThan(2);
    expect(stormy.length).toBeLessThan(16);
    for (const t of stormy) expect(weather(t, "pine-barrens", 22).rain).toBeLessThan(weather(t, "pine-barrens", 19.5).rain);
  });
});
