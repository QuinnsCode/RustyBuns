// The bearer dressed (src/world/bearer-dress.ts) on the figure the game ships, moved by its own clips.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Gaits } from "../src/world/bearer.ts";
import { dress } from "../src/world/bearer-dress.ts";

const bytes = readFileSync(new URL("../public/models/bearer.glb", import.meta.url));
const model = await new Promise<GLTF>((ok, bad) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "", ok, bad));
const meshes = (o: THREE.Object3D) => { const m: THREE.SkinnedMesh[] = []; o.traverse((q) => { if (q instanceof THREE.SkinnedMesh) m.push(q); }); return m; };

test("the clothes go on in no more draws than the black figure, and stay on the body as they run", () => {
  const fig = clone(model.scene);
  expect(dress(model.scene, fig, { hex: 0x8a0a10, room: false })).toBeDefined();
  expect(meshes(fig).length).toBeLessThan(meshes(model.scene).length);
  const cloth = meshes(fig).find((m) => !Array.isArray(m.material) && m.material.vertexColors)!, gaits = new Gaits(fig, model.animations), at = new THREE.Vector3(), hips = new THREE.Vector3();
  for (let i = 0; i < 90; i++) gaits.update(9 / 60, 1 / 60);
  fig.updateMatrixWorld(true); cloth.skeleton.bones.find((b) => b.name === "Hips")!.getWorldPosition(hips);
  for (let i = 0; i < cloth.geometry.getAttribute("position").count; i += 7) { cloth.getVertexPosition(i, at); expect(at.applyMatrix4(cloth.matrixWorld).distanceTo(hips)).toBeLessThan(1.5); }
});

test("the pack keeps its own green while you walk alone, and is dyed your colour in a room", () => {
  const seen = (room: boolean) => { const fig = clone(model.scene); dress(model.scene, fig, { hex: 0x3060d0, room }); return meshes(fig).find((m) => !Array.isArray(m.material) && m.material.vertexColors)!.material; };
  expect(seen(true)).not.toBe(seen(false));
  expect(seen(true)).toBe(seen(true)); // two friends in one colour share a material
});
