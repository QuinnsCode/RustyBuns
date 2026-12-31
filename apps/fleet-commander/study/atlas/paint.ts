// Two hand-made sheets, painted in code: 4 x 4 cells, each a surface that repeats. A concept painting would replace a
// sheet cell for cell. Each cell keeps a border of its own repeat, so a far mip doesn't pick up the cell next door.
// `bun study/atlas/paint.ts` writes out/<sheet>.{colour,normal,rough}.{png,ktx2} (rough: G roughness, B metal).
import { Document } from "@gltf-transform/core";
import { mkdirSync } from "node:fs";
import { textures } from "../../../../scripts/bake.ts";
import { encodePng } from "../../../excalibrawl/src/engine/raster.ts";

export const BORDER = 1 / 32;
type Texel = { c: [number, number, number]; h: number; r: number; m: number };
type Cell = (u: number, v: number) => Texel;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
const step = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrap = (x: number) => x - Math.floor(x);
const hash = (x: number, y: number, s: number) => { let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 1274126, 2147483647 - s * 7919) ^ Math.imul(s + 11, 1540483477); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise that repeats: `f` and `g` lumps across the cell each way. */
const noise = (u: number, v: number, f: number, g: number, s: number) => {
  const x = u * f, y = v * g, i = Math.floor(x), j = Math.floor(y), a = step(0, 1, x - i), b = step(0, 1, y - j), at = (p: number, q: number) => hash(((p % f) + f) % f, ((q % g) + g) % g, s);
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
};
const fbm = (u: number, v: number, f: number, s: number, g = f) => (noise(u, v, f, g, s) * 8 + noise(u, v, f * 2, g * 2, s + 1) * 4 + noise(u, v, f * 4, g * 4, s + 2) * 2 + noise(u, v, f * 8, g * 8, s + 3)) / 15;
const rgb = (hex: number): [number, number, number] => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const lerp = (a: readonly number[], b: readonly number[], k: number): [number, number, number] => [mix(a[0]!, b[0]!, k), mix(a[1]!, b[1]!, k), mix(a[2]!, b[2]!, k)];
const times = (a: readonly number[], k: number): [number, number, number] => [a[0]! * k, a[1]! * k, a[2]! * k];

/** Plates laid in rows of uneven length: how far a point is from its plate's edge (in cells), and which plate. */
function plates(u: number, v: number, rows: number, cols: number, s: number) {
  // rows of uneven height, in pairs that share most of their seams: long lines run across, as on a ship and not a wall
  const line = (k: number) => k + (k % rows === 0 ? 0 : (hash(k, 3, s + 2) - 0.5) * 0.6), q = v * rows, f = Math.floor(q), j = q < line(f) ? f - 1 : q >= line(f + 1) ? f + 1 : f, lo = line(j), hi = line(j + 1), y = (q - lo) / (hi - lo), pair = Math.floor(j / 2), x = u * cols, i = Math.floor(x);
  const cut = (k: number) => { const c = ((k % cols) + cols) % cols; return k + (hash(c, hash(c, j, s + 6) > 0.72 ? j + 50 : pair, s + 5) - 0.5) * 0.7; };
  let a = cut(i), b = cut(i + 1), id = i;
  if (x < a) { b = a; a = cut(i - 1); id = i - 1; } else if (x > b) { a = b; b = cut(i + 2); id = i + 1; }
  id = ((id % cols) + cols) % cols;
  return { edge: Math.min((x - a) / cols, (b - x) / cols, ((y) * (hi - lo)) / rows, ((1 - y) * (hi - lo)) / rows), id: hash(id, j, s + 9), along: (x - a) / (b - a), up: y, wide: (b - a) / cols, tall: (hi - lo) / rows };
}
/** Rivets in a line inside a plate's edge: 1 on a head, 0 off it. */
const rivets = (p: ReturnType<typeof plates>, gap: number, size: number, inset: number) => {
  const x = p.along * p.wide, y = p.up * p.tall, near = (d: number, w: number) => { const n = Math.max(1, Math.round(w / gap)), q = (d / w) * n; return (Math.abs(q - Math.floor(q) - 0.5) * w) / n; };
  return Math.max(1 - step(size * 0.6, size, Math.hypot(Math.min(Math.abs(y - inset), Math.abs(p.tall - y - inset)), near(x, p.wide))), 1 - step(size * 0.6, size, Math.hypot(Math.min(Math.abs(x - inset), Math.abs(p.wide - x - inset)), near(y, p.tall))));
};

/** Armour plating. Wear is one rule for both sides: grime sits in the seams, paint thins softly at the edges, long streaks run aft. */
const plating = (paint: number, bare: number, o: { rows: number; cols: number; s: number; worn: number; spread: number; r: number; m: number; rivet?: boolean; tint?: number }): Cell => (u, v) => {
  const big = plates(u, v, o.rows, o.cols, o.s), small = plates(u, v, o.rows * 3, o.cols * 2, o.s + 40), cut = big.id > 0.55, n = fbm(u, v, 5, o.s + 3), fine = fbm(u, v, 24, o.s + 4), streak = fbm(u, v, 3, o.s + 6, 40);
  const seam = 1 - step(0.0008, 0.0026, big.edge), thin = cut ? 1 - step(0.0006, 0.0022, small.edge) : 0, rub = 1 - step(0.002, 0.016, big.edge + (n - 0.5) * 0.016), head = o.rivet ? rivets(big, 0.026, 0.0038, 0.011) : 0;
  const wear = clamp(rub * 0.6 * o.worn + step(0.6, 0.85, n) * o.worn * 0.75 + step(0.62, 0.85, streak) * o.worn * 0.35);
  let c = times(rgb(paint), 1 + (big.id - 0.5) * o.spread + (cut ? (small.id - 0.5) * o.spread * 0.6 : 0));
  if (o.tint && big.id > 0.86) c = lerp(c, rgb(o.tint), 0.75);
  c = lerp(c, rgb(bare), wear);
  const grime = clamp((1 - step(0, 0.012, big.edge)) * 0.16 + step(0.45, 0.8, 1 - n) * 0.2 + (fine - 0.5) * 0.18);
  c = times(c, (1 - grime) * (1 - seam * 0.55) * (1 - thin * 0.22) * (1 + head * 0.16));
  return { c, h: 0.5 - seam * 0.32 - thin * 0.12 + head * 0.28 + (big.id - 0.5) * 0.16 + (fine - 0.5) * 0.05, r: clamp(o.r + (n - 0.5) * 0.24 + grime * 0.2 - rub * 0.08), m: clamp(o.m + wear * 0.35 - grime * 0.2) };
};
/** Machinery: boxes, pipes and slots, dark. */
const works = (base: number, s: number, r: number, m: number): Cell => (u, v) => {
  const a = plates(u, v, 6, 5, s), b = plates(u, v, 18, 11, s + 7), pipe = a.id > 0.66, k = wrap(v * 36), tube = Math.sqrt(Math.max(0, 1 - (k * 2 - 1) ** 2)), slot = a.id < 0.28 ? step(0.35, 0.5, Math.abs(wrap(u * 48) - 0.5) * 2) : 1, n = fbm(u, v, 6, s + 2);
  const gap = 1 - step(0.002, 0.006, a.edge), h = pipe ? 0.35 + tube * 0.45 : a.id < 0.28 ? 0.25 + slot * 0.25 : 0.4 + b.id * 0.4 - (1 - step(0.001, 0.004, b.edge)) * 0.3;
  return { c: times(rgb(base), (0.55 + h * 0.9) * (1 - gap * 0.6) * (0.8 + n * 0.4)), h: h - gap * 0.4, r: clamp(r + (n - 0.5) * 0.3), m };
};
/** A machine's ribbed casing, ribs running up `v`. */
const ribs = (base: number, s: number): Cell => (u, v) => {
  const k = Math.abs(wrap(u * 12) - 0.5) * 2, rib = step(0.62, 0.78, k), band = 1 - step(0.012, 0.02, Math.abs(wrap(v * 3) - 0.5) / 3), n = fbm(u, v, 6, s), h = 0.35 + Math.max(rib * 0.4, band * 0.5), foot = step(0.45, 0.62, k) * (1 - rib);
  return { c: times(rgb(base), (0.78 + h * 0.4) * (1 - foot * 0.35) * (0.86 + n * 0.28)), h, r: clamp(0.5 + (n - 0.5) * 0.3), m: 0.28 };
};
const hazard: Cell = (u, v) => { const n = fbm(u, v, 6, 81), on = wrap((u + v) * 6) < 0.5, w = step(0.55, 0.8, n) * 0.7; return { c: times(lerp(on ? rgb(0xc99a2e) : rgb(0x26221e), rgb(0x6b5140), w), 0.8 + fbm(u, v, 24, 82) * 0.4), h: 0.5 - w * 0.1, r: 0.7, m: 0.1 + w * 0.3 }; };
const soot: Cell = (u, v) => { const n = fbm(u, v, 4, 91), f = fbm(u, v, 3, 92, 30); return { c: lerp(rgb(0x191614), rgb(0x5b4c40), clamp(n * 0.8 + f * 0.4 - 0.25)), h: 0.4 + n * 0.2, r: 0.92, m: 0.1 }; };

const FLEET: Cell[] = [
  plating(0xb7bfcb, 0x7c828b, { rows: 5, cols: 3, s: 1, worn: 0.55, spread: 0.16, r: 0.52, m: 0.25 }), plating(0xb0b8c4, 0x757b85, { rows: 7, cols: 4, s: 21, worn: 0.8, spread: 0.2, r: 0.56, m: 0.25, tint: 0x8f98a6 }),
  plating(0x9ca5b2, 0x676d77, { rows: 4, cols: 4, s: 33, worn: 0.6, spread: 0.18, r: 0.56, m: 0.22 }), works(0x4a525e, 44, 0.58, 0.4),
  plating(0x224ca0, 0x7f8896, { rows: 2, cols: 1, s: 51, worn: 0.75, spread: 0.12, r: 0.48, m: 0.18 }), plating(0xdfe3e9, 0x8b919a, { rows: 4, cols: 2, s: 61, worn: 0.5, spread: 0.08, r: 0.48, m: 0.12 }), ribs(0x9ca5b2, 70), works(0x3a414c, 77, 0.6, 0.45),
  plating(0x804c2c, 0x4a4039, { rows: 3, cols: 2, s: 101, worn: 0.8, spread: 0.2, r: 0.8, m: 0.2, rivet: true, tint: 0x6a635a }), plating(0x744426, 0x40352d, { rows: 4, cols: 2, s: 121, worn: 0.95, spread: 0.22, r: 0.82, m: 0.2, rivet: true, tint: 0x6a5a4c }),
  plating(0xb4803a, 0x5f452c, { rows: 2, cols: 2, s: 131, worn: 0.8, spread: 0.18, r: 0.7, m: 0.18, rivet: true }), works(0x40372f, 141, 0.76, 0.35),
  plating(0x6a635a, 0x4d3a2c, { rows: 4, cols: 3, s: 151, worn: 0.85, spread: 0.24, r: 0.72, m: 0.28, rivet: true }), plating(0x932418, 0x54382a, { rows: 3, cols: 3, s: 161, worn: 0.95, spread: 0.14, r: 0.64, m: 0.18 }), hazard, soot,
];

// --- creature surfaces: greys that multiply the colour a model already has, so its palette stays its own ---------------
const grey = (k: number, warm = 0): [number, number, number] => [clamp(k + warm), clamp(k), clamp(k - warm)];
const cloth = (folds: number, s: number, deep: number): Cell => (u, v) => {
  const bend = (noise(u, v, 4, 3, s) - 0.5) * 0.05, k = wrap((u + bend) * folds), fold = Math.sin(k * Math.PI) ** 0.7, weave = (Math.sin(u * 150 * Math.PI * 2) * Math.sin(v * 150 * Math.PI * 2)) * 0.5, n = fbm(u, v, 5, s + 2), hem = 1 - step(0.01, 0.018, Math.abs(v - 0.06));
  return { c: grey(mix(1 - deep, 1, fold) * (0.84 + n * 0.26) + weave * 0.03 - hem * 0.18, (n - 0.5) * 0.05), h: fold * 0.75 + weave * 0.05 + n * 0.1, r: 0.82, m: 0 };
};
const horn = (rings: number, s: number): Cell => (u, v) => { const n = fbm(u, v, 3, s, 30), k = wrap(v * rings + (noise(u, v, 6, 6, s) - 0.5) * 0.5), ring = step(0, 0.25, k) * (1 - step(0.8, 1, k)); return { c: grey(0.62 + ring * 0.25 + n * 0.22, 0.03), h: ring * 0.6 + n * 0.3, r: 0.42 + n * 0.2, m: 0 }; };
const pebble = (f: number, s: number, soft: number): Cell => (u, v) => {
  let a = 9, b = 9; const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y);
  for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const P = (((i + p) % f) + f) % f, Q = (((j + q) % f) + f) % f, d = Math.hypot(i + p + 0.15 + hash(P, Q, s) * 0.7 - x, j + q + 0.15 + hash(P, Q, s + 1) * 0.7 - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  const dome = step(0, soft, b - a), n = fbm(u, v, 4, s + 2); return { c: grey(0.58 + dome * 0.3 + n * 0.16, 0.01), h: dome * 0.8 + n * 0.15, r: 0.55 + (1 - dome) * 0.3, m: 0 };
};
const grain = (f: number, s: number, deep: number): Cell => (u, v) => { const n = fbm(u, v, 3, s, f), c = step(0.35, 0.6, n); return { c: grey(1 - deep + c * deep + (n - 0.5) * 0.2, 0.04), h: c * 0.8, r: 0.86, m: 0 }; };
const enamel: Cell = (u, v) => { const n = fbm(u, v, 6, 301), k = Math.hypot(u - 0.5, v - 0.5), ring = 1 - step(0.004, 0.012, Math.abs(k - 0.42)), ray = Math.abs(wrap((Math.atan2(v - 0.5, u - 0.5) / Math.PI) * 8) - 0.5); return { c: grey(0.82 + n * 0.2 - ring * 0.3 - (ray < 0.05 && k < 0.42 && k > 0.12 ? 0.12 : 0), 0.03), h: 0.5 - ring * 0.4 + n * 0.1, r: 0.35 + n * 0.25, m: 0.15 }; };
const metal: Cell = (u, v) => { const p = plates(u, v, 3, 3, 311), n = fbm(u, v, 5, 312), seam = 1 - step(0.002, 0.007, p.edge), head = rivets(p, 0.05, 0.008, 0.024); return { c: grey((0.78 + n * 0.3) * (1 - seam * 0.6) + head * 0.12), h: 0.5 - seam * 0.4 + head * 0.35, r: 0.4 + n * 0.3, m: 0.5 }; };
const veins: Cell = (u, v) => { const k = wrap(u * 3 + (noise(u, v, 5, 5, 321) - 0.5) * 0.6), d = Math.abs(k - 0.5), vein = 1 - step(0.02, 0.08, d), n = fbm(u, v, 6, 322); return { c: grey(0.86 - vein * 0.3 + (n - 0.5) * 0.2, 0.03), h: 0.3 + vein * 0.5 + n * 0.1, r: 0.6, m: 0 }; };
const MYTHIC: Cell[] = [cloth(9, 201, 0.5), cloth(4, 211, 0.32), enamel, horn(9, 221), pebble(14, 231, 0.32), grain(9, 241, 0.3), metal, grain(26, 251, 0.45), grain(12, 261, 0.7), pebble(6, 271, 0.2), horn(4, 281), horn(16, 291), horn(2, 296), veins, pebble(30, 331, 0.5), cloth(16, 341, 0.6)];

export const SHEETS = {
  fleet: { px: 2048, bump: 5, cells: FLEET, names: ["navy plate", "navy plate, worn", "grey plate", "machinery", "blue paint", "white trim", "ribbed casing", "vents and pipes", "rust plate", "rust plate, patched", "ochre tank", "iron girder", "salvage plate", "red paint", "hazard stripe", "soot"] },
  mythic: { px: 1024, bump: 3, cells: MYTHIC, names: ["pleated cloth", "heavy cloth", "enamel", "horn", "pebbled hide", "wisps", "riveted metal", "wood", "bark", "stone", "beak", "hoof", "tooth", "membrane", "moss", "rope"] },
} as const;

if (import.meta.main) {
  const only = process.argv[2], out = `${import.meta.dir}/out`; mkdirSync(out, { recursive: true });
  for (const [id, s] of Object.entries(SHEETS)) if (!only || only === id) {
    const N = s.px, C = N / 4, colour = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4), rough = new Uint8Array(N * N * 4), byte = (x: number) => Math.round(clamp(x) * 255);
    s.cells.forEach((cell, n) => {
      const hs = new Float32Array(C * C), at = (x: number) => wrap(((x + 0.5) / C - BORDER) / (1 - 2 * BORDER)), X = (n % 4) * C, Y = Math.floor(n / 4) * C;
      for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const t = cell(at(x), at(y)), o = ((Y + y) * N + X + x) * 4; hs[y * C + x] = t.h; colour.set([byte(t.c[0]), byte(t.c[1]), byte(t.c[2]), 255], o); rough.set([255, byte(t.r), byte(t.m), 255], o); }
      for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const h = (a: number, b: number) => hs[clamp(b, 0, C - 1) * C + clamp(a, 0, C - 1)]!, dx = (h(x - 1, y) - h(x + 1, y)) * s.bump, dy = (h(x, y - 1) - h(x, y + 1)) * s.bump, l = Math.hypot(dx, dy, 1); normal.set([byte(dx / l / 2 + 0.5), byte(dy / l / 2 + 0.5), byte(1 / l / 2 + 0.5), 255], ((Y + y) * N + X + x) * 4); }
    });
    const doc = new Document(), tex: ReturnType<Document["createTexture"]>[] = [], mat = doc.createMaterial();
    for (const [kind, px] of [["colour", colour], ["normal", normal], ["rough", rough]] as const) { const png = await encodePng(px.filter((_, i) => i % 4 !== 3), N, N); await Bun.write(`${out}/${id}.${kind}.png`, png); tex.push(doc.createTexture(kind).setImage(png).setMimeType("image/png")); }
    mat.setBaseColorTexture(tex[0]!).setNormalTexture(tex[1]!).setMetallicRoughnessTexture(tex[2]!);
    const log = console.log; console.log = () => {}; await doc.transform(...textures()); console.log = log;
    for (const t of tex) { await Bun.write(`${out}/${id}.${t.getName()}.ktx2`, t.getImage()!); console.log(id, t.getName(), t.getMimeType(), Math.round(t.getImage()!.length / 1024), "KB"); }
  }
}
