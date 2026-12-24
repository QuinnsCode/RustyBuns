// The cities' streets, filled (#8279): no 12 m of any round is bare, everyone at work or hurrying home has room, and you
// can still walk every street from one end to the other.
import { describe, expect, test } from "bun:test";
import { blocked, CITIES, lifeOf, standY, step, type City, type P3 } from "../src/world/cities.ts";
import { hurrying, offSpan, rounds } from "../src/world/city-life.ts";

/** Walks from a to b as a frame's steps do, round what is in the way: how near it gets. */
function walkTo(c: City, a: P3, b: P3): { at: P3; left: number } {
  let at = a, left = Infinity;
  for (let i = 0; i < 4000; i++) {
    const dx = b.x - at.x, dz = b.z - at.z, d = Math.hypot(dx, dz);
    left = d; if (d < 0.3) break;
    const to = step(c.plan, at, (dx / d) * 0.1, (dz / d) * 0.1);
    if (to.x === at.x && to.z === at.z) break;
    at = to;
  }
  return { at, left };
}

describe("the cities' streets (#8279)", () => {
  for (const c of CITIES.values()) {
    const p = c.plan, life = lifeOf(p), ways = rounds(p), flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    test(`${c.name}: every street still walks end to end, both ways`, () => {
      for (const w of p.walks) for (const line of [w, w.toReversed()]) {
        const at3 = ([x, z, y = 0]: (typeof w)[number]): P3 => ({ x, y, z });
        let at = at3(line[0]!);
        expect([c.name, line[0], blocked(p, at.x, at.y, at.z)]).toEqual([c.name, line[0], false]);
        for (const q of line.slice(1)) { const go = walkTo(c, at, at3(q)); if (go.left >= 0.3) throw new Error(`stuck at ${JSON.stringify(go.at)} on the way to ${q}`); at = go.at; }
      }
    });
    test(`${c.name}: no 12 m of a street is bare, overhead, underfoot or further off`, () => {
      const bare: string[] = [], on = p.things.filter((t) => t.kind !== "lamp");
      ways.forEach((w, i) => w.forEach((q, j) => {
        if (j < 6 || j > w.length - 6) return;
        const near = { overhead: life.spans.some((s) => offSpan(s, q.x, q.z) < 6), underfoot: life.feet.some((o) => flat(o, q) < 6), "further off": [...life.mids, ...life.afloat, ...on].some((o) => flat(o, q) < 13) };
        for (const [layer, has] of Object.entries(near)) if (!has) bare.push(`${layer} on round ${i} at ${q.x.toFixed(0)}, ${q.z.toFixed(0)}`);
      }));
      expect(bare).toEqual([]);
    });
    test(`${c.name}: three at work by day and three hurrying after dark, all on their feet in the street`, () => {
      const jobs = life.workers.filter((w) => w.act !== "wait");
      expect(jobs.length).toBe(3);
      // the plan by itself, with nothing of the street's in it: a copy has no kit
      const walls = { ...p };
      for (const w of life.workers) {
        expect([w.act, standY(p, w.x, w.z, w.y), blocked(walls, w.x, w.y, w.z, 0.1)]).toEqual([w.act, w.y, false]);
        // a bench is walked round in a circle wider than it is deep, so whoever works at it stands inside that one, and no other
        const within = life.solids.filter((o) => Math.abs(o.y - w.y) < 1.4 && flat(o, w) < o.r + 0.1), own = life.mids.find((m) => within.some((o) => flat(o, m) < 0.01));
        expect([w.act, within.length <= (w.act === "wait" ? 0 : 1), !within.length || (!!own && Math.cos(Math.atan2(own.x - w.x, own.z - w.z) - w.yaw) > 0.99)]).toEqual([w.act, true, true]);
      }
      for (let t = 0; t < 200; t += 0.9) for (const h of hurrying(c, t)) if (standY(p, h.x, h.z, h.y) === null || blocked(p, h.x, h.y, h.z, 0.15)) throw new Error(`${h.id} is off the street at ${h.x}, ${h.z}`);
      expect(new Set(life.reacts.map((q) => q.kind)).size).toBeGreaterThanOrEqual(2);
      expect(life.reacts.length).toBeLessThanOrEqual(4);
    });
  }
  test("nothing stands in a road: its poles are at the kerb, its cars and stalls off the asphalt (#8289)", () => {
    const stood: string[] = []; let roads = 0;
    for (const { name, plan: p } of CITIES.values()) for (const f of p.floors.filter((q) => q.mat === "asphalt")) {
      roads++; const life = lifeOf(p), on = (o: { x: number; z: number }, pad = 0) => o.x > f.x0 - pad && o.x < f.x1 + pad && o.z > f.z0 - pad && o.z < f.z1 + pad, low = (o: P3) => Math.abs(o.y - f.y) < 1;
      for (const o of life.solids) if (low(o) && on(o, o.r)) stood.push(`${name}: something solid at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
      for (const o of [...p.things, ...life.mids, ...life.feet.filter((q) => q.kind !== "drift")]) if (low(o) && on(o)) stood.push(`${name}: ${o.kind} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
      for (const s of life.spans) ([s.a, s.b] as const).forEach((e, i) => { if (s.posts[i] && Math.abs(s.feet[i]! - f.y) < 1 && on(e)) stood.push(`${name}: a pole at ${e.x.toFixed(1)}, ${e.z.toFixed(1)}`); });
    }
    expect(roads).toBeGreaterThan(0); expect(stood).toEqual([]);
  });
  test("no two cities are filled the same", () => {
    const seen = [...CITIES.values()].map((c) => { const l = lifeOf(c.plan); return [l.wrong, [...new Set(l.mids.map((m) => m.kind))].sort().join(" ")]; });
    expect(new Set(seen.map((s) => s[0])).size).toBe(9); expect(new Set(seen.map((s) => s[1])).size).toBe(9);
  });
});
