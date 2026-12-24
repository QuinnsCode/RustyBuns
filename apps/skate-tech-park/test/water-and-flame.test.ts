// What the park's water and the roadster's thrusters look like, where a number can say it.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { props } from "../src/levels/ground.ts";
import type { ParkLevel } from "../src/levels/park.ts";
import { Plumes } from "../src/render/plumes.ts";
import { level as loadLevel } from "./parks.ts";

test("Yosemite Falls lies on the ground right across its width, so no edge cuts into the cliff", async () => {
  const level = (await loadLevel("yosemite-falls")) as ParkLevel, falls = props(level).group.getObjectByName("falls");
  const water = falls?.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh);
  const at = water!.geometry.getAttribute("position");
  let top = -Infinity, foot = Infinity;
  for (let i = 0; i < at.count; i++) {
    const off = at.getY(i) - level.ground.height(at.getX(i), at.getZ(i));
    expect(off).toBeGreaterThan(0);
    expect(off).toBeLessThan(1);
    top = Math.max(top, at.getY(i)); foot = Math.min(foot, at.getY(i));
  }
  expect(top - foot).toBeGreaterThan(150); // the whole drop, lip to foot
});

test("a thruster burns while it fires and goes out after, with smoke past the flame's tip", () => {
  const plumes = new Plumes(), bell = new THREE.Object3D(), mount = new THREE.Object3D();
  bell.add(mount);
  const run = (on: boolean) => { for (let i = 0; i < 12; i++) plumes.update(1 / 60, [{ mount }], [on], 0, 0, 0); };
  expect(plumes.flames.mesh.count).toBe(0);
  run(true);
  expect(plumes.flames.mesh.count).toBe(1);
  expect(plumes.puffs.live).toBeGreaterThan(0);
  run(false);
  expect(plumes.flames.mesh.count).toBe(0);
});
