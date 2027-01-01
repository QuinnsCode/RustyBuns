import { describe, expect, test } from "bun:test";
import { hasTrail } from "../src/journey.ts";
import { REGIONS } from "../src/regions.ts";
import { arrive, poiById } from "../src/world/poi.ts";
import { crewOf } from "../src/under-roads.ts";
import { atCache, outsidePen, caveOf, CAVES, chamberAt, depth, floors, landing, metAt, MOUTH, outside, step, STEP, toWorld, type Cave, type P3, type Rock } from "../src/world/caves.ts";
import { hollow } from "../src/world/cavity.ts";
import { formationsOf, KITS } from "../src/world/formations.ts";
import { LOCKS } from "../src/world/locks.ts";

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
      for (const w of [...c!.wilds, ...(c!.pen ? [c!.pen.at, ...c!.pen.beasts.map((b) => b.at), ...c!.pen.crew, c!.pen.kin].map((at) => ({ at })) : [])]) expect(chamberAt(c!, w.at)).toBe(last);
      // a crew and its pen hold the first eight; in the ninth, two wild ones are loose
      expect([g.n, c!.wilds.length, c!.pen?.beasts.length ?? 0]).toEqual([g.n, ...(crewOf(g.n) ? [0, crewOf(g.n)!.pen.length] as const : [2, 0] as const)]);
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
    // the cache, past the crew, who wait in the middle; and nobody walks into the pen
    const cache = walk(c, landed.at, c.cache.at);
    expect(atCache(c, cache.at)).toBe(true);
    const pen = c.pen!, wire = outsidePen(c, { ...pen.at, x: pen.at.x + 1, y: deep.y });
    expect(Math.hypot(wire.x - pen.at.x, wire.z - pen.at.z)).toBeGreaterThan(pen.r);
    expect(outsidePen(c, cache.at)).toEqual(cache.at);
    // where nobody holds the cave, walking into a wild one is its fight
    const loose = caveOf(9)!, w = loose.wilds[0]!, floor = loose.chambers.at(-1)!;
    expect(walk(loose, { x: floor.x, z: floor.z, y: landing(loose, floor.x, floor.z, floor.y + 1)! }, w.at).met.has(w.id)).toBe(true);
    // up the slope and back the way you came, out of the mouth
    const up = walk(c, cache.at, slope.pts[0]!, slope.pts[1]!, slope.pts[2]!);
    expect(chamberAt(c, up.at)).toBe(last - 1);
    const back = walk(c, up.at, ...[...ways].reverse(), squeeze!.pts[1]!, squeeze!.pts[0]!, { x: first.x, z: first.z }, mouth!.pts[2]!, { x: 0, z: 0 }, { x: 0, z: 2 });
    expect(back.met.size).toBe(0);
    expect(outside(back.at)).toBe(true);
  });

  test("every cave has a great room: far taller and wider than the rest, and you come out into it from a low way", () => {
    for (const c of CAVES.values()) {
      const great = c.chambers.filter((h) => h.great), rest = c.chambers.filter((h) => !h.great), low = c.tunnels.find((t) => t.kind === "drop")!;
      expect([c.n, great.length, great[0] === c.chambers.at(-1)]).toEqual([c.n, 1, true]);
      expect(great[0]!.roof).toBeGreaterThan(2.5 * Math.max(...rest.map((h) => h.roof)));
      expect(great[0]!.r).toBeGreaterThan(1.25 * Math.max(...rest.map((h) => h.r)));
      expect(low.h).toBeLessThan(2.5);
    }
    // the desert's is the grandest
    expect([...CAVES.values()].sort((a, b) => b.chambers.at(-1)!.roof - a.chambers.at(-1)!.roof)[0]!.n).toBe(6);
  });

  // The caves and the lairs' dungeons: what grows in them stands off every floor and hangs over every head, and the rock is
  // open from your feet to over your head wherever you can stand.
  const ROCKS: [string, Rock, boolean][] = [...[...CAVES.values()].map((c): [string, Rock, boolean] => [`cave ${c.n}`, c, false]), ...[...LOCKS.values()].map((l): [string, Rock, boolean] => [`dungeon ${l.n}`, l.rock, true])];
  const ROUND = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const;
  test.each(ROCKS)("%s: nothing that grows is in the way, and no wall is", (_, c, doors) => {
    const cave = hollow(c, KITS[c.n]!, doors), forms = formationsOf(c, KITS[c.n]!, cave, doors), bad: string[] = [];
    expect(forms.length).toBeGreaterThan(5);
    for (const f of forms) for (const [dx, dz] of ROUND) for (const y of floors(c, f.x + dx * f.r, f.z + dz * f.r)) {
      if (f.y > y && f.hangs ? f.y - f.h < y + 2.2 : f.y + f.h > y) bad.push(`${f.shape} at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`);
    }
    for (const h of c.chambers) for (let a = 0; a < 6.28; a += 0.4) for (const u of [0.3, 0.7, 0.98]) {
      const x = h.x + Math.cos(a) * (h.r - 0.35) * u, z = h.z + Math.sin(a) * (h.r - 0.35) * u, y = Math.min(...floors(c, x, z));
      for (const up of [0.4, 1.1, 1.7]) if (cave.at(x, y + up, z) >= 0) bad.push(`rock ${up} m over the floor at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
    for (const t of c.tunnels) for (let i = 1; i < t.pts.length; i++) for (let u = 0.05; u < 1; u += 0.1) {
      const p = t.pts[i - 1]!, q = t.pts[i]!, x = p.x + (q.x - p.x) * u, z = p.z + (q.z - p.z) * u, y = p.y + (q.y - p.y) * u;
      for (const up of [0.4, 1.1, 1.5]) if (cave.at(x, y + up, z) >= 0) bad.push(`rock in a ${t.kind} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
    expect(bad).toEqual([]);
  });
});
