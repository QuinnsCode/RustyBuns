// A ship's wreck is her own hull in pieces: nothing of it lost, each piece her colours but burnt, gone after a while.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { parseHull } from "../src/view/hull-glb.ts";
import { sheetModel } from "../src/view/ships.ts";
import { DRIFTS, Wrecks, tear } from "../src/view/wreck.ts";

const wire = new THREE.MeshBasicMaterial();
const corners = (o: THREE.Object3D) => { let n = 0; o.traverse((m) => { if (m instanceof THREE.Mesh && !m.userData.engine) n += (m.geometry.index ?? m.geometry.getAttribute("position")).count; }); return n; };

test("a hull tears into pieces that add up to her, in her own colours, burnt", async () => {
  for (const [kind, pieces] of [["dreadnought", 5], ["carrier", 5], ["cruiser", 3], ["corvette", 3]] as const) {
    const b = readFileSync(join(import.meta.dir, "../public/ships/battle", `${kind}.glb`)), { middle } = await parseHull(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    // In a slot, as the game wears it: a packed mesh's own node holds its scale.
    const slot = new THREE.Group().add(middle!), torn = tear(slot), whole = new THREE.Box3().setFromObject(slot), box = new THREE.Box3();
    expect([kind, torn.length, torn.reduce((n, p) => n + p.geo.getAttribute("position").count, 0)]).toEqual([kind, pieces, corners(slot)]);
    for (const { geo, at } of torn) box.union(geo.boundingBox!.clone().translate(at));
    // Put back where they came from, they are as long as she was (her flames are left out).
    expect(box.getSize(new THREE.Vector3()).x / whole.getSize(new THREE.Vector3()).x).toBeGreaterThan(0.9);
    const tint = torn.flatMap((p) => [...p.geo.getAttribute("color").array]), mean = tint.reduce((a, c) => a + c, 0) / tint.length;
    expect([kind, mean > 0.005, mean < 0.3]).toEqual([kind, true, true]);
  }
});

test("a wreck drifts apart, is gone after its time, and only so many are up at once", () => {
  const scene = new THREE.Scene(), wrecks = new Wrecks(scene), g = sheetModel("frigate"); // a hull with no middle level
  wrecks.add(g, 0, wire);
  expect([wrecks.count, scene.children.length]).toEqual([1, 1]);
  const spread = () => { const at = scene.children[0]!.children.map((c) => c.position); return Math.max(...at.flatMap((a) => at.map((b) => a.distanceTo(b)))); };
  wrecks.draw(0, false);
  const early = spread();
  wrecks.draw(20, false);
  expect(spread()).toBeGreaterThan(early * 1.5);
  wrecks.draw(DRIFTS, false);
  expect([wrecks.count, scene.children.length]).toEqual([0, 0]);
  for (let i = 0; i < 30; i++) wrecks.add(g, 0, wire);
  expect(wrecks.count).toBeLessThanOrEqual(10);
  wrecks.clear();
  expect(scene.children.length).toBe(0);
});
