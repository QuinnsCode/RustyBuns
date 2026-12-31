// What stands between the camera and you, so the towns (town-view.ts, #8505) and the cities' streets (city-view.ts, #8515)
// can leave it undrawn.
import * as THREE from "three";

/** The parts of you a camera has to see: [to the side, up], in metres. */
const SEEN = [[0, 0.5], [0, 1.2], [0, 1.8], [-0.4, 1.2], [0.4, 1.2]] as const;
const ray = new THREE.Raycaster(), eye = new THREE.Vector3(), way = new THREE.Vector3(), hits: THREE.Intersection[] = [];

/** Which of `things` a camera at `from` would see in front of you, from your knees to your head and at either shoulder.
 *  `from` and `you` (your feet) are in the metres of `space`; the things' own world matrices must be up to date. */
export function inTheWay(things: THREE.Object3D[], space: THREE.Matrix4, from: { x: number; y: number; z: number }, you: { x: number; y?: number; z: number }): Set<THREE.Object3D> {
  const out = new Set<THREE.Object3D>(), off = Math.hypot(from.x - you.x, from.z - you.z) || 1, sx = (from.z - you.z) / off, sz = (you.x - from.x) / off;
  eye.set(from.x, from.y, from.z).applyMatrix4(space);
  for (const [side, up] of SEEN) {
    way.set(you.x + sx * side, (you.y ?? 0) + up, you.z + sz * side).applyMatrix4(space).sub(eye);
    ray.far = way.length(); ray.set(eye, way.normalize());
    hits.length = 0;
    for (const h of ray.intersectObjects(things, false, hits)) out.add(h.object);
  }
  return out;
}
