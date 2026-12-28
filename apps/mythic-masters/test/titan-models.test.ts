// The titans' models (src/world/titan-models): they stay inside their budget, and they move as something that heavy
// would. Nothing here draws; the journey through the running page is titan-bench.test.ts.
import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { TITAN_IDS, titanModel, type Phase, type Titan } from "../src/world/titan-models/index.ts";

const run = (t: Titan, secs: number, phase: Phase, speed: number, each?: () => void) => { for (let i = 0; i < secs * 60; i++) { t.update(1 / 60, { phase, speed, jaw: 0, turn: 0 }); each?.(); } };
const count = (t: Titan) => {
  let draws = 0, triangles = 0;
  t.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g: THREE.BufferGeometry = o.geometry, one = (g.index?.count ?? g.getAttribute("position").count) / 3;
    const many = o instanceof THREE.InstancedMesh ? o.count : g instanceof THREE.InstancedBufferGeometry ? (g.getAttribute("aAt") ?? g.getAttribute("aWay")).count : 1;
    draws++; triangles += one * many;
  });
  return { draws, triangles };
};

for (const id of TITAN_IDS) test(`${id}: at most 6 draws and 60k triangles, and every joint is a number`, () => {
  const t = titanModel(id);
  for (const phase of ["omen", "rise", "hunt", "leave"] as const) run(t, 4, phase, 9);
  const { draws, triangles } = count(t), mouth = t.group.getObjectByName("mouth")!.position;
  expect(draws).toBeLessThanOrEqual(6);
  expect(triangles).toBeLessThanOrEqual(60_000);
  expect(Number.isFinite(mouth.x + mouth.y + mouth.z)).toBe(true);
  t.dispose();
});

describe("the ox", () => {
  test("walks one hoof at a time, and a planted hoof stays where it is in the world", () => {
    const t = titanModel("blue-ox"), foot = [11, 14, 17, 20].map((i) => t.group.getObjectByName(`ox-${i}`)!.position), speed = 7;
    run(t, 14, "rise", 0);
    let slip = 0, inAir = 0, steps = 0; const was = foot.map((f) => ({ x: f.x, down: true }));
    run(t, 20, "hunt", speed, () => {
      inAir = Math.max(inAir, foot.filter((f) => f.y > 10.3).length);
      foot.forEach((f, i) => { const w = was[i]!, down = f.y <= 10.001; if (down && w.down) slip = Math.max(slip, Math.abs(f.x - w.x + speed / 60)); if (down && !w.down) steps++; w.x = f.x; w.down = down; });
    });
    expect(inAir).toBe(1);
    expect(slip).toBeLessThan(0.01);
    expect(steps).toBeGreaterThan(8);
    t.dispose();
  });

  test("the ox stands on straight front legs, folds a knee only in the air, and stretches no bone", () => {
    const t = titanModel("blue-ox"), at = (i: number) => t.group.getObjectByName(`ox-${i}`)!.position; // elbow, knee, fetlock
    const legs = [[21, 10, 11], [22, 13, 14]] as const, long = legs.map(([e, k, f]) => [at(e).distanceTo(at(k)), at(k).distanceTo(at(f))] as const);
    run(t, 14, "rise", 0);
    let loaded = 180, folded = 180, stretch = 0;
    run(t, 20, "hunt", 7, () => legs.forEach(([e, k, f], i) => {
      const bend = at(e).clone().sub(at(k)).angleTo(at(f).clone().sub(at(k))) * 180 / Math.PI;
      if (at(f).y <= 10.001) loaded = Math.min(loaded, bend); else folded = Math.min(folded, bend);
      stretch = Math.max(stretch, Math.abs(at(e).distanceTo(at(k)) / long[i]![0] - 1), Math.abs(at(k).distanceTo(at(f)) / long[i]![1] - 1));
    }));
    expect(loaded).toBeGreaterThan(170);
    expect(folded).toBeLessThan(130);
    expect(stretch).toBeLessThan(0.001);
    t.dispose();
  });

  test("a back leg bends forward at the stifle and back at the hock all the way through a step, and stretches no bone", () => {
    const t = titanModel("blue-ox"), at = (i: number) => t.group.getObjectByName(`ox-${i}`)!.position; // hip, stifle, hock, fetlock
    const legs = [[15, 23, 16, 17], [18, 24, 19, 20]] as const, bones = (l: (typeof legs)[number]) => [0, 1, 2].map((k) => at(l[k]!).distanceTo(at(l[k + 1]!))), long = legs.map(bones);
    /** Metres `b` stands ahead of the line from a to c. */
    const ahead = (a: number, b: number, c: number) => at(b).x - at(a).x - (at(c).x - at(a).x) * (at(b).y - at(a).y) / (at(c).y - at(a).y);
    run(t, 14, "rise", 0);
    let stifle = 90, hock = -90, stretch = 0;
    run(t, 20, "hunt", 7, () => legs.forEach((l, i) => {
      stifle = Math.min(stifle, ahead(l[0], l[1], l[2])); hock = Math.max(hock, ahead(l[1], l[2], l[3]));
      bones(l).forEach((m, k) => { stretch = Math.max(stretch, Math.abs(m / long[i]![k]! - 1)); });
    }));
    expect(stifle).toBeGreaterThan(5);
    expect(hock).toBeLessThan(-3);
    expect(stretch).toBeLessThan(0.001);
    t.dispose();
  });
});

test("the megalodon swims from its tail: the head hardly swings, the tail sweeps, and one follows the other", () => {
  const t = titanModel("megalodon"), at: THREE.Vector4[] = t.group.getObjectByName("megalodon")!.userData.spine;
  run(t, 14, "hunt", 12);
  const wide = at.map(() => 0), peak = at.map(() => 0); let clock = 0;
  run(t, 8, "hunt", 12, () => { clock++; at.forEach((j, i) => { if (Math.abs(j.z) > wide[i]!) { wide[i] = Math.abs(j.z); peak[i] = clock; } }); });
  const tail = at.length - 1, neck = Math.round(tail * 0.2);
  expect(wide[tail]! / wide[neck]!).toBeGreaterThan(4);
  expect(wide[tail]!).toBeGreaterThan(5); // metres
  expect(peak[tail]).not.toBe(peak[Math.round(tail * 0.6)]);
  t.dispose();
});
