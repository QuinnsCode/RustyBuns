// scripts/bake.ts (`bun run bake <app>`) on a sample GLB. It lives here because three, which makes the sample, is this package's.
import { expect, setDefaultTimeout, test } from "bun:test";
import { NodeIO } from "@gltf-transform/core";
import * as THREE from "three";
import { readModelFile, toGlb } from "../src/glb.ts";
import { creditLines } from "../../util/src/credits.ts";
import { bakeGlb, LODS } from "../../../scripts/bake.ts";

setDefaultTimeout(30_000);

const buf = (b: Uint8Array): ArrayBuffer => b.slice().buffer;

/** A detailed sample: a 2 m sphere on a 1 x 0.5 x 3 box, with its author written in the GLB's asset extras. */
async function sample(): Promise<Uint8Array> {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ color: 0x8844aa })));
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 3), new THREE.MeshStandardMaterial({ color: 0x44aa88 }));
  box.position.set(0, -1.2, 0);
  g.add(box);
  const io = new NodeIO(), doc = await io.readBinary(new Uint8Array(await toGlb(g)));
  doc.getRoot().getAsset().extras = { author: "Test Maker", license: "CC0" };
  return io.writeBinary(doc);
}

test("a baked GLB is smaller, still reads through readModelFile, keeps its bounds, and its copies draw fewer triangles", async () => {
  const src = await sample();
  const baked = await bakeGlb(src);
  expect(baked.full.byteLength).toBeLessThan(src.byteLength);
  const before = await readModelFile(buf(src), "glb"), after = await readModelFile(buf(baked.full), "glb");
  for (const k of ["w", "d", "h"] as const) expect(after.size[k]).toBeCloseTo(before.size[k], 2);
  expect(after.tris).toBe(before.tris);
  expect(baked.lods).toHaveLength(LODS.length);
  let last = after.tris;
  for (const l of baked.lods) {
    const m = await readModelFile(buf(l), "glb");
    expect(m.tris).toBeLessThan(last);
    last = m.tris;
  }
  expect(baked.credit).toMatchObject({ author: "Test Maker", license: "CC0" });
  expect(creditLines({ files: [{ file: "models/sample.glb", ...baked.credit }] })).toBe("models/sample.glb by Test Maker (CC0)");
});

test("a credits.json entry overrides the GLB's own metadata and travels in the baked file", async () => {
  const baked = await bakeGlb(await sample(), { title: "Sample", license: "CC-BY 4.0" });
  expect(baked.credit).toMatchObject({ title: "Sample", author: "Test Maker", license: "CC-BY 4.0" });
  // the GLB's JSON chunk is plain text
  expect(new TextDecoder().decode(baked.full)).toContain(`"copyright":"Sample by Test Maker (CC-BY 4.0)"`);
});
