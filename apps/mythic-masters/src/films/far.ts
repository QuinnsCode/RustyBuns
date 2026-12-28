// The far country of a film's set: a forest that runs out to the hills, for a lens that sees a kilometre. The kit's own
// plants are for close by; these are a few triangles each, thousands to a draw, and the haze does the rest.
import * as THREE from "three";
import { type Kit, lerp, mulberry32 } from "./kit.ts";

type Height = (x: number, z: number) => number;
/** A fir one metre tall: `tiers` ragged skirts of `points` boughs, dark underneath and light at the tips. */
function fir(tiers: number, points: number, seed: number) {
  const r = mulberry32(seed), pos: number[] = [], col: number[] = [];
  const put = (x: number, y: number, z: number, k: number) => { pos.push(x, y, z); col.push(k, k, k); };
  for (let t = 0; t < tiers; t++) {
    const u = t / Math.max(1, tiers - 1), top = lerp(0.42, 1, u), low = lerp(0.06, 0.74, u), wide = lerp(0.2, 0.07, u), turn = r() * 6.28;
    const rim = Array.from({ length: points * 2 }, (_, i) => { const a = turn + (i / (points * 2)) * Math.PI * 2, out = i % 2 ? 0.55 : 0.85 + r() * 0.35; return [Math.cos(a) * wide * out, low + (i % 2 ? 0.07 : r() * 0.03), Math.sin(a) * wide * out, i % 2 ? 0.45 : 1] as const; });
    rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length]!; put(0, top, 0, 0.7 + 0.3 * u); put(b[0], b[1], b[2], b[3]); put(a[0], a[1], a[2], a[3]); });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

/** The forest and the land it stands on, from 85 m out to the horizon. `open` is where nothing grows. `on()` it in every shot that looks out. */
export function farCountry(kit: Kit, land: Height, open: (x: number, z: number) => boolean, o: { /** What the trees and the ground are tinted. */ green: number; gold: number; earth: number; seed: number }) {
  const group = new THREE.Group(), r = mulberry32(o.seed), all: { dispose(): void }[] = [], at = new THREE.Object3D(), c = new THREE.Color();
  const wood = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); all.push(wood);
  /** Stands and gaps, so it is a forest and not a crop. */
  const thick = (x: number, z: number) => 0.62 + 0.3 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.027) + 0.25 * Math.sin(x * 0.007 - z * 0.011);
  const plant = (g: THREE.BufferGeometry, many: number, near: number, far: number, wide: number) => {
    const spots: [number, number][] = [];
    for (let i = 0; i < many * 5 && spots.length < many; i++) { const a = r() * Math.PI * 2, d = near * (far / near) ** r(), x = Math.cos(a) * d, z = Math.sin(a) * d; if (r() < thick(x, z) && !open(x, z)) spots.push([x, z]); }
    const mesh = new THREE.InstancedMesh(g, wood, spots.length);
    spots.forEach(([x, z], i) => {
      const d = Math.hypot(x, z), tall = 9 + r() ** 1.4 * 15, w = tall * wide * (0.8 + r() * 0.5) * (1 + 0.8 * Math.min(1, d / 1400));
      at.position.set(x, land(x, z) - 0.4, z); at.rotation.set(0, r() * 6.28, 0); at.scale.set(w, tall, w); at.updateMatrix(); mesh.setMatrixAt(i, at.matrix);
      mesh.setColorAt(i, c.setHex(r() < 0.13 ? o.gold : o.green).multiplyScalar(0.6 + r() * 0.7));
    });
    mesh.frustumCulled = false; group.add(mesh); all.push(g, mesh);
  };
  plant(fir(4, 5, 1), kit.low ? 1900 : 3600, 85, 330, 1.05);
  plant(fir(3, 3, 2), kit.low ? 4000 : 9500, 300, 1500, 1.3);
  // the land beyond the kit's own square of it
  const RINGS = 26, ROUND = 120, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= RINGS; i++) for (let k = 0; k <= ROUND; k++) { const d = 560 * (2300 / 560) ** (i / RINGS), a = (k / ROUND) * Math.PI * 2, x = Math.cos(a) * d, z = Math.sin(a) * d; pos.push(x, land(x, z) - (d < 940 ? 2 : 0), z); }
  for (let i = 0; i < RINGS; i++) for (let k = 0; k < ROUND; k++) { const p = i * (ROUND + 1) + k, q = p + ROUND + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(), floor = new THREE.MeshLambertMaterial({ color: o.earth, side: THREE.DoubleSide });
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const ground = new THREE.Mesh(g, floor); ground.frustumCulled = false; group.add(ground); all.push(g, floor);
  return kit.prop(group, () => { for (const x of all) x.dispose(); });
}
