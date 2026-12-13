// scripts/bake.ts (`bun run bake <app>`) on a sample GLB. It lives here because three, which makes the sample, is this package's.
import { expect, setDefaultTimeout, test } from "bun:test";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { deflateSync } from "node:zlib";
import * as THREE from "three";
import { readModelFile, shapeLoader, toGlb } from "../src/glb.ts";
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

/** A 256 px PNG of noise over a gradient (what a hide map looks like to an encoder), written by hand: Bun reads PNGs but
 *  makes none from raw pixels. */
function noisePng(size = 256): Uint8Array {
  const raw = new Uint8Array(size * (size * 3 + 1));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 60;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * (size * 3 + 1) + 1 + x * 3;
    raw[i] = x + rnd(); raw[i + 1] = y + rnd(); raw[i + 2] = 128 + rnd();
  }
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
    dv.setUint32(0, data.length); out.set(new TextEncoder().encode(type), 4); out.set(data, 8);
    dv.setUint32(8 + data.length, Bun.hash.crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, size); dv.setUint32(4, size); ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())];
  return Uint8Array.from(parts.flatMap((p) => [...p]));
}

test("textures bake to KTX2, an eighth of what the JPEG takes on the GPU, shared by the lower-detail copies", async () => {
  const io = new NodeIO(), doc = await io.readBinary(await sample());
  const jpeg = await new Bun.Image(noisePng()).jpeg({ quality: 85 }).bytes();
  const tex = doc.createTexture("hide").setImage(jpeg).setMimeType("image/jpeg");
  for (const m of doc.getRoot().listMaterials()) m.setBaseColorTexture(tex);
  const baked = await bakeGlb(await io.writeBinary(doc));
  await MeshoptDecoder.ready;
  const rio = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
  const ktx = async (b: Uint8Array) => {
    const d = await rio.readBinary(b);
    expect(d.getRoot().listExtensionsRequired().map((e) => e.extensionName)).toContain("KHR_texture_basisu");
    const ts = d.getRoot().listTextures();
    expect(ts.map((t) => t.getMimeType())).toEqual(["image/ktx2"]);
    return ts[0]!.getImage()!;
  };
  const full = await ktx(baked.full);
  expect(new TextDecoder().decode(full.subarray(1, 7))).toBe("KTX 20");
  // a JPEG decodes to 4 bytes a pixel on the GPU, its mips a third more; ETC1S transcodes to half a byte a pixel
  expect(full.byteLength).toBeLessThan((256 * 256 * 4 * 4) / 3 / 8);
  for (const l of baked.lods) expect(await ktx(l)).toEqual(full);
  // and the baked GLB still reads, its texture left to a page's KTX2 loader
  const read = await readModelFile(buf(baked.full), "glb", shapeLoader());
  expect(read.tris).toBeGreaterThan(0);
});
