// What is left of a ship: her own hull, torn into a few big scorched pieces that drift apart and turn where she went
// down. Cut from the middle level of a hull that has one (`hull-glb.ts`), and from the near one of a hull that hasn't.
import * as THREE from "three";

/** Seconds the pieces drift, as long as the scraps round them (`blasts.ts`). */
export const DRIFTS = 90;
/** The most wrecks up at once: the oldest goes first. */
const MOST = 10;

type Piece = { geo: THREE.BufferGeometry; at: THREE.Vector3 };
/** By the level's own geometry, which every ship of a kind shares: cut once. */
const cut = new WeakMap<THREE.BufferGeometry, Piece[]>();

/** Where a hull comes apart, as shares of her length and beam: a wide one in five, a long thin one in three. */
const SEEDS = {
  wide: [[0.34, 0], [0.04, 0.26], [0.0, -0.24], [-0.33, 0.28], [-0.36, -0.26]],
  long: [[0.33, 0], [0.02, 0], [-0.33, 0]],
} as const;

/** A level cut in pieces, in the hull's own metres, each about its own middle: every face goes to the seed nearest it,
 *  a little by chance so the edges are ragged, and is burnt darker the nearer it is to a tear. All of it is dark, so a
 *  wreck is never taken for a ship still in the fight. */
export function tear(level: THREE.Object3D): Piece[] {
  let own: THREE.BufferGeometry | undefined;
  level.traverse((o) => { if (!own && o instanceof THREE.Mesh && !o.userData.engine) own = o.geometry; });
  const had = own && cut.get(own);
  if (had) return had;
  const at: number[] = [], tint: number[] = [], v = new THREE.Vector3(), m = new THREE.Matrix4();
  level.updateWorldMatrix(true, true);
  const back = level.matrixWorld.clone().invert();
  level.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.engine) return;
    const g: THREE.BufferGeometry = o.geometry, p = g.getAttribute("position"), c = g.getAttribute("color"), n = g.index?.count ?? p.count;
    // Her own paint, whatever look she is in now (`userData.mat`, as `scene.ts` keeps it).
    const paint: unknown = o.userData.mat ?? o.material, own = paint instanceof THREE.MeshStandardMaterial ? paint.color : new THREE.Color(0.4, 0.4, 0.4);
    m.multiplyMatrices(back, o.matrixWorld);
    for (let j = 0; j < n; j++) {
      const i = g.index ? g.index.getX(j) : j;
      v.fromBufferAttribute(p, i).applyMatrix4(m); at.push(v.x, v.y, v.z);
      tint.push(own.r * (c?.getX(i) ?? 1), own.g * (c?.getY(i) ?? 1), own.b * (c?.getZ(i) ?? 1));
    }
  });
  const box = new THREE.Box3().setFromArray(at), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const seeds = SEEDS[size.x > size.z * 2.6 ? "long" : "wide"].map(([x, z]) => [mid.x + x * size.x, mid.z + z * size.z] as const);
  const laid = seeds.map(() => ({ at: [] as number[], tint: [] as number[] }));
  for (let f = 0; f < at.length; f += 9) {
    const x = (at[f]! + at[f + 3]! + at[f + 6]!) / 3, z = (at[f + 2]! + at[f + 5]! + at[f + 8]!) / 3;
    const chance = Math.abs(Math.sin(f * 12.9898 + x * 0.37) * 43758.5453) % 1;
    // The nearest seed and how much further the next one is, without a list per face: this runs as she dies.
    let first = Infinity, next = Infinity, own = 0;
    for (let i = 0; i < seeds.length; i++) {
      const dx = x - seeds[i]![0], dz = z - seeds[i]![1], d = Math.sqrt(dx * dx + dz * dz) * (1 + 0.1 * chance * (i % 2 ? 1 : -1));
      if (d < first) { next = first; first = d; own = i; } else if (d < next) next = d;
    }
    const k = 0.1 + 0.4 * Math.min(1, (next - first) / (size.x * 0.16)), one = laid[own]!;
    for (let i = 0; i < 9; i++) { one.at.push(at[f + i]!); one.tint.push(tint[f + i]! * k); }
  }
  const pieces = laid.filter((l) => l.at.length).map((l) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(l.at, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(l.tint, 3));
    geo.computeBoundingBox();
    const middle = geo.boundingBox!.getCenter(new THREE.Vector3());
    geo.translate(-middle.x, -middle.y, -middle.z);
    return { geo, at: middle };
  });
  if (own) cut.set(own, pieces);
  return pieces;
}

type Wreck = { root: THREE.Group; from: number; wire: THREE.Material; parts: { mesh: THREE.Mesh; at: THREE.Vector3; way: THREE.Vector3; spin: THREE.Vector3 }[] };

/** Every wreck adrift. */
export class Wrecks {
  private up: Wreck[] = [];
  // Both faces drawn: a torn hull is open, and what shows inside it is the back of the far plating.
  private hull = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0.1 });
  constructor(private scene: THREE.Scene) {}

  get count() { return this.up.length; }

  /** The hull in `g` comes apart where she is now. `wire`: what she wears in the holo look. */
  add(g: THREE.Group, now: number, wire: THREE.Material) {
    const lod = g.children[0];
    if (!(lod instanceof THREE.LOD)) return;
    const root = new THREE.Group();
    root.position.copy(g.position); root.quaternion.copy(g.quaternion); root.scale.copy(g.scale);
    const parts = tear(lod.levels[lod.levels.length > 2 ? 1 : 0]!.object).map(({ geo, at }, i) => {
      const mesh = new THREE.Mesh(geo, this.hull), roll = (n: number) => Math.sin((i + 1) * 78.233 * n + g.position.x) * 0.5;
      root.add(mesh);
      // Outward from her middle, slowly, and turning slowly: these are the heavy pieces.
      const way = at.clone().multiplyScalar(0.14).add(new THREE.Vector3(roll(1), roll(2) * 2, roll(3)).multiplyScalar(at.length() * 0.02));
      return { mesh, at, way, spin: new THREE.Vector3(roll(4), roll(5) * 0.5, roll(6)).multiplyScalar(0.2) };
    });
    this.scene.add(root);
    this.up.push({ root, from: now, wire, parts });
    if (this.up.length > MOST) this.scene.remove(this.up.shift()!.root);
  }

  draw(now: number, holo: boolean) {
    this.up = this.up.filter((w) => {
      const t = now - w.from;
      if (t >= DRIFTS) { this.scene.remove(w.root); return false; }
      const go = t / (1 + t * 0.06), left = t > DRIFTS * 0.9 ? (DRIFTS - t) / (DRIFTS * 0.1) : 1;
      for (const { mesh, at, way, spin } of w.parts) {
        mesh.material = holo ? w.wire : this.hull;
        mesh.position.copy(at).addScaledVector(way, go);
        mesh.rotation.set(spin.x * go, spin.y * go, spin.z * go);
        mesh.scale.setScalar(left);
      }
      return true;
    });
  }

  clear() { for (const w of this.up) this.scene.remove(w.root); this.up = []; }
}
