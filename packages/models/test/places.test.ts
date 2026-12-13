// The Mythic places prop kit (#7599): every prop builds for any seed, the same seed builds the same prop, it stays
// under its triangle budget (and the issue's 3k cap), and it stands on the ground, centred.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { PLACE_PROP_IDS, PLACE_PROPS, hangingLantern, societyBanner } from "../src/places.ts";
import { triangles } from "../src/shapes.ts";

const positions = (g: THREE.Object3D) => {
  const out: number[] = [];
  g.traverse((o) => { if (o instanceof THREE.Mesh) out.push(...o.geometry.attributes.position!.array); });
  return out;
};

test.each([...PLACE_PROP_IDS])("%s: builds for three seeds, under budget, standing on y = 0 near the middle", (id) => {
  const { build, budget } = PLACE_PROPS[id];
  expect(budget).toBeLessThanOrEqual(3000);
  for (const seed of [1, 7, 4242]) {
    const g = build(seed), box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3());
    expect(triangles(g)).toBeGreaterThan(50);
    expect(triangles(g)).toBeLessThanOrEqual(budget);
    expect(Math.abs(box.min.y)).toBeLessThan(0.005);
    expect(size.y).toBeGreaterThan(0.2);
    // centred on x and z: the middle of its footprint is within a third of its width of the origin
    const mid = box.getCenter(new THREE.Vector3());
    expect(Math.abs(mid.x)).toBeLessThan(size.x / 3);
    expect(Math.abs(mid.z)).toBeLessThan(size.z / 3);
  }
  expect(positions(build(7))).toEqual(positions(build(7)));
  expect(positions(build(7))).not.toEqual(positions(build(8)));
});

test("lights come as hints in userData, and the lantern says where its ring is", () => {
  const lantern = hangingLantern(3), box = new THREE.Box3().setFromObject(lantern);
  expect(lantern.userData.light.at[1]).toBeGreaterThan(0);
  expect(lantern.userData.hang).toBeCloseTo(box.max.y, 1);
  expect(lantern.getObjectByProperty("type", "PointLight")).toBeUndefined();
});

test("a banner takes the society's colours when given them", () => {
  const b = societyBanner(5, { colors: ["#123456", "#abcdef"] });
  const cloth = b.getObjectByName("society-banner-cloth");
  expect(cloth instanceof THREE.Mesh && cloth.material instanceof THREE.MeshStandardMaterial && cloth.material.color.getHexString()).toBe(new THREE.Color("#123456").getHexString());
});
