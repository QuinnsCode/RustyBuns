// The greys' run to the light (src/saucer): they waddle, but a foot that is down stays down, and each is under the
// light by the time it takes them. A slide or a jump here is what makes a run read as skating.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { STRIDE, stepOf } from "../src/saucer/grey.ts";
import { dash, dashes } from "../src/saucer/pines.ts";

const DESK = dashes(new THREE.Vector3(-0.72, 0, -1.12), new THREE.Vector3(0.74, 0, -1.24), 1), PHONE = dashes(new THREE.Vector3(-0.25, 0, -1.42), new THREE.Vector3(0.34, 0, -1.8), 0), FRAME = 1 / 60;

test("a planted foot stays where it was put", () => {
  let looked = 0;
  for (const legs of [DESK.a, DESK.b, PHONE.a, PHONE.b]) for (let t = 30.9; t < 33.6; t += FRAME) for (const foot of [0, Math.PI]) {
    const a = dash(legs, t), b = dash(legs, t + FRAME), was = stepOf(a.stride + foot), is = stepOf(b.stride + foot);
    if (a.stride === b.stride || was.y > 0 || is.y > 0) continue;
    const gone = ((b.stride - a.stride) / (Math.PI * 2)) * STRIDE;
    expect(Math.abs(gone + is.z - was.z)).toBeLessThan(0.002); looked++;
  }
  expect(looked).toBeGreaterThan(60);
});

test("on a phone held upright they stay in the picture", () => {
  for (const legs of [PHONE.a, PHONE.b]) for (let t = 31; t < 34; t += FRAME) { const { p } = dash(legs, t); expect(Math.abs(p.x) / (0.05 - p.z)).toBeLessThan(0.3); }
});

test("neither jumps, and both end under the light", () => {
  for (const legs of [DESK.a, DESK.b, PHONE.a, PHONE.b]) {
    let last = dash(legs, 30).p;
    for (let t = 30; t < 34; t += FRAME) { const p = dash(legs, t).p; expect(p.distanceTo(last)).toBeLessThan(0.09); last = p; }
    expect(Math.hypot(last.x, last.z + 2.7)).toBeLessThan(0.15);
  }
});
