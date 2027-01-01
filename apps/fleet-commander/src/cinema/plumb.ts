// How high a hull is at a place, seen from straight above it or below. Seating a ship's guns asks this hundreds of times,
// and a raycaster tries every triangle of the hull each time: two seconds of a film's loading. Every one of those rays is
// upright, so the triangles are sorted once into squares of the deck, and a ray tries only the few in its own.
import * as THREE from "three";

/** Three corners, and which way it can be seen from: 1 above, -1 below, 0 both. */
type Face = readonly [ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, seen: -1 | 0 | 1];

/** The hull's height at (x, z), the first thing met coming down from `tall` (`up` 1) or up from below it (-1). Null: nothing there. */
export function plumb(hull: THREE.Object3D, tall: number): (x: number, z: number, up: 1 | -1) => number | null {
  hull.updateMatrixWorld(true);
  const faces: Face[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, plain = true;
  hull.traverse((o) => {
    if (o instanceof THREE.InstancedMesh || o instanceof THREE.SkinnedMesh || o instanceof THREE.Line || o instanceof THREE.Points || o instanceof THREE.Sprite) plain = false;
    if (!plain || !(o instanceof THREE.Mesh)) return;
    const geo: THREE.BufferGeometry = o.geometry, at = geo.getAttribute("position"), ix = geo.index, all = ix ? ix.count : at?.count ?? 0, many: readonly THREE.Material[] | null = Array.isArray(o.material) ? o.material : null;
    const turned = o.matrixWorld.determinant() < 0 ? -1 : 1, from = geo.drawRange.start, to = Math.min(all, from + geo.drawRange.count);
    const lay = (i0: number, i1: number, mat: THREE.Material | undefined) => {
      if (!mat) return;
      for (let i = i0; i + 2 < i1; i += 3) {
        for (const [k, v] of [a, b, c].entries()) v.fromBufferAttribute(at, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld);
        const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
        if (!ny) continue; // On edge: an upright ray runs along it.
        const way = ny * turned > 0 ? 1 : -1;
        faces.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, mat.side === THREE.DoubleSide ? 0 : mat.side === THREE.BackSide ? (way > 0 ? -1 : 1) : way]);
        x0 = Math.min(x0, a.x, b.x, c.x); x1 = Math.max(x1, a.x, b.x, c.x); z0 = Math.min(z0, a.z, b.z, c.z); z1 = Math.max(z1, a.z, b.z, c.z);
      }
    };
    if (many) for (const g of geo.groups) lay(Math.max(g.start, from), Math.min(to, g.start + g.count), many[g.materialIndex ?? 0]);
    else lay(from, to, o.material);
  });
  // Something here is not plain triangles: the slow way knows them all.
  if (!plain) {
    const ray = new THREE.Raycaster();
    return (x, z, up) => { ray.set(a.set(x, up * tall, z), b.set(0, -up, 0)); return ray.intersectObject(hull, true)[0]?.point.y ?? null; };
  }
  const across = 64, wide = (x1 - x0) / across || 1, deep = (z1 - z0) / across || 1, squares: Face[][] = Array.from({ length: across * across }, () => []);
  const col = (x: number) => Math.min(across - 1, Math.max(0, Math.floor((x - x0) / wide))), row = (z: number) => Math.min(across - 1, Math.max(0, Math.floor((z - z0) / deep)));
  for (const f of faces) for (let i = col(Math.min(f[0], f[3], f[6])), i1 = col(Math.max(f[0], f[3], f[6])); i <= i1; i++) for (let k = row(Math.min(f[2], f[5], f[8])), k1 = row(Math.max(f[2], f[5], f[8])); k <= k1; k++) squares[k * across + i]!.push(f);
  return (x, z, up) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return null;
    let best: number | null = null;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz, seen] of squares[row(z) * across + col(x)]!) {
      if (seen === -up) continue;
      const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az), v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (v < 0 || w < 0 || v + w > 1) continue;
      const y = ay + v * (by - ay) + w * (cy - ay);
      if (y * up <= tall && (best === null || y * up > best * up)) best = y;
    }
    return best;
  };
}
