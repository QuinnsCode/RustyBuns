// The heroic builds push the measured body's numbers and nothing else: the skeleton stays inside the skin with both feet on
// the floor, each reads as what it is called, and a body that asks for no style is the body it always was.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { BUILDS, HEROES, human, measure, sculpt, type Build } from "../src/human.ts";

const outfit = { top: "shirt", hair: "short", hat: "none" } as const;
/** How far each build's points are from the middle on average, across, up and forward, before heroes were added (#8322). */
const KEPT: Record<string, number[]> = {
  average: [0.0528273, 1.4951337, 0.0608726],
  slender: [0.0498851, 1.4332524, 0.0586391],
  athletic: [0.0548158, 1.5580486, 0.0623076],
  curvy: [0.0501601, 1.3969184, 0.0586816],
  heavy: [0.0564077, 1.5226762, 0.0635013],
  pear: [0.0521302, 1.4143191, 0.0598597],
  lanky: [0.0547199, 1.640014, 0.063128],
  petite: [0.0480154, 1.325491, 0.0566316],
  stocky: [0.053, 1.4059561, 0.0601527],
  strong: [0.0525506, 1.4777556, 0.0605039],
};
const heroes: [string, Build][] = Object.entries(HEROES);

/** Is there skin to every side of `from`, close by: ahead, behind, left and right? */
function wraps(pos: THREE.BufferAttribute, index: THREE.BufferAttribute, from: THREE.Vector3): boolean {
  const ray = new THREE.Ray(from), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([x, z]) => {
    ray.direction.set(x!, 0.001, z!).normalize();
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(pos, index.getX(i)); b.fromBufferAttribute(pos, index.getX(i + 1)); c.fromBufferAttribute(pos, index.getX(i + 2));
      if (ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(from) < 0.45) return true;
    }
    return false;
  });
}

test.each(heroes)("%s: every joint is inside the body, and the feet are flat on the floor", (_name, build) => {
  const h = human(build, outfit), d = measure(build), geo = h.mesh.geometry;
  const pos = geo.getAttribute("position") as THREE.BufferAttribute, index = geo.getIndex()!;
  const out = Object.entries(d.joints).filter(([, j]) => !wraps(pos, index, new THREE.Vector3(...j))).map(([n]) => n);
  expect(out).toEqual([]);
  let low = Infinity, high = 0;
  for (let i = 0; i < pos.count; i++) { low = Math.min(low, pos.getY(i)); high = Math.max(high, pos.getY(i)); }
  expect(Math.abs(low)).toBeLessThan(0.002);
  expect(high).toBeGreaterThan(build.height);
  // and walking, neither foot sinks or floats
  for (let i = 0; i < 60; i++) {
    h.pose({ speed: 1.4 }, 1 / 30);
    h.root.updateMatrixWorld(true);
    const feet = [h.bones.footR, h.bones.footL].map((f) => f.getWorldPosition(new THREE.Vector3()).y);
    expect(Math.min(...feet)).toBeGreaterThan(d.ankle - 0.03);
    expect(Math.min(...feet)).toBeLessThan(d.ankle + 0.08);
  }
  h.dispose();
});

test("each hero is what it is called, next to the average body", () => {
  const m = (b: Build) => { const d = measure(b); return { heads: d.height / d.headH, legs: d.hipY / d.height, wide: d.shoulderX / d.height, waist: d.torso.waist.w / d.shoulderX }; };
  const plain = m(BUILDS.average), tall = m(HEROES.leanTall), burly = m(HEROES.broadBurly), wiry = m(HEROES.compactWiry), heavy = m(HEROES.heavySet);
  expect(tall.heads).toBeGreaterThan(8);
  expect(tall.legs).toBeGreaterThan(plain.legs + 0.025);
  expect(burly.wide).toBeGreaterThan(plain.wide * 1.2);
  expect(HEROES.compactWiry.height).toBeLessThan(1.7);
  expect(wiry.waist).toBeLessThan(plain.waist * 0.9);
  expect(heavy.waist).toBeGreaterThan(plain.waist);
});

test("no style, an empty one and one of all zeros are the same body to the byte", () => {
  const bytes = (b: Build) => { const s = sculpt({ build: b, outfit, seed: 3 }); return Object.values(s.at).map((a) => Bun.hash(new Uint8Array(a.array.buffer)).toString()); };
  const zero = { legs: 0, head: 0, neck: 0, nape: 0, shoulders: 0, waist: 0, upperArms: 0, forearms: 0, hands: 0, feet: 0, thighs: 0, planes: 0, cut: 0 };
  const was = bytes(BUILDS.stocky);
  expect(bytes({ ...BUILDS.stocky, style: {} })).toEqual(was);
  expect(bytes({ ...BUILDS.stocky, style: zero })).toEqual(was);
});

test("the ten everyday builds are the bodies they were: a change here changes every app's people", () => {
  for (const [name, build] of Object.entries(BUILDS)) {
    const at = sculpt({ build, outfit, seed: 3 }).at.position.array, mean = [0, 0, 0];
    at.forEach((v, i) => { mean[i % 3]! += Math.abs(v) / (at.length / 3); });
    // to a hundredth of a millimetre: two machines' sines differ far below that
    mean.forEach((v, i) => expect([name, i, Math.abs(v - KEPT[name]![i]!) < 1e-5]).toEqual([name, i, true]));
  }
});
