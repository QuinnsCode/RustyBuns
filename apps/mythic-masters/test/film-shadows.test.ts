import { expect, test } from "bun:test";
import * as THREE from "three";
import { ownShadows } from "../src/films/warm.ts";

const box = new THREE.BoxGeometry(), cast = <T extends THREE.Object3D>(o: T) => { o.castShadow = true; return o; };

test("each kind of shadow caster has a depth material no other kind shares, so none is looked up again when the lamps change", () => {
  const cloth = new THREE.MeshStandardMaterial(), sheet = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), leaf = new THREE.MeshStandardMaterial({ alphaTest: 0.4, map: new THREE.Texture() });
  const plain = cast(new THREE.Mesh(box, cloth)), again = cast(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: 0xff0000 }))), both = cast(new THREE.Mesh(box, sheet)), cut = cast(new THREE.Mesh(box, leaf)), pictured = cast(new THREE.Mesh(box, new THREE.MeshStandardMaterial({ map: new THREE.Texture() })));
  const many = cast(new THREE.InstancedMesh(box, cloth, 2)), tinted = cast(new THREE.InstancedMesh(box, cloth, 2)), skinned = cast(new THREE.SkinnedMesh(box, cloth)), still = new THREE.Mesh(box, cloth);
  tinted.setColorAt(0, new THREE.Color(1, 0, 0));
  const scene = new THREE.Scene().add(plain, again, both, cut, pictured, many, tinted, skinned, still), { stand } = ownShadows(scene);
  const kinds = [plain, both, cut, pictured, many, tinted, skinned].map((o) => o.customDepthMaterial);
  expect(new Set(kinds).size).toBe(7);
  expect(kinds.every((m) => m instanceof THREE.MeshDepthMaterial)).toBe(true);
  expect(again.customDepthMaterial).toBe(plain.customDepthMaterial!); // the colour of a thing is not in its shadow
  expect(still.customDepthMaterial).toBeUndefined();
  expect(stand.children.length).toBe(7); // one of each, to compile
  // the shadow is the one three would have drawn: its back faces, and a leaf's holes
  expect(plain.customDepthMaterial).toMatchObject({ side: THREE.BackSide, alphaTest: 0, map: null });
  expect(both.customDepthMaterial).toMatchObject({ side: THREE.DoubleSide });
  expect(cut.customDepthMaterial).toMatchObject({ alphaTest: 0.4, map: leaf.map });
});
