// The bearer dressed (src/world/bearer-looks.ts) on the figure the game ships, moved by its own clips.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Gaits } from "../src/world/bearer.ts";
import { dress, LOOKS, type LookId } from "../src/world/bearer-looks.ts";

const bytes = readFileSync(new URL("../public/models/bearer.glb", import.meta.url));
const model = await new Promise<GLTF>((ok, bad) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "", ok, bad));
const meshes = (o: THREE.Object3D) => { const m: THREE.SkinnedMesh[] = []; o.traverse((q) => { if (q instanceof THREE.SkinnedMesh) m.push(q); }); return m; };

test("every look goes on in no more draws than the black figure, and its cloth stays on the body as they run", () => {
  for (const id of Object.keys(LOOKS) as LookId[]) {
    const fig = clone(model.scene);
    expect(dress(model.scene, fig, id, 0x8a0a10)).toBeDefined();
    expect(meshes(fig).length).toBeLessThan(meshes(model.scene).length);
    const cloth = meshes(fig).find((m) => !Array.isArray(m.material) && m.material.vertexColors)!, gaits = new Gaits(fig, model.animations), at = new THREE.Vector3(), hips = new THREE.Vector3();
    for (let i = 0; i < 90; i++) gaits.update(9 / 60, 1 / 60);
    fig.updateMatrixWorld(true); cloth.skeleton.bones.find((b) => b.name === "Hips")!.getWorldPosition(hips);
    for (let i = 0; i < cloth.geometry.getAttribute("position").count; i += 7) { cloth.getVertexPosition(i, at); expect(at.applyMatrix4(cloth.matrixWorld).distanceTo(hips)).toBeLessThan(1.5); }
  }
});
