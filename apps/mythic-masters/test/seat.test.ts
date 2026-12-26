import { expect, test } from "bun:test";
import * as THREE from "three";
import type { Model } from "@rustybuns/rig/model";
import { seat } from "../src/seat.ts";

const part = (name: string, geometry: THREE.BufferGeometry) => ({ geometry, material: new THREE.MeshStandardMaterial({ name }), start: 0, count: geometry.getAttribute("position").count });
const middle = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getCenter(new THREE.Vector3()); };

test("an eye hanging in the air beside the head is put on it with its pupil, and one already on it stays", () => {
  const loose = new THREE.SphereGeometry(0.05).translate(0.5, 0, 0.6), pupil = new THREE.SphereGeometry(0.02).translate(0.55, 0, 0.6), good = new THREE.SphereGeometry(0.05).translate(0.31, 0, -0.39);
  const model: Model = { name: "x", parts: [part("hide", new THREE.SphereGeometry(0.5, 48, 32)), part("eye", loose), part("pupil", pupil), part("eye", good)], positions: new Float32Array(), indices: new Uint32Array(), triangles: 0, bounds: [] };
  expect(seat(model)).toBe(1);
  expect(Math.abs(middle(loose).length() - 0.5)).toBeLessThan(0.03);
  expect(middle(pupil).distanceTo(middle(loose))).toBeCloseTo(0.05, 2);
  expect(middle(good).z).toBeCloseTo(-0.39, 3);
});
