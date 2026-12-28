// The world under the world (src/world/inner.ts): on foot, by the step rule alone, every sight can be reached and left again.
import { expect, test } from "bun:test";
import { caveOf, ROPED, ropeOf, step as caveStep } from "../src/world/caves.ts";
import { hollow } from "../src/world/cavity.ts";
import { KITS } from "../src/world/formations.ts";
import { floorAt, ground, LAMPS, outside, PASSAGE, PEOPLE, RAMP, SIGHTS, START, step, TRAIL, WILDS } from "../src/world/inner.ts";

const PATH = [...PASSAGE.slice(1), ...RAMP.slice(1), ...TRAIL.slice(1)];
/** Walks from `at` through each point in turn, 4 cm a step; says where it stuck, and what it came near. */
function walk(at: { x: number; y: number; z: number }, way: readonly { x: number; z: number }[]) {
  const sights = new Set<string>(), lamps = new Set<number>();
  for (const w of way) for (let k = 0; !outside(at); k++) {
    const d = Math.hypot(w.x - at.x, w.z - at.z);
    if (d < 0.5) break;
    if (k > 3000) return { at, stuck: w, sights, lamps };
    at = step(at, ((w.x - at.x) / d) * 0.04, ((w.z - at.z) / d) * 0.04);
    for (const s of SIGHTS) if (Math.hypot(s.x - at.x, s.z - at.z) < s.r) sights.add(s.id);
    LAMPS.forEach((l, i) => { if (Math.hypot(l.x - at.x, l.z - at.z) < 4) lamps.add(i); });
  }
  return { at, stuck: null, sights, lamps };
}

test("the way in passes every sight and every lamp, and the way back leads out", () => {
  const inn = walk({ ...START }, PATH);
  expect(inn.stuck).toBeNull();
  expect([...inn.sights].sort()).toEqual(SIGHTS.map((s) => s.id).sort());
  expect(inn.lamps.size).toBe(LAMPS.length);
  const out = walk(inn.at, [...PATH.slice(0, -1).reverse(), { x: 0, z: 4 }]);
  expect(out.stuck).toBeNull();
  expect(outside(out.at)).toBe(true);
});

test("everyone and every beast stands on ground you can stand on", () => {
  for (const p of [...LAMPS, ...Object.values(PEOPLE), ...WILDS]) expect(floorAt(p.x, p.z, ground(p.x, p.z))).toBeCloseTo(ground(p.x, p.z), 5);
});

test("the rope hangs in a passage through the show cave's back wall, and you can walk up to it", () => {
  const c = caveOf(ROPED)!, d = c.chambers.at(-1)!, r = ropeOf(c), rock = hollow(c, KITS[ROPED]!);
  let at = { x: d.x, z: d.z, y: d.y };
  for (let k = 0; k < 1000 && at.z > r.z + 0.5; k++) at = caveStep(c, at, 0, -0.04);
  expect(Math.hypot(at.x - r.x, at.z - r.z)).toBeLessThan(0.7);
  // open where the rope is, and rock to either side and over it
  expect(rock.at(r.x, d.y + 1.2, r.z)).toBeLessThan(0);
  for (const [dx, up] of [[-3, 1.2], [3, 1.2], [0, 5]] as const) expect(rock.at(r.x + dx, d.y + up, r.z - 1)).toBeGreaterThan(0);
});
