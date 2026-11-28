import { expect, test } from "bun:test";
import * as THREE from "three";
import { gear, gearJacks, guitarFinish } from "../src/gear.ts";

const numbered = (stem: string) => [1, 2, 3, 4, 5, 6].map((n) => `${stem}-${n}`);
const painted = (look: ReturnType<typeof guitarFinish>) => (look.lacquer as THREE.MeshStandardMaterial).color.getHex();

test("the guitar in two paint jobs has its parts, and the jack, grab and strings where players' hands go", () => {
  for (const seed of [6, 7]) {
    const look = guitarFinish(seed), g = gear("guitar", { look });
    for (const part of ["body", "neck", "pickup-neck", "pickup-bridge", ...numbered("string"), ...numbered("tuner")]) expect(g.getObjectByName(part), part).toBeDefined();
    expect(g.getObjectByName("grab")!.position.toArray()).toEqual([0, 0.68, 0.02]);
    gearJacks(g).get("line-out")!.position.toArray().forEach((v, i) => expect(v).toBeCloseTo([0.11, 0.07, 0.028][i]!, 6));
    // fm-daw's NECK (studio/fingers.ts): nut at 0.795, a 0.655 scale
    expect(g.getObjectByName("string-1")!.position.y).toBeCloseTo(0.795 - 0.655, 6);
    // the room stretches the model's box to its own size, so the box has to stay the guitar's
    const size = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
    [0.33, 1, 0.05].forEach((s, i) => expect(Math.abs(size.getComponent(i) - s) / s).toBeLessThan(0.05));
    // a bad outline gives NaN corners, and that piece is silently not drawn
    for (const m of g.children) if (m instanceof THREE.Mesh) expect((m.geometry as THREE.BufferGeometry).getAttribute("position").array.every(Number.isFinite), m.name).toBe(true);
    expect((g.getObjectByName("guitar-lacquer") as THREE.Mesh).material).toBe(look.lacquer);
  }
  expect(painted(guitarFinish(6))).not.toBe(painted(guitarFinish(7)));
  expect(painted(guitarFinish(6))).toBe(painted(guitarFinish(6)));
});
