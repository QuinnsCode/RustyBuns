// Plants and rocks, built from a seed: shrubs, saguaros, barrel cacti, prickly pear, the high desert's Joshua trees
// and creosote, and Chiricahua's oaks, junipers, agaves and rhyolite columns. Each is one flat-shaded
// BufferGeometry with its colours in a `color` attribute, origin at the foot, y up, in metres, so an app draws
// every copy of one in a single instanced mesh (vertexColors on, instance colours to tint each copy).
// The same seed always grows the same plant.
//
//   shrub     about 2 m across and 1.4 m tall: leafy clumps over a dark core, deep green low down and lit on
//             top, a couple of twigs poking out; `wide` spreads it, `berries` dots red berries on it
//   saguaro   a ribbed column 6-7 m tall, two or three arms that elbow up, cream flowers on the crowns
//   barrel    a squat ribbed barrel cactus under a ring of yellow flowers
//   pear      prickly pear: flat pads growing out of pads, magenta fruit on the tips
//   joshua    a Joshua tree 4-6 m tall: a shaggy forking trunk, a ball of spiked leaves on every tip
//   creosote  a creosote bush about 1.5 m tall: thin stems fanning out, loose olive tufts
//   boulder   a round granite boulder about a metre across (scale each copy)
//   oak       an evergreen oak about 5 m tall: a crooked forking trunk under rounded grey-green clumps
//   juniper   a juniper about 3.5 m tall: a stout trunk, a ragged blue-green cone
//   agave     a rosette of stiff pointed leaves about 1.2 m across; `bloom` sends up its 4 m flower stalk
//   column    a rhyolite column 10 m tall and about 1 m in radius, cracked across into blocks, lichen on its ledges
//             (scale width and height apart); its foot goes 2 m down, so it stands on a slope
//   balanced  a boulder about 1.6 m in radius on a narrow rhyolite neck, 5 m tall in all, with the same deep foot
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";

export const FLORA_COLORS = {
  leaf: "#5f8a3a", leafLit: "#86a948", leafDeep: "#3a5a2a", twig: "#5a4030", berry: "#b8323a",
  cactus: "#5f8a52", bloom: "#f4ecd0", bloomEye: "#e6b93a", pad: "#7aa457", fruit: "#b0306a",
  bark: "#6e5b47", spike: "#7c8d52", thatch: "#8a7654", stem: "#77706a", creosote: "#6b7438", creosoteLit: "#8a9148", granite: "#b39a7e",
  oak: "#5d6b3c", oakLit: "#7d8a4e", oakBark: "#5b4f45", juniper: "#4f6a55", juniperLit: "#6d8767", agave: "#7f9a86", agaveTip: "#5c7563", stalk: "#b8923f",
  rhyolite: "#a69886", rhyolitePink: "#b09a88", rhyolitePale: "#c2b5a2", lichen: "#a3a062",
};
type Hue = keyof typeof FLORA_COLORS;

/** Positions, a flat normal per face and one colour, with nothing else, so the pieces of a plant merge. */
function finish(geo: THREE.BufferGeometry, hue: Hue): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(flat.attributes)) if (k !== "position") flat.deleteAttribute(k);
  flat.computeVertexNormals();
  const c = new THREE.Color(FLORA_COLORS[hue]), n = flat.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return flat;
}

const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;

/** A smooth bump field over directions: a few seeded waves, so a lump is the same wherever its corners repeat. */
function bumps(rand: () => number, k = 6) {
  const waves = Array.from({ length: k }, () => {
    const d = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    return { d, f: 1.5 + rand() * 3, p: rand() * 6.28 };
  });
  return (n: THREE.Vector3) => waves.reduce((s, w) => s + Math.sin(n.dot(w.d) * w.f + w.p), 0) / Math.sqrt(k);
}

/** A crinkle from a direction alone (a hash, not a random draw), so a corner shared by faces moves once. */
const crinkleAt = (n: THREE.Vector3) => {
  const h = Math.sin(n.x * 127.1 + n.y * 311.7 + n.z * 74.7) * 43758.5453;
  return (h - Math.floor(h)) * 2 - 1;
};

/** A lumpy clump: an icosahedron pushed in and out, sliced flat at `floor`. */
function blob(rand: () => number, hue: Hue, at: THREE.Vector3, r: THREE.Vector3, detail = 1, bump = 0.25, crinkle = 0, floor = -Infinity) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const field = bumps(rand), pos = geo.attributes.position, n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize();
    const k = 1 + bump * field(n) + crinkle * crinkleAt(n);
    pos.setXYZ(i, at.x + n.x * r.x * k, Math.max(floor, at.y + n.y * r.y * k), at.z + n.z * r.z * k);
  }
  return finish(geo, hue);
}

/** Rings along a path of [x, y, z, radius] points, each square to the path so arms can bend; `ribs` grooves it
 * into that many ribs, `cap` domes the far end. */
function tube(hue: Hue, path: [number, number, number, number][], seg: number, ribs = 0, rib = 0, cap = true) {
  const pts = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const rows: THREE.Vector3[][] = [];
  let side: THREE.Vector3 | null = null;
  pts.forEach((p, i) => {
    const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
    // carry the frame along the path so the rings don't twist
    side = side ? side.clone().addScaledVector(t, -side.dot(t)).normalize()
      : t.clone().cross(Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    const other = t.clone().cross(side);
    rows.push(Array.from({ length: seg }, (_, j) => {
      const a = (2 * Math.PI * j) / seg, k = ribs ? 1 - rib * (0.5 - 0.5 * Math.cos(ribs * a)) : 1;
      return p.clone().addScaledVector(side!, Math.cos(a) * path[i][3] * k).addScaledVector(other, Math.sin(a) * path[i][3] * k);
    }));
  });
  const v: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => v.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < seg; j++) {
    const a = rows[i][j], b = rows[i][(j + 1) % seg], c = rows[i + 1][(j + 1) % seg], d = rows[i + 1][j];
    tri(a, b, c); tri(a, c, d);
  }
  if (cap) {
    const last = rows.at(-1)!, dir = pts.at(-1)!.clone().sub(pts.at(-2)!).normalize();
    const tip = pts.at(-1)!.clone().addScaledVector(dir, path.at(-1)![3] * 0.55);
    for (let j = 0; j < seg; j++) tri(last[j], last[(j + 1) % seg], tip);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  return finish(geo, hue);
}

/** A star of petals facing up, at `at`. */
function flower(hue: Hue, at: THREE.Vector3, r: number, petals = 5) {
  const v: number[] = [];
  for (let j = 0; j < petals * 2; j++) {
    const ra = j % 2 ? r * 0.45 : r, rb = j % 2 ? r : r * 0.45;
    const a = (Math.PI * j) / petals, b = (Math.PI * (j + 1)) / petals;
    v.push(at.x + Math.cos(a) * ra, at.y, at.z + Math.sin(a) * ra, at.x, at.y + r * 0.3, at.z, at.x + Math.cos(b) * rb, at.y, at.z + Math.sin(b) * rb);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  return finish(geo, hue);
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function shrub(seed: number, { wide = 1, berries = false } = {}): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const parts = [blob(rand, "leafDeep", V(0, 0.5, 0), V(0.82 * wide, 0.6, 0.82 * wide), 2, 0.12, 0, 0)];
  const lobes: [THREE.Vector3, number][] = [];
  const n = 22;
  for (let k = 0; k < n; k++) {
    // Fibonacci points over the upper part of a dome, so the clumps cover it evenly
    const e = Math.asin(0.05 + (0.95 * (k + 0.5)) / n), up = Math.sin(e);
    const a = k * 2.39996 + (rand() - 0.5) * 0.5, d = Math.cos(e) * 0.74 * wide;
    const at = V(Math.cos(a) * d, 0.38 + up * 0.7, Math.sin(a) * d), r = (0.27 + rand() * 0.1) * (1.15 - 0.3 * up);
    parts.push(blob(rand, up > 0.72 ? "leafLit" : up > 0.3 ? "leaf" : "leafDeep", at, V(r, r * 0.8, r), 1, 0.3, 0.12, 0));
    lobes.push([at, r]);
  }
  for (let k = 0; k < 2; k++) {
    const a = rand() * Math.PI * 2, c = Math.cos(a) * wide, s = Math.sin(a) * wide;
    parts.push(tube("twig", [[c * 0.3, 0.9, s * 0.3, 0.022], [c * 0.55, 1.28, s * 0.55, 0.01]], 4, 0, 0, false));
  }
  if (berries) {
    // in bunches of three on the outside of every other clump
    lobes.filter((_, i) => i % 2 === 0 && i > 0).forEach(([at, r]) => {
      const out = V(at.x, at.y - 0.45, at.z).normalize();
      for (let j = 0; j < 3; j++) {
        const q = at.clone().addScaledVector(out, r * 0.95).add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.12));
        parts.push(blob(rand, "berry", q, V(0.05, 0.05, 0.05), 0, 0));
      }
    });
  }
  return merge(parts);
}

const RIBS = 10;

/** An arm: out of the trunk sideways along (ox, oz), elbowing up through a quarter turn, then `up` metres more. */
function arm(x: number, y: number, z: number, ox: number, oz: number, up: number, r0: number, r1: number) {
  const reach = Math.hypot(ox, oz), pts: [number, number, number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push([x + ox * Math.sin(a), y + (1 - Math.cos(a)) * reach * 0.9, z + oz * Math.sin(a), r0 + ((r1 - r0) * i) / 6]);
  }
  const [ex, ey, ez] = pts.at(-1)!;
  return [...pts, [ex, ey + up * 0.5, ez, r1], [ex, ey + up, ez, r1 * 0.95]] as [number, number, number, number][];
}

export function saguaro(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const h = 6 + rand(), r = 0.32;
  const parts = [tube("cactus", [[0, 0, 0, r * 1.05], [0, h * 0.15, 0, r], [0, h * 0.7, 0, r * 0.97], [0, h * 0.94, 0, r * 0.9]], RIBS * 2, RIBS, 0.16)];
  const crowns: [THREE.Vector3, number][] = [[V(0, h * 0.94 + r * 0.5, 0), r]];
  const arms = 2 + Math.floor(rand() * 2), turn = rand() * Math.PI * 2;
  for (let k = 0; k < arms; k++) {
    const a = turn + (k * 2 * Math.PI) / arms + (rand() - 0.5) * 0.8, out = 0.7 + rand() * 0.25;
    const path = arm(0, h * (0.38 + rand() * 0.24), 0, Math.cos(a) * out, Math.sin(a) * out, 0.9 + rand() * 0.7, r * 0.78, r * 0.72);
    parts.push(tube("cactus", path, RIBS * 2 - 4, RIBS - 2, 0.16));
    const [x, y, z, rr] = path.at(-1)!;
    crowns.push([V(x, y + rr * 0.5, z), rr]);
  }
  for (const [c, rr] of crowns) {
    for (let j = 0, n = 2 + Math.floor(rand() * 3); j < n; j++) {
      const a = rand() * Math.PI * 2, d = rr * (0.1 + rand() * 0.35);
      const at = V(c.x + Math.cos(a) * d, c.y - rr * 0.18, c.z + Math.sin(a) * d);
      parts.push(flower("bloom", at, 0.11), blob(rand, "bloomEye", at.clone().setY(at.y + 0.05), V(0.035, 0.03, 0.035), 0, 0));
    }
  }
  return merge(parts);
}

export function barrel(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const parts = [tube("cactus", [[0, 0, 0, 0.32], [0, 0.15, 0, 0.4], [0, 0.38, 0, 0.42], [0, 0.6, 0, 0.36], [0, 0.72, 0, 0.24]], 28, 14, 0.2)];
  for (let j = 0; j < 7; j++) {
    const a = (2 * Math.PI * j) / 7 + (rand() - 0.5) * 0.4;
    parts.push(flower("bloomEye", V(Math.cos(a) * 0.17, 0.76, Math.sin(a) * 0.17), 0.08, 6));
  }
  return merge(parts);
}

export function pear(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  /** A pad: a flattened lump centred on `at`, turned `yaw` and leaning `tilt`. Returns where its top is. */
  const pad = (at: THREE.Vector3, yaw: number, tilt: number, size: number) => {
    const turn = new THREE.Matrix4().makeTranslation(at.x, at.y, at.z)
      .multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationZ(tilt));
    parts.push(blob(rand, "pad", V(0, 0, 0), V(size * 0.78, size, 0.07), 1, 0.06).applyMatrix4(turn));
    return V(0, size * 0.9, 0).applyMatrix4(turn);
  };
  const lean = (yaw: number, tilt: number, len: number) => V(0, len, 0).applyAxisAngle(V(0, 0, 1), tilt).applyAxisAngle(V(0, 1, 0), yaw);
  const tips: THREE.Vector3[] = [];
  for (let base = 0; base < 3; base++) {
    const yaw = base * 2.1 + (rand() - 0.5) * 0.6, tilt = (rand() - 0.5) * 0.6;
    const top = pad(V(Math.cos(yaw) * 0.15, 0.36, Math.sin(yaw) * 0.15), yaw, tilt, 0.38);
    for (let up = 0; up < 2; up++) {
      const t2 = tilt + (up ? 0.5 : -0.5) + (rand() - 0.5) * 0.4, y2 = yaw + (rand() - 0.5) * 1.2;
      let tip = pad(top.clone().addScaledVector(lean(y2, t2, 0.3), 0.85), y2, t2, 0.3);
      if (rand() < 0.6) tip = pad(tip.clone().addScaledVector(lean(y2, t2 * 0.5, 0.22), 0.85), y2 + 0.4, t2 * 0.5, 0.22);
      tips.push(tip);
    }
  }
  for (const t of tips) parts.push(blob(rand, "fruit", t.clone().setY(t.y + 0.03), V(0.05, 0.07, 0.05), 0, 0));
  return merge(parts);
}

/** A Joshua tree: a shaggy trunk that forks and forks again, a ball of stiff spiked leaves on every tip. */
export function joshua(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    // each limb bows a little as it goes, and thins toward its end
    const bow = V(rand() - 0.5, 0, rand() - 0.5).multiplyScalar(len * 0.25);
    const mid = from.clone().addScaledVector(dir, len * 0.5).add(bow), end = from.clone().addScaledVector(dir, len);
    parts.push(tube("bark", [[from.x, from.y, from.z, r], [mid.x, mid.y, mid.z, r * 0.9], [end.x, end.y, end.z, r * 0.8]], 7, 0, 0, false));
    if (depth === 0 || (depth < 2 && rand() < 0.25)) {
      // the rosette: stiff leaves out every way, the old ones hanging down the limb under it as a shag
      parts.push(blob(rand, "spike", end.clone().addScaledVector(dir, 0.18), V(0.42, 0.46, 0.42), 1, 0.12, 0.38));
      parts.push(blob(rand, "thatch", end.clone().addScaledVector(dir, -0.22), V(r * 1.9, 0.3, r * 1.9), 1, 0.1, 0.25));
      return;
    }
    const turn = rand() * Math.PI * 2, forks = rand() < 0.3 ? 3 : 2;
    for (let k = 0; k < forks; k++) {
      const a = turn + (k * 2 * Math.PI) / forks + (rand() - 0.5) * 0.7, out = 0.55 + rand() * 0.35;
      limb(end, V(Math.cos(a) * out, 0.75 + rand() * 0.3, Math.sin(a) * out).normalize(), len * (0.62 + rand() * 0.2), r * 0.74, depth - 1);
    }
  };
  limb(V(0, 0, 0), V((rand() - 0.5) * 0.16, 1, (rand() - 0.5) * 0.16).normalize(), 1.7 + rand() * 0.7, 0.2, 2 + Math.floor(rand() * 2));
  return merge(parts);
}

/** A creosote bush: thin grey stems fanning out of the sand, small olive leaves in loose tufts along them. */
export function creosote(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 9; k++) {
    const a = (k * 2 * Math.PI) / 9 + (rand() - 0.5) * 0.5, out = 0.35 + rand() * 0.55, h = 0.9 + rand() * 0.7;
    const cx = Math.cos(a), sz = Math.sin(a);
    parts.push(tube("stem", [[cx * 0.04, 0, sz * 0.04, 0.018], [cx * out * 0.5, h * 0.55, sz * out * 0.5, 0.012], [cx * out, h, sz * out, 0.006]], 4, 0, 0, false));
    for (let j = 0; j < 3; j++) {
      const t = 0.55 + j * 0.2, r = 0.13 + rand() * 0.07;
      parts.push(blob(rand, j === 2 ? "creosoteLit" : "creosote", V(cx * out * t, h * t + 0.04, sz * out * t), V(r, r * 0.7, r), 0, 0.2, 0.3));
    }
  }
  return merge(parts);
}

/** A granite boulder about a metre across, weathered round, sitting a little into the ground. */
export function boulder(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const w = 0.55 + rand() * 0.25, h = 0.45 + rand() * 0.3, d = 0.5 + rand() * 0.25;
  return blob(rand, "granite", V(0, h * 0.62, 0), V(w, h, d), 2, 0.2, 0.05, 0);
}

/** An evergreen oak of the Arizona mountains: low and wide, on a crooked trunk that forks early. */
export function oak(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const lean = (rand() - 0.5) * 0.5, fork = 1.2 + rand() * 0.4;
  const parts = [tube("oakBark", [[0, -0.3, 0, 0.3], [lean * 0.4, fork * 0.5, 0, 0.21], [lean, fork, 0, 0.19]], 6, 0, 0, false)];
  const limbs = 3 + Math.floor(rand() * 2), turn = rand() * Math.PI * 2;
  for (let k = 0; k < limbs; k++) {
    const a = turn + (k * 2 * Math.PI) / limbs + (rand() - 0.5) * 0.5, out = 1 + rand() * 0.5, h = 2.7 + rand() * 0.7;
    const x = lean + Math.cos(a) * out, z = Math.sin(a) * out;
    parts.push(tube("oakBark", [[lean, fork - 0.1, 0, 0.15], [lean + Math.cos(a) * out * 0.6, fork + 0.6, Math.sin(a) * out * 0.6, 0.1], [x, h, z, 0.06]], 5, 0, 0, false));
    parts.push(blob(rand, "oak", V(x, h, z), V(1.15, 0.8, 1.15), 1, 0.2, 0.12));
    parts.push(blob(rand, "oakLit", V(x * 0.8, h + 0.6, z * 0.8), V(0.75, 0.5, 0.75), 1, 0.2, 0.12));
  }
  parts.push(blob(rand, "oakLit", V(lean, 3.9, 0), V(1.25, 0.8, 1.25), 1, 0.2, 0.12));
  return merge(parts);
}

/** A juniper: a stout trunk and a ragged cone of tufts, close to the ground. */
export function juniper(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const parts = [tube("bark", [[0, -0.3, 0, 0.28], [0, 0.5, 0, 0.2], [(rand() - 0.5) * 0.3, 1.6, 0, 0.12]], 6, 0, 0, false)];
  for (let k = 0; k < 7; k++) {
    const t = k / 6, a = k * 2.4 + rand() * 0.6, out = (1 - t) * 0.55, r = 0.95 - t * 0.5;
    parts.push(blob(rand, k % 3 === 1 ? "juniperLit" : "juniper", V(Math.cos(a) * out, 0.95 + t * 2.1, Math.sin(a) * out), V(r, r * 0.8, r), 1, 0.2, 0.22));
  }
  return merge(parts);
}

/** An agave: stiff leaves out of one crown, each ending in a dark spine; `bloom` adds the flower stalk it grows once. */
export function agave(seed: number, { bloom = false } = {}): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 22; k++) {
    const a = k * 2.39996, up = k / 21, len = 0.62 - up * 0.12 + rand() * 0.06, tilt = 0.3 + up * 1.05;
    const cx = Math.cos(a) * Math.cos(tilt), sz = Math.sin(a) * Math.cos(tilt), y = Math.sin(tilt);
    parts.push(tube("agave", [[0, 0.04, 0, 0.05], [cx * len * 0.45, 0.04 + y * len * 0.42, sz * len * 0.45, 0.065], [cx * len * 0.85, 0.04 + y * len * 0.85, sz * len * 0.85, 0.025]], 3, 0, 0, false));
    parts.push(tube("agaveTip", [[cx * len * 0.85, 0.04 + y * len * 0.85, sz * len * 0.85, 0.025], [cx * len, 0.04 + y * len, sz * len, 0.003]], 3, 0, 0, false));
  }
  if (bloom) {
    parts.push(tube("stalk", [[0, 0.1, 0, 0.055], [0, 2.4, 0, 0.04], [0, 4, 0, 0.02]], 5));
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4, y = 2.5 + k * 0.17, out = 0.5 - k * 0.04;
      parts.push(blob(rand, k % 2 ? "bloomEye" : "stalk", V(Math.cos(a) * out, y, Math.sin(a) * out), V(0.17, 0.08, 0.17), 0, 0.1));
      parts.push(tube("stalk", [[0, y - 0.1, 0, 0.015], [Math.cos(a) * out, y, Math.sin(a) * out, 0.01]], 3, 0, 0, false));
    }
  }
  return merge(parts);
}

/**
 * A pillar of rhyolite: one rough many-sided shaft, [height, radius] at each crack across it. The cracks tilt, the
 * blocks between them bulge, slip and wear by their own amounts, and lichen grows on the odd ledge.
 */
function pillar(rand: () => number, cuts: [y: number, r: number][]) {
  const SEG = 8, turn = rand() * 6.28, side = Array.from({ length: SEG }, () => 0.8 + rand() * 0.34);
  const stone: Hue = rand() < 0.5 ? "rhyolite" : "rhyolitePink", parts: THREE.BufferGeometry[] = [];
  const tilts = cuts.map(([y], i) => (i && i < cuts.length - 1 ? { y, a: rand() * 6.28, k: rand() * 0.16 } : { y, a: 0, k: 0 }));
  let ox = 0, oz = 0;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const lo = tilts[i], hi = tilts[i + 1], r0 = cuts[i][1], r1 = cuts[i + 1][1], worn = 0.9 + rand() * 0.07, belly = 1 + rand() * 0.07;
    if (i) { ox += (rand() - 0.5) * 0.13; oz += (rand() - 0.5) * 0.13; }
    const own = side.map((k) => k * (0.96 + rand() * 0.08));
    const ring = (t: number, k: number) => own.map((s, j) => {
      const a = (j * 2 * Math.PI) / SEG, at = (c: typeof lo) => c.y + Math.cos(a - c.a) * c.k, r = (r0 + (r1 - r0) * t) * s * k;
      return V(ox + Math.cos(turn + a) * r, at(lo) + (at(hi) - at(lo)) * t, oz + Math.sin(turn + a) * r);
    });
    const lip = 0.08 + rand() * 0.06, rings = [ring(0, worn), ring(lip, 1), ring(0.5, belly), ring(1 - lip, 0.99), ring(1, worn)];
    const band = (hue: Hue, from: number, to: number) => {
      const v: number[] = [];
      const tri = (...p: THREE.Vector3[]) => { for (const q of p) v.push(q.x, q.y, q.z); };
      for (let n = from; n < to; n++) for (let j = 0; j < SEG; j++) {
        const a = rings[n][j], b = rings[n][(j + 1) % SEG], c = rings[n + 1][(j + 1) % SEG], d = rings[n + 1][j];
        tri(a, c, b); tri(a, d, c);
      }
      const mid = V(ox, hi.y + 0.05, oz);
      if (to === 4) for (let j = 0; j < SEG; j++) tri(rings[4][j], mid, rings[4][(j + 1) % SEG]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      parts.push(finish(geo, hue));
    };
    band(rand() < 0.75 ? stone : "rhyolitePale", 0, 3);
    band(rand() < 0.3 ? "lichen" : stone, 3, 4);
  }
  return { parts, top: V(ox, cuts.at(-1)![0], oz) };
}

export function column(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  // Thick at the foot, then in and out: a waist somewhere, and often a head wider than the neck under it.
  const n = 4 + Math.floor(rand() * 3), gaps = Array.from({ length: n }, () => 0.35 + rand() ** 1.5 * 2), all = gaps.reduce((a, b) => a + b, 0);
  const waist = 0.45 + rand() * 0.4;
  let y = 0;
  const cuts: [number, number][] = [[-2, 1.12]];
  for (const g of gaps) {
    y += (g / all) * 10;
    cuts.push([y, 0.98 - 0.26 * Math.exp(-(((y / 10 - waist) / 0.2) ** 2)) - (y / 10) * 0.12 + (rand() - 0.5) * 0.12]);
  }
  return merge(pillar(rand, cuts).parts);
}

export function balanced(seed: number): THREE.BufferGeometry {
  const rand = mulberry32(seed);
  const { parts, top } = pillar(rand, [[-2, 1.05], [0.9, 0.92], [1.6, 0.7], [2.2, 0.5]]);
  parts.push(blob(rand, "rhyolitePink", V(top.x, 3.55, top.z), V(1.55, 1.42, 1.45), 2, 0.1, 0.04));
  parts.push(blob(rand, "lichen", V(top.x + 0.1, 4.5, top.z), V(0.95, 0.42, 0.9), 1, 0.12, 0.05));
  return merge(parts);
}
