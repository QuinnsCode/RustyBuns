// The far hoodoos (scripts/landmarks.ts) as they ship: nothing hangs in the sky. The fin the spires grow from is a sheet
// with no underside, so an edge of it left in the air is see-through from the park and its spires float (#8370).
import { expect, test } from "bun:test";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PEAK_BUDGETS } from "../src/render/peak.ts";

const NEAR = 0.003; // of the crest's height: under a metre on Bryce Canyon's 300 m model

/** The model's triangles as welded corners: the corner positions, and three corner numbers a triangle. */
async function weld(file: string) {
  const { scene } = await new GLTFLoader().parseAsync(await Bun.file(new URL(`../public/models/${file}`, import.meta.url)).arrayBuffer(), "");
  scene.updateMatrixWorld(true);
  const ids = new Map<string, number>(), at: THREE.Vector3[] = [], tris: number[][] = [];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const p = o.geometry.getAttribute("position"), index = o.geometry.getIndex(), n = index?.count ?? p.count;
    const corners = Array.from({ length: n }, (_, i) => {
      const v = new THREE.Vector3().fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(o.matrixWorld);
      const key = v.toArray().map((c) => Math.round(c * 1e5)).join();
      if (!ids.has(key)) { ids.set(key, at.length); at.push(v); }
      return ids.get(key)!;
    });
    for (let i = 0; i < n; i += 3) tris.push(corners.slice(i, i + 3));
  });
  return { at, tris };
}

/** Triangles that share corners, as separate parts. */
function partsOf(count: number, tris: number[][]) {
  const up = Array.from({ length: count }, (_, i) => i);
  const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  for (const [a, b, c] of tris) { up[root(b!)] = root(a!); up[root(c!)] = root(a!); }
  return [...Map.groupBy(tris, (t) => root(t[0]!)).values()];
}

test.each([...PEAK_BUDGETS])("every %s hoodoo stands on the fin or the ground, and the fin's edges reach the ground", async (budget) => {
  const { at, tris } = await weld(`landmark-hoodoos-${budget}.glb`);
  const isSpire = (part: number[][]) => { const s = new THREE.Box3().setFromPoints(part.flat().map((i) => at[i]!)).getSize(new THREE.Vector3()); return s.y > s.x; }; // the rest is the fin, its low bumps and the ground
  const parts = partsOf(at.length, tris), ground = parts.filter((p) => !isSpire(p)), spires = parts.filter(isSpire);
  expect(spires.length).toBeGreaterThanOrEqual(16);

  const sheet = ground.flat(), edges = new Map<string, number[]>();
  for (const t of sheet) for (let k = 0; k < 3; k++) {
    const a = t[k]!, b = t[(k + 1) % 3]!;
    if (!edges.delete(`${b},${a}`)) edges.set(`${a},${b}`, [a, b]);
  }
  expect(Math.max(...[...edges.values()].flat().map((i) => at[i]!.y))).toBeLessThan(NEAR);

  const top = sheet.flat().map((i) => at[i]!).reduce((a, b) => (b.y > a.y ? b : a));
  expect(top.x).toBeLessThan(0); // the high back is away from the park (+x), so the fin never walls off its own spires

  const geo = new THREE.BufferGeometry().setFromPoints(sheet.flat().map((i) => at[i]!));
  const land = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()), down = new THREE.Vector3(0, -1, 0); // front faces only, as the page draws it
  const gaps = spires.flatMap((part) => {
    const corners = [...new Set(part.flat())].map((i) => at[i]!), low = Math.min(...corners.map((v) => v.y));
    return corners.flatMap((v) => {
      if (v.y > low + 1e-4) return [];
      const hit = new THREE.Raycaster(new THREE.Vector3(v.x, 2, v.z), down).intersectObject(land)[0];
      return [hit ? v.y - hit.point.y : Infinity];
    });
  });
  expect(Math.max(...gaps)).toBeLessThan(1e-4);
});
