// What grows in a cave (cave-view.ts), and where. Each shape is grown the way the real thing is: water runs down it and
// leaves stone behind, so a stalagmite is a stack of tiers, each drooping over the one below in short flutes, on a foot
// that spreads; what hangs over it is the drip that made it; a curtain hangs where water ran along a sloping roof; a pool
// builds its own rim. Studied from Ansel Adams's photographs of Carlsbad Caverns (National Archives 79-AA-W, public domain).
// Where they stand is worked out from the layout alone (`formationsOf`, no DOM): nothing stands on floor you can walk,
// and nothing hangs low enough over it to touch.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { alongTunnel, BODY, type Chamber, type Rock } from "./caves.ts";
import { bankOf, HOLE_R, holesOf, type Cavity, type Cut } from "./cavity.ts";

/** What a region's cave grows: how its rock is cut, the colour of its new stone, and how much of each. */
export interface Kit extends Cut {
  /** The stone the water leaves, and its deeper bands. */
  stone: number; band: number;
  /** Clusters and straws to a square metre of roof, and the longest a cluster gets, metres. */
  roof: number; straws: number; long: number;
  /** In the great room: tiered domes, columns to the roof, curtains and rimmed pools. */
  domes: number; columns: number; curtains: number; pools: number;
  /** Round each ordinary room: stalagmites, curtains; and loose rocks in every room. */
  small: number; hung: number; rocks: number;
  /** How big the great room's loose rocks are, metres across from the middle. */
  boulders: number;
  /** How the rock's face looks, 0 to 1: layers of colour, stone run down it, knobs all over it, how wet it is. */
  layers: number; flow: number; knobs: number; wet: number;
}
const BARE: Kit = { rough: 0.8, beds: 0, slot: 1, hole: false, stone: 0xd8c8a8, band: 0xa07a50, roof: 0, straws: 0, long: 1, domes: 0, columns: 0, curtains: 0, pools: 0, small: 0, hung: 0, rocks: 0, boulders: 1.5, layers: 0.4, flow: 0, knobs: 0, wet: 0.5 };
/** Region by region. A bog-iron mine is not a show cave: only 6 and 8 have the lot. */
export const KITS: Record<number, Kit> = {
  // rust runs down everything; short ochre drips where the bog comes through
  1: { ...BARE, rough: 0.7, beds: 0.25, stone: 0xa8642c, band: 0x5a2a14, roof: 0.1, straws: 0.16, long: 1.3, domes: 3, curtains: 2, pools: 5, small: 2, hung: 1, rocks: 4, layers: 0.7, flow: 0.75, wet: 0.8 },
  // black shining seams between grey beds, broken square; nothing has had time to grow
  2: { ...BARE, rough: 0.45, beds: 0.7, stone: 0x77756f, band: 0x3a3a3c, straws: 0.05, rocks: 9, layers: 1, flow: 0.05, wet: 0.75 },
  // a hill of fallen granite: boulders on boulders, daylight between them
  3: { ...BARE, rough: 1.5, hole: true, stone: 0x9a9890, band: 0x6a6a68, rocks: 30, boulders: 3.4, layers: 0.1, wet: 0.35 },
  // a smooth black tube the lava ran out of, its last drips set on the roof
  4: { ...BARE, rough: 0.3, beds: 0.18, hole: true, stone: 0x7a685c, band: 0x7a4630, roof: 0.3, long: 0.55, rocks: 5, layers: 0.35, wet: 0.45 },
  // pale rock the lake has scooped
  5: { ...BARE, rough: 1.2, beds: 0.3, hole: true, stone: 0xd8d0b8, band: 0x9a9070, roof: 0.07, long: 1.4, domes: 2, curtains: 3, pools: 6, small: 1, hung: 1, rocks: 8, layers: 0.6, flow: 0.3, wet: 0.9 },
  // the grandest: orange canyon rock, then the great room
  6: { ...BARE, rough: 1.5, beds: 0.2, slot: 2, hole: true, stone: 0xecd6b0, band: 0xb8743c, roof: 0.34, straws: 0.25, long: 5.5, domes: 11, columns: 4, curtains: 9, pools: 7, small: 3, hung: 2, rocks: 4, layers: 0.7, flow: 0.6, knobs: 0.9, wet: 0.65 },
  // mud, moss and roots over green water
  7: { ...BARE, rough: 1.1, hole: true, stone: 0xa39c82, band: 0x5c6040, roof: 0.12, long: 1.8, domes: 3, curtains: 4, pools: 7, small: 2, hung: 1, rocks: 4, layers: 0.3, flow: 0.6, knobs: 0.2, wet: 1 },
  // the one with the gift shop
  8: { ...BARE, rough: 1.2, stone: 0xf0e2c4, band: 0xc08a50, roof: 0.45, straws: 0.35, long: 3.6, domes: 8, columns: 5, curtains: 8, pools: 6, small: 5, hung: 3, rocks: 2, layers: 0.45, flow: 0.8, knobs: 0.6, wet: 0.85 },
  // hot springs under red rock: rimmed pools before anything else
  9: { ...BARE, rough: 1, beds: 0.3, hole: true, stone: 0xe6cdb4, band: 0xc06a44, roof: 0.1, straws: 0.1, long: 1.5, domes: 3, columns: 1, curtains: 3, pools: 12, small: 2, hung: 1, rocks: 5, layers: 0.7, flow: 0.5, knobs: 0.8, wet: 0.95 },
};

// --- the shapes: each about 1 across from its middle and 1 tall, standing on 0 or hanging from it --------------------
export type Shape = "dome" | "spire" | "stub" | "column" | "cluster" | "fringe" | "straws" | "curtain" | "rimstone" | "rock";
type Ring = { y: number; r: (a: number) => number; drop?: (a: number) => number; shade: number };
/** A skin over rings from the bottom up (or the top down), each with how light it is: the creases are dark. `point`: the
 *  last ring is all one spot, so only one triangle of each pair to it has any size. */
function turned(rings: Ring[], seg: number, cap = true, point = false): THREE.BufferGeometry {
  const pos: number[] = [], color: number[] = [], index: number[] = [];
  for (const g of rings) for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 2, r = g.r(a); pos.push(Math.cos(a) * r, g.y + (g.drop?.(a) ?? 0), Math.sin(a) * r); color.push(g.shade, g.shade, g.shade); }
  const up = rings[rings.length - 1]!.y > rings[0]!.y, w = seg + 1;
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < seg; s++) { const a = i * w + s, b = a + 1, c = a + w, d = c + 1; if (up) index.push(a, c, b); else index.push(a, b, c); if (point && i === rings.length - 2) continue; if (up) index.push(b, c, d); else index.push(b, d, c); }
  if (cap) { const top = rings[rings.length - 1]!, k = pos.length / 3; pos.push(0, top.y + (up ? 0.012 : -0.012), 0); color.push(1, 1, 1); for (let s = 0; s < seg; s++) { const a = (rings.length - 1) * w + s; if (up) index.push(a, k, a + 1); else index.push(a, a + 1, k); } }
  return shaped(pos, color, index);
}
function shaped(pos: number[], color: number[], index: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
/** Several into one, each at its own place; all of them carry a position, a normal, a colour and an index. */
function joined(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], color: number[] = [], index: number[] = [];
  for (const g of gs) { const k = pos.length / 3; for (const v of g.getAttribute("position").array) pos.push(v); for (const v of g.getAttribute("color").array) color.push(v); for (const i of g.getIndex()!.array) index.push(i + k); g.dispose(); }
  return shaped(pos, color, index);
}
const TAU = Math.PI * 2;
/** A wobble round a ring, the same all the way round. */
const wobble = (a: number, p: number) => 0.5 * Math.sin(a * 2 + p) + 0.3 * Math.sin(a * 3 + p * 2.3) + 0.2 * Math.sin(a * 5 + p * 0.7);

/** A stalagmite: tiers one over another, each lip drooping in flutes over a dark crease, on a foot that spreads. */
function tiered(seed: number, tiers: number, seg: number, body: (u: number) => number, lip: number): Ring[] {
  const rnd = mulberry32(seed), cuts = [0]; for (let i = 0; i < tiers; i++) cuts.push(cuts[i]! + 0.6 + rnd() * 0.9);
  const all = cuts[tiers]!, rings: Ring[] = [];
  for (let i = 0; i < tiers; i++) {
    const y0 = cuts[i]! / all, h = (cuts[i + 1]! - cuts[i]!) / all, p = rnd() * TAU, n = Math.round(seg * (0.28 + rnd() * 0.12)), big = lip * (0.6 + rnd() * 0.8), lean = (rnd() - 0.5) * 0.06;
    const ring = (v: number, out: number, flute: number, shade: number) => { const y = y0 + h * v; rings.push({ y, shade, r: (a) => body(y) * (1 + 0.09 * wobble(a, p) + lean * Math.cos(a + p)) + body(Math.min(1, y + 0.03)) ** 0.5 * (out * big + flute * big * Math.sin(a * n + p)), drop: (a) => -flute * h * (0.35 + 0.35 * Math.sin(a * n + p) + 0.3 * wobble(a, p * 1.7)) }); };
    ring(0.03, -0.25, 0.1, 0.42); ring(0.1, 1, 0.55, 0.95); ring(0.4, 0.62, 0.3, 1); ring(0.75, 0.1, 0.12, 0.82);
  }
  return rings;
}
/** Rounds the top of a body over. */
const crowned = (u: number, top: number) => (u > top ? Math.sqrt(Math.max(0.02, 1 - ((u - top) / (1 - top)) ** 2)) : 1);
/** What hangs: thick at the roof, ribbed, thinning to a wet point, a little off straight. */
function hanging(seed: number, x: number, z: number, long: number, r: number, seg = 7, rows = 7): THREE.BufferGeometry {
  const rnd = mulberry32(seed), p = rnd() * TAU, bend = (rnd() - 0.5) * 0.12 * long, rings: Ring[] = [];
  for (let i = 0; i < rows; i++) { const u = i / (rows - 1), t = r * (0.13 + 0.87 * (1 - u) ** 1.25) * (1 + 0.16 * Math.sin(u * 17 + p)) + (i === 0 ? r * 0.55 : 0); rings.push({ y: -u * long, shade: 0.62 + 0.38 * u, r: (a) => (i === rows - 1 ? 0 : t * (1 + 0.2 * Math.sin(a * 3 + p) + 0.1 * Math.sin(a * 2 - p))) }); }
  const g = turned(rings, seg, false, true), at = g.getAttribute("position"); // it ends in a point: a cap a few centimetres across is never seen
  for (let i = 0; i < at.count; i++) { const u = -at.getY(i) / long; at.setXYZ(i, at.getX(i) + x + bend * u * u, at.getY(i), at.getZ(i) + z); }
  return g;
}
const bunch = (seed: number, n: number, seg: number, rows: number, thick: number) => { const rnd = mulberry32(seed); return joined(Array.from({ length: n }, (_, i) => { const a = rnd() * TAU, d = i ? 0.25 + rnd() * 0.75 : 0, long = i ? 0.16 + rnd() ** 1.7 * 0.62 : 1; return hanging(seed * 31 + i, Math.cos(a) * d, Math.sin(a) * d, long, thick * (0.45 + 0.65 * long), i && rows > 4 ? seg - 1 : seg, i && rows > 4 ? rows - 1 : rows); })); }; // the small ones round the long one take fewer sides and rings
/** A curtain: a sheet folded along a wandering line, its folds deeper as it falls and its foot in points. Along x, 1 either way. */
function curtain(seed: number, cols = 34, rows = 5): THREE.BufferGeometry {
  const rnd = mulberry32(seed), p = rnd() * TAU, q = rnd() * TAU, folds = 7 + Math.floor(rnd() * 5), pos: number[] = [], color: number[] = [], index: number[] = [];
  for (let side = 0; side < 2; side++) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const s = i / cols, v = j / rows, fold = Math.sin(s * folds * TAU + p + Math.sin(s * 9 + q) * 0.9), foot = (0.5 + 0.5 * Math.sin(Math.PI * s)) * (0.72 + 0.16 * Math.sin(s * 7 + q) + 0.12 * fold);
    pos.push(s * 2 - 1, -v * foot, 0.22 * Math.sin(s * 5 + p) + fold * (0.03 + 0.12 * v) + (side ? -1 : 1) * 0.035 * (1 - v * 0.8));
    const shade = (side ? -1 : 1) * fold * 0.2 + 0.78; color.push(shade, shade * (0.94 + 0.06 * Math.sin(v * 26)), shade * (0.9 + 0.1 * Math.sin(v * 26))); // the red and white stripes of a cut one
  }
  const w = cols + 1, half = w * (rows + 1);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; index.push(a, c, b, b, c, d, half + a, half + b, half + c, half + b, half + d, half + c); }
  return shaped(pos, color, index);
}
/** Lobes of a rimmed pool's edge, for its wall and the water in it. */
export const lobe = (a: number, v: number) => 0.84 + 0.1 * Math.sin(a * 3 + v * 2.1) + 0.06 * Math.sin(a * 7 + v * 4.7);
function rimstone(v: number): THREE.BufferGeometry {
  const lobes = (k: number, w: number) => (a: number) => lobe(a, v) * k + 0.02 * Math.sin(a * 23 + v) * w;
  return turned([{ y: -2.2, r: lobes(1.8, 1), shade: 0.6 }, { y: 0.1, r: lobes(1.32, 2), shade: 0.8 }, { y: 0.86, r: lobes(1.08, 1), shade: 1 }, { y: 1, r: lobes(1.03, 0), shade: 1 }, { y: 0.92, r: lobes(0.98, 0), shade: 0.95 }, { y: 0.2, r: lobes(0.94, 0), shade: 0.5 }].map((g) => g as Ring), 40, false);
}
function boulder(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.getAttribute("position"), rnd = mulberry32(seed), cuts = Array.from({ length: 9 }, () => ({ n: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), d: 0.62 + rnd() * 0.25 })), v = new THREE.Vector3();
  const pos: number[] = [], color: number[] = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const c of cuts) { const over = v.dot(c.n) - c.d; if (over > 0) v.addScaledVector(c.n, -over * 0.92); } pos.push(v.x, v.y, v.z); color.push(1, 1, 1); }
  g.dispose();
  return shaped(pos, color, Array.from({ length: pos.length / 3 }, (_, i) => i));
}
/** How many of each shape there are to pick from. */
export const VARIANTS: Record<Shape, number> = { dome: 2, spire: 1, stub: 1, column: 1, cluster: 1, fringe: 1, straws: 1, curtain: 2, rimstone: 1, rock: 1 };
export function grown(shape: Shape, v: number): THREE.BufferGeometry {
  const s = v * 101 + 7;
  if (shape === "dome") return turned(tiered(s, 10 + v * 2, 24, (u) => (0.52 - 0.17 * u + 0.48 * Math.exp(-u * 9)) * crowned(u, 0.88), 0.055), 24);
  if (shape === "spire") return turned(tiered(s + 40, 8 + v * 2, 18, (u) => (0.5 - 0.3 * u + 0.5 * Math.exp(-u * 11)) * crowned(u, 0.93), 0.06), 18);
  if (shape === "stub") return turned(tiered(s + 80, 4, 12, (u) => (0.62 - 0.1 * u + 0.38 * Math.exp(-u * 6)) * crowned(u, 0.6), 0.07), 12);
  if (shape === "column") return turned(tiered(s + 120, 13 + v * 2, 18, (u) => 0.4 + 0.6 * Math.abs(2 * Math.min(1, u) - 1 + (v ? 0.12 : -0.1)) ** 3.4, 0.055), 18, false);
  if (shape === "cluster") return bunch(s + 160, 9, 5, 5, 0.24);
  if (shape === "fringe") return bunch(s + 200, 13, 4, 3, 0.15);
  if (shape === "straws") { const rnd = mulberry32(s); return joined(Array.from({ length: 26 }, () => { const a = rnd() * TAU, d = Math.sqrt(rnd()), r = 0.012, y = 0.15 + rnd() ** 2 * 0.85; return turned([{ y: 0, r: () => r * 1.4, shade: 0.8 }, { y: -y, r: () => r, shade: 1 }], 3, false).translate(Math.cos(a) * d, 0, Math.sin(a) * d); })); }
  if (shape === "curtain") return curtain(s);
  return shape === "rimstone" ? rimstone(v) : boulder(s);
}

// --- where they are ------------------------------------------------------------------------------------------------------
export interface Formation {
  shape: Shape; v: number;
  x: number; y: number; z: number;
  /** How far across from its middle, how tall (or how far down it hangs), and which way it faces. */
  r: number; h: number; yaw: number;
  /** Hangs from the roof: `y` is its top. */
  hangs: boolean;
}
/** Metres over the floor nothing hangs below: over your head, and over a dungeon's devices. */
export const HEADROOM = { cave: 2.6, doors: 3.4 };
/** Whether something `r` across from its middle at (x, z) is off every floor you can stand on. */
export const offPath = (c: Rock, x: number, z: number, r: number) =>
  c.chambers.every((h) => Math.hypot(x - h.x, z - h.z) >= h.r - BODY + r) && c.tunnels.every((t) => alongTunnel(t, x, z).off >= t.w / 2 - BODY + r);

/** Everything that grows in `c`, the same every visit. */
export function formationsOf(c: Rock, kit: Kit, cave: Cavity, doors = false): Formation[] {
  const rnd = mulberry32(c.n * 7331 + (doors ? 99 : 0)), out: Formation[] = [], holes = new Set(holesOf(c, kit)), head = doors ? HEADROOM.doors : HEADROOM.cave;
  const pick = (s: Shape) => Math.floor(rnd() * VARIANTS[s]);
  const apart = (x: number, z: number, r: number, gap: number) => out.every((o) => o.hangs || o.shape === "rimstone" || o.shape === "rock" || Math.hypot(o.x - x, o.z - z) > (o.r + r) * gap);
  /** Room for something on the bank of chamber `h`, `r` across: tried a few times round it. */
  const bank = (h: Chamber, r: number, gap = 0.8): { x: number; z: number } | null => {
    const wide = bankOf(h, doors);
    for (let i = 0; i < 24; i++) { const a = rnd() * TAU, d = h.r - BODY + r + 0.05 + rnd() * Math.max(0.1, wide - r * 0.7), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; if (offPath(c, x, z, r) && apart(x, z, r, gap) && cave.at(x, cave.ground(x, z) + 0.7, z) < -0.1) return { x, z }; }
    return null;
  };
  /** Stands one there, no taller than the rock lets it be. */
  const stand = (h: Chamber, shape: Shape, r: number, tall: number, gap?: number): Formation | null => {
    const at = bank(h, r, gap); if (!at) return null;
    const y = cave.ground(at.x, at.z) - 0.12, top = cave.roof(at.x, at.z, y + 0.6), f = { shape, v: pick(shape), ...at, y, r, h: shape === "column" ? top - y + 0.5 : Math.min(tall, (top - y) * 0.82), yaw: rnd() * TAU, hangs: false };
    out.push(f); return f;
  };
  /** Hangs one from the roof over (x, z), short of anyone's head. */
  const hang = (shape: Shape, x: number, z: number, r: number, long: number, yaw = rnd() * TAU, from?: number) => {
    const ground = cave.ground(x, z), y = cave.roof(x, z, from ?? ground + 1.2), over = offPath(c, x, z, r) ? 0.8 : head;
    // what is over a ledge or a tunnel's floor counts too, not only the lowest ground there
    const under = Math.max(ground, ...c.tunnels.flatMap((t) => { const a = alongTunnel(t, x, z); return a.off < t.w / 2 + r && a.y < y ? [a.y] : []; })), h = Math.min(long, y - under - over);
    if (h < 0.18 || cave.at(x, y + 0.35, z) < 0) return;
    out.push({ shape, v: pick(shape), x, y: y + 0.12, z, r, h: h + 0.12, yaw, hangs: true });
  };

  for (const h of c.chambers) {
    const big = !!h.great;
    if (big) {
      // the giants first, then their twins and the drip each grew from, then what fills in round them
      for (let i = 0; i < kit.columns; i++) stand(h, "column", 0.9 + rnd() * 0.5, 99);
      for (let i = 0; i < kit.domes; i++) { const giant = i < 3, f = stand(h, giant ? "dome" : i % 2 ? "spire" : "dome", giant ? 2 + rnd() * 0.7 : 0.8 + rnd() * 0.6, giant ? h.roof * (0.5 + rnd() * 0.25) : 2 + rnd() * h.roof * 0.22); if (f) hang("cluster", f.x, f.z, f.r * 0.7, kit.long * (0.6 + rnd() * 0.6)); }
      for (let i = 0; i < kit.domes; i++) stand(h, "stub", 0.3 + rnd() * 0.35, 0.5 + rnd() * 0.9, 0.55);
    }
    for (let i = 0; i < (big ? 0 : kit.small); i++) { const f = stand(h, i % 3 === 2 ? "stub" : "spire", doors ? 0.3 + rnd() * 0.15 : 0.38 + rnd() * 0.3, 0.8 + rnd() * h.roof * 0.38); if (f) hang("cluster", f.x, f.z, f.r, kit.long * (0.3 + rnd() * 0.5)); }
    for (let i = 0; i < Math.ceil(kit.rocks * (big ? 1 : doors ? 0.25 : 0.45)); i++) { const r = (big ? kit.boulders * (0.35 + rnd() * 0.9) : doors ? 0.35 + rnd() * 0.25 : 0.45 + rnd() * 0.6), at = bank(h, r, 0.5); if (at) out.push({ shape: "rock", v: 0, ...at, y: cave.ground(at.x, at.z) + r * 0.15, r, h: r * (0.7 + rnd() * 0.5), yaw: rnd() * TAU, hangs: false }); }
    // a cave that is a rock-fall has more of it jammed in its roof
    for (let i = 0; i < (big && kit.rocks > 20 ? 16 : 0); i++) { const a = rnd() * TAU, d = h.r * (0.35 + rnd()), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d, r = 1.2 + rnd() * 1.8; if (d > HOLE_R + r + 0.5) out.push({ shape: "rock", v: 0, x, y: cave.roof(x, z, h.y + 3), z, r, h: r * 0.8, yaw: rnd() * TAU, hangs: true }); }
    // pools step down the bank, each a little under the last
    for (let i = 0; i < (big ? kit.pools : 0); i++) { const r = 0.7 + rnd() * 0.8, at = bank(h, r * 1.15, 0.8); if (at) out.push({ shape: "rimstone", v: 0, ...at, y: cave.ground(at.x, at.z) + 0.04, r, h: 0.2, yaw: rnd() * TAU, hangs: false }); }
    // curtains hang along the wall, where the roof slopes to it
    for (let i = 0; i < (big ? kit.curtains : doors ? 0 : kit.hung); i++) { const a = rnd() * TAU, d = h.r + bankOf(h, doors) * (0.35 + rnd() * 0.4), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; hang("curtain", x, z, big ? 1.3 + rnd() * 1.6 : 0.8 + rnd() * 0.4, big ? h.roof * (0.25 + rnd() * 0.3) : 1.6, -a + Math.PI / 2 + (rnd() - 0.5) * 0.6); }
    // the roof, thick in some places and bare in others, longest toward the walls
    const R = h.r + bankOf(h, doors) * 0.7, area = Math.PI * R * R, share = big ? 1 : doors ? 0.5 : 0.8, patch = rnd() * TAU;
    const fill = (shape: Shape, n: number, r: () => number, long: (edge: number) => number) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, u = Math.sqrt(rnd()), x = h.x + Math.cos(a) * u * R, z = h.z + Math.sin(a) * u * R; if (Math.sin(a * 2 + patch) + Math.sin(a * 3 - patch + u * 5) < -0.6 || (holes.has(h) && u * R < HOLE_R + 1.6)) continue; hang(shape, x, z, r(), long(u)); } };
    fill("cluster", area * kit.roof * 0.3 * share, () => 0.5 + rnd() * (big ? 0.9 : 0.25), (u) => kit.long * (big ? 0.45 + 0.55 * u : 0.5) * (0.35 + rnd() * 0.75));
    fill("fringe", area * kit.roof * 0.35 * share, () => 0.6 + rnd() * (big ? 1 : 0.3), () => kit.long * (big ? 0.3 : 0.25) * (0.4 + rnd() * 0.7));
    fill("straws", area * kit.straws * 0.35 * share, () => 0.6 + rnd() * 0.5, () => 0.5 + rnd() * Math.min(1.6, kit.long * 0.5));
  }
  return out;
}
