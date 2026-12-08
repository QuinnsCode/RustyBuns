import { describe, expect, test } from "bun:test";
import { SECTIONS } from "../src/journey.ts";
import { BOLT_R, FOX_LEASH, lifeOf, SLIP_R, step, trailLife, type Mem, type Spot } from "../src/world/trail-life.ts";
import { TRAILS } from "../src/world/trail.ts";

/** Walks from `from` straight at `sp` and on past it, `secs` seconds at 4 m/s, and says how its distance from home went. */
function walkAt(sp: Spot, from: { x: number; z: number }, secs = 20) {
  const mem = new Map<string, Mem>(), me = { ...from }, dx = sp.x - from.x, dz = sp.z - from.z, l = Math.hypot(dx, dz);
  let far = 0, modes = new Set<string>(), bolted = false;
  for (let t = 0; t < secs; t += 0.1) {
    me.x += (dx / l) * 0.4; me.z += (dz / l) * 0.4;
    const p = step(sp, mem, me, t, 0.1);
    far = Math.max(far, Math.hypot(p.x - sp.x, p.z - sp.z)); modes.add(p.mode); bolted ||= p.bolted;
  }
  return { far, modes, bolted };
}

describe("life along the Pine Barrens trail between fights (#7207)", () => {
  const spots = lifeOf(1);
  test("every section before the arena has something living in it, and the same journey lays it out the same way", () => {
    for (let k = 0; k < SECTIONS - 1; k++) expect(spots.some((s) => s.k === k)).toBe(true);
    expect(trailLife(1)).toEqual(spots);
    const kinds = new Set(spots.map((s) => s.kind));
    for (const k of ["deer", "fox", "shade", "camp", "truck", "litter"]) expect(kinds.has(k as Spot["kind"])).toBe(true);
  });

  test("a deer watches, then bolts and runs off when you walk at it; a fox trots after you but stays near home; a far shape slips away", () => {
    const deer = spots.find((s) => s.kind === "deer")!, fox = spots.find((s) => s.kind === "fox")!, shade = spots.find((s) => s.kind === "shade")!;
    const d = walkAt(deer, { x: deer.x + 60, z: deer.z });
    expect(d.bolted).toBe(true);
    expect([...d.modes]).toEqual(expect.arrayContaining(["watch", "flee", "gone"]));
    expect(d.far).toBeGreaterThan(BOLT_R);
    const f = walkAt(fox, { x: fox.x + 40, z: fox.z }, 7);
    expect(f.modes.has("follow")).toBe(true);
    expect(f.far).toBeLessThanOrEqual(FOX_LEASH + 0.01);
    const s = walkAt(shade, { x: shade.x + SLIP_R * 2.5, z: shade.z }, 45);
    expect(s.modes.has("gone")).toBe(true);
  });

  test("every trail region has its own life", () => {
    for (const n of TRAILS.keys()) expect(lifeOf(n).length).toBeGreaterThan(SECTIONS);
  });
});
