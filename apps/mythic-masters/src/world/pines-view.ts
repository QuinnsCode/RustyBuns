// The Pine Barrens' landmarks of pines.ts drawn: Batsto's stucco mansion and its tower, the ironstone gristmill, the
// sawmill and a row of weathered cedar cottages by a tea-brown lake; the galvanised fire tower with its glass cab on
// Apple Pie Hill; the cranberry bogs, a floating mat of berries or still in bronze vines, each behind a sandy dyke
// with a board flume for its sluice, the pickers' wooden scoops on a bench by the pump shed; a ruined glassworks, its
// brick beehive furnace inside roofless walls, cordwood stacked to fire it and heaps of green cullet glinting; Atsion Lake's cedar water with its beach, dock, ring of dark white cedars and
// the crooked pitch pines over them across the water; the Harrisville ghost town, a roofless ironstone mill, its brick
// stack and cellar holes with pines grown up in them; a stainless diner on a gravel lot under a neon EAT sign, with a
// Piney's shed and its split cedar shingles; and the sand road's two wheel
// ruts and tea-coloured puddles. Every part is one merged, vertex-coloured mesh built once (about
// thirty draw calls, only near one of them), stood on the drawn ground every half second while you are in range.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import { PUDDLES, RUTS, SIGHTS, type Part, type PartKind } from "./pines.ts";

const SEEN_R = 1500, TOWER_SEEN_R = 2600, PUDDLE_R = 240, PUDDLE_CAP = 96, RUT_R = 150, RUT_CAP = 260;
const STUCCO = 0xf0e6cc, ROOF = 0x55585a, SHUTTER = 0x2f4a36, TRIM = 0xeeeae0, GLASS = 0x22282e, CEDAR = 0xb4a68e, CEDAR_DARK = 0x655243,
  SHINGLE = 0x4a4541, IRONSTONE = 0x8b5a3e, MORTAR = 0x9a7a62, TIN = 0x7c5c48, DOOR = 0x4a3626, BRICK = 0x8a4a3a, STEEL = 0x9aa1a6,
  CAB = 0xd4d2c8, CAB_GLASS = 0x3c4c5a, DYKE = 0xbfb08a, PLANK = 0x5e4a36, TEA = 0x7a4a1c, LOGS = 0x7a5a3c,
  BEACH = 0xf0dcae, CEDAR_BARK = 0x6a4a36, CEDAR_LEAF = [0x2c4436, 0x33503c, 0x283c30, 0x3a5640], SEDGE = [0x8a8a4a, 0x6e7a3c, 0xa69a5c, 0x7c6e3a, 0x5c6a34],
  PITCH_BARK = 0x3a2c26, PITCH_LEAF = [0x3e5a34, 0x46623a, 0x354e2e, 0x50683e],
  STAINLESS = 0xc3c8cc, DINER_RED = 0xa82a2c, SKIRT = 0x3a3a3c, GRAVEL = [0xb8ad96, 0xa89e88, 0xc4b8a0, 0x9c927c], LITTER = [0x5a4630, 0x4e3c2a, 0x6a5238],
  SHINGLE_NEW = 0xc8a878, RUIN = [0xa47a5a, 0x96705a, 0xb08664, 0x8e6a50], FIELDSTONE = [0x8a7c6c, 0x7a6e60, 0x9a8c78], NEON_PINK = 0xff4fa0, NEON_BLUE = 0x5ad8ff,
  CULLET = [0x3f8a5a, 0x5aa88a, 0x2e6e4a, 0x7cc4b0, 0x4a7a3a, 0x9ad0c0], SOOT = 0x1e1a18, SCOOP = 0x9a7a52;

type G = THREE.BufferGeometry;
/** A geometry painted one colour, non-indexed and without uvs, so any of them merge. */
function paint(g: G, hex: number): G {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute("uv");
  const c = new THREE.Color(hex), a = new Float32Array(n.getAttribute("position").count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  n.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return n;
}
const box = (w: number, h: number, d: number, hex: number, x = 0, y = 0, z = 0) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
/** A gable roof over w by d, its ridge along x, `rise` high, its eaves at y. */
function gable(w: number, d: number, rise: number, hex: number, y: number, over = 0.4) {
  const s = new THREE.Shape([new THREE.Vector2(-d / 2 - over, 0), new THREE.Vector2(d / 2 + over, 0), new THREE.Vector2(0, rise)]);
  return paint(new THREE.ExtrudeGeometry(s, { depth: w + over * 2, bevelEnabled: false }).translate(0, 0, -(w + over * 2) / 2).rotateY(Math.PI / 2).translate(0, y, 0), hex);
}
/** A hip roof (four-sided) over w by d. */
const hip = (w: number, d: number, rise: number, hex: number, y: number) => paint(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(w + 0.8, rise, d + 0.8).translate(0, y + rise / 2, 0), hex);
/** A rod from a to b. */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, hex: number) {
  const L = a.distanceTo(b), g = new THREE.CylinderGeometry(r, r, L, 5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return paint(g.applyQuaternion(q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), hex);
}
/** A row of windows along a wall's face at `z` (its +z side), shuttered or trimmed. */
function windows(n: number, span: number, y: number, z: number, w: number, h: number, shutters: boolean, rot = 0): G[] {
  const out: G[] = [];
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : -span / 2 + (span * i) / (n - 1);
    out.push(box(w + 0.16, h + 0.16, 0.06, TRIM, x, y, z), box(w, h, 0.08, GLASS, x, y, z + 0.02));
    if (shutters) out.push(box(w * 0.45, h, 0.07, SHUTTER, x - w * 0.75, y, z), box(w * 0.45, h, 0.07, SHUTTER, x + w * 0.75, y, z));
  }
  return rot ? out.map((g) => g.rotateY(rot)) : out;
}
/** A flat surface w by d, mottled by `shade` per vertex: a lake, a flooded bog, a bed of vines. */
function surface(w: number, d: number, seed: number, shade: (r: () => number, u: number, v: number) => number, round = false) {
  const g = round ? new THREE.CircleGeometry(0.5, 28).scale(w, d, 1) : new THREE.PlaneGeometry(w, d, Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(d / 2)));
  g.rotateX(-Math.PI / 2);
  const n = g.index ? g.toNonIndexed() : g, p = n.getAttribute("position"), a = new Float32Array(p.count * 3), c = new THREE.Color(), rnd = mulberry32(seed);
  n.deleteAttribute("uv");
  const cache = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
    let hex = cache.get(key);
    if (hex === undefined) { hex = shade(rnd, p.getX(i) / w + 0.5, p.getZ(i) / d + 0.5); cache.set(key, hex); }
    c.setHex(hex); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b;
  }
  n.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return n;
}
const pickOf = (hexes: number[]) => (r: () => number) => hexes[Math.floor(r() * hexes.length)]!;

/** One part's geometry, round its own centre with its foot at y = 0, front toward +z. */
function build(p: Part, seed: number): G[] {
  const { w, d } = p, f = d / 2 + 0.03, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  switch (p.kind) {
    case "cottage": return [
      box(w, 5.6, d, CEDAR, 0, 1.3, 0), gable(w, d, 2.4, SHINGLE, 4.1), box(0.9, 1.9, 0.08, DOOR, -0.8, 0.95, f),
      ...windows(1, 0, 1.6, f, 0.8, 1.0, false).map((g) => g.translate(1.5, 0, 0)), ...windows(1, 0, 4.9, 0, 0.6, 0.6, false).map((g) => g.rotateY(Math.PI / 2).translate(w / 2 + 0.03, 0, 0)),
      box(0.7, 2.4, 0.7, BRICK, w / 2 - 1, 5.6, -0.6), box(w + 0.4, 0.15, 1.6, CEDAR_DARK, 0, 2.3, f + 0.7), rod(V(-w / 2, 0, f + 1.4), V(-w / 2, 2.3, f + 1.4), 0.07, TRIM), rod(V(w / 2, 0, f + 1.4), V(w / 2, 2.3, f + 1.4), 0.07, TRIM),
    ];
    case "mansion": return [
      box(w, 11.5, d, STUCCO, 0, 4.25, 0), hip(w, d, 3.2, ROOF, 10), box(0.9, 2.4, 0.9, BRICK, -w / 3, 13.4, 0), box(0.9, 2.4, 0.9, BRICK, w / 3, 13.4, 0),
      ...windows(5, w - 3, 2.0, f, 1.0, 1.6, true), ...windows(5, w - 3, 5.2, f, 1.0, 1.6, true), ...windows(5, w - 3, 8.2, f, 0.9, 1.2, true),
      box(1.4, 2.6, 0.1, DOOR, 0, 1.3, f + 0.02),
      // the veranda across the front: a deck, a roof on white posts
      box(w + 1, 0.3, 3, CEDAR_DARK, 0, 0.2, f + 1.5), box(w + 1.4, 0.18, 3.4, ROOF, 0, 3.4, f + 1.5),
      ...[-0.5, -0.25, 0, 0.25, 0.5].map((u) => rod(V(u * w, 0.3, f + 2.9), V(u * w, 3.35, f + 2.9), 0.1, TRIM)),
    ];
    case "tower": return [
      box(w, 18.5, d, STUCCO, 0, 7.75, 0), ...windows(1, 0, 13.5, f, 0.8, 1.6, true), ...windows(1, 0, 9.5, f, 0.8, 1.4, true),
      box(w + 0.6, 0.3, d + 0.6, TRIM, 0, 17, 0), hip(w, d, 1.6, ROOF, 17.1),
      // the cupola, its windows on four sides, and the flagpole
      box(2, 1.8, 2, TRIM, 0, 19.6, 0), ...[0, 1, 2, 3].flatMap((i) => windows(1, 0, 19.6, 1.03, 0.9, 1.0, false, (i * Math.PI) / 2)), hip(1.4, 1.4, 1.2, ROOF, 20.5),
      rod(V(0, 21.5, 0), V(0, 25, 0), 0.05, TRIM),
    ];
    case "gristmill": {
      const stones: G[] = [box(w, 7.5, d, IRONSTONE, 0, 2.25, 0), gable(w, d, 3.2, SHINGLE, 6), box(1.3, 2.3, 0.08, DOOR, 0, 1.15, f), box(1.1, 1.2, 0.08, DOOR, 0, 4.4, f)];
      // courses of mortar on the brown stone, so it reads as laid stone, not stucco
      for (let y = 0.6; y < 6; y += 0.7) stones.push(box(w + 0.02, 0.06, d + 0.02, MORTAR, 0, y, 0));
      stones.push(...windows(2, w - 4, 1.8, f, 0.8, 1.1, false), ...windows(2, w - 4, 4.4, f, 0.8, 1.0, false));
      return stones;
    }
    case "mill": {
      const out: G[] = [box(w, 6, d, CEDAR_DARK, 0, 1.5, 0), gable(w, d, 2.2, TIN, 4.5, 0.7), box(w * 0.6, 3.2, 0.1, 0x221a14, 0, 1.6, f)];
      // board-and-batten: a dark batten every 0.6 m
      for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) out.push(box(0.08, 4.4, 0.06, 0x3e3024, x, 2.2, f + 0.01));
      // a pile of pine logs by the open bay
      const rnd = mulberry32(seed);
      for (let i = 0; i < 9; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : 2, x = -2 + (i - (row === 0 ? 0 : row === 1 ? 4 : 7)) * 0.75 + row * 0.37; out.push(paint(new THREE.CylinderGeometry(0.34, 0.36, 5 + rnd(), 8).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(x + w / 2 + 2.5, 0.35 + row * 0.62, 0), LOGS)); }
      return out;
    }
    case "beach": return [surface(w, d, seed, pickOf([BEACH, 0xdfd4ba, 0xf0e8d4, 0xd8cdb0]))];
    // a plank pier on posts, its deck a little over the water
    case "dock": {
      const out: G[] = [box(w, 0.14, d, 0x8a7458, 0, 0.55, 0)];
      for (let z = -d / 2 + 0.6; z < d / 2; z += 2.4) out.push(box(0.18, 1.6, 0.18, PLANK, -w / 2 + 0.15, -0.2, z), box(0.18, 1.6, 0.18, PLANK, w / 2 - 0.15, -0.2, z));
      for (let z = -d / 2 + 0.3; z < d / 2; z += 0.5) out.push(box(w, 0.03, 0.04, 0x5a4a38, 0, 0.63, z));
      return out;
    }
    // Atlantic white cedar: a straight grey-brown stem and a narrow dark column, not a spruce's cone: ragged clumps of
    // spray nearly as wide at the top as low down, a bare stem showing under them, and a thin top
    case "cedar": {
      const rnd = mulberry32(seed), h = 8 + 5 * rnd(), out: G[] = [paint(new THREE.CylinderGeometry(0.08, 0.18, h * 0.95, 6).translate(0, h * 0.47, 0), CEDAR_BARK)];
      for (let i = 0, n = 11; i < n; i++) {
        const u = i / n, y = h * (0.3 + 0.62 * u), r = (w / 2) * 0.55 * (1 - u * 0.45) * (0.7 + 0.4 * rnd()), t = h * 0.12;
        out.push(paint(new THREE.IcosahedronGeometry(1, 0).scale(r, t / 2, r).translate((rnd() - 0.5) * 0.5, y, (rnd() - 0.5) * 0.5), CEDAR_LEAF[Math.floor(rnd() * CEDAR_LEAF.length)]!));
      }
      out.push(paint(new THREE.ConeGeometry(w * 0.22, h * 0.14, 6).translate(0, h * 0.97, 0), CEDAR_LEAF[0]!));
      return out;
    }
    // A pitch pine as it grows on the barrens' poor sand: a short, dark, fire-plated trunk that kinks as it climbs and
    // forks low, crooked limbs reaching out and up from halfway, and needles in tufts all along each limb's outer half
    // (not one ball at its tip), so the crown is ragged and open, `w` across, the sky showing between the tufts
    case "pitch": {
      const rnd = mulberry32(seed), h = 6 + 3 * rnd(), out: G[] = [];
      let at = V(0, 0, 0);
      for (let k = 1; k <= 4; k++) {
        const next = V(at.x + (rnd() - 0.5) * 1.1, (h * 0.7 * k) / 4, at.z + (rnd() - 0.5) * 1.1);
        out.push(rod(at, next, 0.3 - 0.05 * k, PITCH_BARK)); at = next;
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + rnd() * 0.6, r = (w / 2) * (0.45 + 0.55 * rnd()), y0 = h * (0.35 + 0.35 * rnd());
        const from = V(at.x * (y0 / (h * 0.7)), y0, at.z * (y0 / (h * 0.7)));
        const knee = V(from.x + Math.cos(a + (rnd() - 0.5)) * r * 0.5, y0 + 0.6 + rnd() * 0.8, from.z + Math.sin(a + (rnd() - 0.5)) * r * 0.5);
        const tip = V(from.x + Math.cos(a) * r, Math.min(h, y0 + 1.2 + rnd() * 1.8), from.z + Math.sin(a) * r);
        out.push(rod(from, knee, 0.09, PITCH_BARK), rod(knee, tip, 0.06, PITCH_BARK));
        for (let t = 0; t < 4; t++) {
          const u = 0.35 + 0.65 * (t / 3), p = (t < 2 ? from.clone().lerp(knee, 0.5 + u * 0.5) : knee.clone().lerp(tip, (u - 0.5) * 2)), s = 0.45 + 0.3 * rnd();
          out.push(paint(new THREE.IcosahedronGeometry(1, 0).scale(s * 1.2, s * 0.6, s * 1.2).translate(p.x + (rnd() - 0.5) * 0.4, p.y + 0.25, p.z + (rnd() - 0.5) * 0.4), PITCH_LEAF[Math.floor(rnd() * PITCH_LEAF.length)]!));
        }
      }
      return out;
    }
    // a sedge tussock: thin arching blades from one foot, green-gold and straw, as wide as w
    case "sedge": {
      const rnd = mulberry32(seed), out: G[] = [], pos: number[] = [], col: number[] = [], c = new THREE.Color();
      for (let i = 0; i < 40; i++) {
        const a = rnd() * Math.PI * 2, h = 0.9 + 0.8 * rnd(), lean = (0.2 + 0.5 * rnd()) * w / 2, bw = 0.05, ca = Math.cos(a), sa = Math.sin(a);
        const base = [-sa * bw, 0, ca * bw, sa * bw, 0, -ca * bw], tip = [ca * lean, h, sa * lean];
        // both faces, so a blade shows from either side
        pos.push(...base, ...tip, ...base.slice(3), ...base.slice(0, 3), ...tip);
        c.setHex(SEDGE[Math.floor(rnd() * SEDGE.length)]!);
        for (const k of [0.55, 0.55, 1, 0.55, 0.55, 1]) col.push(c.r * k, c.g * k, c.b * k);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      out.push(g);
      return out;
    }
    // A roofless ironstone shell: walls 0.6 m thick whose tops break off ragged, high at the gable ends, empty window
    // holes (no frames, no glass) every couple of metres, and a doorway gaping in the front
    case "ruin": {
      const rnd = mulberry32(seed), t = 0.6, out: G[] = [], stone = () => RUIN[Math.floor(rnd() * RUIN.length)]!;
      const wall = (len: number, at: (u: number, h: number, y: number, run: number) => G, gableEnd: boolean, door: boolean) => {
        for (let u = -len / 2; u < len / 2 - 0.01; u += 2) {
          const mid = u + 1, peak = gableEnd ? 3 * (1 - Math.abs(mid) / (len / 2)) : 0, h = Math.max(1.2, 3.6 + peak + 2.4 * Math.sin(mid * 0.7 + seed) * rnd() - (rnd() < 0.2 ? 2.5 : 0));
          const bay = Math.abs(mid) < len / 2 - 1.5;
          if (door && Math.abs(mid) < 1.1) { out.push(at(mid, Math.max(0, h - 2.6), 2.6 + Math.max(0, h - 2.6) / 2, 2)); continue; }
          if (!bay || h < 3) { out.push(at(mid, h, h / 2, 2)); continue; }
          // a pier, the sill under the hole, and the wall over it if the top didn't fall below the lintel
          out.push(at(mid - 0.6, h, h / 2, 0.8), at(mid + 0.4, 1.1, 0.55, 1.2));
          if (h > 2.8) out.push(at(mid + 0.4, h - 2.6, 2.6 + (h - 2.6) / 2, 1.2));
        }
      };
      wall(w, (u, h, y, run) => box(run, h, t, stone(), u, y, d / 2 - t / 2), false, true);
      wall(w, (u, h, y, run) => box(run, h, t, stone(), u, y, -d / 2 + t / 2), false, false);
      wall(d, (u, h, y, run) => box(t, h, run, stone(), w / 2 - t / 2, y, u), true, false);
      wall(d, (u, h, y, run) => box(t, h, run, stone(), -w / 2 + t / 2, y, u), true, false);
      // rubble fallen at the feet of the walls, and the floor gone to leaf litter
      for (let i = 0; i < 18; i++) { const s = 0.3 + 0.5 * rnd(); out.push(box(s, s * 0.6, s * 0.8, rnd() < 0.5 ? stone() : MORTAR, (rnd() - 0.5) * w, s * 0.3, (rnd() - 0.5) * d)); }
      out.push(surface(w - t * 2, d - t * 2, seed, pickOf(LITTER)).translate(0, 0.04, 0));
      return out;
    }
    // the boiler house's stack: square brick tapering as it climbs, a corbelled cap, its top course gone
    case "chimney": return [
      box(w + 0.6, 1.6, d + 0.6, IRONSTONE, 0, 0.6, 0), paint(new THREE.CylinderGeometry(w * 0.42, w * 0.7, 14, 4).rotateY(Math.PI / 4).translate(0, 8, 0), BRICK),
      paint(new THREE.CylinderGeometry(w * 0.55, w * 0.5, 0.6, 4).rotateY(Math.PI / 4).translate(0, 14.6, 0), 0x6e3a2e),
    ];
    // a house's stone cellar hole, its walls just over the ground, leaf litter in the bottom
    case "cellar": {
      const rnd = mulberry32(seed), out: G[] = [surface(w, d, seed, pickOf(LITTER)).translate(0, 0.03, 0)];
      // fieldstones laid round the hole, a few fallen in, none more than knee-high
      for (let i = 0; i < 2 * (w + d) / 0.55; i++) {
        const u = (i * 0.55) % (2 * (w + d)), [x, z, along] = u < w ? [u - w / 2, d / 2, true] : u < w + d ? [w / 2, u - w - d / 2, false] : u < 2 * w + d ? [u - w - d - w / 2, -d / 2, true] : [-w / 2, u - 2 * w - d - d / 2, false];
        if (rnd() < 0.18) continue;
        const s = 0.35 + 0.25 * rnd(), h = 0.15 + 0.4 * rnd();
        out.push(box(along ? s * 1.4 : s, h, along ? s : s * 1.4, FIELDSTONE[Math.floor(rnd() * FIELDSTONE.length)]!, x + (rnd() - 0.5) * 0.15, h / 2 - 0.05, z + (rnd() - 0.5) * 0.15));
      }
      return out;
    }
    // A stainless dining car: fluted sides under a barrel roof, a red band at the counter line, a long run of windows,
    // the door in the middle up three steps, a dark skirt hiding its wheels
    case "diner": {
      const out: G[] = [
        box(w, 0.7, d - 0.2, SKIRT, 0, 0.35, 0), box(w, 2.6, d, STAINLESS, 0, 1.95, 0),
        paint(new THREE.CylinderGeometry(d / 2, d / 2, w, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.32, 1).translate(0, 3.25, 0), STAINLESS),
        box(w + 0.04, 0.32, d + 0.04, DINER_RED, 0, 1.25, 0), box(w + 0.06, 0.08, d + 0.06, TRIM, 0, 3.22, 0),
        ...windows(4, w * 0.32, 2.25, f, 1.1, 0.95, false).map((g) => g.translate(-w * 0.27, 0, 0)), ...windows(4, w * 0.32, 2.25, f, 1.1, 0.95, false).map((g) => g.translate(w * 0.27, 0, 0)),
        box(1.0, 2.1, 0.1, 0x8a2224, 0, 1.75, f + 0.02), box(1.6, 0.18, 0.5, SKIRT, 0, 0.18, f + 0.9), box(1.6, 0.18, 0.4, SKIRT, 0, 0.42, f + 0.55),
      ];
      // the flutes: a fine bright line every 0.3 m up the steel below the windows
      for (let x = -w / 2 + 0.15; x < w / 2; x += 0.3) if (Math.abs(x) > 0.6) out.push(box(0.04, 0.45, 0.04, 0xe2e6e8, x, 0.95, f + 0.01));
      return out;
    }
    // the sign's posts and its dark board; its tubes are glow(), drawn unlit so they burn at night
    case "neon": return [rod(V(-w / 2 + 0.3, 0, 0), V(-w / 2 + 0.3, 6.2, 0), 0.1, STEEL), rod(V(w / 2 - 0.3, 0, 0), V(w / 2 - 0.3, 6.2, 0), 0.1, STEEL), box(w, 1.8, 0.25, 0x24262c, 0, 6.9, 0)];
    case "lot": return [surface(w, d, seed, pickOf(GRAVEL))];
    // bundles of split cedar shingles stacked three high to dry, each tied with two dark bands
    case "shingles": {
      const rnd = mulberry32(seed), out: G[] = [];
      for (let i = 0; i < 3; i++) {
        const y = 0.22 + i * 0.44, j = (rnd() - 0.5) * 0.15;
        out.push(box(w, 0.42, d, SHINGLE_NEW, j, y, 0), box(0.06, 0.44, d + 0.02, 0x3e3024, j - w * 0.3, y, 0), box(0.06, 0.44, d + 0.02, 0x3e3024, j + w * 0.3, y, 0));
      }
      return out;
    }
    // the glass house's furnace: a squat brick beehive on an ironstone plinth, sooted arched mouths (the glory holes)
    // round it where the blowers gathered, and a short stack out of its crown
    case "furnace": {
      const r = w / 2, out: G[] = [
        paint(new THREE.CylinderGeometry(r + 0.4, r + 0.5, 0.9, 10).translate(0, 0.45, 0), IRONSTONE),
        paint(new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1).translate(0, 0.9, 0), BRICK),
        paint(new THREE.CylinderGeometry(0.55, 0.75, 3.2, 6).translate(0, 0.9 + r * 0.85 + 1.2, 0), BRICK),
        paint(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 6).translate(0, 0.9 + r * 0.85 + 2.75, 0), 0x6e3a2e),
      ];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        // each mouth sunk into the dome's face: a dark opening with a round arch over it
        out.push(box(0.8, 0.9, 0.6, SOOT, 0, 1.55, r - 0.3).rotateY(a), paint(new THREE.CylinderGeometry(0.4, 0.4, 0.7, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 2.0, r - 0.45).rotateY(a), SOOT));
      }
      return out;
    }
    // a heap of broken glass: shards in greens and aquas piled highest in the middle, every one at its own tilt to catch the light
    case "cullet": {
      const rnd = mulberry32(seed), out: G[] = [];
      for (let i = 0; i < 70; i++) {
        const u = (rnd() - 0.5) * w, v = (rnd() - 0.5) * d, k = 1 - Math.hypot(u / (w / 2), v / (d / 2));
        if (k < 0) continue;
        const sz = 0.12 + 0.22 * rnd();
        out.push(paint(new THREE.TetrahedronGeometry(sz).rotateX(rnd() * 3).rotateY(rnd() * 3).translate(u, k * 0.7 + sz * 0.3, v), CULLET[Math.floor(rnd() * CULLET.length)]!));
      }
      return out;
    }
    // a rick of split pine cordwood for the furnace, cut ends out, between two stakes
    case "cordwood": {
      const rnd = mulberry32(seed), out: G[] = [rod(V(-w / 2, 0, 0), V(-w / 2, 1.6, 0), 0.06, PLANK), rod(V(w / 2, 0, 0), V(w / 2, 1.6, 0), 0.06, PLANK)];
      for (let row = 0; row < 5; row++) for (let x = -w / 2 + 0.2; x < w / 2 - 0.1; x += 0.3) {
        const r = 0.12 + 0.04 * rnd();
        out.push(paint(new THREE.CylinderGeometry(r, r, d, 5).rotateX(Math.PI / 2).translate(x + (row % 2) * 0.12, 0.14 + row * 0.27, (rnd() - 0.5) * 0.12), rnd() < 0.5 ? LOGS : 0x8a6a48));
      }
      return out;
    }
    // a plank bench by the shed door with three cranberry scoops on it: each a wooden box open at the front, a comb of
    // long tines out of its mouth and a handle over its back
    case "scoops": {
      const out: G[] = [box(w, 0.08, d, PLANK, 0, 0.5, 0), box(0.1, 0.5, d - 0.1, PLANK, -w / 2 + 0.2, 0.25, 0), box(0.1, 0.5, d - 0.1, PLANK, w / 2 - 0.2, 0.25, 0)];
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * (w / 3), y = 0.54;
        out.push(box(0.5, 0.22, 0.32, SCOOP, x, y + 0.11, -0.1), box(0.5, 0.04, 0.04, 0x6a5238, x, y + 0.42, -0.22), rod(V(x - 0.22, y + 0.22, -0.22), V(x - 0.22, y + 0.42, -0.22), 0.02, 0x6a5238), rod(V(x + 0.22, y + 0.22, -0.22), V(x + 0.22, y + 0.42, -0.22), 0.02, 0x6a5238));
        for (let t = 0; t < 9; t++) out.push(box(0.025, 0.02, 0.36, 0xb89a6e, x - 0.22 + t * 0.055, y + 0.02, 0.24));
      }
      return out;
    }
    case "shed": return [box(w, 4, d, CEDAR, 0, 0.6, 0), gable(w, d, 1.2, TIN, 2.6, 0.3), box(0.9, 1.8, 0.08, DOOR, 0, 0.9, f)];
    case "lake": return [surface(w, d, seed, pickOf([TEA, 0x84521f, 0x6e4319, 0x8f5c26]), true)];
    // a flooded bed at harvest: the berries float up in a mat, deep cranberry mottled darker and brighter in drifts,
    // with dark tea water showing where the mat thins and a little green-bronze of vine at its edges
    case "bog": return [surface(w, d, seed, (r, u, v) => {
      const drift = Math.sin(u * 9.1 + Math.sin(v * 5.3) * 2) * Math.sin(v * 13.7 + u * 3.1), edge = Math.min(u, 1 - u, v, 1 - v);
      if (drift < -0.55 || (edge < 0.04 && r() < 0.5)) return r() < 0.6 ? 0x3a2414 : 0x4e4428;
      return (drift > 0.4 ? [0xa8222c, 0x9a1e28, 0xb42a30] : [0x7a1822, 0x6a1620, 0x862028, 0x5e1a1e])[Math.floor(r() * (drift > 0.4 ? 3 : 4))]!;
    })];
    // vines in rows along the bed: deep bronze and green, a little red where the berries are
    case "vines": return [surface(w, d, seed, (r, u) => (Math.floor(u * 8) % 2 ? [0x4e4a2a, 0x5a3e26, 0x46502c] : [0x5c2e22, 0x4a3a24, 0x6a2a26])[Math.floor(r() * 3)]!)];
    case "dyke": {
      const t = 1.4, hd = d / 2, hw = w / 2;
      return [box(w, 2.3, t, DYKE, 0, -0.65, hd), box(w, 2.3, t, DYKE, 0, -0.65, -hd), box(t, 2.3, d, DYKE, hw, -0.65, 0), box(t, 2.3, d, DYKE, -hw, -0.65, 0)];
    }
    // a flume through the dyke: a low box of grey, weathered boards set flush in the bank, its stop-log boards on top
    case "sluice": return [box(w, 1.0, d, 0x7e7468, 0, -0.2, 0), box(w * 0.8, 0.06, d + 0.2, 0x6a6054, 0, 0.32, 0)];
    case "firetower": {
      // A galvanised lattice: four legs leaning in from a 6 m square to a 2.6 m one at 18 m, girts at each landing,
      // crossed braces between them on all four faces, a stair inside, and the cab on top.
      const H = 18, b = 3, t = 1.3, out: G[] = [], at = (y: number) => b + (t - b) * (y / H);
      const corner = (i: number, y: number) => { const s = at(y), a = (i * Math.PI) / 2 + Math.PI / 4; return V(Math.cos(a) * s * Math.SQRT2, y, Math.sin(a) * s * Math.SQRT2); };
      for (let i = 0; i < 4; i++) out.push(rod(corner(i, -1), corner(i, H), 0.13, STEEL), box(0.9, 0.5, 0.9, 0x9a9890, corner(i, 0).x, 0, corner(i, 0).z));
      const levels = [0.4, 4.6, 8.8, 13, H];
      for (let l = 0; l < levels.length; l++) for (let i = 0; i < 4; i++) {
        out.push(rod(corner(i, levels[l]!), corner((i + 1) % 4, levels[l]!), 0.06, STEEL));
        if (l + 1 < levels.length) { out.push(rod(corner(i, levels[l]!), corner((i + 1) % 4, levels[l + 1]!), 0.04, STEEL), rod(corner((i + 1) % 4, levels[l]!), corner(i, levels[l + 1]!), 0.04, STEEL)); }
      }
      // the stair: a flight between each pair of landings, turning each time, with a small landing deck
      for (let l = 0; l + 1 < levels.length; l++) {
        const y0 = levels[l]!, y1 = levels[l + 1]!, s = at(y1) * 0.55, dir = l % 2 ? 1 : -1;
        out.push(rod(V(-s * dir, y0, -s * 0.4), V(s * dir, y1, -s * 0.4), 0.22, 0x6e7478), box(1.6, 0.1, 1.2, 0x6e7478, s * dir, y1 - 0.05, -s * 0.4));
      }
      const c = 1.85, y = H;
      out.push(
        box(c * 2 + 0.8, 0.2, c * 2 + 0.8, 0x6e7478, 0, y, 0), box(c * 2, 1.0, c * 2, CAB, 0, y + 0.6, 0), box(c * 2 - 0.02, 1.3, c * 2 - 0.02, CAB_GLASS, 0, y + 1.75, 0),
        ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => box(0.12, 1.3, 0.12, CAB, sx! * c, y + 1.75, sz! * c)), box(c * 2, 0.35, c * 2, CAB, 0, y + 2.55, 0),
        hip(c * 2, c * 2, 1.0, 0x5d6266, y + 2.7), rod(V(0, y + 3.6, 0), V(0, y + 6.5, 0), 0.04, 0x444444), box(0.12, 0.25, 0.12, 0xc83a2a, 0, y + 6.55, 0),
      );
      // the catwalk's rail round the cab
      const r = c + 0.4;
      for (const [ax, az, bx, bz] of [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]]) out.push(rod(V(ax!, y + 1.0, az!), V(bx!, y + 1.0, bz!), 0.03, STEEL));
      return out;
    }
  }
}

/** How a part meets uneven ground: a building's foot sits at its lowest corner (its walls go on down), water and banks
 *  at the highest, so a flooded bed never shows ground through it, and a lake just over its highest ground (never more than 0.6 m over its lowest, so it never floats). */
/** A sight's plants: merged into one mesh round its middle, not a mesh each. */
const GROVE: ReadonlySet<PartKind> = new Set(["cedar", "pitch", "sedge"]);
const HIGH: ReadonlySet<PartKind> = new Set(["bog", "vines", "dyke", "sluice", "beach", "lot"]);

/** The diner sign's neon, on the board's face: a pink border round it and EAT in blue capitals, each tube a thin rod. */
function glow(p: Part): G[] {
  const V = (x: number, y: number) => new THREE.Vector3(x, y, 0.16), out: G[] = [], hw = p.w / 2 - 0.15, y0 = 6.1, y1 = 7.7, r = 0.045;
  for (const [a, b] of [[V(-hw, y0), V(hw, y0)], [V(hw, y0), V(hw, y1)], [V(hw, y1), V(-hw, y1)], [V(-hw, y1), V(-hw, y0)]] as const) out.push(rod(a, b, r, NEON_PINK));
  // each letter's strokes in a 0.6 by 0.9 box, the three spaced across the board
  const lo = 6.45, hi = 7.35, letters: [number, number, number, number][][] = [
    [[0, 0, 0, 1], [0, 1, 0.6, 1], [0, 0.5, 0.45, 0.5], [0, 0, 0.6, 0]],
    [[0, 0, 0.3, 1], [0.3, 1, 0.6, 0], [0.12, 0.4, 0.48, 0.4]],
    [[0, 1, 0.6, 1], [0.3, 1, 0.3, 0]],
  ];
  letters.forEach((strokes, i) => {
    const x0 = -1.3 + i * 1.0;
    for (const [ax, ay, bx, by] of strokes) out.push(rod(V(x0 + ax, lo + ay * (hi - lo)), V(x0 + bx, lo + by * (hi - lo)), r, NEON_BLUE));
  });
  return out;
}

export function pinesView(group: THREE.Group, groundY: (x: number, z: number) => number) {
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  const wet = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x55483a });
  // neon: unlit and past tone mapping, so it burns as bright by night as by day and the bloom catches it
  const neon = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  // A lake: tea-brown looking down into it, the pale sky across it the lower you look (a cheap Fresnel, no reflection pass)
  const lake = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x6a5a48 });
  lake.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>
      float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 6.0);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.70, 0.73, 0.76), fr * 0.3);`);
  };
  // The far shore in the lake: the sight's trees flipped about the water's face, darkened and tea-tinted, drawn right
  // after the lake and before anything else, only where they lie beyond it (GreaterDepth: the lake is the one thing in
  // the depth buffer yet, so the copy shows on the water and nowhere else). No second render pass, one draw call.
  lake.depthWrite = true;
  const mirror = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x6a5440, depthWrite: false, depthFunc: THREE.GreaterDepth,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, opacity: 0.78 });
  const root = new THREE.Group();
  root.name = "pines";
  group.add(root);
  const sights = SIGHTS.map((s, si) => {
    const g = new THREE.Group();
    g.visible = false;
    root.add(g);
    const parts = s.parts.flatMap((p, pi) => {
      if (GROVE.has(p.kind)) return [];
      const geo = mergeGeometries(build(p, si * 101 + pi)) ?? new THREE.BufferGeometry();
      const m = new THREE.Mesh(geo, p.kind === "lake" ? lake : p.kind === "bog" || p.kind === "diner" || p.kind === "cullet" ? wet : solid);
      m.rotation.y = p.yaw; m.position.set(p.x, 0, p.z); m.matrixAutoUpdate = false; m.updateMatrix();
      if (p.kind === "neon") m.add(new THREE.Mesh(mergeGeometries(glow(p)) ?? new THREE.BufferGeometry(), neon));
      g.add(m);
      return [{ p, m }];
    });
    // A sight's trees are one mesh (one draw call, not one a tree), stood round the sight's middle and laid as one on
    // the lowest ground under them: a sight stands on flat ground, so none floats.
    const cedars = s.parts.filter((p) => GROVE.has(p.kind));
    const grove = cedars.length ? new THREE.Mesh(mergeGeometries(cedars.map((p) => mergeGeometries(build(p, si * 101 + s.parts.indexOf(p)))!.rotateY(p.yaw).translate(p.x - s.x, 0, p.z - s.z))) ?? new THREE.BufferGeometry(), solid) : null;
    if (grove) { grove.position.set(s.x, 0, s.z); grove.matrixAutoUpdate = false; grove.updateMatrix(); g.add(grove); }
    const water = parts.find((q) => q.p.kind === "lake");
    let mirrored: THREE.Mesh | null = null;
    if (grove && water) {
      water.m.renderOrder = -0.9;
      mirrored = new THREE.Mesh(grove.geometry, mirror);
      mirrored.renderOrder = -0.8; mirrored.scale.y = -1; mirrored.position.set(s.x, 0, s.z); mirrored.matrixAutoUpdate = false; mirrored.updateMatrix();
      g.add(mirrored);
    }
    return { s, g, parts, grove, cedars, water, mirrored, reach: s.id === "fire-tower" ? TOWER_SEEN_R : SEEN_R };
  });
  const disc = new THREE.CircleGeometry(1.35, 20).rotateX(-Math.PI / 2);
  // tea-coloured water: a ragged shore, damp sand fading out past it, and the low sky (the fog's colour) lying on top
  const tea = new THREE.MeshLambertMaterial({ color: 0x4a2c16, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  tea.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPud; varying vec3 vPudAt;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n  vPud = position.xz; vPudAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vPud; varying vec3 vPudAt;")
      .replace("#include <color_fragment>", `float pA = atan(vPud.y, vPud.x), pS = vPudAt.x * 0.7 + vPudAt.z * 0.9;
  float pR = length(vPud) / (0.86 + 0.13 * sin(pA * 2.0 + floor(pS * 0.05)) + 0.09 * sin(pA * 3.0 + 1.7) + 0.05 * sin(pA * 7.0 + 4.0));
  float pWet = 1.0 - smoothstep(0.93, 1.0, pR);
  diffuseColor.a = mix(0.5 * (1.0 - smoothstep(0.95, 1.3, pR)), 0.94, pWet);`)
      .replace("#include <opaque_fragment>", `#include <opaque_fragment>
  #ifdef USE_FOG
  float pF = 0.12 + 0.88 * pow(1.0 - clamp(normalize(cameraPosition - vPudAt).y, 0.0, 1.0), 3.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, pF * pWet * 0.85);
  #endif`);
  };
  const puddles = new THREE.InstancedMesh(disc, tea, PUDDLE_CAP);
  puddles.count = 0; puddles.frustumCulled = false; root.add(puddles);
  // the ruts: packed, a shade darker and warmer than the loose white sand of the crown and the shoulders, soft at the edges
  const strip = new THREE.PlaneGeometry(0.5, 1, 2, 1).rotateX(-Math.PI / 2), edge = new Float32Array(strip.getAttribute("position").count * 3).fill(1);
  for (let i = 0; i < edge.length / 3; i++) if (Math.abs(strip.getAttribute("position").getX(i)) > 0.1) edge.fill(0, i * 3, i * 3 + 3);
  strip.setAttribute("color", new THREE.BufferAttribute(edge, 3));
  const rutMat = new THREE.MeshLambertMaterial({ color: 0xc2b08c, vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  // vertex colour is the alpha here: 1 down the middle of the rut, 0 at its edges
  rutMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "diffuseColor.a *= vColor.r;"); };
  const ruts = new THREE.InstancedMesh(strip, rutMat, RUT_CAP);
  ruts.count = 0; ruts.frustumCulled = false; root.add(ruts);
  const o = new THREE.Object3D();
  let wait = 0;
  /** Where a part stands: its footprint's corners and middle, read off the drawn ground. */
  function lay(p: Part) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    let lo = Infinity, hi = -Infinity;
    for (const [u, v] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) {
      const lx = u * p.w, lz = v * p.d, y = groundY(p.x + lx * c + lz * s, p.z - lx * s + lz * c);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    return p.kind === "lake" ? Math.min(Math.max(lo + 0.25, hi + 0.05), lo + 0.6) : HIGH.has(p.kind) ? hi + (p.kind === "dyke" ? 0.45 : p.kind === "sluice" ? 0.3 : 0.12) : lo;
  }
  return {
    /** Each frame: shows the sights in range of `me`, and lays them and the near puddles on the ground twice a second. */
    update(me: { x: number; z: number }, dt: number) {
      wait -= dt;
      if (wait > 0) return;
      wait = 0.5;
      for (const v of sights) {
        v.g.visible = Math.hypot(me.x - v.s.x, me.z - v.s.z) < v.reach;
        if (!v.g.visible) continue;
        // a dyke stands round its bed at the bed's own level, so lay beds first and hand their height on
        let bed = 0;
        for (const { p, m } of v.parts) {
          const y = p.kind === "dyke" || p.kind === "sluice" ? bed + (p.kind === "dyke" ? -0.2 : 0.1) : lay(p);
          if (p.kind === "bog" || p.kind === "vines") bed = y;
          if (m.position.y !== y) { m.position.y = y; m.updateMatrix(); }
        }
        if (v.grove) {
          const y = Math.min(...v.cedars.map((p) => groundY(p.x, p.z))) - 0.1;
          if (v.grove.position.y !== y) { v.grove.position.y = y; v.grove.updateMatrix(); }
          // the copy hangs from the water's face as far below it as the grove's foot is above it
          const f = v.water && v.mirrored ? 2 * v.water.m.position.y - y : 0;
          if (v.mirrored && v.mirrored.position.y !== f) { v.mirrored.position.y = f; v.mirrored.updateMatrix(); }
        }
      }
      let n = 0;
      for (const q of PUDDLES) {
        if (n >= PUDDLE_CAP || Math.abs(q.x - me.x) > PUDDLE_R || Math.abs(q.z - me.z) > PUDDLE_R) continue;
        o.position.set(q.x, groundY(q.x, q.z) + 0.05, q.z); o.rotation.set(0, q.yaw, 0, "XYZ"); o.scale.set(q.r * 0.6, 1, q.r);
        o.updateMatrix(); puddles.setMatrixAt(n++, o.matrix);
      }
      puddles.count = n; puddles.instanceMatrix.needsUpdate = true;
      n = 0;
      for (const q of RUTS) {
        if (n >= RUT_CAP || Math.abs(q.x - me.x) > RUT_R || Math.abs(q.z - me.z) > RUT_R) continue;
        // tilted to the ground under its two ends, so a stretch on a slope lies on it instead of cutting in
        const hx = Math.sin(q.yaw) * q.len / 2, hz = Math.cos(q.yaw) * q.len / 2, y0 = groundY(q.x - hx, q.z - hz), y1 = groundY(q.x + hx, q.z + hz);
        o.position.set(q.x, (y0 + y1) / 2 + 0.05, q.z); o.rotation.set(-Math.atan2(y1 - y0, q.len), q.yaw, 0, "YXZ"); o.scale.set(1, 1, q.len);
        o.updateMatrix(); ruts.setMatrixAt(n++, o.matrix);
      }
      ruts.count = n; ruts.instanceMatrix.needsUpdate = true;
    },
    /** What is drawn: each sight shown or not, and the puddles and ruts laid. */
    state: () => ({ sights: sights.map((v) => ({ id: v.s.id, x: v.s.x, z: v.s.z, shown: v.g.visible })), puddles: puddles.count, ruts: ruts.count }),
  };
}
