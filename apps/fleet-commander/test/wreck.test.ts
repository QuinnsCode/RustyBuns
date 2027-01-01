// A ship's wreck is her own hull in pieces: nothing of it lost, each piece her colours but burnt, gone after a while.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { BATTLE, parseHull } from "../src/view/hull-glb.ts";
import { SHEETS } from "../src/view/sheets.ts";
import { sheetModel } from "../src/view/ships.ts";
import { DRIFTS, Wrecks, tear } from "../src/view/wreck.ts";

const wire = new THREE.MeshBasicMaterial();
const corners = (o: THREE.Object3D) => { let n = 0; o.traverse((m) => { if (m instanceof THREE.Mesh && !m.userData.engine) n += (m.geometry.index ?? m.geometry.getAttribute("position")).count; }); return n; };

test("every ship's hull tears into pieces that add up to her, in her own colours, burnt", async () => {
  // The Blender hulls, and the light copies of the film ships that five kinds wear in battle: those tear from their middle level.
  for (const kind of [...Object.keys(SHEETS), ...BATTLE.map((k) => `battle/${k}`)]) {
    const b = readFileSync(join(import.meta.dir, "../public/ships", `${kind}.glb`)), hull = await parseHull(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    const battle = kind.startsWith("battle/"), pieces = battle ? [/cruiser|corvette/.test(kind) ? 3 : 5] : [3, 5];
    expect([kind, hull.middle !== undefined]).toEqual([kind, battle]);
    // In a slot, as the game wears it: a packed mesh's own node holds its scale.
    const slot = new THREE.Group().add(hull.middle ?? hull.near), torn = tear(slot), whole = new THREE.Box3().setFromObject(slot), box = new THREE.Box3();
    expect([kind, pieces.includes(torn.length), torn.reduce((n, p) => n + p.geo.getAttribute("position").count, 0)]).toEqual([kind, true, corners(slot)]);
    for (const { geo, at } of torn) box.union(geo.boundingBox!.clone().translate(at));
    // Put back where they came from, they are as long as she was (her flames are left out).
    expect([kind, box.getSize(new THREE.Vector3()).x / whole.getSize(new THREE.Vector3()).x > (battle ? 0.9 : 0.85)]).toEqual([kind, true]);
    let sum = 0, n = 0;
    for (const p of torn) for (const c of p.geo.getAttribute("color").array) { sum += c; n++; }
    expect([kind, sum / n > (battle ? 0.005 : 0.002), sum / n < 0.3]).toEqual([kind, true, true]);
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
