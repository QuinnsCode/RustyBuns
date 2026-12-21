// The high roads (src/world/highroad.ts, #8280): in each of the first nine regions you can leave the trail and climb.
import { expect, test } from "bun:test";
import { deckOf } from "../src/world/causeway.ts";
import { highPlanks, LINES, slideAt } from "../src/world/highroad.ts";
import { offTrail, ROADS } from "../src/world/landform.ts";
import { pointAt, TRAILS } from "../src/world/trail.ts";
import { groundFrom, heightAt, onLake, refine, waterAt } from "../src/world/world.ts";
import { climb, copy, RUN, seen, whyNot } from "../scripts/high-roads.ts";

const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("each high road climbs from its trail to a top 25 m over it in one to two minutes, with no step you can't take", async () => {
  expect([...ROADS.keys()]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const wrong: unknown[] = [];
  for (const r of ROADS.values()) {
    // on the ground as it first stands, and on the region's own fine ground once that has come in
    const real = copy();
    refine(real, r.n, groundFrom(new Uint8Array(await Bun.file(new URL(`../public/ground/${r.n}.bin`, import.meta.url)).arrayBuffer())));
    // its foot is a few steps from the trail, near enough to see where it starts
    expect([r.n, offTrail(r.n, r.path[0]!.x, r.path[0]!.z) < 25]).toEqual([r.n, true]);
    for (const [on, w] of [["coarse", copy()], ["fine", real]] as const) {
      const c = climb(w, r);
      if (c.rise < 25 || c.t < 60 || c.t > 120 || c.step > 0.9 || c.wet) wrong.push({ n: r.n, on, ...c });
    }
  }
  expect(wrong).toEqual([]);
});

test("a high road is a choice: it stands clear of all a save knows, and its top looks out at where you are going", () => {
  const w = copy(), ground = (x: number, z: number) => heightAt(w, x, z);
  for (const r of ROADS.values()) {
    const top = deckOf(highPlanks(r, ground))(r.top.x, r.top.z) ?? ground(r.top.x, r.top.z);
    expect([r.n, whyNot(r), seen(r, ground, top)?.at]).toEqual([r.n, undefined, r.site.at]);
  }
  expect(new Set(LINES.values()).size).toBe(ROADS.size);
});

test("five have a quick way down that is safe: a slide back to the trail, or a jump into deep water", () => {
  const w = copy(), ways: number[] = [];
  for (const r of ROADS.values()) {
    const t = TRAILS.get(r.n)!, end = r.slide.at(-1), lip = r.leap.at(-1), from = r.leap[0], pool = r.pool;
    if (end) {
      ways.push(r.n);
      for (let i = 0; i + 1 < r.slide.length; i++) {
        const a = r.slide[i]!, b = r.slide[i + 1]!, n = Math.ceil(far(a, b));
        let last = heightAt(w, a.x, a.z);
        for (let j = 1; j <= n; j++) { const x = a.x + ((b.x - a.x) * j) / n, z = a.z + ((b.z - a.z) * j) / n, y = heightAt(w, x, z); if (slideAt(r, x, z)) expect([r.n, i, j, y - last < 0.35]).toEqual([r.n, i, j, true]); last = y; }
      }
      let near = Infinity;
      for (let s = 0; s < t.length; s += 4) near = Math.min(near, far(pointAt(t, s), end));
      expect(near).toBeLessThan(40);
    }
    if (lip && from && pool) {
      ways.push(r.n);
      const l = far(from, lip), ux = (lip.x - from.x) / l, uz = (lip.z - from.z) / l, drop = deckOf(highPlanks(r, (x, z) => heightAt(w, x, z)))(lip.x, lip.z)! - pool.level, secs = Math.sqrt((2 * drop) / 22);
      expect(drop).toBeGreaterThan(20);
      // stepping off at a walk or at a run, you come down in water over your head
      for (const v of [1.5, RUN]) { const x = lip.x + ux * (v * secs + 0.6), z = lip.z + uz * (v * secs + 0.6); expect([r.n, v, onLake(pool, x, z), waterAt(w, x, z) - heightAt(w, x, z) > 2.5]).toEqual([r.n, v, true, true]); }
    }
  }
  expect(ways).toEqual([1, 3, 5, 7, 8]);
});
