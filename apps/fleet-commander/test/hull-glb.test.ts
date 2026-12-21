// The Blender hulls (blender/hulls.py): every ship kind has its GLB, each the size its sheet says, lit where it should
// be, small to download, with a far level under half its near one's triangles.
import { expect, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { parseHull } from "../src/view/hull-glb.ts";
import { SHEETS } from "../src/view/sheets.ts";

const tris = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((m) => { if (m instanceof THREE.Mesh) n += (m.geometry.index ?? m.geometry.getAttribute("position")).count / 3; });
  return n;
};

test("every hull's GLB matches its sheet, glows at its drives, goes cheap far off and stays small", async () => {
  for (const [kind, sheet] of Object.entries(SHEETS)) {
    const file = join(import.meta.dir, "../public/ships", `${kind}.glb`);
    const bytes = readFileSync(file);
    const { near, far } = await parseHull(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const size = new THREE.Box3().setFromObject(near).getSize(new THREE.Vector3());
    // Length and beam within 12% of the sheet's (burns and muzzles stand proud), height within 20%; the station
    // stands on its spindle, so its length and beam are both across its ring.
    const got = { length: size.x / sheet.length, beam: size.z / sheet.beam, height: size.y / sheet.height };
    const near1 = (k: number, within: number) => Math.abs(k - 1) < within;
    expect([kind, near1(got.length, 0.12), near1(got.beam, 0.12), near1(got.height, 0.2)]).toEqual([kind, true, true, true]);
    let lit = 0;
    // Its drives burn in its side's colour, blue or orange, not clipped to white.
    const drive = { navy: "glow-engine", rim: "glow-fire" }[sheet.side];
    const burns: string[] = [];
    near.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.engine) return;
      lit++;
      if (o.material instanceof THREE.MeshBasicMaterial && o.material.name === drive) burns.push(o.material.color.getHexString());
    });
    // (The station has no drives.)
    expect([kind, new Set(burns)]).toEqual([kind, new Set(kind === "station" ? [] : [{ navy: "b4e2ff", rim: "ff963c" }[sheet.side]])]);
    expect([kind, lit > 0, tris(far) < tris(near) / 2, statSync(file).size < 700_000]).toEqual([kind, true, true, true]);
  }
});

test("a GLB without its two levels is turned away", async () => {
  const empty = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0" }, scenes: [{ nodes: [] }], scene: 0 }));
  await expect(parseHull(empty.buffer)).rejects.toThrow("near and far");
});
