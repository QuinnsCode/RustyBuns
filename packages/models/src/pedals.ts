// A collector's pedal shelves: a run of shallow white ledges, one above another, packed edge to edge with stompboxes of
// our own design that stand on each ledge leaning back so their faces show. Every pedal comes from the seed: its
// enclosure (mini, standard, tall, wide with two switches, a big multi with a screen, an arched or tapered one, a
// treadle), its colour from its family's palette, its knobs (count, size, cap colour), footswitches, top jacks, an LED
// (some lit) and a simple face graphic from a small atlas. Runs of the same model sit together, the way a collector
// shelves them, and each ledge holds one family (drive, fuzz, modulation, delay, reverb, filter, utility), with a small
// card on the first ledge of each family.
//
// Hundreds of pedals cost a handful of draw calls: every part is one InstancedMesh (bodies by outline, knobs, switches,
// LEDs, jacks, trim, face graphics) on shared materials, the ledges merged into one mesh and the cards into another,
// all set once (no per-frame work, matrices frozen). Without a DOM (tests, a worker) the face graphics and the cards
// are left off; `quality: "low"` leaves off the face graphics and jacks and cuts the knobs' segments.
//
//   const run = pedalShelves({ width: 2.5, ledges: [{ y: 0.3, family: "delay", big: true }, { y: 0.58, family: "drive" }], seed: 7 });
//   scene.add(run.group);   // its frame: the wall is z = 0, the ledges run x 0..width and stick out toward +z
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import { stompReflections } from "./gear.ts";

export type PedalFamily = "drive" | "fuzz" | "modulation" | "delay" | "reverb" | "filter" | "utility";
export const PEDAL_FAMILIES: readonly PedalFamily[] = ["drive", "fuzz", "modulation", "delay", "reverb", "filter", "utility"];

/** One ledge: its top `y`, the family it holds, `big` for the lower ledges' large and odd units, and optionally only part of the run. */
export interface Ledge { y: number; family: PedalFamily; big?: boolean; from?: number; to?: number; depth?: number; /** The family's card goes on this ledge (default: its first). */ card?: boolean }
export interface ShelfOptions { width: number; ledges: Ledge[]; seed: number; quality?: "low" | "high"; /** Draw the ledges (false: the pedals only, on a counter the caller draws). */ shelves?: boolean }
export interface PedalShelves { group: THREE.Group; count: number; byFamily: Record<PedalFamily, number> }

type Outline = "box" | "arch" | "taper";
/** An enclosure: its outline and size (w across, l up the face, d deep), and how many knobs and switches it takes. */
interface Shape { name: string; outline: Outline; w: number; l: number; d: number; knobs: [number, number]; switches: number; screen?: boolean; treadle?: boolean }
const SHAPES: Record<string, Shape> = {
  mini: { name: "mini", outline: "box", w: 0.04, l: 0.094, d: 0.046, knobs: [1, 2], switches: 1 },
  std: { name: "std", outline: "box", w: 0.066, l: 0.12, d: 0.04, knobs: [1, 4], switches: 1 },
  tall: { name: "tall", outline: "box", w: 0.075, l: 0.118, d: 0.056, knobs: [2, 3], switches: 1 },
  arch: { name: "arch", outline: "arch", w: 0.078, l: 0.13, d: 0.045, knobs: [2, 3], switches: 1 },
  taper: { name: "taper", outline: "taper", w: 0.09, l: 0.125, d: 0.05, knobs: [2, 4], switches: 1 },
  wide: { name: "wide", outline: "box", w: 0.12, l: 0.12, d: 0.05, knobs: [3, 6], switches: 2 },
  big: { name: "big", outline: "box", w: 0.21, l: 0.14, d: 0.055, knobs: [4, 8], switches: 3, screen: true },
  treadle: { name: "treadle", outline: "box", w: 0.1, l: 0.25, d: 0.065, knobs: [0, 0], switches: 0, treadle: true },
};

/** Each family's paints and which enclosures it tends to come in (small ledges, then big ones). */
const FAMILY: Record<PedalFamily, { paint: number[]; small: [string, number][]; big: [string, number][] }> = {
  drive: { paint: [0x2f8a4e, 0x86b83a, 0xe2c33a, 0xd9d2bd, 0x2a6d8f, 0xb8862f, 0x4c6b3a], small: [["std", 6], ["mini", 3], ["tall", 2], ["arch", 1]], big: [["wide", 4], ["taper", 2], ["big", 1]] },
  fuzz: { paint: [0xc4512a, 0x9c1f2c, 0x6e3c8e, 0xd98a2b, 0x1e1e22, 0xc7b8a0, 0xe0603a], small: [["std", 4], ["arch", 3], ["taper", 3], ["mini", 2]], big: [["taper", 3], ["wide", 3], ["arch", 2]] },
  modulation: { paint: [0x2f6db0, 0x2aa6a0, 0x7c4fb8, 0x6fb6d8, 0xd36aa0, 0x34407a], small: [["std", 5], ["tall", 3], ["mini", 2]], big: [["wide", 4], ["big", 2]] },
  delay: { paint: [0xb9bec4, 0x8a9096, 0x2b3c5a, 0xe8e4da, 0x4b7a6e, 0x1d4f7a], small: [["std", 4], ["tall", 3], ["mini", 2]], big: [["big", 4], ["wide", 3]] },
  reverb: { paint: [0x1d2a44, 0x2c2c33, 0xe6e0cf, 0x5d7fa8, 0x3d6c7a, 0x8fa9c4], small: [["std", 4], ["tall", 3], ["arch", 1]], big: [["big", 3], ["wide", 3]] },
  filter: { paint: [0xe3d23a, 0xa6cf3a, 0xe36a8e, 0xef8f2a, 0x9a3fb0], small: [["std", 5], ["mini", 2], ["taper", 2]], big: [["treadle", 4], ["wide", 2]] },
  utility: { paint: [0x1c1c1e, 0x3a3c40, 0xd8d8d4, 0x5b5f66, 0x204a3a], small: [["mini", 5], ["std", 3]], big: [["big", 3], ["wide", 4]] },
};
const KNOB_CAPS = [0x111111, 0x111111, 0x111111, 0xe9e3d0, 0xc9ccd0, 0xb3261e, 0xf2c230];
const LEDS = [0xff2a1a, 0xff2a1a, 0xff2a1a, 0x2fe06a, 0x3a8cff, 0xffb02a];
/** How many face graphics the atlas holds (TILES by TILES). */
const TILES = 4;

const pick = <T>(rnd: () => number, xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length) % xs.length]!;
function weighted(rnd: () => number, xs: [string, number][]): string {
  let r = rnd() * xs.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of xs) if ((r -= w) <= 0) return k;
  return xs[0]![0];
}
const luma = (c: number) => (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;

/** A pedal model as a run repeats it: its shape, paint, caps, knob layout, LED and face graphic. */
interface Model { shape: Shape; paint: number; cap: number; knobs: number; knobR: number; led: number; lit: boolean; tile: number; ink: number }
function model(rnd: () => number, family: PedalFamily, big: boolean): Model {
  const f = FAMILY[family], shape = SHAPES[weighted(rnd, big ? f.big : f.small)]!, paint = pick(rnd, f.paint);
  const [k0, k1] = shape.knobs, knobs = k0 + Math.floor(rnd() * (k1 - k0 + 1));
  return {
    shape, paint, knobs,
    cap: pick(rnd, KNOB_CAPS),
    knobR: (shape.name === "mini" ? 0.0065 : 0.0075) + rnd() * 0.0035,
    led: pick(rnd, LEDS), lit: rnd() < 0.3,
    tile: Math.floor(rnd() * TILES * TILES),
    ink: luma(paint) > 0.55 ? pick(rnd, [0x1a1a1a, 0x2b2b2b, 0x6b1a1a]) : pick(rnd, [0xf2efe6, 0xe8e2d0, 0xf4d35e]),
  };
}

/** Where a knob sits on a face (x across, y up from the bottom), for `n` knobs on a face `w` by `l`. */
function knobSpots(n: number, w: number, l: number, r: number): [number, number][] {
  if (n === 0) return [];
  const rows = n <= 3 || w > 0.15 ? 1 : 2, top = l - Math.max(0.018, r * 2.4), out: [number, number][] = [];
  const perRow = Math.ceil(n / rows);
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / perRow), inRow = Math.min(perRow, n - row * perRow), col = i % perRow;
    const span = Math.min(w * 0.78, inRow * r * 3);
    out.push([inRow === 1 ? 0 : -span / 2 + (col * span) / (inRow - 1), top - row * r * 3.1]);
  }
  return out;
}

/** The face graphics: TILES² simple marks in white on clear, tinted per pedal (null without a DOM). */
function faceAtlas(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const S = 64, c = document.createElement("canvas");
  c.width = c.height = S * TILES;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#fff"; g.strokeStyle = "#fff"; g.lineCap = "round";
  const marks: ((x: number, y: number) => void)[] = [
    (x, y) => { for (let i = 0; i < 4; i++) g.fillRect(x + 6, y + 10 + i * 12, S - 12, 5); },
    (x, y) => { g.beginPath(); g.arc(x + S / 2, y + S / 2, 22, 0, Math.PI * 2); g.fill(); },
    (x, y) => { g.lineWidth = 6; g.beginPath(); g.arc(x + S / 2, y + S / 2, 20, 0, Math.PI * 2); g.stroke(); },
    (x, y) => { g.lineWidth = 6; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + 10, y + 18 + i * 14); g.lineTo(x + S / 2, y + 8 + i * 14); g.lineTo(x + S - 10, y + 18 + i * 14); g.stroke(); } },
    (x, y) => { g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40; g.lineTo(x + 6 + t * (S - 12), y + S / 2 + Math.sin(t * Math.PI * 4) * 14); } g.stroke(); },
    (x, y) => { g.beginPath(); g.moveTo(x + S / 2, y + 6); g.lineTo(x + S - 8, y + S / 2); g.lineTo(x + S / 2, y + S - 6); g.lineTo(x + 8, y + S / 2); g.fill(); },
    (x, y) => { g.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(x + S / 2 + Math.cos(a) * 8, y + S / 2 + Math.sin(a) * 8); g.lineTo(x + S / 2 + Math.cos(a) * 26, y + S / 2 + Math.sin(a) * 26); g.stroke(); } },
    (x, y) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(x + 11 + i * 14, y + 11 + j * 14, 4, 0, Math.PI * 2); g.fill(); } },
    (x, y) => { g.beginPath(); g.moveTo(x + 6, y + S - 8); g.lineTo(x + S / 2, y + 8); g.lineTo(x + S - 6, y + S - 8); g.fill(); },
    (x, y) => { g.fillRect(x + 6, y + 6, S - 12, S - 12); g.clearRect(x + 16, y + 16, S - 32, S - 32); },
    (x, y) => { g.lineWidth = 6; g.beginPath(); g.moveTo(x + 8, y + 40); g.lineTo(x + 22, y + 40); g.lineTo(x + 30, y + 14); g.lineTo(x + 38, y + 50); g.lineTo(x + 44, y + 30); g.lineTo(x + S - 8, y + 30); g.stroke(); },
    (x, y) => { for (let i = 0; i < 5; i++) g.fillRect(x + 8 + i * 10, y + S - 8 - (10 + ((i * 17) % 40)), 7, 10 + ((i * 17) % 40)); },
    (x, y) => { g.beginPath(); g.arc(x + S / 2, y + S, 30, Math.PI, 0); g.fill(); },
    (x, y) => { g.lineWidth = 5; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + S / 2, y + S / 2, 8 + i * 9, 0, Math.PI * 2); g.stroke(); } },
    (x, y) => { g.lineWidth = 7; g.beginPath(); g.moveTo(x + 10, y + 10); g.lineTo(x + S - 10, y + S - 10); g.moveTo(x + S - 10, y + 10); g.lineTo(x + 10, y + S - 10); g.stroke(); },
    (x, y) => { g.fillRect(x + 4, y + S / 2 - 3, S - 8, 6); g.beginPath(); g.arc(x + S / 2, y + S / 2, 12, 0, Math.PI * 2); g.fill(); },
  ];
  marks.forEach((m, i) => { g.save(); m((i % TILES) * S, Math.floor(i / TILES) * S); g.restore(); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A family's shelf card: its name in caps on white (null without a DOM). One atlas row per family. */
function cardAtlas(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 64 * PEDAL_FAMILIES.length;
  const g = c.getContext("2d");
  if (!g) return null;
  PEDAL_FAMILIES.forEach((f, i) => {
    g.fillStyle = "#fbfaf6"; g.fillRect(0, i * 64, 256, 64);
    g.fillStyle = "#1d1f22"; g.font = "700 34px 'Exo 2', 'Segoe UI', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(f.toUpperCase(), 128, i * 64 + 33, 236);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A unit outline (1 across, 1 up, 1 deep, bottom centre at the origin, face toward +z) extruded for the arched and tapered enclosures. */
function outlineGeo(o: Outline): THREE.BufferGeometry {
  if (o === "box") return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const s = new THREE.Shape();
  if (o === "arch") { s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 0.72); s.absarc(0, 0.72, 0.5, 0, Math.PI, false); s.lineTo(-0.5, 0); }
  else { s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.36, 1); s.lineTo(-0.36, 1); s.lineTo(-0.5, 0); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.5);
  if (o === "arch") g.scale(1, 1 / 1.22, 1);
  return g;
}

/** Fill a run of ledges with pedals. Deterministic: the same options, the same shelves. */
export function pedalShelves(o: ShelfOptions): PedalShelves {
  const rnd = mulberry32(o.seed), low = o.quality === "low", group = new THREE.Group();
  group.name = "pedal-shelves";
  type Part = THREE.Matrix4;
  const bodies: Record<Outline, { m: Part; c: number }[]> = { box: [], arch: [], taper: [] };
  const knobs: { m: Part; c: number }[] = [], switches: Part[] = [], leds: { m: Part; c: number }[] = [], jacks: Part[] = [];
  const trims: { m: Part; c: number }[] = [], faces: { m: Part; c: number; tile: number }[] = [];
  const ledgeGeos: THREE.BufferGeometry[] = [], cards: { x: number; y: number; z: number; family: PedalFamily }[] = [];
  const byFamily: Record<PedalFamily, number> = { drive: 0, fuzz: 0, modulation: 0, delay: 0, reverb: 0, filter: 0, utility: 0 };
  const seen = new Set<PedalFamily>();
  const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const local = (base: THREE.Matrix4, x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
    base.clone().multiply(tmp.compose(v.set(x, y, z), q.identity(), s.set(sx, sy, sz)));

  for (const ledge of o.ledges) {
    const depth = ledge.depth ?? (ledge.big ? 0.13 : 0.09), x0 = ledge.from ?? 0, x1 = ledge.to ?? o.width, len = x1 - x0;
    if (o.shelves !== false) {
      ledgeGeos.push(new THREE.BoxGeometry(len, 0.016, depth).translate(x0 + len / 2, ledge.y - 0.008, depth / 2));
      ledgeGeos.push(new THREE.BoxGeometry(len, 0.024, 0.008).translate(x0 + len / 2, ledge.y + 0.004, depth - 0.004));
    }
    if (o.ledges.some((l) => l.card && l.family === ledge.family) ? ledge.card : !seen.has(ledge.family)) { seen.add(ledge.family); cards.push({ x: x0 + 0.06, y: ledge.y + 0.004, z: depth + 0.0005, family: ledge.family }); }
    let x = x0 + 0.012, run: Model | null = null, left = 0;
    for (;;) {
      if (left <= 0 || !run) { run = model(rnd, ledge.family, !!ledge.big); left = 1 + Math.floor(rnd() * rnd() * 6); }
      const m: Model = run, sh = m.shape;
      if (x + sh.w > x1 - 0.012) {
        // the next one doesn't fit: try a mini in the gap, else the ledge is full
        if (sh.name !== "mini" && x + SHAPES.mini!.w <= x1 - 0.012 && !ledge.big) { run = { ...m, shape: SHAPES.mini!, knobs: Math.min(m.knobs, 2) }; left = 1; continue; }
        break;
      }
      left--;
      byFamily[ledge.family]++;
      // stand it on the ledge behind the lip, leaning back on the wall so the face shows
      const lean = 0.12 + rnd() * 0.08, zc = Math.min(depth - 0.012 - sh.d / 2, sh.d / 2 + sh.l * Math.sin(lean) + 0.004);
      const base = new THREE.Matrix4().compose(v.set(x + sh.w / 2, ledge.y, zc), q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -lean), s.set(1, 1, 1));
      const face = sh.d / 2, jitter = (rnd() - 0.5) * 0.03;
      const tint = new THREE.Color(m.paint).offsetHSL(0, 0, jitter).getHex();
      bodies[sh.outline].push({ m: local(base, 0, 0, 0, sh.w, sh.l, sh.d), c: tint });
      const sw = sh.switches;
      for (let i = 0; i < sw; i++) switches.push(local(base, sw === 1 ? 0 : -sh.w * 0.36 + (i * sh.w * 0.72) / (sw - 1), sh.l * 0.27, face + 0.006, 1, 1, 1));
      if (sh.treadle) trims.push({ m: local(base, 0, sh.l * 0.5, face + 0.006, sh.w * 0.86, sh.l * 0.86, 0.012), c: 0x161616 });
      if (sh.screen) trims.push({ m: local(base, 0, sh.l * 0.5, face + 0.0012, sh.w * 0.3, sh.l * 0.16, 0.002), c: 0x0d3b34 });
      const r = m.knobR, top = sh.outline === "arch" ? sh.l * 0.9 : sh.l;
      for (const [kx, ky] of knobSpots(m.knobs, sh.outline === "taper" ? sh.w * 0.8 : sh.w, top, r)) knobs.push({ m: local(base, kx, ky, face + 0.006, r, r, 1), c: m.cap });
      if (!sh.treadle) leds.push({ m: local(base, sw > 1 ? 0 : sh.w * 0.28, sh.l * 0.38, face + 0.0015, 1, 1, 1), c: m.lit ? m.led : new THREE.Color(m.led).multiplyScalar(0.25).getHex() });
      if (!low && sh.outline !== "arch") for (const jx of [-0.3, 0.3]) jacks.push(local(base, jx * sh.w, sh.l + 0.003, 0, 1, 1, 1));
      if (!low && !sh.treadle && !sh.screen) faces.push({ m: local(base, 0, sh.l * (m.knobs > 3 ? 0.5 : 0.56), face + 0.0008, sh.w * (m.knobs > 3 ? 0.4 : 0.5), sh.w * (m.knobs > 3 ? 0.4 : 0.5), 1), c: m.ink, tile: m.tile });
      x += sh.w + 0.003 + rnd() * 0.006;
    }
  }

  // ---- one InstancedMesh per part, each set once ----
  // painted die-cast under a clear coat and polished chrome, giving back a bench's softboxes (gear.ts) in any room
  const env = stompReflections();
  const paint = new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0.12, clearcoat: 0.7, clearcoatRoughness: 0.12, envMap: env, envMapIntensity: 0.5 });
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: { m: THREE.Matrix4; c?: number }[], name: string) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    im.name = name;
    const col = new THREE.Color();
    list.forEach((p, i) => { im.setMatrixAt(i, p.m); if (p.c !== undefined) im.setColorAt(i, col.setHex(p.c)); });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.matrixAutoUpdate = false;
    group.add(im);
    return im;
  };
  for (const out of ["box", "arch", "taper"] as const) inst(outlineGeo(out), paint, bodies[out], `bodies-${out}`);
  const seg = low ? 8 : 14;
  inst(new THREE.CylinderGeometry(1, 0.92, 0.011, seg).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.25, envMap: env, envMapIntensity: 0.4 }), knobs, "knobs");
  inst(new THREE.CylinderGeometry(0.0062, 0.0068, 0.012, low ? 6 : 10).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8eaee, roughness: 0.08, metalness: 1, envMap: env }), switches.map((m) => ({ m })), "switches");
  inst(new THREE.SphereGeometry(0.0026, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), leds, "leds");
  inst(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 8), new THREE.MeshStandardMaterial({ color: 0xb4b7bb, roughness: 0.25, metalness: 1, envMap: env, envMapIntensity: 0.8 }), jacks.map((m) => ({ m })), "jacks");
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), trims, "trims");
  const atlas = faceAtlas();
  if (atlas && faces.length) {
    const mat = new THREE.MeshStandardMaterial({ map: atlas, transparent: true, alphaTest: 0.35, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 });
    // each instance reads its own tile of the atlas
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 tile;")
        .replace("#include <uv_vertex>", `#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = vMapUv / ${TILES.toFixed(1)} + tile;\n#endif`);
    };
    mat.customProgramCacheKey = () => "pedal-face-atlas";
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.setAttribute("tile", new THREE.InstancedBufferAttribute(new Float32Array(faces.flatMap((f) => [(f.tile % TILES) / TILES, (TILES - 1 - Math.floor(f.tile / TILES)) / TILES])), 2));
    inst(geo, mat, faces, "faces");
  }
  if (ledgeGeos.length) {
    const shelf = new THREE.Mesh(mergeGeometries(ledgeGeos), new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.7 }));
    shelf.name = "ledges";
    shelf.matrixAutoUpdate = false;
    group.add(shelf);
    ledgeGeos.forEach((g) => g.dispose());
  }
  const cardTex = cardAtlas();
  if (cardTex && cards.length) {
    const n = PEDAL_FAMILIES.length, geos = cards.map((c) => {
      const g = new THREE.PlaneGeometry(0.09, 0.022).translate(c.x, c.y, c.z), uv = g.getAttribute("uv"), row = PEDAL_FAMILIES.indexOf(c.family);
      for (let i = 0; i < uv.count; i++) uv.setY(i, (n - 1 - row + uv.getY(i)) / n);
      return g;
    });
    const card = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
    card.name = "cards";
    card.matrixAutoUpdate = false;
    group.add(card);
  }
  const count = Object.values(byFamily).reduce((a, b) => a + b, 0);
  group.userData = { pedals: count };
  return { group, count, byFamily };
}
