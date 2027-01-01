// What stands behind a Liberation bell: the housing of a stolen drive, and the long bodies that carry fuel to it. The
// owner's word: nothing round and fat. Hard edges, flat faces, bolted together, the sort of thing a yard can weld up.
import { type Kit, type P, type Quad, type Solid, add as V, on, sub4 } from "./kit.ts";
import { type Hide, bar, hide } from "./graft.ts";
import { rib } from "./parts.ts";

/** A body lying along x, from its foot `x0` to its head `x1`, its middle at (`y`, `z`). `head`: how much of it narrows to a blunt end. `out`: the side it shows the world. `bare`: no gun stands on it, so from very far off it can be one plain block. */
export type Body = { x0: number; x1: number; y: number; z: number; h: number; w: number; head?: number; out?: 1 | -1; coat?: Solid; bare?: boolean };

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

/** Cast and bolted, like a ship's diesel: square blocks between flanges, every other one finned, and a stepped blunt head. */
export function body(k: Kit, b: Body) {
  const m = Math.min(b.h, b.w), cut = m * 0.13, L = b.x1 - b.x0, head = b.head ?? 0, end = b.x1 - head, n = Math.max(1, Math.round((end - b.x0) / (m * 0.62))), d = (end - b.x0) / n, o: Hide = { size: [m * 0.5, m * 0.3], over: 5200, gaps: 0.012, coat: b.coat ?? "band" };
  if (!k.detail && b.bare) return k.hull([rib(b.x0, b.y, b.z, b.w, b.h, cut, cut), rib(end, b.y, b.z, b.w, b.h, cut, cut), ...(head ? [rib(b.x1, b.y, b.z, b.w * 0.6, b.h * 0.6, cut, cut)] : [])], (q) => k.quad(o.coat!, q));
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

/** The housing of a stolen drive: the same thing, short, with nothing on its foot where the bell comes out. */
export function housing(k: Kit, a: number, l: number, y: number, z: number, h: number, w: number) {
  k.hot(0.15, () => {
    body(k, { x0: a, x1: a + l, y, z, h, w, coat: "haze", bare: true });
    // The plate the bell is bolted to.
    k.block("frame", a - Math.min(h, w) * 0.03, y, z, Math.min(h, w) * 0.09, h * 0.94, w * 0.94, 1.6);
  });
}
