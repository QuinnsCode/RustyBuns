// The Blender hulls (blender/hulls.py): every ship kind has its GLB, each the size its sheet says, lit where it should
// be, small to download, with a far level under half its near one's triangles.
import { expect, test } from "bun:test";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { BATTLE, MIDDLE_AT, parseHull, swapAt } from "../src/view/hull-glb.ts";
import { SHEETS } from "../src/view/sheets.ts";
import { FAR_AT, sheetModel } from "../src/view/ships.ts";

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

test("a battle hull is the size of the one it replaces, cheaper to draw, and burns in its side's colour", async () => {
  const read = (file: string) => { const b = readFileSync(join(import.meta.dir, "../public/ships", file)); return parseHull(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const draws = (o: THREE.Object3D) => { let n = 0; o.traverse((m) => { if (m instanceof THREE.Mesh) n++; }); return n; };
  for (const kind of BATTLE) {
    const sheet = SHEETS[kind], now = await read(`battle/${kind}.glb`), was = await read(`${kind}.glb`);
    const size = new THREE.Box3().setFromObject(now.near).getSize(new THREE.Vector3());
    // Her length and beam are what a player aims and steers by. Her height may differ: the approved wedges are sleeker.
    expect([kind, Math.abs(size.x / sheet.length - 1) < 0.12, Math.abs(size.z / sheet.beam - 1) < 0.12, Math.abs(size.y / sheet.height - 1) < 0.3]).toEqual([kind, true, true, true]);
    expect([kind, draws(now.near) <= 4, draws(now.near) < draws(was.near), draws(now.far) <= draws(was.far)]).toEqual([kind, true, true, true]);
    expect([kind, !!now.middle && tris(now.middle) < tris(now.near) / 2, !!now.middle && tris(now.far) < tris(now.middle) / 2]).toEqual([kind, true, true]);
    const lit = new Map<string, string>();
    now.near.traverse((o) => { if (o instanceof THREE.Mesh && o.userData.engine && o.material instanceof THREE.MeshBasicMaterial) lit.set(o.material.name, o.material.color.getHexString()); });
    expect([kind, lit.get({ navy: "glow-engine", rim: "glow-fire" }[sheet.side])]).toEqual([kind, { navy: "b4e2ff", rim: "ff963c" }[sheet.side]]);
    // The Liberation's drives are stolen and overfed: orange, with a little of the navy's blue round it.
    expect([kind, lit.has("glow-spill")]).toEqual([kind, sheet.side === "rim"]);
  }
});

test("a hull drawn bigger keeps its fine levels further out, and as wire starts from the middle one", () => {
  const g = sheetModel("destroyer"), lod = g.children[0];
  if (!(lod instanceof THREE.LOD)) throw new Error("a hull has levels");
  const at = () => lod.levels.map((l) => l.distance);
  swapAt(g, 5.5, false);
  expect(at()).toEqual([0, FAR_AT]); // two levels: left as they are
  lod.addLevel(new THREE.Group(), MIDDLE_AT);
  swapAt(g, 2.2, false);
  expect(at()).toEqual([0, MIDDLE_AT * 2.2, FAR_AT * 2.2]);
  swapAt(g, 1, true);
  expect(at()).toEqual([0, 0, FAR_AT]);
});

test("a GLB without its two levels is turned away", async () => {
  const empty = new TextEncoder().encode(JSON.stringify({ asset: { version: "2.0" }, scenes: [{ nodes: [] }], scene: 0 }));
  await expect(parseHull(empty.buffer)).rejects.toThrow("near and far");
});
