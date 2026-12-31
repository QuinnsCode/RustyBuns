// A ship's guns sit where a raycaster says her deck is; `plumb` must say the same, or they float or sink.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { plumb } from "../src/cinema/plumb.ts";

test("plumb finds the deck a raycaster finds, above and below, on a turned, mirrored and hollow hull", () => {
  const hull = new THREE.Group(), front = new THREE.MeshBasicMaterial(), both = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), back = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, turn: number, wide = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, x * 0.2); o.rotation.set(turn, turn * 2, turn * 0.5); o.scale.x = wide; hull.add(o); };
  put(new THREE.BoxGeometry(90, 12, 30), front, 0, 0, 0.1);
  put(new THREE.SphereGeometry(14, 16, 10), front, 20, 8, 0.7, -1.4);
  put(new THREE.CylinderGeometry(9, 9, 40, 12, 1, true), both, -25, 6, 1.2);
  put(new THREE.TorusGeometry(16, 3, 8, 20), back, 5, 14, 1.5);
  hull.scale.setScalar(1.3); hull.updateMatrixWorld(true);
  const fast = plumb(hull, 80), ray = new THREE.Raycaster();
  let hits = 0;
  for (let x = -70; x <= 70; x += 3.7) for (let z = -35; z <= 35; z += 3.1) for (const up of [1, -1] as const) {
    ray.set(new THREE.Vector3(x, up * 80, z), new THREE.Vector3(0, -up, 0));
    const slow = ray.intersectObject(hull, true)[0]?.point.y, y = fast(x, z, up);
    if (slow === undefined) { expect(y).toBeNull(); continue; }
    hits++; expect(y).toBeCloseTo(slow, 6);
  }
  expect(hits).toBeGreaterThan(300);
});
