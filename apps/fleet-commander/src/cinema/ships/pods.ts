// What stands behind a Liberation bell: the housing of a stolen drive, and the long bodies that carry fuel to it. The
// owner's word: nothing round and fat. Hard edges, flat faces, bolted together, the sort of thing a yard can weld up.
import { type Kit, type P, type Quad, type Solid, add as V, away, mix, on, push, sub4 } from "./kit.ts";
import { type Hide, bar, hide, ibeam, pipes } from "./graft.ts";
import { radiator, rib } from "./parts.ts";

/** Which of the designs is worn. Three until the owner picks one. */
export const ENGINE: { look: "block" | "rack" | "slice" } = { look: "block" };

/** A body lying along x, from its foot `x0` to its head `x1`, its middle at (`y`, `z`). `head`: how much of it narrows to a blunt end. `out`: the side it shows the world. */
export type Body = { x0: number; x1: number; y: number; z: number; h: number; w: number; head?: number; out?: 1 | -1; coat?: Solid; feet?: boolean };
const COATS: readonly Solid[] = ["band", "haze", "olive", "armour", "primer"];

/** A flange: a square frame standing proud round the body, with a row of bolts on its face. */
function flange(k: Kit, x: number, b: Body, grow: number, long: number, cut: number, coat: Solid = "frame") {
  k.hull([rib(x - long / 2, b.y, b.z, b.w + grow, b.h + grow, cut, cut), rib(x + long / 2, b.y, b.z, b.w + grow, b.h + grow, cut, cut)], (q) => k.quad(coat, q)); // its ends close themselves
  k.small(() => { const n = 5; for (const s of [1, -1]) for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * 0.84; for (const [y, z] of [[b.y + t * b.h, b.z + (s * (b.w + grow)) / 2], [b.y + (s * (b.h + grow)) / 2, b.z + t * b.w]] as const) { const up = y === b.y + t * b.h ? [0, 0, s] as P : [0, s, 0] as P; k.tube("metal", [x, y, z], V([x, y, z], up, 2.2), long * 0.2, long * 0.2, 6, true); } } });
}
/** Cooling fins cast into a face, along the body: deep plates with dark between them. */
function fins(k: Kit, q: Quad, pitch: number, deep: number) {
  const f = k.frame(q), n = Math.max(3, Math.round(f.h / pitch)); k.quad("dark", q);
  for (let i = 0; i < n; i++) { const v = (i + 0.5) / n; k.hot(0.08, () => bar(k, V(on(q, 0.03, v), f.n, deep), V(on(q, 0.97, v), f.n, deep), f.h / n * 0.34, deep, i % 5 === 1 ? "metal" : "dark", f.n, 0.3)); }
  for (const u of [0.2, 0.5, 0.8]) bar(k, V(on(q, u, 0.02), f.n, deep * 1.12), V(on(q, u, 0.98), f.n, deep * 1.12), pitch * 0.5, deep * 0.5, "frame", f.n, 0.3); // tie bars across them
}

/** One: cast and bolted, like a ship's diesel. Square blocks between flanges, every other one finned, a stepped blunt head. */
function block(k: Kit, b: Body) {
  const m = Math.min(b.h, b.w), cut = m * 0.13, L = b.x1 - b.x0, head = b.head ?? 0, end = b.x1 - head, n = Math.max(1, Math.round((end - b.x0) / (m * 0.62))), d = (end - b.x0) / n, o: Hide = { size: [m * 0.5, m * 0.3], over: 5200, gaps: 0.012, coat: b.coat ?? "band" };
  for (let i = 0; i < n; i++) { const a = b.x0 + i * d, e = a + d, c: Solid = i % 3 === 2 ? "armour" : o.coat!;
    k.hull([rib(a, b.y, b.z, b.w, b.h, cut, cut), rib(e, b.y, b.z, b.w, b.h, cut, cut)], (q, _, j) => { const side = j === 2 || j === 6; if (side && i % 2 === (n > 2 ? 1 : 0)) fins(k, sub4(q, 0.04, 0.96, 0, 1), m * 0.062, m * 0.055); else hide(k, q, { ...o, coat: c, ...(j % 2 ? { over: 1e9, size: [m * 0.7, m * 0.3] as const } : {}) }); });
  }
  for (let i = 0; i <= n; i++) flange(k, b.x0 + i * d + (i ? (i === n ? -m * 0.035 : 0) : m * 0.035), b, m * 0.075, m * 0.07, cut * 1.1);
  if (head) { // Two steps down, not a nose: a square neck, and the filler block on the end of it.
    const w1 = b.w * 0.84, h1 = b.h * 0.84, mid = end + head * 0.56; k.hull([rib(end, b.y, b.z, w1, h1, cut, cut), rib(mid, b.y, b.z, w1 * 0.94, h1 * 0.94, cut, cut)], (q) => hide(k, q, { ...o, coat: "haze" }));
    flange(k, mid, { ...b, w: w1 * 0.94, h: h1 * 0.94 }, m * 0.05, m * 0.05, cut);
    k.hull([rib(mid, b.y, b.z, w1 * 0.66, h1 * 0.66, cut, cut), rib(b.x1, b.y, b.z, w1 * 0.6, h1 * 0.6, cut, cut)], (q) => hide(k, q, { ...o, coat: "armour" }));
  }
  // A square duct down the side it shows, from the head to the foot.
  const s = b.out ?? 1; k.block("dark", b.x0 + L * 0.42, b.y + b.h * 0.5 + m * 0.03, b.z + s * b.w * 0.3, L * 0.7, m * 0.1, m * 0.13, 0.8);
}

/** A steel fuel cell, pressed square, with ribs in its face and a strap round it. */
function cell(k: Kit, x: number, y: number, z: number, l: number, h: number, w: number, coat: Solid) {
  k.block(coat, x, y, z, l, h, w, 2); const n = Math.max(3, Math.round(l / 15)); for (let i = 0; i < n; i++) { const p = x + ((i + 0.5) / n - 0.5) * l * 0.9; k.block(coat, p, y, z, (l / n) * 0.42, h * 0.86, w + 3.4, 0.6); k.block(coat, p, y, z, (l / n) * 0.42, h + 3.4, w * 0.86, 0.6); }
  for (const e of [-0.3, 0.3]) k.block("frame", x + e * l, y, z, 4.5, h + 6, w + 6, 0.5);
}
/** Two: no skin at all. A square frame of beams with steel fuel cells racked in it, some gone. */
function rack(k: Kit, b: Body) {
  const m = Math.min(b.h, b.w), t = m * 0.12, head = b.head ?? 0, end = b.x1 - head * 0.5, n = Math.max(1, Math.round((end - b.x0) / (m * 0.72))), d = (end - b.x0) / n, c = (x: number, i: number, g = 1): P => [x, b.y + ([1, 1, -1, -1][i]! * (b.h - t) * g) / 2, b.z + ([1, -1, -1, 1][i]! * (b.w - t) * g) / 2];
  for (let i = 0; i < 4; i++) ibeam(k, c(b.x0, i), c(end, i), t, t, i % 2 ? "frame" : "armour");
  k.block("dark", b.x0 + (end - b.x0) / 2, b.y, b.z, end - b.x0 - 4, b.h * 0.24, b.w * 0.24, 1); // the spine they plug into
  for (let i = 0; i <= n; i++) { const x = b.x0 + i * d; for (let j = 0; j < 4; j++) bar(k, c(x, j), c(x, (j + 1) % 4), t * 0.8, t * 0.8, "frame", [1, 0, 0]); }
  const rows = b.h > 1.5 * b.w ? 3 : 2, cols = 2, gh = (b.h - t * 1.2) / rows, gw = (b.w - t * 1.2) / cols;
  for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const x = b.x0 + (i + 0.5) * d, y = b.y + ((r + 0.5) / rows - 0.5) * gh * rows, z = b.z + ((q + 0.5) / cols - 0.5) * gw * cols, roll = k.r(), coat = COATS[Math.floor(k.r() * COATS.length)]!;
    if (roll < 0.08 && n > 2) { pipes(k, [[x - d / 2, y, z], [x + d / 2, y, z]], 2, gh * 0.09, [0, 1, 0]); continue; } cell(k, x, y, z, d - t * 1.3, gh * 0.9, gw * 0.9 + t * 0.25, coat); }
  for (let i = 0; i < n; i += 2) for (const s of [1, -1]) { const p = c(b.x0 + i * d, s > 0 ? 0 : 1), q = c(b.x0 + (i + 1) * d, s > 0 ? 3 : 2); bar(k, V(p, [0, 0, s], t * 0.5), V(q, [0, 0, s], t * 0.5), t * 0.42, t * 0.5, "metal", [0, 0, s]); }
  if (head) { for (let j = 0; j < 4; j++) { bar(k, c(end, j), c(b.x1, j, 0.5), t * 0.9, t * 0.9, "armour"); bar(k, c(b.x1, j, 0.5), c(b.x1, (j + 1) % 4, 0.5), t * 0.8, t * 0.8, "frame", [1, 0, 0]); } k.block("primer", b.x1, b.y, b.z, t * 0.7, b.h * 0.46, b.w * 0.46, 1.4); k.block("armour", end + head * 0.22, b.y, b.z, head * 0.42, b.h * 0.42, b.w * 0.42, 2); }
}

/** Three: a whole slab of a navy ship, cut off with her engine still in it. Pale sloped armour, a sharp edge down each side, and the raw end where the torch went through. */
function slice(k: Kit, b: Body) {
  const m = Math.min(b.h, b.w), L = b.x1 - b.x0, g = (x: number) => { const t = Math.max(0, (x - (b.x1 - (b.head ?? 0) * 1.5)) / ((b.head ?? 0) * 1.5 || 1)); return 1 - t * 0.38; };
  const six = (x: number, lean = 0, s = 1): P[] => { const f = g(x) * s, a = (b.w / 2) * f, h = (b.h / 2) * f; return [[x - lean, b.y + h, b.z + a * 0.56], [x - lean, b.y + h, b.z - a * 0.56], [x - lean * 0.45, b.y - h * 0.06, b.z - a], [x, b.y - h, b.z - a * 0.68], [x, b.y - h, b.z + a * 0.68], [x - lean * 0.45, b.y - h * 0.06, b.z + a]]; };
  const lean = m * (b.head ? 0.42 : 0), n = Math.max(1, Math.round(L / (m * 1.25))), at = Array.from({ length: n + 1 }, (_, i) => b.x0 + (L * i) / n), neat = { size: [m * 0.34, m * 0.24] as const, thick: [1, 2.2] as const, gap: 0.5, bevel: 0.4, open: 0.01 };
  k.hull(at.map((x, i) => six(x, i === n ? lean : 0)), (q, i, j) => {
    if (j === 0 || j === 3) hide(k, q, { size: [m * 0.6, m * 0.36], over: 6000, coat: j ? "armour" : "haze" }); else { k.lay(q, { ...neat, coat: "haze" }); if (i === 0 && (j === 1 || j === 5) && L > m) radiator(k, push(sub4(q, 0.14, 0.86, 0.16, 0.84), 2.4), Math.max(4, Math.round((L / n) / 24)), 0.35); }
  });
  // The hard edge she was welded along, both sides; a belt of navy blue; a rough patch or two over where she was hit.
  for (const s of [1, -1] as const) for (let i = 0; i < n; i++) { const p = six(at[i]!)[s > 0 ? 5 : 2]!, q = six(at[i + 1]!, i + 1 === n ? lean : 0)[s > 0 ? 5 : 2]!; bar(k, V(p, [0, 0, s], 3), V(q, [0, 0, s], 3), 9, m * 0.11, i % 2 ? "armour" : "frame", [0, 1, 0]); }
  for (let i = 0; i < n; i++) { const s = b.out ?? 1, a = six(at[i]!), e = six(at[i + 1]!, i + 1 === n ? lean : 0), q = away([a[s > 0 ? 5 : 2]!, e[s > 0 ? 5 : 2]!, e[s > 0 ? 4 : 3]!, a[s > 0 ? 4 : 3]!], [mix(a[0]!, e[0]!, 0.5)[0], b.y, b.z]); hide(k, push(sub4(q, 0.18 + k.r() * 0.2, 0.7 + k.r() * 0.2, 0.2, 0.82), 3), { coat: i % 2 ? "primer" : "olive", over: 1e9, size: [m * 0.4, m * 0.3] }); }
  // The raw end: her floors and frames, cut through, with the dark behind them.
  if (b.head) { const e = six(b.x1, lean), c: P = [b.x1 - lean * 0.6, b.y, b.z], edge = (i: number, r: number) => V(mix(c, e[i]!, r), [1, 0, 0], 2);
    for (let i = 0; i < 6; i++) bar(k, edge(i, 1), edge((i + 1) % 6, 1), 5, 5, "armour", [1, 0, 0], 0.4);
    for (const v of [0.3, 0.62]) bar(k, V(mix(e[0]!, e[4]!, v), [1, 0, 0], 2), V(mix(e[1]!, e[3]!, v), [1, 0, 0], 2), 4, 9, "metal", [1, 0, 0], 0.2); for (const u of [0.28, 0.72]) bar(k, V(mix(e[0]!, e[1]!, u), [1, 0, 0], 2), V(mix(e[4]!, e[3]!, u), [1, 0, 0], 2), 4, 8, "frame", [1, 0, 0], 0.2); }
}

export function body(k: Kit, b: Body) { ({ block, rack, slice })[ENGINE.look](k, b); }

/** The housing of a stolen drive: the same three ways, short, with nothing on its foot where the bell comes out. */
export function housing(k: Kit, a: number, l: number, y: number, z: number, h: number, w: number) {
  const m = Math.min(h, w), b: Body = { x0: a, x1: a + l, y, z, h, w, coat: "haze" };
  k.hot(0.15, () => {
    if (ENGINE.look === "rack") { const s = m * 0.13; k.block("dark", a + l / 2, y, z, l * 0.92, h * 0.7, w * 0.7, 2); for (const e of [1, -1]) { const q = away([[a + l * 0.12, y - h * 0.3, z + e * w * 0.35], [a + l * 0.88, y - h * 0.3, z + e * w * 0.35], [a + l * 0.88, y + h * 0.3, z + e * w * 0.35], [a + l * 0.12, y + h * 0.3, z + e * w * 0.35]], [a + l / 2, y, z]); k.works(q, 0.8, m * 0.12, m * 0.14); }
      for (const sy of [1, -1]) for (const sz of [1, -1]) ibeam(k, [a, y + sy * (h - s) / 2, z + sz * (w - s) / 2], [a + l, y + sy * (h - s) / 2, z + sz * (w - s) / 2], s, s, "frame"); for (const x of [a + s / 2, a + l - s / 2]) { for (const e of [1, -1]) { bar(k, [x, y + e * (h - s) / 2, z - w / 2], [x, y + e * (h - s) / 2, z + w / 2], s, s, "armour", [1, 0, 0]); bar(k, [x, y - h / 2, z + e * (w - s) / 2], [x, y + h / 2, z + e * (w - s) / 2], s, s, "armour", [1, 0, 0]); } } }
    else (ENGINE.look === "slice" ? slice : block)(k, b);
    // The plate the bell is bolted to.
    k.block("frame", a - m * 0.03, y, z, m * 0.09, h * 0.94, w * 0.94, 1.6);
  });
}
/** Somewhere flat to paint a mark: on an open frame, a plate hung on it. */
export const board = (k: Kit, x: number, y: number, z: number, s: number, coat: Solid = "haze") => { if (ENGINE.look === "rack") k.block(coat, x, y, z, s, s, 3, 0.6); };
