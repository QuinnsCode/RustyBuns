// The things in a home (#8640): each is the size it says, stands on the floor, costs what it may, and is used by a body
// where its spots say.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { HOME_LIST, homeCount } from "../src/home-list.ts";
import { home, HOME_IDS, homeChoices, homeSpots } from "../src/home.ts";
import { triangles } from "../src/shapes.ts";

test.each(HOME_IDS)("%s: real size, on the floor, within its budget near and far, at every width", (id) => {
  const { wide, budget } = homeChoices(id), said = HOME_LIST.find((x) => x.id === id);
  expect(said).toBeDefined();
  for (const w of new Set(wide)) for (const far of [false, true]) {
    const g = home(id, { wide: w, far }), box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3());
    expect(triangles(g)).toBeLessThanOrEqual(budget[far ? 1 : 0]);
    expect(Math.abs(box.min.y)).toBeLessThan(0.006);
    // from across the room it is the same size, or it would jump as you walk up
    expect(Math.abs(size.x - w)).toBeLessThan(0.2);
    if (w === wide[1]) said?.size.slice(1).forEach((s, k) => expect(Math.abs((k ? size.y : size.z) - s)).toBeLessThan(0.17));
    g.traverse((o) => { if (o instanceof THREE.Mesh) for (const a of ["position", "normal", "uv"]) expect(o.geometry.getAttribute(a).array.every(Number.isFinite)).toBe(true); });
  }
});

test("a body meets each thing where its spots say: on the seat, and within reach of what it touches", () => {
  const ray = new THREE.Raycaster();
  for (const id of HOME_IDS) {
    const g = home(id), box = new THREE.Box3().setFromObject(g), spots = homeSpots(id);
    g.updateMatrixWorld(true);
    expect(spots.length).toBeGreaterThan(0);
    for (const s of spots) {
      const at = new THREE.Vector3(...s.at);
      if (s.does === "stand") { expect(s.at[1]).toBe(0); expect(box.distanceToPoint(at)).toBeLessThan(0.6); }
      else if (id !== "dining-table") { // its chairs are their own things
        ray.set(at.clone().setY(at.y + 0.3), new THREE.Vector3(0, -1, 0));
        expect(Math.abs((ray.intersectObject(g, true)[0]?.point.y ?? 99) - at.y)).toBeLessThan(0.06);
      }
      for (const h of s.hands ?? []) {
        const hand = new THREE.Vector3(...h);
        expect(box.distanceToPoint(hand)).toBeLessThan(0.12);
        expect(hand.distanceTo(at.clone().setY(s.does === "stand" ? 1.35 : at.y + 0.5))).toBeLessThan(1.15);
      }
    }
  }
});

test("a colour goes on its own slot, and two things in one colour share their materials", () => {
  const cloth = (o: THREE.Object3D) => { let m: unknown; o.traverse((x) => { if (x instanceof THREE.Mesh && x.name.endsWith("-cloth")) m = x.material; }); return m; };
  const red = cloth(home("sofa", { colors: { cloth: "#aa2020" } }));
  expect(red instanceof THREE.MeshStandardMaterial && red.color.getHexString()).toBe("aa2020");
  expect(cloth(home("armchair", { colors: { cloth: "#aa2020" } }))).toBe(red);
  expect(cloth(home("sofa"))).not.toBe(red);
});

test("nothing is on the list twice, and what home.ts makes counts as made", () => {
  expect(new Set(HOME_LIST.map((x) => x.id)).size).toBe(HOME_LIST.length);
  expect(HOME_LIST.filter((x) => x.from === "home.ts").length).toBe(HOME_IDS.length);
  const n = homeCount();
  expect(n.made + n.weak + n.missing).toBe(HOME_LIST.length);
});
