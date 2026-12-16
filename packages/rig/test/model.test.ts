// flat (src/model.ts): a baked GLB's attributes come quantised and interleaved (meshopt); flat hands back plain floats
// with the same values, so a caller can move them past ±1 without clipping (Mythic Masters' flora, #8060).
import { expect, test } from "bun:test";
import * as THREE from "three";
import { flat } from "../src/model.ts";

test("a 16-bit normalised, interleaved position comes back as floats that move past ±1 unclipped", () => {
  const raw = new Int16Array([32767, 0, -32767, 0, 16384, 0, 0, 0]); // two vertices, x y z plus one padding slot each
  const quantised = new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(raw, 4), 3, 0, true);
  const a = flat(quantised);
  expect(a.array).toBeInstanceOf(Float32Array);
  expect(Array.from(a.array, (v) => +v.toFixed(3))).toEqual([1, 0, -1, 0, 0.5, 0]);
  const g = new THREE.BufferGeometry().setAttribute("position", a).scale(3, 3, 3);
  expect(g.attributes.position!.getX(0)).toBeCloseTo(3, 3);
  expect(g.attributes.position!.getZ(0)).toBeCloseTo(-3, 3);
});
