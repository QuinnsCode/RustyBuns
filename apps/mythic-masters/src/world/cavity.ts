// The hollow a cave or a dungeon is (caves.ts, locks.ts): one field over its whole box, below 0 in the air and above 0 in
// the rock, so its walls, roof, tunnels and ledge are one skin with no gap in it. The rooms and tunnels you walk are cut
// a little wider than their floors, and the ground runs on past where you can go, up a bank: that is where the
// formations stand (formations.ts). Pure numbers: no three.js, no DOM. cave-view.ts draws it and lights it.
import { alongTunnel, chamberFloor, OUT_Z, type Chamber, type Rock, type Tunnel } from "./caves.ts";

/** Metres between the field's samples. */
export const GRID = 0.62;
/** How a region's rock is cut. */
export interface Cut {
  /** How far the walls wander, metres. */
  rough: number;
  /** Shelves in the walls, as layered rock breaks: how deep, metres. */
  beds: number;
  /** Its tunnels are this many times as tall as they need be (a slot canyon). */
  slot: number;
  /** A hole in the roof of the great room and of the second chamber. */
  hole: boolean;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cell = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise at a spot, 0 to 1. */
export function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h);
  const row = (b: number, c: number) => { const p = cell(i, j + b, k + c); return p + (cell(i + 1, j + b, k + c) - p) * u; };
  const a = row(0, 0), b = row(0, 1), c = a + (row(1, 0) - a) * v, d = b + (row(1, 1) - b) * v;
  return c + (d - c) * w;
}
/** How far the hollow goes on past the floor you can walk: the bank the formations stand on. */
export const bankOf = (h: Chamber, doors: boolean) => (h.great ? h.r * 0.5 : doors ? 0.8 : 1.2);
/** The chambers with a hole in the roof: the great room and the second one, or the sunlit rooms of the canyon's dungeon. */
export const holesOf = (c: Rock, cut: Cut) => (!cut.hole ? [] : c.chambers.some((h) => h.great) ? c.chambers.filter((h, i) => h.great || i === 1) : c.n === 6 ? c.chambers.slice(1, 5) : []);
export const HOLE_R = 1.5;

export interface Cavity {
  /** Below 0 in the air, above it in the rock; about metres to the wall. */
  at(x: number, y: number, z: number): number;
  /** The ground at (x, z), the bank past the walkable floor too. */
  ground(x: number, z: number): number;
  /** The rock over (x, z), looking up from height `from`. */
  roof(x: number, z: number, from: number): number;
  field: Float32Array;
  size: [number, number, number];
  from: [number, number, number];
}

/** The highest floor of every chamber and tunnel at (x, z), `pad` past their edges, bar the ledge. */
export function drawnFloor(c: Rock, x: number, z: number, pad: number): number | undefined {
  let y: number | undefined;
  for (const h of c.chambers) if (Math.hypot(x - h.x, z - h.z) < h.r + pad) { const f = chamberFloor(h, x, z); if (y === undefined || f > y) y = f; }
  for (const t of c.tunnels) {
    if (t.kind === "drop") continue;
    const a = alongTunnel(t, x, z);
    if (a.off < t.w / 2 + pad && (y === undefined || a.y > y)) y = a.y;
  }
  return y;
}

export function hollow(c: Rock, cut: Cut, doors = false): Cavity {
  const holes = new Set(holesOf(c, cut)), seed = c.n * 17.3, deep = c.chambers[c.chambers.length - 1]!, drops = c.tunnels.filter((t) => t.kind === "drop");
  const tall = (t: Tunnel) => t.h * (t.kind === "way" || t.kind === "mouth" ? cut.slot : 1);

  // --- its box
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const grow = (x: number, y: number, z: number, r: number, up: number) => { [x - r, y - 1.6, z - r].forEach((v, i) => { lo[i] = Math.min(lo[i]!, v); }); [x + r, y + up, z + r].forEach((v, i) => { hi[i] = Math.max(hi[i]!, v); }); };
  for (const h of c.chambers) grow(h.x, h.y, h.z, h.r + bankOf(h, doors) + cut.rough + 1.2, h.roof + (holes.has(h) ? 5 : 1.6));
  for (const t of c.tunnels) for (const p of t.pts) grow(p.x, p.y, p.z, t.w / 2 + 1.6, tall(t) + 1.6);
  hi[2] = OUT_Z + 1.4; // the mouth is open: the box stops in it
  const from = lo as [number, number, number], size = lo.map((v, i) => Math.ceil((hi[i]! - v) / GRID) + 1) as [number, number, number], [nx, ny, nz] = size;
  const field = new Float32Array(nx * ny * nz).fill(6);

  // --- each room and tunnel cut out of it, joined softly; each only where it reaches
  const carve = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, f: (x: number, y: number, z: number) => number) => {
    const a = (v: number, i: number) => Math.max(0, Math.floor((v - from[i]!) / GRID)), b = (v: number, i: number) => Math.min(size[i]! - 1, Math.ceil((v - from[i]!) / GRID));
    for (let k = a(z0, 2); k <= b(z1, 2); k++) for (let j = a(y0, 1); j <= b(y1, 1); j++) for (let i = a(x0, 0); i <= b(x1, 0); i++) {
      const at = (k * ny + j) * nx + i, was = field[at]!, d = f(from[0] + i * GRID, from[1] + j * GRID, from[2] + k * GRID), h = Math.max(0, 0.9 - Math.abs(was - d)) / 0.9;
      field[at] = Math.min(was, d) - h * h * 0.225;
    }
  };
  for (const h of c.chambers) {
    const R = h.r + bankOf(h, doors), M = R + cut.rough + 1.1, knee = h.great ? 0.2 : 0.42, crown = h.roof * (1 - knee), S = Math.min(R, crown);
    carve(h.x - M, h.x + M, h.y - 1.5, h.y + h.roof + 1.4, h.z - M, h.z + M, (x, y, z) => {
      const a = Math.hypot(x - h.x, z - h.z) / R, b = Math.max(0, (y - h.y - h.roof * knee) / crown);
      return Math.max((Math.hypot(a, b) - 1) * S, h.y - 0.9 - y);
    });
    if (holes.has(h)) carve(h.x - 3, h.x + 3, h.y + h.roof * 0.7, h.y + h.roof + 6, h.z - 3, h.z + 3, (x, y, z) => Math.hypot(x - h.x, z - h.z) - HOLE_R - 0.35 * (noise(x, y * 0.5, z) - 0.5) - Math.max(0, h.y + h.roof + 0.5 - y) * 0.5);
  }
  for (const t of c.tunnels) {
    const half = t.w / 2 + (t.kind === "squeeze" ? 0.2 : 0.35), up = tall(t), under = t.kind === "drop" ? 0.16 : 0.9;
    for (let i = 1; i < t.pts.length; i++) {
      const a = t.pts[i - 1]!, b = t.pts[i]!, line: Tunnel = { ...t, pts: [a, b] }, M = half + 1;
      carve(Math.min(a.x, b.x) - M, Math.max(a.x, b.x) + M, Math.min(a.y, b.y) - 1.2, Math.max(a.y, b.y) + up + 1, Math.min(a.z, b.z) - M, Math.max(a.z, b.z) + M, (x, y, z) => {
        const s = alongTunnel(line, x, z), over = (y - s.y - up * 0.5) / (up * 0.5);
        return Math.max((Math.hypot(s.off / half, Math.max(0, over)) - 1) * half, s.y - under - y);
      });
    }
  }

  // --- the wander of the walls, less where you brush past them; then the ledge put back, a shelf out into the great room
  const ground = (x: number, z: number): number => {
    const on = drawnFloor(c, x, z, 0.3);
    if (on !== undefined) return on;
    let sum = 0, all = 0;
    const count = (y: number, off: number, bank: number, rise: number) => { const w = Math.exp(-off * 2.4); sum += w * (y + rise * smooth(0.2, bank, off) + (noise(x * 0.7, 3, z * 0.7) - 0.4) * 0.7 * smooth(0.2, 1.4, off)); all += w; };
    for (const h of c.chambers) count(h.y, Math.hypot(x - h.x, z - h.z) - h.r, bankOf(h, doors), h.great ? 1.5 : 0.5);
    for (const t of c.tunnels) if (t.kind !== "drop") { const a = alongTunnel(t, x, z); count(a.y, a.off - t.w / 2, 1, 0.3); }
    let y = all > 1e-12 ? sum / all : deep.y;
    for (const t of drops) { const a = alongTunnel(t, x, z); if (a.off < t.w / 2 + 1) y = Math.min(y, a.y - 0.4); }
    return y;
  };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = from[0] + i * GRID, z = from[2] + k * GRID;
    let floor: number | undefined;
    for (let j = 0; j < ny; j++) {
      const at = (k * ny + j) * nx + i, f = field[at]!;
      if (f > 2.2 || f < -2.4) continue;
      const y = from[1] + j * GRID;
      floor ??= ground(x, z);
      const free = smooth(1.8, 5, y - floor), big = noise(x * 0.23 + seed, y * 0.2, z * 0.23) * 2 - 1, mid = noise(x * 0.62, y * 0.5 + seed, z * 0.62) * 2 - 1;
      const n = cut.rough * (0.35 + 0.65 * free) * (big * 1.15 + mid * 0.45), shelf = cut.beds * (((((y + big * 0.6) / 0.95) % 1) + 1) % 1 - 0.5) * (0.5 + 0.5 * free);
      field[at] = f + Math.max(-1.4, Math.min(0.22 + 1.6 * free, n + shelf));
    }
  }
  // however the walls wander, the way you walk stays open: from under your feet to over your head, along every tunnel and
  // over every room's floor. The squeeze stays low; it never closes.
  const open = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, f: (x: number, y: number, z: number) => number) => {
    const a = (v: number, i: number) => Math.max(0, Math.floor((v - from[i]!) / GRID)), b = (v: number, i: number) => Math.min(size[i]! - 1, Math.ceil((v - from[i]!) / GRID));
    for (let k = a(z0, 2); k <= b(z1, 2); k++) for (let j = a(y0, 1); j <= b(y1, 1); j++) for (let i = a(x0, 0); i <= b(x1, 0); i++) { const at = (k * ny + j) * nx + i; field[at] = Math.min(field[at]!, f(from[0] + i * GRID, from[1] + j * GRID, from[2] + k * GRID)); }
  };
  for (const h of c.chambers) open(h.x - h.r, h.x + h.r, h.y - 1, h.y + 2.1, h.z - h.r, h.z + h.r, (x, y, z) => Math.max(Math.hypot(x - h.x, z - h.z) - h.r + 0.1, y - h.y - 2.1));
  for (const t of c.tunnels) for (let i = 1; i < t.pts.length; i++) {
    const p = t.pts[i - 1]!, q = t.pts[i]!, line: Tunnel = { ...t, pts: [p, q] }, M = t.w / 2;
    open(Math.min(p.x, q.x) - M, Math.max(p.x, q.x) + M, Math.min(p.y, q.y) - 0.3, Math.max(p.y, q.y) + 1.8, Math.min(p.z, q.z) - M, Math.max(p.z, q.z) + M, (x, y, z) => { const s = alongTunnel(line, x, z); return Math.max(s.off - M + 0.05, y - s.y - 1.8, s.y - 0.3 - y); });
  }
  for (const t of drops) {
    const [a, b] = [t.pts[0]!, t.pts[t.pts.length - 1]!], M = t.w / 2 + 1.4;
    const x0 = Math.min(a.x, b.x) - M, x1 = Math.max(a.x, b.x) + M, z0 = Math.min(a.z, b.z) - M, z1 = Math.max(a.z, b.z) + M;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = from[0] + i * GRID, z = from[2] + k * GRID;
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      const s = alongTunnel(t, x, z), out = Math.hypot(x - deep.x, z - deep.z) - deep.r, top = s.y - 0.14, foot = top - 0.8 - 7 * Math.max(0, out - 0.1);
      if (out > bankOf(deep, doors) + 2) continue;
      for (let j = 0; j < ny; j++) { const y = from[1] + j * GRID, solid = Math.max(s.off - t.w / 2 - 0.1 - 0.4 * (noise(x, y, z) - 0.3), y - top, foot - y), at = (k * ny + j) * nx + i; field[at] = Math.max(field[at]!, -solid); }
    }
  }

  const at = (x: number, y: number, z: number): number => {
    const u = (x - from[0]) / GRID, v = (y - from[1]) / GRID, w = (z - from[2]) / GRID, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w);
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return k >= nz - 1 && v > 0 ? -1 : 6;
    const a = u - i, b = v - j, d = w - k, p = (k * ny + j) * nx + i, F = field, L = nx * ny;
    const c00 = F[p]! + (F[p + 1]! - F[p]!) * a, c10 = F[p + nx]! + (F[p + nx + 1]! - F[p + nx]!) * a, c01 = F[p + L]! + (F[p + L + 1]! - F[p + L]!) * a, c11 = F[p + L + nx]! + (F[p + L + nx + 1]! - F[p + L + nx]!) * a;
    return (c00 + (c10 - c00) * b) * (1 - d) + (c01 + (c11 - c01) * b) * d;
  };
  return {
    at, ground, field, size, from,
    roof(x, z, y0) { let y = y0; while (y < hi[1]! && at(x, y, z) < 0) y += 0.3; for (let i = 0; i < 5; i++) y += at(x, y, z) > 0 ? -0.3 / 2 ** (i + 1) : 0.3 / 2 ** (i + 1); return y; },
  };
}

/** The skin between the air and the rock (surface nets): a point in every cube of the field the skin goes through, and a
 *  square between each four round an edge it cuts, facing the air. */
export function skin(c: Cavity): { pos: Float32Array; normal: Float32Array; index: Uint32Array } {
  const [nx, ny, nz] = c.size, F = c.field, L = nx * ny, ids = new Int32Array(F.length).fill(-1), pos: number[] = [], normal: number[] = [], index: number[] = [];
  const EDGES = [0, 1, 0, 2, 0, 4, 1, 3, 1, 5, 2, 3, 2, 6, 3, 7, 4, 5, 4, 6, 5, 7, 6, 7], v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const p = (k * ny + j) * nx + i;
    let mask = 0;
    for (let e = 0; e < 8; e++) { v[e] = F[p + (e & 1) + (e & 2 ? nx : 0) + (e & 4 ? L : 0)]!; if (v[e]! < 0) mask |= 1 << e; }
    if (!mask || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (let e = 0; e < 24; e += 2) {
      const a = EDGES[e]!, b = EDGES[e + 1]!, va = v[a]!, vb = v[b]!;
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb), at = (bit: number) => (a & bit ? 1 : 0) + ((b & bit ? 1 : 0) - (a & bit ? 1 : 0)) * t;
      x += at(1); y += at(2); z += at(4); n++;
    }
    ids[p] = pos.length / 3;
    const X = c.from[0] + (i + x / n) * GRID, Y = c.from[1] + (j + y / n) * GRID, Z = c.from[2] + (k + z / n) * GRID;
    pos.push(X, Y, Z);
    // toward the air: down the field
    const gx = v[0]! + v[2]! + v[4]! + v[6]! - v[1]! - v[3]! - v[5]! - v[7]!, gy = v[0]! + v[1]! + v[4]! + v[5]! - v[2]! - v[3]! - v[6]! - v[7]!, gz = v[0]! + v[1]! + v[2]! + v[3]! - v[4]! - v[5]! - v[6]! - v[7]!, l = Math.hypot(gx, gy, gz) || 1;
    normal.push(gx / l, gy / l, gz / l);
  }
  const quad = (a: number, b: number, d: number, e: number, flip: boolean) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (flip) index.push(a, d, b, b, d, e); else index.push(a, b, d, b, e, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const p = (k * ny + j) * nx + i, air = F[p]! < 0;
    if (air !== F[p + 1]! < 0) quad(ids[p - nx - L]!, ids[p - L]!, ids[p - nx]!, ids[p]!, air);
    if (air !== F[p + nx]! < 0) quad(ids[p - 1 - L]!, ids[p - 1]!, ids[p - L]!, ids[p]!, air);
    if (air !== F[p + L]! < 0) quad(ids[p - 1 - nx]!, ids[p - nx]!, ids[p - 1]!, ids[p]!, air);
  }
  return { pos: new Float32Array(pos), normal: new Float32Array(normal), index: new Uint32Array(index) };
}
