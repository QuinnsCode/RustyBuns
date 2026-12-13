import { describe, expect, test } from "bun:test";
import { hasTrail } from "../src/journey.ts";
import { REGIONS } from "../src/regions.ts";
import { arrive, poiById } from "../src/world/poi.ts";
import { atCache, caveOf, CAVES, chamberAt, depth, landing, metAt, MOUTH, outside, step, STEP, toWorld, type Cave, type P3 } from "../src/world/caves.ts";

/** Walks cave `c` through `via` in 10 cm steps, the way a held key does: where you end up, the lowest you went, whether
 *  you waded, and every wild one you walked into. */
function walk(c: Cave, from: P3, ...via: { x: number; z: number }[]) {
  let at = from, low = from.y, waded = false;
  const met = new Set<string>();
  for (const to of via) for (let i = 0; i < 800; i++) {
    const dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz);
    if (d < 0.05) break;
    at = step(c, at, (dx / d) * Math.min(0.1, d), (dz / d) * Math.min(0.1, d));
    low = Math.min(low, at.y); waded ||= depth(c, at) > 0.3;
    const w = metAt(c, at); if (w) met.add(w.id);
  }
  return { at, low, waded, met };
}

/** Every floor spot reachable from `from` walking 25 cm steps the way `step` lets you (up a step at most, down any
 *  amount), keeping clear of the wild ones. */
function reach(c: Cave, from: P3): P3[] {
  const key = (p: P3) => `${Math.round(p.x * 4)},${Math.round(p.z * 4)},${Math.round(p.y * 5)}`;
  const seen = new Set([key(from)]), out = [from], todo = [from];
  while (todo.length) {
    const p = todo.pop()!;
    for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]] as const) {
      const y = landing(c, p.x + dx, p.z + dz, p.y);
      if (y === undefined) continue;
      const q = { x: p.x + dx, z: p.z + dz, y };
      if (metAt(c, q) || seen.has(key(q)) || q.z > 3) continue;
      seen.add(key(q)); out.push(q); todo.push(q);
    }
  }
  return out;
}

describe("caves (#7564)", () => {
  test("every playable region has one cave, its mouth a place you walk up to, its deepest chamber reached and left again", () => {
    for (const g of REGIONS.filter(hasTrail)) {
      const c = caveOf(g.n);
      expect([g.n, !!c, [...CAVES.values()].filter((x) => x.n === g.n).length]).toEqual([g.n, true, 1]);
      expect(poiById(c!.id)?.kind).toBe("cave");
      expect(arrive(c!.door, new Set()).map((p) => p.id)).toContain(c!.id);
      expect(c!.chambers.length).toBeGreaterThanOrEqual(3);
      expect(c!.chambers.length).toBeLessThanOrEqual(6);
      // down: from the mouth, a floor path to the deepest chamber (whose floor is out of reach of the chamber above it)
      const last = c!.chambers.length - 1, down = reach(c!, MOUTH);
      expect([g.n, down.some((p) => chamberAt(c!, p) === last)]).toEqual([g.n, true]);
      expect(c!.chambers[last - 1]!.y - c!.chambers[last]!.y).toBeGreaterThan(STEP * 3);
      // and up: from the bottom, a floor path back out of the mouth
      const bottom = down.find((p) => chamberAt(c!, p) === last)!;
      expect([g.n, reach(c!, bottom).some((p) => outside(p))]).toEqual([g.n, true]);
      // the wild ones and the cache are in the deepest chamber, the wild ones a level or two over the region's
      for (const w of c!.wilds) expect(chamberAt(c!, w.at)).toBe(last);
      expect(c!.wilds.length).toBe(2);
      expect(chamberAt(c!, c!.cache.at)).toBe(last);
    }
  });

  test("the same cave every visit: the layout comes from the region", async () => {
    const again = await import(`../src/world/caves.ts?again=${Date.now()}`) as typeof import("../src/world/caves.ts");
    expect(JSON.stringify(again.caveOf(1))).toBe(JSON.stringify(caveOf(1)));
    // and the mouth's local metres stand at its place on the open ground
    const c = caveOf(1)!;
    expect(toWorld(c, { x: 0, z: 0 })).toEqual(c.door);
  });

  test("a visit: in at the mouth, through the pool and the squeeze, off the ledge to the bottom, the cache, and back up the slope and out", () => {
    const c = caveOf(1)!, [mouth, squeeze, ...rest] = c.tunnels, drop = rest.find((t) => t.kind === "drop")!, slope = rest.find((t) => t.kind === "slope")!;
    const first = c.chambers[0]!, last = c.chambers.length - 1, deep = c.chambers[last]!, above = c.chambers[last - 1]!;
    // in, and down through the first chamber's pool: wading
    const pool = walk(c, MOUTH, mouth!.pts[2]!, { x: first.x, z: first.z });
    expect(pool.waded).toBe(true);
    // through the squeeze, and on down the ways to the chamber above the deepest
    const ways = rest.filter((t) => t.kind === "way").flatMap((t) => t.pts);
    const down = walk(c, pool.at, squeeze!.pts[0]!, squeeze!.pts[1]!, ...ways, drop.pts[0]!);
    expect(chamberAt(c, down.at)).toBe(last - 1);
    // out along the ledge: the bottom is far below, so there's no stepping down; walk off its end and you drop
    const ledge = walk(c, down.at, drop.pts[1]!);
    expect(ledge.at.y).toBeCloseTo(above.y, 1);
    const landed = walk(c, ledge.at, { x: deep.x, z: deep.z });
    expect(chamberAt(c, landed.at)).toBe(last);
    expect(landed.at.y).toBeLessThan(above.y - 2);
    // the ledge can't be climbed again
    expect(walk(c, landed.at, drop.pts[1]!, drop.pts[0]!).at.y).toBeLessThan(above.y - 2);
    // the cache, round the wild ones, who wait in the middle
    const cache = walk(c, landed.at, c.cache.at);
    expect(atCache(c, cache.at)).toBe(true);
    // walking into a wild one is its fight
    expect(walk(c, cache.at, c.wilds[0]!.at).met.has(c.wilds[0]!.id)).toBe(true);
    // up the slope and back the way you came, out of the mouth
    const up = walk(c, cache.at, slope.pts[0]!, slope.pts[1]!, slope.pts[2]!);
    expect(chamberAt(c, up.at)).toBe(last - 1);
    const back = walk(c, up.at, ...[...ways].reverse(), squeeze!.pts[1]!, squeeze!.pts[0]!, { x: first.x, z: first.z }, mouth!.pts[2]!, { x: 0, z: 0 }, { x: 0, z: 2 });
    expect(back.met.size).toBe(0);
    expect(outside(back.at)).toBe(true);
  });
});
