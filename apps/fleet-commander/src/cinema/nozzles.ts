// The drives as the films see them. The hull models carry a solid block of light behind each drive, which is what makes one
// read from a long way up in the game; close by it is a spike. Here the blocks and the flat plates behind them come off, and
// each drive gets a mouth: a bell you can look into, hot at the back and cooler towards its lip.
import * as THREE from "three";

/** A drive's mouth in hull metres: where the plume starts, how far it reaches up and across, and the larger of the two. */
export type Nozzle = { x: number; y: number; z: number; r: number; high: number; wide: number; round: boolean; /** A stolen drive, overfed: `flames` in `ships/firing.ts` says how it burns. */ forced?: true };

type Lump = { mesh: THREE.Mesh; tris: number[]; lo: THREE.Vector3; hi: THREE.Vector3; taper: number };

/** The separate solids in a lit mesh, and how much narrower each is at its aft end than at its fore end. */
function lumps(mesh: THREE.Mesh): Lump[] {
  const g = mesh.geometry, p = g.getAttribute("position"), n = g.index ? g.index.count : p.count, at = (i: number) => (g.index ? g.index.getX(i) : i);
  const same = new Map<string, number>(), up = Array.from({ length: p.count }, (_, i) => i), top = (i: number): number => { let k = i; while (up[k] !== k) k = up[k] = up[up[k]!]!; return k; };
  const pts = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
  pts.forEach((v, i) => { const key = `${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}`, was = same.get(key); if (was === undefined) same.set(key, i); else up[top(i)] = top(was); });
  for (let i = 0; i < n; i += 3) { up[top(at(i))] = top(at(i + 1)); up[top(at(i + 2))] = top(at(i + 1)); }
  const by = new Map<number, number[]>();
  for (let i = 0; i < n; i += 3) { const k = top(at(i)), had = by.get(k); if (had) had.push(i); else by.set(k, [i]); }
  return [...by.values()].map((tris) => {
    const own = tris.flatMap((i) => [pts[at(i)]!, pts[at(i + 1)]!, pts[at(i + 2)]!]), box = new THREE.Box3().setFromPoints(own), long = box.max.x - box.min.x;
    const across = (keep: (x: number) => boolean) => { const b = new THREE.Box3().setFromPoints(own.filter((v) => keep(v.x))); return Math.max(b.max.y - b.min.y, b.max.z - b.min.z); };
    return { mesh, tris, lo: box.min, hi: box.max, taper: across((x) => x <= box.min.x + long * 0.2) / Math.max(1e-6, across((x) => x >= box.max.x - long * 0.2)) };
  });
}

/** Takes the drives' solid light off a level (a copy of its own: the game goes on using the one it came from) and says where each was. */
export function bare(level: THREE.Object3D, len: number): { level: THREE.Object3D; nozzles: Nozzle[] } {
  const own = level.clone(true), all: Lump[] = [];
  own.updateMatrixWorld(true);
  own.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.Material && /engine|fire/.test(o.material.name)) all.push(...lumps(o)); });
  const aft = all.filter((l) => l.hi.x < -len * 0.2), spikes = aft.filter((l) => l.taper < 0.75 && l.hi.x - l.lo.x > len * 0.006 && Math.max(l.hi.y - l.lo.y, l.hi.z - l.lo.z) > len * 0.008), gone = new Set(spikes), found: Nozzle[] = [];
  for (const s of spikes) {
    const y = (s.lo.y + s.hi.y) / 2, z = (s.lo.z + s.hi.z) / 2;
    const plates = aft.filter((l) => !spikes.includes(l) && l.hi.x - l.lo.x < len * 0.006 && y > l.lo.y && y < l.hi.y && z > l.lo.z && z < l.hi.z && Math.abs(l.lo.x - s.hi.x) < len * 0.08);
    for (const l of plates) gone.add(l);
    const b = plates.sort((p, q) => q.hi.y - q.lo.y + q.hi.z - q.lo.z - (p.hi.y - p.lo.y + p.hi.z - p.lo.z))[0] ?? s, high = (b.hi.y - b.lo.y) / 2, wide = (b.hi.z - b.lo.z) / 2;
    found.push({ x: plates.length ? Math.min(...plates.map((l) => l.lo.x)) : s.hi.x, y: (b.lo.y + b.hi.y) / 2, z: (b.lo.z + b.hi.z) / 2, high, wide, r: Math.max(high, wide), round: b.mesh.material instanceof THREE.Material && /fire/.test(b.mesh.material.name) });
  }
  // A bevelled block comes as loose faces: one drive is the biggest of what lies in the same place.
  const nozzles: Nozzle[] = [];
  for (const n of found.sort((a, b) => b.r - a.r)) if (!nozzles.some((m) => Math.abs(m.y - n.y) < m.high && Math.abs(m.z - n.z) < m.wide)) nozzles.push(n);
  // And what is left of each block: the thin strips of its bevelled edges, some in the hull's own paint, and its end face.
  if (nozzles.length) own.traverse((o) => { if (o instanceof THREE.Mesh && !all.some((l) => l.mesh === o)) all.push(...lumps(o)); });
  for (const l of all) if (nozzles.some((n) => l.lo.x < n.x + len * 0.004 && l.lo.y > n.y - n.high * 1.1 && l.hi.y < n.y + n.high * 1.1 && l.lo.z > n.z - n.wide * 1.1 && l.hi.z < n.z + n.wide * 1.1)) gone.add(l);
  for (const mesh of new Set([...gone].map((l) => l.mesh))) {
    const g = mesh.geometry.clone(), at = (i: number) => (mesh.geometry.index ? mesh.geometry.index.getX(i) : i);
    g.setIndex(all.filter((l) => l.mesh === mesh && !gone.has(l)).flatMap((l) => l.tris.flatMap((i) => [at(i), at(i + 1), at(i + 2)])));
    mesh.geometry = g;
  }
  return { level: own, nozzles };
}

const ROUND = 40;
/** Where a mouth's rim is, `k` of the way round, 1 across: a circle, or a square with soft corners. */
const rim = (k: number, round: boolean): [number, number] => { const a = (k / ROUND) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = round ? 2 : 7, r = (Math.abs(c) ** e + Math.abs(s) ** e) ** (-1 / e); return [c * r, s * r]; };
/** Rings of the rim's shape at [metres aft, scale, depth: 0 at the back, 1 at the lip], joined. */
function sleeve(n: Nozzle, rings: readonly (readonly [aft: number, scale: number, depth: number])[]): THREE.BufferGeometry {
  const at: number[] = [], mouth: number[] = [], tri: number[] = [], row = ROUND + 1;
  for (const [aft, k, depth] of rings) for (let i = 0; i <= ROUND; i++) { const [y, z] = rim(i, n.round); at.push(n.x - aft, n.y + y * k * n.high, n.z + z * k * n.wide); mouth.push(y * k, z * k, depth); }
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < ROUND; i++) { const a = j * row + i, b = a + row; tri.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("aMouth", new THREE.Float32BufferAttribute(mouth, 3)); g.setIndex(tri); g.computeVertexNormals();
  return g;
}
/** The bells: dark metal outside, and inside what `hull.ts` lights as `glow-throat`. */
export function bells(nozzles: readonly Nozzle[], fire: THREE.Color): THREE.Group {
  const g = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ name: "drive-bell", color: 0x23282e, roughness: 0.5, metalness: 0.7, side: THREE.DoubleSide }), throat = new THREE.MeshBasicMaterial({ name: "glow-throat", color: fire, side: THREE.DoubleSide });
  for (const n of nozzles) {
    const long = Math.min(n.high, n.wide) * 1.15;
    g.add(new THREE.Mesh(sleeve(n, [[0, 0.001, 0], [0, 0.35, 0], [0, 0.7, 0], ...[0.15, 0.35, 0.6, 0.85, 1].map((d) => [long * d, 0.7 + 0.3 * Math.sqrt(d), d] as const)]), throat));
    g.add(new THREE.Mesh(sleeve(n, [[long, 1, 1], [long * 1.04, 1.04, 1], [long, 1.1, 1], [long * 0.86, 1.1, 1], [long * 0.84, 1.04, 1], [long * 0.4, 0.95, 1], [0, 0.85, 1]]), metal));
  }
  return g;
}
