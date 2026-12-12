// Props for Mythic Masters' places (#7599): the lodge's puzzle pieces, lodge fronts, a cave mouth for each cave
// theme, and room dressing. Each is `(seed) => THREE.Group`, built from `shapes.ts`, a mesh per material, centred on
// x and z, standing on y = 0, front facing +z, in metres. The same seed builds the same prop; another seed moves the
// stones, the planks and the jars about. Nothing carries text. The look is the game's house look (ART-STYLE.md):
// chunky, hand-made, a little sinister, flat faces under soft light.
//
//   saltCrock, emberPot, plateOnPost, stoneWell, bigBell, smallBell        the lodge's puzzle pieces
//   cellarDoor, huntingBlind                                               lodge fronts
//   mineAdit, coalPortal, boulderCleft, lavaTube, seaArch, slotCanyon,     cave mouths, one per theme
//   sinkhole, showCaveGate
//   jarShelf, ironStove, hangingLantern, tableAndBench, societyBanner      room dressing
//
// A prop that gives light says so in `userData.light` ({ color, intensity, distance, at }), for the app to add a
// PointLight where it wants one. `PLACE_PROPS` lists them all with their triangle budgets.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { type Palette, type Piece, R, box, loft, part } from "./shapes.ts";

/** Every slot's look: [colour, roughness, metalness, glow?]. Warm, a little dark, no grey-brown mud. */
export const PLACE_PALETTE: Palette = {
  wood: ["#7b5434", 0.85, 0], woodDark: ["#4f3522", 0.9, 0], plank: ["#93704a", 0.85, 0], weathered: ["#7d7468", 0.9, 0],
  bark: ["#5a4434", 0.95, 0], rope: ["#b39667", 0.95, 0],
  iron: ["#35322f", 0.55, 0.75], rust: ["#7a4127", 0.8, 0.3], pewter: ["#9a9a92", 0.35, 0.8], brass: ["#a87b35", 0.35, 0.85],
  stone: ["#7b7369", 0.95, 0], stoneDark: ["#57514b", 0.95, 0], dressed: ["#968a76", 0.9, 0],
  earth: ["#5e4532", 1, 0], mud: ["#33261c", 1, 0], turf: ["#4b5a2d", 1, 0], moss: ["#4a5f29", 1, 0], leaf: ["#46602f", 1, 0], hangMoss: ["#848d70", 1, 0],
  basalt: ["#4f4844", 0.9, 0], oxide: ["#7d452e", 0.9, 0], seaRock: ["#5d676a", 0.85, 0], weed: ["#3d5a35", 0.7, 0],
  sand: ["#c07a4a", 0.95, 0], sandDeep: ["#9a5533", 0.95, 0], sandPale: ["#d9a473", 0.95, 0],
  water: ["#16302d", 0.08, 0.2], void: ["#0a0807", 1, 0], coal: ["#1d1a18", 0.45, 0.1],
  crock: ["#ddd0b0", 0.45, 0], glaze: ["#6a4426", 0.3, 0], salt: ["#f1eee6", 0.9, 0],
  glass: ["#7fa596", 0.15, 0.1], amber: ["#a2642a", 0.2, 0.05], jarCloth: ["#b9a27a", 0.95, 0],
  ember: ["#ff5a16", 1, 0, 2.2], flame: ["#ffc46a", 1, 0, 2.6], pane: ["#ffd9a0", 0.3, 0, 0.9], lamp: ["#ffd08a", 0.6, 0, 1.4],
  cloth: ["#8c2a2a", 0.9, 0], trim: ["#c79a3c", 0.6, 0.4],
};

type Rnd = () => number;
type V3 = THREE.Vector3Tuple;
/** A light the app may add: a colour, an intensity and a reach, at a point in the prop's own space. */
export type LightHint = { color: string; intensity: number; distance: number; at: V3 };
/** What a prop puts in its `userData`: a light hint, the lantern's ring height, a bell's size and mouth, a banner's colours. */
export type PropData = { light?: LightHint; hang?: number; bell?: { height: number; mouth: V3 }; colors?: readonly [string, string] };

const between = (r: Rnd, lo: number, hi: number) => lo + r() * (hi - lo);
const pick = <T>(r: Rnd, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length]!;

/** Positions and a flat normal per face, nothing else, every triangle its own corners: a piece `part` can merge. */
function flat(geo: THREE.BufferGeometry, slot: string): Piece {
  for (const k of Object.keys(geo.attributes)) if (k !== "position") geo.deleteAttribute(k);
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.clearGroups();
  g.computeVertexNormals();
  return { geo: g, slot };
}

/** Moved to `at` and turned (radians, x then y then z). */
const M = (at: V3, rot: V3 = [0, 0, 0]) => new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));

/** A round bar from `a` to `b`, radius `r` at `a` and `r2` at `b`. */
function rod(slot: string, a: V3, b: V3, r: number, { seg = 6, r2 = r }: { seg?: number; r2?: number } = {}): Piece {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length();
  const geo = new THREE.CylinderGeometry(r2, r, len, seg, 1).translate(0, len / 2, 0);
  geo.applyMatrix4(new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
  return flat(geo, slot);
}

/** A rough stone: an icosahedron pushed in and out by a few seeded waves (a function of direction, so shared corners
 * move together), scaled, turned about y, and sliced flat at `floor` so it sits (and at `ceil`, for a bed of rock). */
function rock(slot: string, r: Rnd, at: V3, size: V3, { detail = 1, bump = 0.2, floor = 0, ceil = Infinity, tilt = 0.25, yaw }: { detail?: number; bump?: number; floor?: number; ceil?: number; tilt?: number; yaw?: number } = {}): Piece {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const waves = Array.from({ length: 5 }, () => ({ d: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), f: 1.4 + r() * 2.2, p: r() * 6.28 }));
  const spin = r() * 6.28, turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((r() - 0.5) * tilt, yaw ?? spin, (r() - 0.5) * tilt));
  const pos = geo.attributes.position!, n = new THREE.Vector3(), o = new THREE.Vector3(...at);
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize();
    const k = 1 + bump * waves.reduce((s, w) => s + Math.sin(n.dot(w.d) * w.f + w.p), 0) / Math.sqrt(waves.length);
    n.set(n.x * size[0] * k, n.y * size[1] * k, n.z * size[2] * k).applyMatrix4(turn).add(o);
    pos.setXYZ(i, n.x, Math.min(Math.max(n.y, floor), ceil), n.z);
  }
  return flat(geo, slot);
}

/** A flat outline (x across, y up) given `depth` along z and placed by `m`. */
function slab(slot: string, shape: THREE.Shape, depth: number, m: THREE.Matrix4, curve = 6): Piece {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: curve }).translate(0, 0, -depth / 2);
  return flat(geo.applyMatrix4(m), slot);
}

/** A doorway's outline: `w` wide, `h` to the crown, its top a half round (or `rise` of it, flatter). */
function archPath<P extends THREE.Path>(p: P, w: number, h: number, rise = 1): P {
  const r = w / 2, top = h - r * rise;
  p.moveTo(-r, 0); p.lineTo(r, 0); p.lineTo(r, top);
  for (let i = 1; i <= 8; i++) { const a = (Math.PI * i) / 8; p.lineTo(Math.cos(a) * r, top + Math.sin(a) * r * rise); }
  p.lineTo(-r, 0);
  return p;
}
const arch = (w: number, h: number, rise = 1) => archPath(new THREE.Shape(), w, h, rise);

/** A board with a chamfer, `size` (x, y, z), centred at `at`, turned by `rot`. */
const board = (slot: string, size: V3, at: V3, rot: V3 = [0, 0, 0], bevel = 0.012) => box(slot, size, at, { bevel: Math.min(bevel, ...size.map((s) => s / 3)), rot });

/** Planks side by side across x, `w` wide in all, each `h` tall and `t` thick, ragged ends and slight gaps, in a
 * plane at z (or laid flat when `lay`). */
function planks(slot: string, r: Rnd, w: number, h: number, t: number, at: V3, { n = Math.max(2, Math.round(w / 0.16)), lay = false, ragged = 0.04 } = {}): Piece[] {
  const out: Piece[] = [], step = w / n;
  for (let i = 0; i < n; i++) {
    const x = at[0] - w / 2 + step * (i + 0.5), len = h - r() * ragged, wob = (r() - 0.5) * 0.03;
    out.push(lay ? board(slot, [step - 0.012, t, len], [x, at[1] + (r() - 0.5) * 0.006, at[2] + (h - len) / 2], [0, wob * 0.3, 0])
      : board(slot, [step - 0.012, len, t], [x, at[1] + len / 2, at[2] + (r() - 0.5) * 0.008], [0, 0, wob]));
  }
  return out;
}

/** The hillside a mouth is cut into: a broad lumpy mound `w` by `h` by `d` (half sizes) whose front comes no nearer
 * than z = `front`, a lower shoulder either side, boulders pushed out through its sides and back, and a cap of `top`
 * (turf, moss) on its crown, so from any side it reads as ground, not a ball. */
function bank(slot: string, r: Rnd, front: number, [w, h, d]: V3, { top, boulder = slot, n = 5 }: { top?: string; boulder?: string; n?: number } = {}): Piece[] {
  const zc = front - d * 1.3;
  // (turned only a little about y, so the mound stays as wide as it was asked to be and its front stays back)
  const out = [rock(slot, r, [0, 0, zc], [w, h, d], { detail: 2, bump: 0.16, tilt: 0.05, yaw: (r() - 0.5) * 0.3 })];
  for (const s of [-1, 1]) out.push(rock(slot, r, [s * w * 0.85, 0, zc + d * 0.1], [w * 0.42, h * 0.55, d * 0.85], { bump: 0.22, yaw: (r() - 0.5) * 0.4 }));
  for (let i = 0; i < n; i++) {
    const t = (r() < 0.5 ? -1 : 1) * between(r, 0.9, 2.9), e = between(r, 0.1, 0.75), s = between(r, 0.35, 0.6) * Math.min(w, h) * 0.4;
    out.push(rock(boulder, r, [Math.sin(t) * Math.cos(e) * w * 0.95, Math.sin(e) * h * 0.95, zc + Math.cos(t) * Math.cos(e) * d * 0.95], [s * 1.2, s, s]));
  }
  if (top) out.push(rock(top, r, [0, h * 0.8, zc - d * 0.05], [w * 0.68, h * 0.32, d * 0.72], { bump: 0.2, floor: h * 0.6, yaw: (r() - 0.5) * 0.4 }));
  return out;
}

/** Rocks along a half ring standing in the x-y plane at z: an arch of stones round an opening `w` wide, `h` tall. */
function rockArch(slot: string, r: Rnd, w: number, h: number, z: number, size: number, n = 9): Piece[] {
  const out: Piece[] = [], rx = w / 2 + size * 0.55, top = Math.max(0, h - w / 2), ry = h - top + size * 0.55;
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * i) / (n - 1), s = size * between(r, 0.85, 1.2);
    out.push(rock(slot, r, [Math.cos(a) * rx, top + Math.sin(a) * ry, z + (r() - 0.5) * 0.2], [s, s * 0.9, s * 0.85]));
  }
  // the legs down to the ground
  for (const side of [-1, 1]) for (let y = 0; y < top; y += size * 1.2) out.push(rock(slot, r, [side * rx, y + size * 0.4, z], [size * 1.05, size * 0.75, size * 0.9]));
  return out;
}

/** The dark inside a mouth: a recessed block in the opening's outline, so the hole reads at any angle. */
const darkness = (w: number, h: number, z: number, depth = 0.6, rise = 1) => slab("void", arch(w, h, rise), depth, M([0, 0.01, z - depth / 2]));

/** Wood ties across z and two iron rails running from the mouth out along +z. */
function rails(r: Rnd, z0: number, z1: number, gauge = 0.6): Piece[] {
  const out: Piece[] = [];
  for (let z = z0; z < z1; z += 0.45) out.push(board(pick(r, ["wood", "woodDark"]), [gauge + 0.4, 0.07, 0.16], [(r() - 0.5) * 0.04, 0.035, z], [0, (r() - 0.5) * 0.12, 0]));
  for (const x of [-gauge / 2, gauge / 2]) out.push(box("iron", [0.05, 0.08, z1 - z0], [x, 0.11, (z0 + z1) / 2]));
  return out;
}

/** The finished prop: its pieces as one object, with `userData` on it. */
function prop(name: string, pieces: Piece[], data: PropData = {}, palette: Palette = PLACE_PALETTE): THREE.Group {
  // whatever dips under the ground (a leg's end, a grain of salt) is cut off flat there, so the prop stands on y = 0
  for (const p of pieces) { const pos = p.geo.attributes.position!; for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0) pos.setY(i, 0); }
  const g = part(name, pieces, palette);
  Object.assign(g.userData, data);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------
// The lodge's puzzle pieces

/** A stoneware salt crock about 0.45 m tall: a cream body dipped brown at the shoulder, two lugs, a wooden lid
 * knocked a little askew over a heap of salt, and a few grains spilt at its foot. */
export function saltCrock(seed: number): THREE.Group {
  const r = mulberry32(seed), w = between(r, 0.15, 0.18), h = between(r, 0.36, 0.42), dip = h * between(r, 0.58, 0.66);
  const belly = (y: number) => w * (0.86 + 0.2 * Math.sin(Math.PI * Math.min(1, y / (h * 0.9))));
  const ys = [0, 0.03, 0.2, 0.4, 0.55].flatMap((t) => (t * h < dip ? [t * h] : []));
  const pieces: Piece[] = [
    loft("crock", [...ys.map((y) => R(y, belly(y))), R(dip, belly(dip))], { seg: 14 }),
    loft("glaze", [R(dip, belly(dip) + 0.003), R(h * 0.8, belly(h * 0.8)), R(h * 0.93, w * 0.84), R(h * 0.95, w * 0.88), R(h, w * 0.88)], { seg: 14 }),
    ball("glaze", 0.035, [belly(h * 0.75) + 0.01, h * 0.75, 0], [0.6, 1, 1.3]), ball("glaze", 0.035, [-belly(h * 0.75) - 0.01, h * 0.75, 0], [0.6, 1, 1.3]),
    ball("salt", w * 0.78, [0, h, 0], [1, 0.32, 1]),
  ];
  // the lid: a thick wooden disc with a knob, pushed back and tipped
  const tip = between(r, 0.12, 0.22), back = between(r, 0.03, 0.06), lid = M([0, h + 0.03, -back], [-tip, r() * 6.28, 0]);
  pieces.push(loft("wood", [R(-0.02, w * 0.98), R(0.015, w * 1.0), R(0.025, w * 0.9)], { seg: 14, m: lid }), loft("woodDark", [R(0.02, 0.035), R(0.05, 0.03), R(0.065, 0.02)], { seg: 8, m: lid }));
  for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = w + 0.06 + r() * 0.1; pieces.push(ball("salt", 0.02 + r() * 0.02, [Math.cos(a) * d, 0, Math.sin(a) * d], [1.6, 0.5, 1.6])); }
  return prop("salt-crock", pieces);
}

/** Pieces of a low-poly sphere (shapes' ball, scaled), for the small round things. */
function ball(slot: string, rad: number, at: V3, scale: V3 = [1, 1, 1]): Piece {
  const geo = new THREE.IcosahedronGeometry(rad, 0).scale(...scale).translate(...at);
  return flat(geo, slot);
}

/** A cast-iron ember pot about 0.6 m tall: a squat cauldron on three bowed legs with a thick rim and a bail handle,
 * heaped with coal that glows orange in the cracks. */
export function emberPot(seed: number): THREE.Group {
  const r = mulberry32(seed), w = between(r, 0.26, 0.3), lift = 0.12, h = w * 1.15;
  const pieces: Piece[] = [
    loft("iron", [R(lift, w * 0.5), R(lift + h * 0.12, w * 0.85), R(lift + h * 0.45, w), R(lift + h * 0.8, w * 0.92), R(lift + h * 0.9, w * 0.86), R(lift + h * 0.92, w * 0.98), R(lift + h, w * 0.98), R(lift + h, w * 0.86)], { seg: 14 }),
    // the bed of embers under the coal
    loft("ember", [R(lift + h * 0.88, w * 0.86), R(lift + h * 0.93, w * 0.6), R(lift + h * 0.95, 0)], { seg: 12 }),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a);
    pieces.push(rod("iron", [c * w * 0.6, lift + 0.06, s * w * 0.6], [c * w * 0.78, 0, s * w * 0.78], 0.028, { r2: 0.022 }), ball("iron", 0.035, [c * w * 0.8, 0.015, s * w * 0.8], [1.3, 0.6, 1.3]));
  }
  // lumps of coal, the middle ones proud of the rim
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * w * 0.7, s = between(r, 0.045, 0.075);
    pieces.push(rock(i % 3 ? "coal" : "ember", r, [Math.cos(a) * d, lift + h * 0.93 + (1 - d / w) * 0.05, Math.sin(a) * d], [s, s * 0.7, s], { detail: 0, bump: 0.3, floor: lift + h * 0.85 }));
  }
  // the bail: two lugs and a bent bar tipped over to one side
  const lean = between(r, 0.4, 0.9), arc: V3[] = [];
  for (let i = 0; i <= 6; i++) { const t = (Math.PI * i) / 6; arc.push([Math.cos(t) * w * 1.02, lift + h + Math.sin(t) * w * 0.7 * Math.cos(lean), Math.sin(t) * w * 0.7 * Math.sin(lean)]); }
  for (let i = 0; i < 6; i++) pieces.push(rod("iron", arc[i]!, arc[i + 1]!, 0.012, { seg: 5 }));
  for (const x of [-1, 1]) pieces.push(ball("iron", 0.03, [x * w * 0.98, lift + h * 0.95, 0], [0.8, 1.2, 1]));
  return prop("ember-pot", pieces, { light: { color: "#ff7a2a", intensity: 3, distance: 4, at: [0, lift + h + 0.15, 0] } satisfies LightHint });
}

/** A pewter plate about 0.45 m across held up on a squared oak post 1.1 m tall, an iron collar under it, the post's
 * foot wedged in a ring of field stones. */
export function plateOnPost(seed: number): THREE.Group {
  const r = mulberry32(seed), top = between(r, 1.0, 1.15), lean = (r() - 0.5) * 0.06;
  const pieces: Piece[] = [board("wood", [0.15, top, 0.15], [0, top / 2, 0], [lean, 0, -lean], 0.025)];
  const head = M([Math.sin(-lean) * top * 0.5, top, Math.sin(lean) * top * 0.5]);
  pieces.push(
    loft("iron", [R(-0.12, 0.11), R(-0.04, 0.11), R(0, 0.06)], { seg: 4, p: 4, rot: Math.PI / 4, m: head }),
    loft("pewter", [R(0, 0.05), R(0.02, 0.16), R(0.035, 0.2), R(0.05, 0.23), R(0.055, 0.22), R(0.025, 0.17)], { seg: 18, m: head }),
    rod("iron", [-0.06, top - 0.25, 0.076], [0.06, top - 0.25, 0.076], 0.012, { seg: 4 }),
  );
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.4, s = between(r, 0.1, 0.15);
    pieces.push(rock(i % 2 ? "stone" : "stoneDark", r, [Math.cos(a) * 0.22, s * 0.3, Math.sin(a) * 0.22], [s, s * 0.65, s * 0.85]));
  }
  return prop("plate-on-post", pieces);
}

/** A stone well about 1.6 m across: two courses of rough blocks under flat capstones round dark water, two oak
 * posts under a little shingled roof, a log roller with rope wound on it, an iron crank, and the bucket on the rim. */
export function stoneWell(seed: number): THREE.Group {
  const r = mulberry32(seed), ro = between(r, 0.72, 0.8), wall = 0.75, n = 11;
  const pieces: Piece[] = [
    loft("void", [R(0, ro - 0.12), R(wall - 0.4, ro - 0.12)], { seg: 12 }),
    loft("water", [R(wall - 0.4, ro - 0.1), R(wall - 0.38, ro - 0.1)], { seg: 12 }),
  ];
  for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) {
    const a = ((i + c * 0.5) / n) * Math.PI * 2 + (r() - 0.5) * 0.08, ch = wall * 0.46, len = (2 * Math.PI * ro) / n - 0.03;
    pieces.push(board(r() < 0.4 ? "stoneDark" : "stone", [len, ch - 0.02, 0.24 + r() * 0.04], [Math.sin(a) * ro, ch * (c + 0.5), Math.cos(a) * ro], [(r() - 0.5) * 0.05, a, (r() - 0.5) * 0.05], 0.04));
  }
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.25) / n) * Math.PI * 2, len = (2 * Math.PI * (ro + 0.02)) / n;
    pieces.push(board("dressed", [len + 0.02, 0.1, 0.34], [Math.sin(a) * ro, wall + 0.05, Math.cos(a) * ro], [0, a, (r() - 0.5) * 0.04], 0.03));
  }
  // posts, roof and roller, across x
  const px = ro + 0.02, roof = 2.05, axle = 1.35;
  for (const x of [-px, px]) pieces.push(board("wood", [0.15, roof, 0.17], [x, roof / 2, 0], [0, 0, 0], 0.025));
  pieces.push(board("woodDark", [px * 2 + 0.4, 0.14, 0.16], [0, roof, 0], [0, 0, 0], 0.02));
  for (const s of [-1, 1]) {
    pieces.push(board("woodDark", [px * 2 + 0.6, 0.06, 0.72], [0, roof + 0.28, s * 0.3], [s * 0.72, 0, 0], 0.015));
    for (let k = 0; k < 4; k++) pieces.push(board("weathered", [px * 2 + 0.62, 0.025, 0.2], [0, roof + 0.18 + k * 0.08 + 0.05, s * (0.58 - k * 0.14)], [s * 0.72, 0, (r() - 0.5) * 0.03], 0.008));
  }
  pieces.push(board("wood", [px * 2 + 0.66, 0.1, 0.12], [0, roof + 0.54, 0], [Math.PI / 4, 0, 0], 0.015));
  pieces.push(rod("bark", [-px, axle, 0], [px, axle, 0], 0.09, { seg: 8 }), rod("rope", [-0.28, axle, 0], [0.28, axle, 0], 0.115, { seg: 8 }));
  // crank on the right, rope down from the roller to the bucket set on the rim
  pieces.push(rod("iron", [px, axle, 0], [px + 0.2, axle, 0], 0.025, { seg: 5 }), rod("iron", [px + 0.18, axle, 0], [px + 0.18, axle - 0.32, 0.06], 0.022, { seg: 5 }), rod("woodDark", [px + 0.18, axle - 0.32, 0.06], [px + 0.4, axle - 0.32, 0.06], 0.03, { seg: 6 }));
  const bx = between(r, -0.2, 0.2), bz = ro, by = wall + 0.1;
  pieces.push(rod("rope", [bx * 0.5, axle - 0.1, 0.1], [bx, by + 0.42, bz], 0.015, { seg: 4 }));
  pieces.push(loft("wood", [R(by, 0.13), R(by + 0.3, 0.16)], { seg: 10 }), loft("iron", [R(by + 0.05, 0.138), R(by + 0.08, 0.14)], { seg: 10 }), loft("iron", [R(by + 0.24, 0.155), R(by + 0.27, 0.158)], { seg: 10 }));
  for (const p of pieces.slice(-3)) p.geo.translate(bx, 0, bz);
  pieces.push(rod("iron", [bx - 0.16, by + 0.3, bz], [bx, by + 0.42, bz], 0.01, { seg: 4 }), rod("iron", [bx + 0.16, by + 0.3, bz], [bx, by + 0.42, bz], 0.01, { seg: 4 }));
  return prop("stone-well", pieces);
}

/** A cast bell's outline, lathed: flared lip, waist, shoulder and crown, `h` tall from its mouth. */
const bellRings = (h: number) => [R(0, h * 0.52), R(h * 0.05, h * 0.53), R(h * 0.1, h * 0.46), R(h * 0.3, h * 0.37), R(h * 0.6, h * 0.33), R(h * 0.82, h * 0.31), R(h * 0.93, h * 0.25), R(h, h * 0.12)];

/** A bell hung in a timber frame: `h` the bell's height, the frame a pair of braced posts under a beam. */
function bell(name: string, seed: number, h: number, frame: number): THREE.Group {
  const r = mulberry32(seed), half = Math.max(0.42, h * 0.9), beam = frame, hang = beam - 0.12 - h, post = h > 0.4 ? 0.2 : 0.12, sway = (r() - 0.5) * 0.12;
  const pieces: Piece[] = [];
  for (const x of [-half, half]) {
    pieces.push(board("wood", [post, beam + 0.08, post], [x, (beam + 0.08) / 2, 0], [0, 0, 0], 0.025));
    // feet and braces
    pieces.push(board("woodDark", [post * 1.1, post * 0.8, frame * 0.6], [x, post * 0.4, 0], [0, 0, 0], 0.02));
    for (const s of [-1, 1]) pieces.push(rod("woodDark", [x, post * 0.7, s * frame * 0.27], [x, frame * 0.45, 0], post * 0.28, { seg: 4 }));
  }
  pieces.push(board("woodDark", [half * 2 + post * 2.2, post * 1.1, post * 1.1], [0, beam + 0.12, 0], [0, 0, 0], 0.025));
  for (const x of [-half + post / 2, half - post / 2]) pieces.push(rod("woodDark", [x, beam - half * 0.6, 0], [x + Math.sign(-x) * half * 0.6, beam + 0.08, 0], post * 0.25, { seg: 4 }));
  // the bell, its yoke and crown loop, a little off plumb, and the clapper showing under the lip
  const m = M([0, hang, 0], [sway, r() * 0.6, sway * 0.5]);
  pieces.push(loft("brass", bellRings(h), { seg: 16, m }), loft("void", [R(-0.005, h * 0.45), R(0.004, h * 0.45)], { seg: 14, m }));
  pieces.push(board("iron", [h * 0.22, beam - hang - h + 0.06, h * 0.14], [0, (beam + h + hang) / 2 + 0.03, 0], [0, 0, 0], 0.01), board("woodDark", [h * 0.75, h * 0.2, h * 0.3], [0, beam - 0.02, 0], [0, 0, 0], 0.02));
  pieces.push(ball("iron", h * 0.1, [0, hang - h * 0.05, 0], [1, 1.2, 1]));
  // a band cast round the waist, and a pull rope off the clapper
  pieces.push(loft("trim", [R(h * 0.62, h * 0.338), R(h * 0.68, h * 0.333)], { seg: 16, m }));
  if (h < 0.4) pieces.push(rod("rope", [0, hang - h * 0.1, 0], [0.05, Math.max(0.6, hang - 0.7), 0.08], 0.012, { seg: 4 }), ball("rope", 0.03, [0.05, Math.max(0.6, hang - 0.7), 0.08], [1, 1.5, 1]));
  return prop(name, pieces, { bell: { height: h, mouth: [0, hang, 0] } });
}
/** The big bell: 0.7 m of bronze in a frame 2.3 m tall. */
export const bigBell = (seed: number): THREE.Group => bell("big-bell", seed, 0.7 + mulberry32(seed + 9)() * 0.08, 2.3);
/** The small bell: 0.28 m in a frame 1.5 m tall, a pull rope hanging from it. */
export const smallBell = (seed: number): THREE.Group => bell("small-bell", seed, 0.26 + mulberry32(seed + 9)() * 0.04, 1.5);

// ---------------------------------------------------------------------------------------------------------------
// Lodge fronts

/** A root cellar's door in the face of a turfed bank about 3.4 m across: dry-stone cheeks, an oak frame under a log
 * lintel, the plank door boarded shut with two cross boards and rusted strap hinges. */
export function cellarDoor(seed: number): THREE.Group {
  const r = mulberry32(seed), dw = 0.95, dh = 1.6, face = 0.35;
  const pieces: Piece[] = [...bank("turf", r, face - 0.2, [1.9, 2.0, 1.0], { boulder: "stoneDark", n: 4 })];
  // dry-stone cheeks either side of the door
  for (const side of [-1, 1]) for (let c = 0; c < 5; c++) for (let k = 0; k < 2; k++) {
    const sw = between(r, 0.34, 0.46), sh = between(r, 0.28, 0.36);
    pieces.push(board(pick(r, ["stone", "stoneDark", "stone"]), [sw, sh, 0.4], [side * (dw / 2 + 0.16 + k * 0.38 + sw / 2 - 0.15 + (c % 2) * 0.12), 0.17 + c * 0.33, face - 0.12 - k * 0.12], [0, side * (0.15 + k * 0.3), (r() - 0.5) * 0.12], 0.05));
  }
  // frame, lintel and door
  for (const x of [-dw / 2 - 0.06, dw / 2 + 0.06]) pieces.push(board("woodDark", [0.14, dh + 0.1, 0.16], [x, (dh + 0.1) / 2, face], [0, 0, 0], 0.02));
  pieces.push(rod("bark", [-dw / 2 - 0.45, dh + 0.2, face + 0.02], [dw / 2 + 0.45, dh + 0.22, face + 0.02], 0.13, { seg: 8, r2: 0.12 }));
  pieces.push(darkness(dw, dh, face - 0.05, 0.3, 0), ...planks("weathered", r, dw - 0.02, dh - 0.03, 0.05, [0, 0.01, face + 0.01], { n: 6 }));
  // boarded shut: two boards nailed across, and the strap hinges on the left
  const ang = Math.atan2(dh * 0.7, dw) * between(r, 0.85, 1);
  pieces.push(board("plank", [Math.hypot(dw, dh * 0.7) + 0.1, 0.14, 0.04], [0, dh * 0.5, face + 0.06], [0, 0, ang]), board("plank", [Math.hypot(dw, dh * 0.7) + 0.06, 0.14, 0.04], [0, dh * 0.52, face + 0.1], [0, 0, -ang * between(r, 0.9, 1.05)]));
  for (const y of [0.3, dh - 0.3]) pieces.push(board("rust", [dw * 0.55, 0.06, 0.02], [-dw * 0.2, y, face + 0.045], [0, 0, 0], 0.005));
  // a turf lip hanging over the lintel
  for (let i = 0; i < 6; i++) pieces.push(rock("turf", r, [(r() - 0.5) * 1.4, dh + 0.25 + r() * 0.1, face - 0.2 - r() * 0.15], [0.32, 0.14, 0.24], { detail: 0, floor: 0 }));
  return prop("cellar-door", pieces);
}

/** A hunting blind on four legs, its floor 1.8 m up: a plank box with a dark shooting slit, a tin roof sloping to the
 * back, a ladder up the front corner and brush lashed round the legs. */
export function huntingBlind(seed: number): THREE.Group {
  const r = mulberry32(seed), fl = between(r, 1.7, 1.9), bw = 1.3, bd = 1.2, bh = 1.25, splay = 0.18;
  const pieces: Piece[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    pieces.push(rod("bark", [sx * (bw / 2 + splay), 0, sz * (bd / 2 + splay)], [sx * (bw / 2 - 0.08), fl + 0.1, sz * (bd / 2 - 0.08)], 0.07, { seg: 6, r2: 0.06 }));
  }
  for (const sz of [-1, 1]) pieces.push(rod("woodDark", [-bw / 2 - splay * 0.5, fl * 0.45, sz * (bd / 2 + splay * 0.5)], [bw / 2 + splay * 0.5, fl * 0.55, sz * (bd / 2 + splay * 0.5)], 0.035, { seg: 4 }));
  // the floor and the walls of planks; the front has a slit between a low wall and a short top
  pieces.push(board("woodDark", [bw + 0.12, 0.1, bd + 0.12], [0, fl, 0], [0, 0, 0], 0.02));
  const wall = (w: number, h: number, y: number, z: number, turn: number) => {
    const ps = planks(pick(r, ["weathered", "plank"]), r, w, h, 0.04, [0, y, 0], { n: Math.round(w / 0.2), ragged: 0.03 });
    const m = M([0, 0, 0], [0, turn, 0]).multiply(new THREE.Matrix4().makeTranslation(0, 0, z));
    for (const p of ps) p.geo.applyMatrix4(m);
    return ps;
  };
  const slitY = fl + 0.05 + bh * 0.55, slitH = 0.2;
  pieces.push(...wall(bw, slitY - fl - 0.05, fl + 0.05, bd / 2, 0), ...wall(bw, fl + 0.05 + bh - slitY - slitH, slitY + slitH, bd / 2, 0));
  pieces.push(box("void", [bw - 0.08, slitH, 0.04], [0, slitY + slitH / 2, bd / 2 - 0.04]));
  pieces.push(...wall(bw, bh * 0.92, fl + 0.05, bd / 2, Math.PI), ...wall(bd, bh, fl + 0.05, bw / 2, Math.PI / 2), ...wall(bd, bh, fl + 0.05, bw / 2, -Math.PI / 2));
  // corner posts, the back pair taller to carry the roof's high side, a beam across each pair
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const ph = bh + (z < 0 ? 0.32 : 0.12); pieces.push(board("woodDark", [0.07, ph, 0.07], [x * (bw / 2 - 0.01), fl + 0.05 + ph / 2, z * (bd / 2 - 0.01)])); }
  for (const z of [-1, 1]) pieces.push(board("woodDark", [bw + 0.1, 0.08, 0.08], [0, fl + 0.05 + bh + (z < 0 ? 0.28 : 0.08), z * (bd / 2 - 0.01)]));
  // a tin roof over a beam, sloping down to the front so it hoods the slit
  pieces.push(board("rust", [bw + 0.4, 0.04, bd + 0.5], [0, fl + 0.22 + bh, 0.05], [0.2, 0, (r() - 0.5) * 0.04], 0.01));
  for (let i = -3; i <= 3; i++) pieces.push(box("iron", [0.025, 0.03, bd + 0.5], [i * 0.21, fl + 0.25 + bh, 0.05], { rot: [0.2, 0, 0] }));
  // the ladder at the front right, leaning in
  const lx = bw / 2 - 0.25, foot = bd / 2 + 0.7;
  for (const dx of [-0.2, 0.2]) pieces.push(rod("wood", [lx + dx, 0, foot], [lx + dx, fl + 0.05, bd / 2 + 0.05], 0.035, { seg: 5 }));
  for (let k = 1; k * 0.32 < fl; k++) { const t = (k * 0.32) / fl; pieces.push(rod("woodDark", [lx - 0.22, t * fl, foot + (bd / 2 + 0.05 - foot) * t], [lx + 0.22, t * fl, foot + (bd / 2 + 0.05 - foot) * t], 0.022, { seg: 4 })); }
  // brush round the legs
  for (let i = 0; i < 6; i++) {
    const a = r() * 6.28, d = between(r, 0.7, 1.05), s = between(r, 0.3, 0.45);
    pieces.push(rock(pick(r, ["leaf", "moss"]), r, [Math.cos(a) * d * 1.1, s * 0.6, Math.sin(a) * d], [s, s * 1.2, s], { detail: 1, bump: 0.35 }));
  }
  return prop("hunting-blind", pieces);
}

// ---------------------------------------------------------------------------------------------------------------
// Cave mouths, one per theme. Each is a face about 4 to 6 m across with its dark opening facing +z.

/** Scattered stones at the foot of a face. */
function scree(slot: string, r: Rnd, n: number, x: number, z: number, size: number): Piece[] {
  return Array.from({ length: n }, () => {
    const s = size * between(r, 0.5, 1.2);
    return rock(slot, r, [(r() - 0.5) * x * 2, s * 0.35, z + (r() - 0.3) * 1.2], [s, s * 0.7, s * 0.9]);
  });
}

/** A timbered mine adit: a square-set of logs (two battered posts, a cap, lagging above) in a rocky hillside, rails
 * coming out on wooden ties, a spoil heap beside it. */
export function mineAdit(seed: number): THREE.Group {
  const r = mulberry32(seed), w = 1.7, h = 2.1, z = 0.5;
  const pieces: Piece[] = [...bank("stone", r, z - 0.5, [2.8, 2.9, 1.5], { top: "turf", boulder: "stoneDark" })];
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const s = between(r, 0.45, 0.75);
    pieces.push(rock(pick(r, ["stone", "stoneDark"]), r, [side * (w / 2 + 0.15 + s * 0.6 + (i % 2) * 0.4), i * 0.6 + s * 0.4, z - 0.4 - r() * 0.3], [s, s * 0.8, s * 0.7]));
  }
  for (let i = 0; i < 3; i++) pieces.push(rock("stoneDark", r, [(i - 1) * 0.9 + (r() - 0.5) * 0.3, h + 0.55 + r() * 0.2, z - 0.55], [0.6, 0.45, 0.5]));
  pieces.push(darkness(w, h, z - 0.05, 0.9, 0));
  for (const side of [-1, 1]) pieces.push(rod("bark", [side * (w / 2 + 0.06), 0, z], [side * (w / 2 - 0.02), h + 0.05, z], 0.13, { seg: 7, r2: 0.11 }));
  pieces.push(rod("bark", [-w / 2 - 0.35, h + 0.14, z + 0.02], [w / 2 + 0.35, h + 0.16, z + 0.02], 0.14, { seg: 7 }));
  for (let i = 0; i < 7; i++) pieces.push(rod(pick(r, ["wood", "woodDark"]), [-w / 2 - 0.25 + i * ((w + 0.5) / 6), h + 0.32, z - 0.05], [-w / 2 - 0.25 + i * ((w + 0.5) / 6) + (r() - 0.5) * 0.1, h + 0.3, z - 0.8], 0.07, { seg: 5 }));
  pieces.push(...rails(r, z - 0.3, z + 2.2, 0.56));
  // a spoil heap to the left and a lantern hook on the cap
  pieces.push(rock("earth", r, [-w - 0.6, 0, z + 1.1], [0.9, 0.5, 0.8], { bump: 0.25 }), ...scree("stoneDark", r, 4, 1.6, z + 0.8, 0.18));
  pieces.push(rod("iron", [0.5, h + 0.03, z + 0.14], [0.5, h - 0.22, z + 0.14], 0.012, { seg: 4 }));
  return prop("mine-adit", pieces);
}

/** A coal portal: a dressed stone headwall with a round arch and keystone, short wing walls, rails on ties running
 * out of the dark, and a heap of coal by the track. */
export function coalPortal(seed: number): THREE.Group {
  const r = mulberry32(seed), w = 2.4, h = 2.8, ww = 4.6, wh = 3.6, z = 0.4;
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-ww / 2, 0); wallShape.lineTo(ww / 2, 0); wallShape.lineTo(ww / 2, wh * 0.92); wallShape.lineTo(ww * 0.3, wh); wallShape.lineTo(-ww * 0.3, wh); wallShape.lineTo(-ww / 2, wh * 0.92); wallShape.lineTo(-ww / 2, 0);
  wallShape.holes.push(archPath(new THREE.Path(), w, h));
  const pieces: Piece[] = [...bank("stoneDark", r, z - 0.35, [3.4, 3.6, 1.6], { top: "turf", boulder: "stone" }), slab("dressed", wallShape, 0.6, M([0, 0, z])), darkness(w, h, z - 0.2, 1.0)];
  // the voussoirs: a ring of blocks round the arch, the keystone proud
  for (let i = 0; i <= 8; i++) {
    const a = (Math.PI * i) / 8, rr = w / 2 + 0.17, key = i === 4;
    pieces.push(board(key ? "stone" : pick(r, ["stone", "dressed", "stoneDark"]), [0.26, key ? 0.46 : 0.36, key ? 0.72 : 0.66], [Math.cos(a) * rr, h - w / 2 + Math.sin(a) * rr + (key ? 0.04 : 0), z + 0.02], [0, 0, a - Math.PI / 2], 0.03));
  }
  // a coping course along the top and the wing walls stepping back
  pieces.push(board("stoneDark", [ww * 0.64, 0.2, 0.72], [0, wh + 0.08, z], [0, 0, 0], 0.03));
  for (const side of [-1, 1]) pieces.push(board("dressed", [0.5, wh * 0.62, 1.5], [side * (ww / 2 + 0.2), wh * 0.31, z + 0.4], [0, side * 0.5, 0], 0.03), board("stoneDark", [0.6, 0.16, 1.6], [side * (ww / 2 + 0.2), wh * 0.62 + 0.08, z + 0.4], [0, side * 0.5, 0], 0.02));
  pieces.push(...rails(r, z - 0.5, z + 3.0, 0.7));
  for (let i = 0; i < 7; i++) { const s = between(r, 0.25, 0.4); pieces.push(rock("coal", r, [w / 2 + 0.6 + r() * 0.7, s * 0.4 + (i > 4 ? 0.3 : 0), z + 1.2 + r() * 1.0], [s, s * 0.8, s], { detail: 0, bump: 0.25 })); }
  return prop("coal-portal", pieces);
}

/** A boulder cleft: two great boulders leaned together over a dark triangular gap, a capstone wedged on top, moss on
 * their shoulders and rubble at the foot. */
export function boulderCleft(seed: number): THREE.Group {
  const r = mulberry32(seed), gap = between(r, 0.6, 0.8), z = 0.3;
  const pieces: Piece[] = [...bank("stoneDark", r, z - 0.5, [2.6, 2.0, 1.2], { top: "moss" })];
  for (const side of [-1, 1]) pieces.push(rock("stone", r, [side * (gap + 1.1), 0, z], [1.35, 2.5, 1.3], { detail: 1, bump: 0.16, tilt: 0.1 }));
  pieces.push(rock("stone", r, [(r() - 0.5) * 0.3, 2.45, z - 0.1], [1.25, 0.7, 1.05], { detail: 1, bump: 0.15 }));
  const gapShape = new THREE.Shape();
  gapShape.moveTo(-gap - 0.2, 0); gapShape.lineTo(gap + 0.2, 0); gapShape.lineTo(0.05, 2.1); gapShape.lineTo(-gap - 0.2, 0);
  pieces.push(slab("void", gapShape, 1.4, M([0, 0.01, z - 0.4])));
  for (const side of [-1, 1]) pieces.push(rock("moss", r, [side * (gap + 1.0), 2.1, z - 0.1], [0.7, 0.28, 0.7], { detail: 1, bump: 0.25, floor: 1.95 }));
  pieces.push(rock("moss", r, [0, 2.95, z - 0.1], [0.9, 0.25, 0.75], { detail: 1, bump: 0.25, floor: 2.82 }));
  pieces.push(...scree("stoneDark", r, 7, 2.2, z + 1.2, 0.3));
  return prop("boulder-cleft", pieces);
}

/** A lava-tube collapse: a low dome of black basalt, rust-red where it weathered, the roof fallen in at the front
 * into a slope of blocks under a dark arch, and a round skylight broken through its back. */
export function lavaTube(seed: number): THREE.Group {
  const r = mulberry32(seed), w = 3.0, h = 1.9, z = 0.7;
  const pieces: Piece[] = [...bank("basalt", r, z - 0.5, [3.2, 2.0, 1.8], { boulder: "oxide", n: 4 })];
  pieces.push(...rockArch("basalt", r, w, h, z, 0.7, 7), darkness(w + 0.1, h, z - 0.1, 1.2));
  // the skylight on the roof: a broken ring of slabs round a dark hole, and a light from above
  pieces.push(loft("void", [R(1.9, 0.72), R(2.08, 0.72)], { seg: 10, m: M([0.2, 0, z - 2.6]) }));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + r() * 0.3; pieces.push(rock(pick(r, ["basalt", "oxide"]), r, [0.2 + Math.cos(a) * 0.95, 1.92 + r() * 0.1, z - 2.6 + Math.sin(a) * 0.95], [0.38, 0.22, 0.3])); }
  // the collapse: slabs of roof slumped down the front, ropy and rust-veined
  for (let i = 0; i < 6; i++) {
    const s = between(r, 0.3, 0.6), x = (r() < 0.5 ? -1 : 1) * between(r, 0.9, 2.1);
    pieces.push(rock(i % 3 ? "basalt" : "oxide", r, [x, s * 0.35, z + 0.5 + r() * 1.3], [s * 1.3, s * 0.55, s], { bump: 0.12, tilt: 0.6 }));
  }
  return prop("lava-tube", pieces, { light: { color: "#fff1d6", intensity: 4, distance: 6, at: [0.2, 1.6, z - 2.6] } satisfies LightHint });
}

/** A sea-cave arch: a tall arch of grey sea rock in a cliff, a band of dark weed at the tide line, a pool of still
 * green water running into the dark. */
export function seaArch(seed: number): THREE.Group {
  const r = mulberry32(seed), w = 2.4, h = 3.2, z = 0.5;
  const pieces: Piece[] = [...bank("seaRock", r, z - 0.5, [3.4, 4.0, 1.6], { top: "turf" })];
  pieces.push(...rockArch("seaRock", r, w, h, z, 0.75, 9), darkness(w + 0.2, h, z - 0.1, 1.4));
  // the weed band at the tide line and barnacled boulders at the foot
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) pieces.push(rock("weed", r, [side * (w / 2 + 0.6 + i * 0.5), 0.35, z + 0.15 + r() * 0.2], [0.55, 0.4, 0.5], { bump: 0.3 }));
  pieces.push(...scree("seaRock", r, 5, 2.6, z + 1.0, 0.35));
  // the pool: a flat sheet of water from the mouth out
  const pool = new THREE.Shape();
  pool.moveTo(-w / 2 - 0.2, 0); pool.lineTo(w / 2 + 0.2, 0); pool.lineTo(w / 2 + 0.9, 1.4); pool.lineTo(0.2, 2.0); pool.lineTo(-w / 2 - 0.7, 1.5); pool.lineTo(-w / 2 - 0.2, 0);
  pieces.push(slab("water", pool, 0.04, M([0, 0.02, z - 0.4], [Math.PI / 2, 0, 0])));
  return prop("sea-arch", pieces);
}

/** A slot-canyon crack: two walls of banded red sandstone, ledged and wind-scooped, leaning in over a dark slit a
 * body wide, fallen blocks at its foot. */
export function slotCanyon(seed: number): THREE.Group {
  const r = mulberry32(seed), slit = between(r, 0.45, 0.6), z = 0.2;
  const pieces: Piece[] = [];
  // each wall a stack of beds: squared-off slabs with rounded corners, each scooped in at its foot and bulging at
  // its middle as wind cuts sandstone, each a little in or out of the one under it, the walls leaning together
  const bands = ["sand", "sandDeep", "sandPale", "sand", "sandDeep", "sand", "sandPale", "sandDeep"];
  for (const side of [-1, 1]) {
    let y = 0;
    for (let i = 0; y < 4.8; i++) {
      const th = between(r, 0.4, 0.7), rx = between(r, 1.45, 1.75) - y * 0.05, rz = between(r, 1.0, 1.2), x = side * (slit / 2 + rx - y * 0.05 + (r() - 0.5) * 0.15);
      const scoop = between(r, 0.8, 0.9), m = M([x, 0, z - 1.0 + (r() - 0.5) * 0.3], [0, (r() - 0.5) * 0.15, 0]);
      pieces.push(loft(bands[i % bands.length]!, [R(y, rx * scoop, rz * scoop), R(y + th * 0.55, rx, rz), R(y + th, rx * 0.95, rz * 0.95)], { seg: 14, p: 3.2, m }));
      y += th;
    }
    // a bush hanging on to the top
    pieces.push(rock("leaf", r, [side * (slit / 2 + 0.9), y + 0.15, z - 0.9], [0.45, 0.3, 0.4], { bump: 0.3, floor: y }));
  }
  const crack = new THREE.Shape();
  crack.moveTo(-slit / 2 - 0.05, 0); crack.lineTo(slit / 2 + 0.05, 0); crack.lineTo(slit * 0.3, 4.4); crack.lineTo(-slit * 0.2, 4.4); crack.lineTo(-slit / 2 - 0.05, 0);
  pieces.push(slab("void", crack, 1.4, M([0, 0.01, z - 0.95])));
  pieces.push(...scree("sand", r, 5, 1.8, z + 1.0, 0.35), rock("sandDeep", r, [-0.9, 0, z + 0.9], [0.6, 0.45, 0.5]));
  return prop("slot-canyon", pieces);
}

/** A cypress trunk: a fluted, buttressed foot narrowing up to `h`, then a flat crown of moss-dark leaves. */
function cypress(r: Rnd, at: V3, h: number, foot: number): Piece[] {
  const m = M(at, [0, r() * 6.28, 0]);
  const out = [loft("bark", [R(0, foot * 1.8, foot * 1.7, { jag: 0.4 }), R(0.5, foot * 1.1, foot, { jag: 0.25 }), R(1.2, foot * 0.62, foot * 0.6, { jag: 0.1 }), R(h + 0.3, foot * 0.36)], { seg: 10, m })];
  // two tiers of flat crown, with grey moss hanging in beards from under them
  for (const [k, y, s] of [[0, h - 0.5, 1.25], [1, h + 0.35, 0.85]] as const) for (let i = 0; i < 2; i++) {
    const cx = at[0] + (r() - 0.5) * 1.2 * s, cz = at[2] + (r() - 0.5) * 1.0 * s;
    out.push(rock("leaf", r, [cx, y + 0.2, cz], [1.1 * s, 0.32, 0.95 * s], { bump: 0.3, floor: y }));
    if (k === 0) for (let j = 0; j < 3; j++) { const a = r() * 6.28, d = between(r, 0.4, 0.9) * s; out.push(loft("hangMoss", [R(y - between(r, 0.6, 1.1), 0), R(y + 0.02, 0.09)], { seg: 4, m: M([cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d]) })); }
  }
  return out;
}

/** A sinkhole in cypress roots: a ragged earth rim round a dark throat, the roots of two bald cypresses arching over
 * the edge, knees standing up round it, still black water deep down. */
export function sinkhole(seed: number): THREE.Group {
  const r = mulberry32(seed), ro = between(r, 1.6, 1.8);
  const pieces: Piece[] = [
    // the rim, raised over the ground, then the throat falling away inside it in dark mud to black
    // (each profile closes back down under itself, so its caps are floors, never a lid over the hole)
    loft("earth", [R(0, ro + 1.2), R(0.42, ro + 0.35, ro + 0.35, { jag: 0.06 }), R(0.55, ro, ro, { jag: 0.08 }), R(0.5, ro * 0.9), R(0.05, ro * 0.9)], { seg: 14 }),
    loft("mud", [R(0.05, ro * 0.95), R(0.5, ro * 0.92), R(0.3, ro * 0.66), R(0.14, ro * 0.5)], { seg: 14 }),
    loft("void", [R(0.13, ro * 0.53), R(0.16, ro * 0.53)], { seg: 14 }),
    loft("turf", [R(0.02, ro + 1.35), R(0.2, ro + 0.95), R(0.4, ro + 0.45), R(0.02, ro + 0.45)], { seg: 14 }),
  ];
  const trees: V3[] = [[-ro - 0.5, 0, -0.9], [ro + 0.4, 0, -0.5]];
  for (const [i, at] of trees.entries()) pieces.push(...cypress(r, at, i ? 3.6 : 4.4, 0.42));
  // roots: from each trunk, bowed over the rim and down into the throat
  for (const at of trees) for (let k = 0; k < 3; k++) {
    const a = Math.atan2(-at[2], -at[0]) + (k - 1) * 0.5, inner: V3 = [Math.cos(a) * ro * 0.52, 0.17, Math.sin(a) * ro * 0.52];
    const lip: V3 = [Math.cos(a) * ro * 0.95, 0.62 + r() * 0.12, Math.sin(a) * ro * 0.95], start: V3 = [at[0] + Math.cos(a) * 0.4, 0.3, at[2] + Math.sin(a) * 0.4];
    pieces.push(rod("bark", start, lip, 0.11, { seg: 5, r2: 0.08 }), rod("bark", lip, inner, 0.08, { seg: 5, r2: 0.04 }));
  }
  // cypress knees round the rim
  for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = ro + 0.3 + r() * 0.9, hh = between(r, 0.3, 0.6); pieces.push(loft("bark", [R(0, 0.12), R(hh * 0.7, 0.07), R(hh, 0)], { seg: 5, m: M([Math.cos(a) * d, 0.1, Math.sin(a) * d]) })); }
  return prop("sinkhole", pieces);
}

/** A show-cave gate: a dressed stone arch in a rock face, the opening closed by an iron gate of spiked bars, two
 * stone steps up to it and a lamp on a bracket either side. */
export function showCaveGate(seed: number): THREE.Group {
  const r = mulberry32(seed), w = 2.0, h = 2.6, z = 0.5, step = 0.32;
  const pieces: Piece[] = [...bank("stone", r, z - 0.75, [3.0, 3.3, 1.6], { top: "turf", boulder: "stoneDark" }), ...rockArch("stoneDark", r, w + 0.8, h + 0.6, z - 0.45, 0.6, 8)];
  const ring = arch(w + 0.6, h + 0.3);
  ring.holes.push(archPath(new THREE.Path(), w, h));
  pieces.push(slab("dressed", ring, 0.5, M([0, step, z])), darkness(w, h, z - 0.2, 1.2));
  pieces.push(board("dressed", [w + 1.2, step / 2, 1.2], [0, step * 0.75, z + 0.25], [0, 0, 0], 0.02), board("stone", [w + 1.6, step / 2, 1.7], [0, step * 0.25, z + 0.45], [0, 0, 0], 0.02));
  // the gate: bars with spear tips, rails across, a lock box
  const gz = z + 0.02, nb = 9;
  for (let i = 0; i < nb; i++) {
    const x = -w / 2 + 0.12 + (i * (w - 0.24)) / (nb - 1), top = h - w / 2 + Math.sqrt(Math.max(0, (w / 2) ** 2 - x * x)) - 0.05;
    pieces.push(rod("iron", [x, step, gz], [x, step + top, gz], 0.02, { seg: 4 }), loft("iron", [R(0, 0.04), R(0.1, 0)], { seg: 4, m: M([x, step + Math.min(top, h - w / 2 + 0.25), gz]) }));
  }
  for (const y of [0.15, h - w / 2 + 0.1]) pieces.push(box("iron", [w - 0.1, 0.07, 0.05], [0, step + y, gz]));
  pieces.push(box("rust", [0.16, 0.2, 0.1], [0.12, step + 1.05, gz + 0.04]));
  for (const side of [-1, 1]) {
    const lx = side * (w / 2 + 0.55), ly = step + h * 0.72;
    pieces.push(rod("iron", [lx, ly + 0.1, z + 0.25], [lx, ly + 0.1, z + 0.5], 0.02, { seg: 4 }), loft("iron", [R(ly - 0.22, 0.06), R(ly - 0.18, 0.09)], { seg: 4, p: 4, m: M([lx, 0, z + 0.5]) }));
    pieces.push(loft("lamp", [R(ly - 0.18, 0.075), R(ly + 0.02, 0.09)], { seg: 4, p: 4, m: M([lx, 0, z + 0.5]) }), loft("iron", [R(ly + 0.02, 0.11), R(ly + 0.12, 0)], { seg: 4, m: M([lx, 0, z + 0.5]) }));
  }
  return prop("show-cave-gate", pieces, { light: { color: "#ffcf8a", intensity: 2, distance: 5, at: [0, step + h * 0.72, z + 0.6] } satisfies LightHint });
}

// ---------------------------------------------------------------------------------------------------------------
// Room dressing

/** A jar on a shelf: a lathed body in one of a few kinds (a tall glass jar, an amber bottle, a squat crock), a lid or
 * a cloth tied over it. */
function jar(r: Rnd, at: V3, room: number): Piece[] {
  const kind = Math.floor(r() * 3), m = M(at, [0, r() * 6.28, 0]);
  if (kind === 0) { const h = Math.min(room, between(r, 0.2, 0.3)), w = between(r, 0.06, 0.08); return [loft("glass", [R(0, w * 0.92), R(h * 0.8, w), R(h * 0.9, w * 0.75), R(h * 0.95, w * 0.75)], { seg: 8, m }), loft("jarCloth", [R(h * 0.9, w * 0.85), R(h + 0.02, w * 0.6)], { seg: 8, m })]; }
  if (kind === 1) { const h = Math.min(room, between(r, 0.24, 0.32)), w = between(r, 0.045, 0.06); return [loft("amber", [R(0, w), R(h * 0.55, w), R(h * 0.72, w * 0.35), R(h * 0.9, w * 0.3)], { seg: 8, m }), loft("woodDark", [R(h * 0.9, w * 0.3), R(h, w * 0.27)], { seg: 6, m })]; }
  const h = Math.min(room, between(r, 0.14, 0.2)), w = between(r, 0.08, 0.1);
  return [loft("crock", [R(0, w * 0.85), R(h * 0.4, w), R(h * 0.85, w * 0.8), R(h, w * 0.7)], { seg: 8, m }), loft("glaze", [R(h * 0.55, w * 0.97), R(h * 0.85, w * 0.82), R(h, w * 0.72)], { seg: 8, m })];
}

/** A shelf of jars about 1.2 m wide and 1.7 m tall: plank sides with a scalloped foot, four shelves and a back of dark
 * boards, filled from the seed with glass jars, amber bottles and glazed crocks. */
export function jarShelf(seed: number): THREE.Group {
  const r = mulberry32(seed), w = 1.2, h = 1.7, d = 0.34, gap = (h - 0.12) / 4;
  const pieces: Piece[] = [];
  for (const x of [-w / 2, w / 2]) pieces.push(board("wood", [0.05, h, d], [x, h / 2, 0], [0, 0, 0], 0.012));
  pieces.push(...planks("woodDark", r, w - 0.04, h - 0.04, 0.02, [0, 0.02, -d / 2 + 0.02], { n: 5, ragged: 0 }));
  for (let s = 0; s < 4; s++) {
    const y = 0.1 + s * gap;
    pieces.push(board("plank", [w - 0.03, 0.035, d - 0.02], [0, y, 0.01], [0, 0, (r() - 0.5) * 0.01], 0.008));
    let x = -w / 2 + 0.1;
    while (x < w / 2 - 0.12) {
      if (r() < 0.15) { x += 0.1; continue; }
      pieces.push(...jar(r, [x, y + 0.018, (r() - 0.3) * 0.08], gap - 0.06));
      x += between(r, 0.15, 0.21);
    }
  }
  pieces.push(board("woodDark", [w + 0.1, 0.06, d + 0.05], [0, h, 0], [0, 0, 0], 0.012));
  return prop("jar-shelf", pieces);
}

/** A cast-iron stove: a pot-bellied body on four bowed legs over a hearth stone, a door with a glowing grate, a
 * collar and a flue pipe running up 2.3 m. */
export function ironStove(seed: number): THREE.Group {
  const r = mulberry32(seed), lift = 0.2, w = between(r, 0.3, 0.34), h = 0.82;
  const pieces: Piece[] = [board("stone", [1.1, 0.06, 1.0], [0, 0.03, 0.05], [0, (r() - 0.5) * 0.1, 0], 0.02)];
  pieces.push(loft("iron", [R(lift, w * 0.85), R(lift + 0.06, w * 0.95), R(lift + 0.1, w * 0.88), R(lift + h * 0.35, w * 1.05), R(lift + h * 0.65, w * 0.95), R(lift + h * 0.78, w * 0.8), R(lift + h * 0.82, w * 0.9), R(lift + h * 0.88, w * 0.9), R(lift + h * 0.95, w * 0.62), R(lift + h, w * 0.5)], { seg: 14 }));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); pieces.push(rod("iron", [c * w * 0.6, lift + 0.04, s * w * 0.6], [c * w * 0.9, 0.06, s * w * 0.9], 0.03, { seg: 5, r2: 0.025 }), ball("iron", 0.04, [c * w * 0.92, 0.08, s * w * 0.92], [1.3, 0.6, 1.3])); }
  // the door on the front, its grate glowing, a handle, and the ash lip
  const dz = w * 1.0, dy = lift + h * 0.42;
  pieces.push(board("iron", [w * 0.9, w * 0.75, 0.05], [0, dy, dz], [0.08, 0, 0], 0.015));
  for (let i = 0; i < 4; i++) pieces.push(box("ember", [w * 0.11, w * 0.4, 0.02], [(i - 1.5) * w * 0.17, dy, dz + 0.02], { rot: [0.08, 0, 0] }));
  pieces.push(rod("pewter", [w * 0.35, dy + 0.05, dz + 0.05], [w * 0.35, dy - 0.05, dz + 0.05], 0.015, { seg: 4 }), board("iron", [w * 1.1, 0.04, 0.18], [0, lift + 0.12, w * 0.95], [0, 0, 0], 0.01));
  // the flue with a damper collar
  const top = lift + h, flue = between(r, 2.2, 2.4);
  pieces.push(rod("iron", [0, top - 0.02, 0], [0, flue, 0], 0.075, { seg: 10 }), loft("iron", [R(top + 0.25, 0.09), R(top + 0.3, 0.09)], { seg: 10 }), rod("pewter", [-0.12, top + 0.38, 0], [0.12, top + 0.38, 0], 0.012, { seg: 4 }));
  return prop("iron-stove", pieces, { light: { color: "#ff7a30", intensity: 2, distance: 4, at: [0, dy, dz + 0.3] } satisfies LightHint });
}

/** A hanging lantern about 0.45 m to its ring: an iron frame round warm glass, a peaked cap with a ring to hang it by,
 * a flame inside. It stands on y = 0; `userData.hang` is the ring's height, so hung from a hook at y it goes at
 * y - hang. */
export function hangingLantern(seed: number): THREE.Group {
  const r = mulberry32(seed), w = between(r, 0.1, 0.12), h = between(r, 0.22, 0.26), sides = r() < 0.5 ? 4 : 6;
  const rot = Math.PI / sides, base = 0.05;
  const pieces: Piece[] = [loft("iron", [R(0, w * 1.15), R(base, w * 1.15), R(base, w * 1.0)], { seg: sides, rot }), loft("pane", [R(base, w * 0.95), R(base + h, w * 0.95)], { seg: sides, rot })];
  for (let i = 0; i < sides; i++) { const a = rot + (i / sides) * Math.PI * 2, x = Math.cos(a) * w * 1.03, z = Math.sin(a) * w * 1.03; pieces.push(rod("iron", [x, base, z], [x, base + h, z], 0.011, { seg: 4 })); }
  pieces.push(loft("iron", [R(base + h, w * 1.2), R(base + h + 0.02, w * 1.25), R(base + h + 0.12, w * 0.3), R(base + h + 0.15, w * 0.25)], { seg: sides, rot }));
  pieces.push(loft("flame", [R(base + 0.04, 0), R(base + 0.07, 0.025), R(base + 0.15, 0)], { seg: 6 }), loft("woodDark", [R(base, 0.02), R(base + 0.04, 0.02)], { seg: 6 }));
  // the ring: a few bars round a loop
  const ry = base + h + 0.21, rr = 0.05, pts: V3[] = Array.from({ length: 9 }, (_, i) => { const a = (Math.PI * 2 * i) / 8; return [Math.cos(a) * rr, ry + Math.sin(a) * rr, 0]; });
  for (let i = 0; i < 8; i++) pieces.push(rod("iron", pts[i]!, pts[i + 1]!, 0.009, { seg: 4 }));
  return prop("hanging-lantern", pieces, { hang: ry + rr, light: { color: "#ffb35a", intensity: 2.5, distance: 6, at: [0, base + 0.12, 0] } satisfies LightHint });
}

/** A plank table and a bench: a top of four thick boards on two trestles with a stretcher, a bench of one wide board
 * on stout legs beside it, and a candle stub on the table. */
export function tableAndBench(seed: number): THREE.Group {
  const r = mulberry32(seed), tl = between(r, 1.8, 2.0), tw = 0.85, th = 0.76;
  const pieces: Piece[] = [];
  for (const p of planks("plank", r, tw, tl, 0.06, [0, th - 0.03, -tl / 2], { n: 4, lay: true, ragged: 0.05 })) { p.geo.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2)); pieces.push(p); }
  for (const x of [-tl / 2 + 0.3, tl / 2 - 0.3]) {
    pieces.push(board("wood", [0.1, th - 0.12, 0.16], [x, (th - 0.12) / 2 + 0.06, 0], [0, 0, 0], 0.015), board("woodDark", [0.12, 0.08, tw * 0.9], [x, 0.04, 0], [0, 0, 0], 0.015), board("woodDark", [0.12, 0.08, tw * 0.85], [x, th - 0.1, 0], [0, 0, 0], 0.015));
  }
  pieces.push(board("woodDark", [tl - 0.5, 0.08, 0.08], [0, 0.3, 0], [0, 0, 0], 0.012));
  // the bench beside it, a little askew
  const bl = tl * 0.85, bh = 0.45, bz = tw / 2 + 0.32, skew = (r() - 0.5) * 0.12;
  const bench: Piece[] = [board("plank", [bl, 0.07, 0.3], [0, bh - 0.035, 0], [0, 0, 0], 0.015)];
  for (const x of [-bl / 2 + 0.18, bl / 2 - 0.18]) for (const z of [-0.08, 0.08]) bench.push(rod("wood", [x, bh - 0.07, z], [x + Math.sign(x) * 0.06, 0, z + Math.sign(z) * 0.05], 0.035, { seg: 5 }));
  const bm = M([0, 0, bz], [0, skew, 0]);
  for (const p of bench) { p.geo.applyMatrix4(bm); pieces.push(p); }
  // a candle stub on a dish
  const cx = (r() - 0.5) * tl * 0.5;
  pieces.push(loft("pewter", [R(th, 0.06), R(th + 0.015, 0.065)], { seg: 10, m: M([cx, 0, 0.1]) }), loft("crock", [R(th + 0.015, 0.025), R(th + 0.09, 0.024)], { seg: 8, m: M([cx, 0, 0.1]) }), loft("flame", [R(th + 0.095, 0.012), R(th + 0.13, 0)], { seg: 5, m: M([cx, 0, 0.1]) }));
  return prop("table-and-bench", pieces, { light: { color: "#ffb35a", intensity: 0.8, distance: 3, at: [cx, th + 0.2, 0.1] } satisfies LightHint });
}

/** The colours a society's banner may take (cloth, then trim): from the seed unless given. */
export const BANNER_COLORS = [["#8c2a2a", "#c79a3c"], ["#2e3f72", "#c9b98a"], ["#3f6234", "#c79a3c"], ["#6b2d5c", "#d1c08f"], ["#a2662a", "#3a2a1f"]] as const;

/** A sheet of cloth in the x-y plane: `w` wide, hanging `h` down from y = 0, swallow-tailed `notch` deep at the
 * bottom, rippled `ripple` in z; faces toward +z, or -z with `back`. */
function cloth(slot: string, w: number, h: number, notch: number, ripple: number, ph: number, z: number, back = false): Piece {
  const nx = 8, ny = 10, pos: number[] = [];
  const at = (i: number, j: number): V3 => {
    const u = i / nx, v = j / ny, bottom = -h + notch * (1 - Math.abs(2 * u - 1));
    return [(u - 0.5) * w, bottom * v, z + ripple * Math.sin(((u - 0.5) * w) / 0.36 + ph) * (0.25 + v)];
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    const quad = back ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of quad) pos.push(...p);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return flat(geo, slot);
}

/** A society's banner on a standing pole about 2.4 m tall: cloth in the society's colour, swallow-tailed, hung from a
 * crossbar with tasselled cords, a trim of the second colour showing round its edge; a tripod foot. No device, no
 * words: the colour is the society. */
export function societyBanner(seed: number, { colors }: { colors?: readonly [string, string] } = {}): THREE.Group {
  const r = mulberry32(seed), [main, edge] = colors ?? pick(r, BANNER_COLORS), pole = between(r, 2.3, 2.5), bw = 0.8, bh = 1.35, ph = r() * 6.28;
  const pieces: Piece[] = [rod("woodDark", [0, 0, 0], [0, pole, 0], 0.035, { seg: 7 }), ball("brass", 0.06, [0, pole + 0.04, 0], [1, 1.4, 1])];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; pieces.push(rod("woodDark", [0, 0.45, 0], [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], 0.03, { seg: 5 })); }
  const top = pole - 0.12;
  pieces.push(rod("woodDark", [-bw / 2 - 0.08, top, 0.06], [bw / 2 + 0.08, top, 0.06], 0.022, { seg: 6 }));
  for (const x of [-bw / 2 - 0.08, bw / 2 + 0.08]) pieces.push(ball("brass", 0.03, [x, top, 0.06]), rod("trim", [x, top, 0.06], [x * 1.02, top - 0.3, 0.07], 0.007, { seg: 3 }), loft("trim", [R(top - 0.42, 0.03), R(top - 0.3, 0.006)], { seg: 6, m: M([x * 1.02, 0, 0.07]) }));
  const hang = new THREE.Matrix4().makeTranslation(0, top - 0.02, 0.06), notch = bh * between(r, 0.18, 0.26), ripple = 0.03;
  for (const p of [cloth("trim", bw + 0.05, bh + 0.05, notch, ripple, ph, 0, false), cloth("trim", bw + 0.05, bh + 0.05, notch, ripple, ph, 0, true), cloth("cloth", bw - 0.04, bh - 0.06, notch, ripple, ph, 0.006, false), cloth("cloth", bw - 0.04, bh - 0.06, notch, ripple, ph, -0.006, true)]) {
    p.geo.applyMatrix4(hang); pieces.push(p);
  }
  pieces.push(rod("cloth", [-bw / 2, top - 0.03, 0.06], [bw / 2, top - 0.03, 0.06], 0.03, { seg: 6 }));
  return prop("society-banner", pieces, { colors: [main, edge] }, { ...PLACE_PALETTE, cloth: [main, 0.9, 0], trim: [edge, 0.6, edge.startsWith("#3") ? 0 : 0.4] });
}

// ---------------------------------------------------------------------------------------------------------------

export const PLACE_PROP_IDS = [
  "salt-crock", "ember-pot", "plate-on-post", "stone-well", "big-bell", "small-bell", "cellar-door", "hunting-blind",
  "mine-adit", "coal-portal", "boulder-cleft", "lava-tube", "sea-arch", "slot-canyon", "sinkhole", "show-cave-gate",
  "jar-shelf", "iron-stove", "hanging-lantern", "table-and-bench", "society-banner",
] as const;
export type PlacePropId = (typeof PLACE_PROP_IDS)[number];

/** Every prop by id: what it is, its builder and its triangle budget. */
export const PLACE_PROPS: Record<PlacePropId, { kind: "lodge piece" | "lodge front" | "cave mouth" | "room"; build: (seed: number) => THREE.Group; budget: number }> = {
  "salt-crock": { kind: "lodge piece", build: saltCrock, budget: 1500 },
  "ember-pot": { kind: "lodge piece", build: emberPot, budget: 2000 },
  "plate-on-post": { kind: "lodge piece", build: plateOnPost, budget: 1500 },
  "stone-well": { kind: "lodge piece", build: stoneWell, budget: 3000 },
  "big-bell": { kind: "lodge piece", build: bigBell, budget: 1500 },
  "small-bell": { kind: "lodge piece", build: smallBell, budget: 1500 },
  "cellar-door": { kind: "lodge front", build: cellarDoor, budget: 3000 },
  "hunting-blind": { kind: "lodge front", build: huntingBlind, budget: 3000 },
  "mine-adit": { kind: "cave mouth", build: mineAdit, budget: 3000 },
  "coal-portal": { kind: "cave mouth", build: coalPortal, budget: 3000 },
  "boulder-cleft": { kind: "cave mouth", build: boulderCleft, budget: 3000 },
  "lava-tube": { kind: "cave mouth", build: lavaTube, budget: 3000 },
  "sea-arch": { kind: "cave mouth", build: seaArch, budget: 3000 },
  "slot-canyon": { kind: "cave mouth", build: slotCanyon, budget: 3000 },
  "sinkhole": { kind: "cave mouth", build: sinkhole, budget: 3000 },
  "show-cave-gate": { kind: "cave mouth", build: showCaveGate, budget: 3000 },
  "jar-shelf": { kind: "room", build: jarShelf, budget: 3000 },
  "iron-stove": { kind: "room", build: ironStove, budget: 1500 },
  "hanging-lantern": { kind: "room", build: hangingLantern, budget: 1000 },
  "table-and-bench": { kind: "room", build: tableAndBench, budget: 1500 },
  "society-banner": { kind: "room", build: (seed) => societyBanner(seed), budget: 1500 },
};
