// Six things only each region has (#8268): where they stand, what they cost to draw, and how the living ones mind you.
import { expect, test } from "bun:test";
import { build } from "../src/world/prop-models/index.ts";
import { against, being, BOLT_R, KINDS, LIFT_R, lineOf, mind, propsOf, rooted } from "../src/world/props.ts";
import { TRAILS } from "../src/world/trail.ts";

const REGIONS = [1, 2, 3, 4, 5, 6, 7, 8];

test("each region has its own six, and all six stand on its ground, off the path", () => {
  for (const n of REGIONS) {
    const mine = KINDS.filter((k) => k.n === n), out = propsOf(n);
    expect(mine.map((k) => k.class).sort()).toEqual(["alive", "alive", "big", "big", "walk", "walk"]);
    for (const k of mine) expect({ kind: k.id, stands: out.some((p) => p.kind === k) }).toEqual({ kind: k.id, stands: true });
    const path = TRAILS.find((t) => t.n === n)!.pts;
    for (const p of out) {
      const d = Math.min(...path.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
      expect({ id: p.id, clear: d > (p.kind.class === "alive" ? 2 : 4) }).toEqual({ id: p.id, clear: true });
    }
  }
});

test("the Book has a line for each one you walk up to, and only those", () => {
  for (const k of KINDS) expect({ kind: k.id, says: !!lineOf(k) }).toEqual({ kind: k.id, says: k.class === "walk" });
});

test("a solid one stops a step into it, never a step out, and nothing grows through it", () => {
  const p = propsOf(3).find((q) => q.kind.id === "log-sled")!, reach = Math.max(...p.kind.foot) + 6;
  expect(rooted(p.x, p.z)).toBe(true);
  expect(against(p.x, p.z, { x: p.x + reach, z: p.z })).toBe(true);
  expect(against(p.x + 0.2, p.z, { x: p.x, z: p.z })).toBe(false);
});

test("a heron lifts off when you come close, a hare bolts away from you", () => {
  for (const [n, id, r] of [[1, "heron", LIFT_R], [3, "hare", BOLT_R]] as const) {
    const p = propsOf(n).find((q) => q.kind.id === id)!, b = being(p), me = { x: p.x + r * 0.5, z: p.z, vx: -3, vz: 0 };
    for (let i = 0; i < 90; i++) mind(p, b, me, 1 / 30);
    expect(Math.hypot(b.x - me.x, b.z - me.z)).toBeGreaterThan(r);
    if (id === "heron") expect(b.h).toBeGreaterThan(2);
  }
});

test("every model has three details, each lighter than the last, and none too heavy to stand by a trail", () => {
  for (const k of KINDS) {
    const tris = ([0, 1, 2] as const).map((d) => {
      const g = build(k.id, d, k.class === "alive"), at = g.getAttribute("position"), n = (g.index?.count ?? at.count) / 3;
      expect(Number.isFinite(at.array.reduce((a, v) => a + v, 0))).toBe(true);
      g.dispose();
      return n;
    });
    expect({ kind: k.id, lighter: tris[0]! > tris[1]! && tris[1]! > tris[2]!, close: tris[0]! < 30_000, far: tris[2]! < 2_000 }).toEqual({ kind: k.id, lighter: true, close: true, far: true });
  }
});
