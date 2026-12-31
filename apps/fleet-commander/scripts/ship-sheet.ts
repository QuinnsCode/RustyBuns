// Paints the sheet the plain hulls share (src/view/ship-sheet.ts), 4 x 4 cells, and writes public/ships/sheet/: colour,
// normal and metal (G rough, B metal), at 2048 px and 1024 px (a phone's).
//
// To put a painting on the ships: paint over art/ship-sheet/template.png (2048 x 2048, one surface a square) and save it as
// art/ship-sheet/painting.png. Each square's edges are faded into each other so it repeats, and its light and dark become
// its relief. A square left as the template has it keeps the paint in CELLS.
//
//   bun scripts/ship-sheet.ts              paint it (from apps/fleet-commander)
//   bun scripts/ship-sheet.ts --look <f>   also write what it painted, as one PNG
import { Document } from "@gltf-transform/core";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { rgba, textures } from "../../../scripts/bake.ts";
import { help } from "../../../scripts/help.ts";
import { encodePng } from "../../excalibrawl/src/engine/raster.ts";
import { BORDER, GRID, mapFile, MAPS, WIDTHS } from "../src/view/ship-sheet.ts";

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
  // (a touch up, so that with its grime a cell is as light as its paint alone)
  c = times(c, 1.1 * (1 - grime) * (1 - seam * 0.55) * (1 - thin * 0.22) * (1 + head * 0.16));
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


export const CELLS = [
  { name: "navy plate", paint: plating(0xb7bfcb, 0x7c828b, { rows: 5, cols: 3, s: 1, worn: 0.25, spread: 0.16, r: 0.52, m: 0.25 }) },
  { name: "navy plate, worn", paint: plating(0xb0b8c4, 0x757b85, { rows: 7, cols: 4, s: 21, worn: 0.4, spread: 0.2, r: 0.56, m: 0.25, tint: 0x8f98a6 }) },
  { name: "grey plate", paint: plating(0x9ca5b2, 0x676d77, { rows: 4, cols: 4, s: 33, worn: 0.3, spread: 0.18, r: 0.56, m: 0.22 }) },
  { name: "machinery", paint: works(0x4a525e, 44, 0.58, 0.4) },
  { name: "blue paint", paint: plating(0x224ca0, 0x7f8896, { rows: 2, cols: 1, s: 51, worn: 0.75, spread: 0.12, r: 0.48, m: 0.18 }) },
  { name: "white trim", paint: plating(0xdfe3e9, 0x8b919a, { rows: 4, cols: 2, s: 61, worn: 0.12, spread: 0.08, r: 0.48, m: 0.12 }) },
  { name: "ribbed casing", paint: ribs(0x9ca5b2, 70) },
  { name: "vents and pipes", paint: works(0x3a414c, 77, 0.6, 0.45) },
  { name: "rust plate", paint: plating(0x804c2c, 0x4a4039, { rows: 3, cols: 2, s: 101, worn: 0.8, spread: 0.2, r: 0.8, m: 0.2, rivet: true, tint: 0x6a635a }) },
  { name: "rust plate, patched", paint: plating(0x744426, 0x40352d, { rows: 4, cols: 2, s: 121, worn: 0.95, spread: 0.22, r: 0.82, m: 0.2, rivet: true, tint: 0x6a5a4c }) },
  { name: "ochre tank", paint: plating(0xb4803a, 0x5f452c, { rows: 2, cols: 2, s: 131, worn: 0.8, spread: 0.18, r: 0.7, m: 0.18, rivet: true }) },
  { name: "iron girder", paint: works(0x40372f, 141, 0.76, 0.35) },
  { name: "salvage plate", paint: plating(0x6a635a, 0x4d3a2c, { rows: 4, cols: 3, s: 151, worn: 0.85, spread: 0.24, r: 0.72, m: 0.28, rivet: true }) },
  { name: "red paint", paint: plating(0x932418, 0x54382a, { rows: 3, cols: 3, s: 161, worn: 0.95, spread: 0.14, r: 0.64, m: 0.18 }) },
  { name: "hazard stripe", paint: hazard },
  { name: "soot", paint: soot },
] as const satisfies readonly { name: string; paint: Cell }[];
export type CellName = (typeof CELLS)[number]["name"];

type Picture = Awaited<ReturnType<typeof rgba>>;
/** The share of a painted square that is faded into its far side. */
const FADE = 1 / 10;
/** A painted square as a surface: colour from the painting, relief from its light and dark, shine from the square it replaces. */
function painted(p: Picture, n: number, shine: Cell): Cell {
  const w = p.width / GRID, X = (n % GRID) * w, Y = Math.floor(n / GRID) * w, S = 1 - FADE;
  const px = (u: number, v: number): [number, number, number] => { const o = ((Y + Math.min(w - 1, Math.floor(v * w))) * p.width + X + Math.min(w - 1, Math.floor(u * w))) * 4; return [p.data[o]! / 255, p.data[o + 1]! / 255, p.data[o + 2]! / 255]; };
  const row = (x: number, v: number) => (x < FADE ? lerp(px(x + S, v), px(x, v), x / FADE) : px(x, v));
  return (u, v) => { const x = u * S, y = v * S, c = y < FADE ? lerp(row(x, y + S), row(x, y), y / FADE) : row(x, y), { r, m } = shine(u, v); return { c, h: c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, r, m }; };
}
/** Whether square `n` of the painting is more than the template's own lines and words. */
function touched(p: Picture, blank: Picture, n: number): boolean {
  const w = p.width / GRID, X = (n % GRID) * w, Y = Math.floor(n / GRID) * w, k = blank.width / p.width; let off = 0, all = 0;
  for (let y = 2; y < w; y += 4) for (let x = 2; x < w; x += 4) { const o = ((Y + y) * p.width + X + x) * 4, q = (Math.floor((Y + y) * k) * blank.width + Math.floor((X + x) * k)) * 4; all++; if (Math.abs(p.data[o]! - blank.data[q]!) + Math.abs(p.data[o + 1]! - blank.data[q + 1]!) + Math.abs(p.data[o + 2]! - blank.data[q + 2]!) > 24) off++; }
  return off > all * 0.05;
}

const BUMP = 5, byte = (x: number) => Math.round(clamp(x) * 255);
/** The three maps, RGB, `N` px wide. */
function paint(cells: readonly Cell[], N: number): Record<(typeof MAPS)[number], Uint8Array> {
  const C = N / GRID, out = { colour: new Uint8Array(N * N * 3), normal: new Uint8Array(N * N * 3), metal: new Uint8Array(N * N * 3) }, at = (x: number) => wrap(((x + 0.5) / C - BORDER) / (1 - 2 * BORDER));
  cells.forEach((cell, n) => {
    const hs = new Float32Array(C * C), X = (n % GRID) * C, Y = Math.floor(n / GRID) * C, h = (x: number, y: number) => hs[clamp(y, 0, C - 1) * C + clamp(x, 0, C - 1)]!;
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const t = cell(at(x), at(y)), o = ((Y + y) * N + X + x) * 3; hs[y * C + x] = t.h; out.colour.set(t.c.map(byte), o); out.metal.set([255, byte(t.r), byte(t.m)], o); }
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const dx = (h(x - 1, y) - h(x + 1, y)) * BUMP, dy = (h(x, y - 1) - h(x, y + 1)) * BUMP, l = Math.hypot(dx, dy, 1); out.normal.set([dx / l / 2 + 0.5, dy / l / 2 + 0.5, 1 / l / 2 + 0.5].map(byte), ((Y + y) * N + X + x) * 3); }
  });
  return out;
}
/** Half the width, each pixel the mean of four. */
const half = (px: Uint8Array, N: number) => { const M = N / 2, out = new Uint8Array(M * M * 3); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) for (let k = 0; k < 3; k++) { const o = (y * 2 * N + x * 2) * 3 + k; out[(y * M + x) * 3 + k] = Math.round((px[o]! + px[o + 3]! + px[o + N * 3]! + px[o + N * 3 + 3]!) / 4); } return out; };

if (import.meta.main) {
  help(import.meta.path);
  const app = join(import.meta.dir, ".."), art = (f: string) => join(app, "art/ship-sheet", f), read = async (f: string) => rgba(await Bun.file(art(f)).bytes());
  let cells: Cell[] = CELLS.map((c) => c.paint);
  if (existsSync(art("painting.png"))) {
    const p = await read("painting.png"), blank = await read("template.png");
    if (p.width !== p.height || p.width % GRID) throw new Error(`painting.png is ${p.width} x ${p.height}: it needs to be square, like template.png`);
    const on = cells.map((_, n) => touched(p, blank, n));
    cells = cells.map((c, n) => (on[n] ? painted(p, n, c) : c));
    console.log(`painted by hand: ${CELLS.filter((_, n) => on[n]).map((c) => c.name).join("; ") || "nothing yet"}`);
  }
  const big = paint(cells, WIDTHS.big), look = process.argv.indexOf("--look");
  if (look > 0) await Bun.write(process.argv[look + 1]!, await encodePng(big.colour, WIDTHS.big, WIDTHS.big));
  for (const px of [WIDTHS.big, WIDTHS.small]) {
    const doc = new Document(), mat = doc.createMaterial();
    const tex = await Promise.all(MAPS.map(async (m) => doc.createTexture(m).setMimeType("image/png").setImage(await encodePng(px === WIDTHS.big ? big[m] : half(big[m], WIDTHS.big), px, px))));
    mat.setBaseColorTexture(tex[0]!).setNormalTexture(tex[1]!).setMetallicRoughnessTexture(tex[2]!);
    const log = console.log; console.log = () => {};
    try { await doc.transform(...textures()); } finally { console.log = log; }
    for (const [i, m] of MAPS.entries()) await Bun.write(join(app, "public/ships/sheet", mapFile(m, px)), tex[i]!.getImage()!);
    console.log(`${px} px: ${Math.round(tex.reduce((n, t) => n + t.getImage()!.length, 0) / 1024)} KB`);
  }
}
