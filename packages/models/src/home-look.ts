// What the things in a home are made of (#8640), and the few shapes they are built from: one material per slot, shared by
// every thing in the room, with grain, weave and brush marks painted in code. The maps are greys that multiply a slot's
// colour, so a thing in another colour needs only a new colour, never a new picture.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box as chamfered, loft, R, type Piece } from "./shapes.ts";

/** What a slot is. `map` is the picture laid on it, `tile` how many metres one repeat covers (along and across, if they
 *  differ). */
type Tile = number | readonly [along: number, across: number];
interface Stuff { color: string; rough: number; metal?: number; map?: MapName; tile?: Tile; bump?: number; opacity?: number; glow?: number; coat?: number }
type MapName = "grain" | "weave" | "linen" | "brushed" | "speckle";

const STUFF = {
  /** The main cloth (a sofa's, a chair's pad), and the one that goes with it (a throw, a cushion). */
  cloth: { color: "#a9674a", rough: 0.96, map: "weave", tile: 0.11, bump: 0.6 },
  cloth2: { color: "#2f6f66", rough: 0.96, map: "weave", tile: 0.11, bump: 0.6 },
  piping: { color: "#7d4a34", rough: 0.9 },
  linen: { color: "#e9e2d3", rough: 0.98, map: "linen", tile: 0.3, bump: 0.5 },
  duvet: { color: "#c9b79a", rough: 0.98, map: "linen", tile: 0.3, bump: 0.5 },
  wood: { color: "#b07b4c", rough: 0.78, map: "grain", tile: [1.3, 0.42], bump: 0.25 },
  woodDark: { color: "#6b4630", rough: 0.6, map: "grain", tile: [1.3, 0.42], bump: 0.25 },
  /** Painted fronts, and enamel on steel. */
  paint: { color: "#e4ddcd", rough: 0.5, coat: 0.15 },
  enamel: { color: "#e4ddcd", rough: 0.24, coat: 0.6 },
  steel: { color: "#c3c6c8", rough: 0.5, metal: 1, map: "brushed", tile: 0.35 },
  chrome: { color: "#dfe2e4", rough: 0.1, metal: 1 },
  brass: { color: "#c09a58", rough: 0.28, metal: 1 },
  iron: { color: "#26262a", rough: 0.62, metal: 0.35 },
  stone: { color: "#d2cabd", rough: 0.32, map: "speckle", tile: 0.6 },
  ceramic: { color: "#f3f0e8", rough: 0.14, coat: 0.7 },
  rubber: { color: "#1d1d1f", rough: 0.95 },
  /** Dark glass you see yourself in (a cooker's window), and clear glass. */
  darkGlass: { color: "#1a2025", rough: 0.1, coat: 1 },
  glass: { color: "#cfe0dc", rough: 0.04, opacity: 0.28, coat: 1 },
  /** What is printed on a page or shown on a screen: flat colour, no shine. */
  print: { color: "#ffffff", rough: 0.95 },
  shadow: { color: "#15120f", rough: 1 },
  light: { color: "#ffe2b0", rough: 0.6, glow: 1.6 },
  /** A fire's tongues and its embers. */
  flame: { color: "#e4571a", rough: 0.9, glow: 0.85 },
} as const satisfies Record<string, Stuff>;
export type HomeSlot = keyof typeof STUFF;
export const HOME_SLOTS = Object.keys(STUFF) as HomeSlot[];
export type HomeColors = Partial<Record<HomeSlot, string>>;

// ---- the maps ---------------------------------------------------------------------------------------------------------
const PIXELS: Record<MapName, number> = { grain: 256, weave: 128, linen: 128, brushed: 128, speckle: 128 };
/** How light the stuff is at (u, v), 0 to 1 each way; every one repeats without a seam. */
const HEIGHT: Record<MapName, (u: number, v: number, rnd: (i: number) => number) => number> = {
  // growth lines along u, hardly bent, over fine fibres, with short dark pores that fade at both ends
  grain: (u, v, rnd) => {
    const T = Math.PI * 2, y = (((v + 0.022 * Math.sin(T * u) + 0.009 * Math.sin(T * 2 * u + 1.3)) % 1) + 1) % 1, ease = (x: number) => x * x * (3 - 2 * x);
    const line = 0.5 + 0.5 * Math.sin(T * (7 * y + 0.55 * Math.sin(T * y) + 0.3 * Math.sin(T * 3 * y))), f = y * 80, k = Math.floor(f), fibre = rnd(k) + (rnd((k + 1) % 80) - rnd(k)) * ease(f - k);
    const row = Math.floor(y * 110), w = u * 18 + rnd(row + 500), pore = rnd(7919 + row * 19 + (Math.floor(w) % 18)) > 0.86 ? Math.sin(Math.PI * (w % 1)) * Math.sin(Math.PI * ((y * 110) % 1)) : 0;
    return 0.98 - 0.1 * line ** 3 - 0.07 * fibre - 0.12 * pore;
  },
  // over and under, sixteen threads a tile
  weave: (u, v) => {
    const n = 16, x = u * n, y = v * n, over = (Math.floor(x) + Math.floor(y)) % 2 === 0, a = x % 1, b = y % 1;
    return 0.68 + 0.32 * Math.sin(Math.PI * (over ? b : a)) * (0.72 + 0.28 * Math.sin(Math.PI * (over ? a : b)));
  },
  linen: (u, v, rnd) => 0.95 - 0.045 * rnd(Math.floor(u * 128)) - 0.045 * rnd(977 + Math.floor(v * 128)),
  brushed: (_u, v, rnd) => 0.92 + 0.07 * rnd(Math.floor(v * 128)),
  speckle: (u, v, rnd) => { const k = rnd(Math.floor(u * 128) * 131 + Math.floor(v * 128)); return k > 0.93 ? 0.66 : k < 0.08 ? 1 : 0.92; },
};
function picture(name: MapName): { map: THREE.DataTexture; normal: THREE.DataTexture } {
  const SIZE = PIXELS[name], noise = Array.from({ length: 4096 }, mulberry32(name.length * 101 + 3)), rnd = (i: number) => noise[((i * 7) % 4096 + 4096) % 4096]!;
  const h = new Float32Array(SIZE * SIZE), rgba = new Uint8Array(SIZE * SIZE * 4), bumps = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) h[y * SIZE + x] = HEIGHT[name]((x + 0.5) / SIZE, (y + 0.5) / SIZE, rnd);
  const at = (x: number, y: number) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!, n = new THREE.Vector3();
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4, k = Math.round(255 * Math.min(1, at(x, y)));
    rgba.set([k, k, k, 255], i);
    n.set((at(x - 1, y) - at(x + 1, y)) * 2, (at(x, y - 1) - at(x, y + 1)) * 2, 1).normalize();
    bumps.set([Math.round(n.x * 127 + 128), Math.round(n.y * 127 + 128), Math.round(n.z * 127 + 128), 255], i);
  }
  const tex = (data: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; return t;
  };
  return { map: tex(rgba, true), normal: tex(bumps, false) };
}

export type HomeLook = Record<HomeSlot, THREE.Material>;
const pictures = new Map<string, THREE.DataTexture>();
/** A map at the size it is laid on: the same pixels for every colour of the same stuff. */
function laid(name: MapName, kind: "map" | "normal", tile: Tile): THREE.DataTexture {
  const key = `${name}|${kind}|${tile}`, had = pictures.get(key);
  if (had) return had;
  const plain = pictures.get(`${name}|${kind}`) ?? (() => { const p = picture(name); pictures.set(`${name}|map`, p.map); pictures.set(`${name}|normal`, p.normal); return p[kind]; })();
  const t = plain.clone(); const [along, across] = typeof tile === "number" ? [tile, tile] : tile; t.repeat.set(1 / along, 1 / across); t.needsUpdate = true; pictures.set(key, t);
  return t;
}
const mixed = new Map<string, THREE.Material>();
/** One slot's material in one colour, made once and shared. */
function material(slot: HomeSlot, color: string): THREE.Material {
  const key = `${slot}|${color}`, had = mixed.get(key);
  if (had) return had;
  const s: Stuff = STUFF[slot], m = new THREE.MeshPhysicalMaterial({ name: `home-${slot}`, color, roughness: s.rough, metalness: s.metal ?? 0, vertexColors: true, clearcoat: s.coat ?? 0, clearcoatRoughness: 0.12 });
  if (s.map && s.tile) { m.map = laid(s.map, "map", s.tile); if (s.bump) { m.normalMap = laid(s.map, "normal", s.tile); m.normalScale.setScalar(s.bump); } }
  if (s.opacity) { m.transparent = true; m.opacity = s.opacity; m.depthWrite = false; }
  if (s.glow) { m.emissive.set(color); m.emissiveIntensity = s.glow; }
  mixed.set(key, m);
  return m;
}
/** The whole set, with any slot in another colour. A room that has its own materials can hand in its own instead. */
export const homeLook = (colors: HomeColors = {}): HomeLook => {
  const out: Partial<HomeLook> = {};
  for (const s of HOME_SLOTS) out[s] = material(s, colors[s] ?? STUFF[s].color);
  return out as HomeLook;
};

export const tinted = (b: Bit, tint: string): Bit => ({ ...b, tint });

// ---- the shapes ---------------------------------------------------------------------------------------------------------
export type V3 = THREE.Vector3Tuple;
/** A piece in its slot. `tone`: a little lighter or darker than the rest (one board beside another). `grain`: the way
 *  its fibres run; left out, they run the long way. `tint`: a colour of its own over the slot's (a bottle, a lemon). */
export type Bit = Piece & { slot: HomeSlot; tone?: number; tint?: string; grain?: 0 | 1 | 2 };
/** The way something this size runs: along its longest side. */
const longest = ([w, h, d]: V3): 0 | 1 | 2 => (w >= h && w >= d ? 0 : h >= d ? 1 : 2);
const turned = (at: V3, rot: V3) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...at);
const loose = (geo: THREE.BufferGeometry, slot: HomeSlot): Bit => { const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute("uv"); g.clearGroups(); return { geo: g, slot }; };

/** A board, a panel, a leg: straight sides with the edges taken off. */
export const board = (slot: HomeSlot, size: V3, at: V3, { edge = 0.004, rot = [0, 0, 0], tone, grain }: { edge?: number; rot?: V3; tone?: number; grain?: 0 | 1 | 2 } = {}): Bit =>
  ({ ...chamfered(slot, size, at, { bevel: Math.min(edge, Math.min(...size) * 0.4), rot }), slot, tone, grain: grain ?? longest(size) });
/** A slab `hole` [wide, deep, z] cut through it, in one piece (a worktop round its sink). */
export function holed(slot: HomeSlot, [w, h, d]: V3, at: V3, [hw, hd, hz]: V3, edge = 0): Bit {
  const loop = (x: number, z0: number, z1: number) => [new THREE.Vector2(-x, z0), new THREE.Vector2(x, z0), new THREE.Vector2(x, z1), new THREE.Vector2(-x, z1)], shape = new THREE.Shape(loop(w / 2 - edge, -d / 2 + edge, d / 2 - edge));
  shape.holes.push(new THREE.Path(loop(hw / 2 + edge, hz - hd / 2 - edge, hz + hd / 2 + edge)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: h - edge * 2, bevelEnabled: edge > 0, bevelThickness: edge, bevelSize: edge, bevelSegments: 1 });
  return { ...loose(g.translate(0, 0, -h / 2 + edge).rotateX(Math.PI / 2).translate(...at), slot), grain: 0 };
}
/** A flat thing cut to `outline` (x and y, going round), `t` thick about `at`: a guitar's body, a headstock. */
export function plate(slot: HomeSlot, outline: readonly (readonly [x: number, y: number])[], t: number, at: V3, { edge = 0 }: { edge?: number } = {}): Bit {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  return loose(new THREE.ExtrudeGeometry(shape, { depth: t - edge * 2, bevelEnabled: edge > 0, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 2 }).translate(0, 0, -t / 2 + edge).translate(...at), slot);
}
/** A round bar from `a` to `b`; `r2`: its radius at `b`, when it tapers. */
export function bar(slot: HomeSlot, a: V3, b: V3, r: number, { seg = 10, r2 = r }: { seg?: number; r2?: number } = {}): Bit {
  const from = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(from), len = d.length();
  const g = new THREE.CylinderGeometry(r2, r, len, seg).translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
  return { ...loose(g, slot), grain: longest([Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])]) };
}
/** A bent bar through `path` (a handle, a tap, the piping round a cushion); `r2`: its radius at the far end. */
export const bent = (slot: HomeSlot, path: readonly V3[], r: number, { seg = 6, steps = path.length * 4, closed = false, r2 = r }: { seg?: number; steps?: number; closed?: boolean; r2?: number } = {}): Bit => {
  const line = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)), closed, "centripetal"), g = new THREE.TubeGeometry(line, steps, r, seg, closed), p = g.getAttribute("position"), v = new THREE.Vector3();
  if (r2 !== r) for (let i = 0; i < p.count; i++) { const u = Math.floor(i / (seg + 1)) / steps, c = line.getPointAt(u); v.fromBufferAttribute(p, i).sub(c).multiplyScalar(1 + (r2 / r - 1) * u).add(c); p.setXYZ(i, v.x, v.y, v.z); }
  return loose(g, slot);
};
/** A turned shape (a knob, a bowl): radius and height, from the foot up. */
export const lathed = (slot: HomeSlot, profile: readonly (readonly [r: number, y: number])[], at: V3, { seg = 16, rot = [0, 0, 0] }: { seg?: number; rot?: V3 } = {}): Bit =>
  ({ ...loose(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg).applyMatrix4(turned(at, rot)), slot), grain: 1 });
export const ring = (slot: HomeSlot, R: number, r: number, at: V3, { seg = 20, tube = 6, rot = [Math.PI / 2, 0, 0] }: { seg?: number; tube?: number; rot?: V3 } = {}): Bit =>
  loose(new THREE.TorusGeometry(R, r, tube, seg).applyMatrix4(turned(at, rot)), slot);

/** A cast shape (a basin, a bath): rings from the foot up, over the rim and down the inside; `square`: 2 is an oval, more is boxier. */
export const cast = (slot: HomeSlot, rings: readonly (readonly [y: number, rx: number, rz: number, cz?: number])[], { seg = 28, square = 2 }: { seg?: number; square?: number } = {}): Bit =>
  ({ ...loft(slot, rings.map(([y, rx, rz, cz = 0]) => R(y, rx, rz, { cz })), { seg, p: square, smooth: true }), slot });

export interface Soft {
  /** How round its edges are, in metres. */
  r?: number;
  /** How far its top and its front and back swell past the box. */
  puff?: number;
  /** How finely it is cut. */
  n?: number;
  rot?: V3;
  /** Folds, in metres, worked in from this seed. */
  crease?: number;
  seed?: number;
  tone?: number;
}
/** Something stuffed: a box with round edges whose faces swell, like a cushion, a mattress or a pillow. */
export function soft(slot: HomeSlot, [w, h, d]: V3, at: V3, { r = 0.05, puff = 0.02, n = 7, rot = [0, 0, 0], crease = 0, seed = 1, tone }: Soft = {}): Bit {
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.getAttribute("position"), v = new THREE.Vector3(), core = new THREE.Vector3(), half = new THREE.Vector3(w / 2, h / 2, d / 2);
  const round = Math.min(r, half.x * 0.98, half.y * 0.98, half.z * 0.98), rnd = mulberry32(seed), ph = [rnd() * 7, rnd() * 7, rnd() * 7];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).multiplyScalar(2);
    // the cuts crowd toward the edges, where the shape turns
    const u = v.clone(); v.set(Math.sin(v.x * Math.PI / 2), Math.sin(v.y * Math.PI / 2), Math.sin(v.z * Math.PI / 2)).multiply(half);
    core.set(THREE.MathUtils.clamp(v.x, -half.x + round, half.x - round), THREE.MathUtils.clamp(v.y, -half.y + round, half.y - round), THREE.MathUtils.clamp(v.z, -half.z + round, half.z - round));
    v.sub(core); if (v.lengthSq() > 1e-12) v.setLength(round); v.add(core);
    const swell = (a: number, b: number) => puff * (1 - a * a) * (1 - b * b);
    v.x += Math.sign(u.x) * swell(u.y, u.z) * Math.abs(u.x) ** 4 * 0.5; v.y += Math.sign(u.y) * swell(u.x, u.z) * Math.abs(u.y) ** 4; v.z += Math.sign(u.z) * swell(u.x, u.y) * Math.abs(u.z) ** 4;
    if (crease) v.y += crease * u.y * (Math.sin(v.x * 9 + v.z * 5 + ph[0]!) * 0.5 + Math.sin(v.x * 4 - v.z * 11 + ph[1]!) * 0.35 + Math.sin(v.z * 17 + ph[2]!) * 0.15);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return { ...loose(smoothed(g).applyMatrix4(turned(at, rot)), slot), tone, grain: longest([w, h, d]) };
}
/** A box cut `cuts` ways and bent by `bend`, which moves each point of it (pleats, a leaf, a shirt). Smooth all over. */
export function shaped(slot: HomeSlot, [w, h, d]: V3, at: V3, cuts: V3, bend: (v: THREE.Vector3) => void): Bit {
  const g = new THREE.BoxGeometry(w, h, d, ...cuts), p = g.getAttribute("position"), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { bend(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z); }
  return { ...loose(smoothed(g).translate(...at), slot), grain: longest([w, h, d]) };
}
/** A cloth hung over a bar at `at`: `front` down before it, `back` behind, in folds that open toward its ends. */
export function draped(slot: HomeSlot, w: number, at: V3, front: number, back: number, { r = 0.017, t = 0.011, n = 8, seed = 1, tone }: { r?: number; t?: number; n?: number; seed?: number; tone?: number } = {}): Bit {
  const over = Math.PI * r, len = front + over + back, g = new THREE.BoxGeometry(1, 1, 1, n, n > 2 ? 22 : 5, 1), p = g.getAttribute("position"), rnd = mulberry32(seed), ph = rnd() * 7;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * w, s = (0.5 + p.getY(i)) * len, off = r + (0.5 + p.getZ(i)) * t, a = (s - front) / r, hang = s < front ? front - s : s > front + over ? s - front - over : 0;
    const fold = Math.min(1, hang / 0.25) * 0.006 * (1.5 + Math.sin((x / w) * 11 + ph) + 0.5 * Math.sin((x / w) * 23 + ph * 2)), side = off + fold;
    if (s < front) p.setXYZ(i, x, -hang, -side); else if (s > front + over) p.setXYZ(i, x, -hang, side); else p.setXYZ(i, x, Math.sin(a) * off, -Math.cos(a) * off);
  }
  // the bend turns the box's faces over: `t` runs outward, so its winding stays as it was only if x is mirrored
  g.scale(-1, 1, 1); const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const k = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, k); }
  return { ...loose(smoothed(g).translate(...at), slot), tone, grain: 1 };
}
/** Normals that run smooth over a box's own seams: its faces' corners share a place but not a point. */
function smoothed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.computeVertexNormals();
  const p = g.getAttribute("position"), n = g.getAttribute("normal"), sum = new Map<string, THREE.Vector3>(), v = new THREE.Vector3();
  const key = (i: number) => `${p.getX(i).toFixed(5)}|${p.getY(i).toFixed(5)}|${p.getZ(i).toFixed(5)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), had = sum.get(k); v.fromBufferAttribute(n, i); if (had) had.add(v); else sum.set(k, v.clone()); }
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))!).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
/** The cord sewn round a cushion's edge: a rounded rectangle `w` by `d`, lying flat at `at` before `rot` turns it. */
export function piping(w: number, d: number, at: V3, { r = 0.05, rot = [0, 0, 0], thick = 0.005 }: { r?: number; rot?: V3; thick?: number } = {}): Bit {
  const x = w / 2, z = d / 2, c = r * 0.3, path: V3[] = [[x - r, 0, -z], [x - c, 0, -z + c], [x, 0, -z + r], [x, 0, z - r], [x - c, 0, z - c], [x - r, 0, z], [-x + r, 0, z], [-x + c, 0, z - c], [-x, 0, z - r], [-x, 0, -z + r], [-x + c, 0, -z + c], [-x + r, 0, -z]];
  const b = bent("piping", path, thick, { seg: 4, steps: 36, closed: true }); b.geo.applyMatrix4(turned(at, rot)); return b;
}
/** A board bowed so its middle sits `sag` further back (+z) than its ends: a chair's back. */
export function bowed(slot: HomeSlot, [w, h, t]: V3, at: V3, sag: number, { rot = [0, 0, 0], n = 8 }: { rot?: V3; n?: number } = {}): Bit {
  const g = new THREE.BoxGeometry(w, h, t, n, 1, 1), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w) * 2; p.setZ(i, p.getZ(i) + sag * (1 - u * u)); }
  g.computeVertexNormals();
  return { ...loose(g.applyMatrix4(turned(at, rot)), slot), grain: 0 };
}

/** Lays a piece's picture on it in metres: each triangle from the side it faces most, with the grain along `grain`. */
function metres(b: Bit) {
  const p = b.geo.getAttribute("position"), n = b.geo.getAttribute("normal"), uv = new Float32Array(p.count * 2), along = b.grain ?? 0, a = new THREE.Vector3();
  const get = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, k: number) => at.getComponent(i, k);
  for (let i = 0; i < p.count; i += 3) {
    a.set(0, 0, 0); for (let j = 0; j < 3; j++) a.add(new THREE.Vector3(get(n, i + j, 0), get(n, i + j, 1), get(n, i + j, 2)));
    const face = Math.abs(a.x) > Math.abs(a.y) ? (Math.abs(a.x) > Math.abs(a.z) ? 0 : 2) : Math.abs(a.y) > Math.abs(a.z) ? 1 : 2, rest = [0, 1, 2].filter((k) => k !== face);
    const u = rest.includes(along) ? along : rest[0]!, v = rest.find((k) => k !== u)!;
    for (let j = 0; j < 3; j++) uv.set([get(p, i + j, u), get(p, i + j, v)], (i + j) * 2);
  }
  b.geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  const c = new THREE.Color(b.tint ?? "#ffffff").multiplyScalar(b.tone ?? 1), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.set([c.r, c.g, c.b], i * 3);
  b.geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
}
/** Pieces as one object, a mesh for each slot: what a thing costs to draw is how many stuffs it is made of. */
export function made(name: string, bits: readonly Bit[], look: HomeLook): THREE.Group {
  const g = new THREE.Group(); g.name = name;
  for (const b of bits) metres(b);
  for (const slot of new Set(bits.map((b) => b.slot))) {
    const geo = mergeGeometries(bits.flatMap((b) => b.slot === slot ? [b.geo] : []));
    if (!geo) throw new Error(`${name}: its ${slot} pieces don't fit together`);
    const m = new THREE.Mesh(geo, look[slot]); m.name = `${name}-${slot}`; g.add(m);
  }
  return g;
}
