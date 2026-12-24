// The border on the galaxy's map: a straight cut, and water that reaches it stands there as a wall.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { borderAt, cut, faces } from "../src/border.ts";
import { isGround, landFrom, type Part, PLOT } from "../src/land.ts";

/** A flat ground at height y, `wide` across. */
const ground = (y: number, wide = PLOT): Part => {
  const g = new THREE.PlaneGeometry(wide, wide, 12, 12).rotateX(-Math.PI / 2).translate(0, y, 0);
  return { p: Array.from(g.attributes.position!.array), i: Array.from(g.index!.array), c: "#d9c48a" };
};
const wall = (y: number, sea: object, wide?: number) => {
  const floor = ground(y, wide), land = landFrom({ parts: [floor], sea })!;
  const m = faces(land, [floor], "#6f9e45").group.getObjectByName("water wall");
  return m instanceof THREE.Mesh ? new THREE.Box3().setFromObject(m) : null;
};
const SEA = { y: 40, c: "#1b6f9f", x: 0, z: 0, w: PLOT, d: PLOT };

test("a land under water stands a wall of it at the border, from its sea bed to its surface", () => {
  for (const wide of [PLOT, PLOT * 2]) {
    const box = wall(-8, SEA, wide)!;
    expect([box.min.y, box.max.y]).toEqual([-8, 40]);
    for (const v of [-box.min.x, box.max.x, -box.min.z, box.max.z]) { expect(v).toBeLessThan(PLOT / 2); expect(v).toBeGreaterThan(PLOT / 2 - 1); }
  }
});

test("a big shape out over the edge is not ground: no earth is filled in under it", () => {
  const fish = new THREE.SphereGeometry(9, 16, 12).scale(2, 1, 1).translate(100, 14, 20);
  expect(isGround({ p: Array.from(fish.attributes.position!.array), c: "#ff9a3a" })).toBe(false);
  expect(isGround(ground(0))).toBe(true);
});

test("no wall where the water stops short of the border, or the ground there is over it", () => {
  expect(wall(0, { ...SEA, w: 60, d: 60 })).toBeNull();
  expect(wall(50, SEA)).toBeNull();
});

test("what is built past the edge is cut at the plot it stands on, and nothing inside is", () => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  cut(m, borderAt(300, -100));
  const drawn = (x: number, z: number) => m.material.clippingPlanes!.every((p) => p.distanceToPoint(new THREE.Vector3(x, 5, z)) >= 0);
  expect([drawn(300, -100), drawn(201, -1), drawn(399, -199)]).toEqual([true, true, true]);
  expect([drawn(199, -100), drawn(401, -100), drawn(300, 1), drawn(300, -201)]).toEqual([false, false, false, false]);
});
