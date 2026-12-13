// A figure standing about is never still (its head looks about, its chest breathes, its weight drifts) while its feet
// stay planted; and in the painted look it wears an ink line that moves with it.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { human, paintedLook } from "../src/human.ts";

const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

test("standing, the head looks about and the chest breathes over a few seconds, with the feet planted", () => {
  const body = human("average", { top: "tee", hair: "short", hat: "none" }, {}, 4), bn = body.bones;
  body.pose({ speed: 0 }, 0);
  const dir = (q: THREE.Quaternion) => new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const heads: THREE.Vector3[] = [], chests: number[] = [], feet: THREE.Vector3[] = [];
  for (let i = 0; i < 240; i++) {
    body.pose({ speed: 0 }, 1 / 30);
    body.root.updateMatrixWorld(true);
    heads.push(dir(bn.head.getWorldQuaternion(new THREE.Quaternion())));
    chests.push(dir(bn.chest.getWorldQuaternion(new THREE.Quaternion())).y);
    feet.push(at(bn.footL));
  }
  // the gaze turns by more than ten degrees somewhere in eight seconds
  const turn = Math.max(...heads.map((h) => h.angleTo(heads[0]!)));
  expect(turn).toBeGreaterThan(0.17);
  expect(turn).toBeLessThan(0.7);
  // the chest lifts and falls
  expect(Math.max(...chests) - Math.min(...chests)).toBeGreaterThan(0.02);
  // and the foot stays where it is
  expect(Math.max(...feet.map((f) => f.distanceTo(feet[0]!)))).toBeLessThan(0.01);
  body.dispose();
});

test("the painted look draws an ink line round the figure that bends with its bones", () => {
  const body = human("curvy", { top: "shirt", hair: "long", hat: "none" });
  const plain = body.mesh.material;
  paintedLook(body);
  const ink = body.root.getObjectByName("ink") as THREE.SkinnedMesh;
  expect(ink).toBeInstanceOf(THREE.SkinnedMesh);
  expect(ink.skeleton).toBe(body.mesh.skeleton);
  expect(ink.geometry).toBe(body.mesh.geometry);
  expect(body.mesh.material).not.toBe(plain);
  body.dispose();
});
