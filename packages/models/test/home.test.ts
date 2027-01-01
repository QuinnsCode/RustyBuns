// The things in a home (#8640): each is the size it says, stands on the floor, costs what it may, and is used by a body
// where its spots say.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { HOME_LIST, homeCount } from "../src/home-list.ts";
import { settle } from "../src/home-pose.ts";
import { human } from "../src/human.ts";
import { home, HOME_IDS, homeChoices, homeSpots, swatches } from "../src/home.ts";
import { triangles } from "../src/shapes.ts";

test.each(HOME_IDS)("%s: real size, on the floor, within its budget near and far, at every width", (id) => {
  const { wide, budget } = homeChoices(id), said = HOME_LIST.find((x) => x.id === id);
  expect(said).toBeDefined();
  for (const w of new Set(wide)) for (const far of [false, true]) {
    const g = home(id, { wide: w, far }), box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3());
    expect(triangles(g)).toBeLessThanOrEqual(budget[far ? 1 : 0]);
    expect(Math.abs(box.min.y)).toBeLessThan(0.012);
    // from across the room it is the same size, or it would jump as you walk up
    expect(Math.abs(size.x - w)).toBeLessThan(0.2);
    if (w === wide[1]) said?.size.slice(1).forEach((s, k) => expect(Math.abs((k ? size.y : size.z) - s)).toBeLessThan(0.17));
    g.traverse((o) => { if (o instanceof THREE.Mesh) for (const a of ["position", "normal", "uv"]) expect(o.geometry.getAttribute(a).array.every(Number.isFinite)).toBe(true); });
  }
});

test("a body meets each thing where its spots say: on the seat, and within reach of what it touches", () => {
  const ray = new THREE.Raycaster();
  for (const id of HOME_IDS) {
    const g = home(id), box = new THREE.Box3().setFromObject(g), spots = homeSpots(id), floor = -(homeChoices(id).up ?? 0);
    g.updateMatrixWorld(true);
    expect(spots.length).toBeGreaterThan(0);
    for (const s of spots) {
      const at = new THREE.Vector3(...s.at);
      if (s.does === "stand") {
        // on the floor, or on the mat or the tray itself
        expect(Math.abs(s.at[1] - floor)).toBeLessThan(0.06);
        expect(box.distanceToPoint(at.clone().setY(THREE.MathUtils.clamp(at.y, box.min.y, box.max.y)))).toBeLessThan(0.6);
      } else if (!s.bring) { // a chair drawn up to it is its own thing
        // under the middle or either thigh: a toilet seat has a hole in it
        const under = [-0.15, 0, 0.15].flatMap((x) => { ray.set(at.clone().add(new THREE.Vector3(x, 0.3, 0)), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObject(g, true)[0]; return hit ? [hit.point.y] : []; });
        expect(Math.min(...under.map((y) => Math.abs(y - at.y)))).toBeLessThan(0.06);
      }
      for (const h of s.hands ?? []) {
        const hand = new THREE.Vector3(...h);
        expect(box.distanceToPoint(hand)).toBeLessThan(0.12);
        expect(hand.distanceTo(at.clone().setY(at.y + (s.does === "stand" ? 1.35 : 0.5)))).toBeLessThan(1.15);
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

test("what nobody picked a colour for is one of the colours on offer", () => {
  for (const id of HOME_IDS) {
    const offered = swatches(id).map((s) => s.hex.slice(1)), slot = homeChoices(id).main;
    if (!offered.length) continue;
    home(id).traverse((o) => { if (o instanceof THREE.Mesh && o.name === `${id}-${slot}` && o.material instanceof THREE.MeshStandardMaterial) expect(offered).toContain(o.material.color.getHexString()); });
  }
});

test("nothing is on the list twice, and what home.ts makes counts as made", () => {
  expect(new Set(HOME_LIST.map((x) => x.id)).size).toBe(HOME_LIST.length);
  expect(HOME_LIST.filter((x) => x.from === "home.ts").length).toBe(HOME_IDS.length);
  const n = homeCount();
  expect(n.made + n.weak + n.missing).toBe(HOME_LIST.length);
});

test("a body settles into every spot: hands where they go, soles on the floor, its back on the cushion", () => {
  const ray = new THREE.Raycaster();
  for (const id of HOME_IDS) for (const s of homeSpots(id)) {
    const floor = -(homeChoices(id).up ?? 0), room = new THREE.Group(), thing = home(id), h = human("average", { top: "tee", hair: "short", hat: "none" });
    room.add(thing, h.root); h.pose({ speed: 0 }, 0.016);
    expect({ id, off: settle(h, s, floor) < 0.03 }).toEqual({ id, off: true });
    room.updateMatrixWorld(true);
    if (s.does !== "sit") continue;
    for (const f of [h.bones.footR, h.bones.footL]) expect(f.getWorldPosition(new THREE.Vector3()).y - floor - (s.feet?.[0] ?? 0)).toBeCloseTo(0.09, 1);
    if (!s.lean) continue;
    const chest = h.bones.chest.getWorldPosition(new THREE.Vector3()); if (id === "dining-chair") chest.y = 0.735; // its one rail
    ray.set(chest, new THREE.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw)));
    expect({ id, near: (ray.intersectObject(thing, true)[0]?.distance ?? 9) < 0.2 }).toEqual({ id, near: true });
  }
});
