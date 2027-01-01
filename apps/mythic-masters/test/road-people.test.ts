// The road's people as they stand in the world: roadPeople run a frame at a time, and what the bodies do. They come as they are
// ready, in any order, so each is found by name.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { human } from "@rustybuns/models/human";
import { MEETINGS, VEHICLES } from "../src/road.ts";
import { kit } from "../src/world/road-view.ts";
import { castOf, peopled, roadPeople } from "../src/world/road-people.ts";
import { storyBody } from "../src/world/story-folk.ts";

const mat = new THREE.MeshStandardMaterial({ vertexColors: true }), AWAY = { x: 0, z: 60 };
async function stand(t: Parameters<typeof roadPeople>[1]) {
  const into = new THREE.Group(), who = roadPeople(into, t, kit, mat);
  const run = (seconds: number, me: { x: number; z: number }) => { for (let i = 0; i < seconds * 20; i++) who.update(0.05, me, 5); into.updateMatrixWorld(true); };
  for (let i = 0; i < 400 && (run(0.05, AWAY), !into.children.length || into.children.length < (t.crew ? 3 : 1)); i++) await Bun.sleep(25); // sleep: a worker sculpts them
  const bone = (i: number, name: string) => into.children.find((c) => c.name.startsWith(`${["delve", "level", "nil"][i]}:`))!.getObjectByName(name)!;
  /** Which way person i's face points, radians round from straight ahead. */
  const faces = (i: number) => { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(bone(i, "head").getWorldQuaternion(new THREE.Quaternion())); return Math.atan2(f.x, f.z); };
  return { into, run, bone, faces };
}

test("the Second Opinion are three people of three heights, in any costume, who move as they stand and look at whoever walks up", async () => {
  for (const crew of ["feet", "sidecar"] as const) {
    const { into, run, bone, faces } = await stand({ id: "crew", crew });
    expect(into.children).toHaveLength(3);
    const tall = [0, 1, 2].map((i) => bone(i, "head").getWorldPosition(new THREE.Vector3()).y);
    expect(tall[1]! - tall[2]!).toBeGreaterThan(0.15); expect(tall[2]! - tall[0]!).toBeGreaterThan(0.08); // the Captain, Miss Nil, the Doctor
    const hands = () => [0, 1, 2].map((i) => bone(i, "handL").getWorldPosition(new THREE.Vector3())), was = hands();
    run(1.3, AWAY);
    hands().forEach((h, i) => expect(h.distanceTo(was[i]!)).toBeGreaterThan(0.0005));
    run(5, { x: -5, z: 5 }); const left = [0, 1, 2].map(faces);
    run(5, { x: 5, z: 5 });
    [0, 1, 2].forEach((i) => expect(faces(i) - left[i]!).toBeGreaterThan(0.7));
  }
});

test("everybody on the road is the player's own figure in clothes of their own, feet on the ground, and the three dress up for every show that has a costume", async () => {
  const bytes = readFileSync(new URL("../public/models/bearer.glb", import.meta.url));
  const model = await new Promise<GLTF>((ok, bad) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "", ok, bad));
  const everybody = [...VEHICLES.map((crew) => ({ id: "crew", crew })), ...MEETINGS.filter(peopled)].flatMap(castOf), bodies = new Map(everybody.map((c) => [c.story.key, c]));
  expect(bodies.size).toBe(3 * 8 + 10); // the barrow and the walk are in the same clothes, their own; and ten strangers
  for (const [key, c] of bodies) {
    const g = storyBody(model.scene, c.story, human(c.build, { top: "shirt", hair: "short", hat: "none" }))!; g.computeBoundingBox();
    expect([key, Array.from(g.getAttribute("position").array).every(Number.isFinite)]).toEqual([key, true]);
    expect([key, Math.abs(g.boundingBox!.min.y) < 0.06]).toEqual([key, true]);
    expect(g.boundingBox!.max.y).toBeGreaterThan(c.build.height * 0.9);
  }
}, 30_000);
