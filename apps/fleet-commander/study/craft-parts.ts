// What the small craft in the study are put together from, on the film ships' own bench (`src/cinema/ships`), so that they
// wear as the big ships do. A craft is drawn ten units to the metre: that puts a plate's worn edge, a seam and a fastener
// at the size they are on something a person can climb into. x to the nose, y up, z to starboard, her middle at 0.
import { type Kit, type P, type Quad, type Solid, add as V, away, mix, on, push, sub4 } from "../src/cinema/ships/kit.ts";
import { bar, hide, type ring } from "../src/cinema/ships/graft.ts";
import { chined, drive, rib } from "../src/cinema/ships/parts.ts";
import { hose } from "../src/cinema/ships/guns.ts";
import type { Works } from "../src/cinema/ships/specs.ts";

export type Mounted = { works: Works; size: number; at: P; yaw?: number; pitch?: number; under?: true };
export type Fire = readonly [x: number, y: number, z: number, r: number];
export type Idea = {
  /** "navy-fighter-1". */ id: string; side: "navy" | "rim"; role: "fighter" | "escort" | "bomber"; name: string;
  draw: (k: Kit) => void; guns?: readonly Mounted[]; /** Where its drives burn: each bell's lip. */ fires: readonly Fire[];
};

/** How a face is finished: the navy's plate, cut to fit, or whatever the Liberation had. */
export type Skin = { coat?: Solid; size?: readonly [number, number]; band?: number; open?: number; theirs?: boolean; over?: number };
/** The big ships' patchwork is a hand thick; what a craft can lift is a third of that. Laid on the same face drawn bigger, then shrunk with it. */
const THIN = 0.38;
function thin(k: Kit, q: Quad, f: (q: Quad) => void) { const was = k.unit, by = (p: P): P => [p[0] / THIN, p[1] / THIN, p[2] / THIN]; k.unit = was * THIN; k.at(0, 0, 0, () => f([by(q[0]), by(q[1]), by(q[2]), by(q[3])]), [0, 0, 0], THIN); k.unit = was; }
export function face(k: Kit, q: Quad, { coat = "armour", size = [19, 11], band = 0, open = 0, theirs = false, over = 900 }: Skin = {}) {
  if (theirs) thin(k, q, (p) => hide(k, p, { size: [size[0] / THIN, size[1] / THIN], coat, over: over / THIN / THIN, gaps: 0, beads: 0.3 }));
  else k.lay(q, { size, thick: [0.35, 0.8], gap: 0.3, bevel: 0.22, coat, band, open, cut: 0.2 });
}
/** A chined hull through stations of [x, half deck, top, half chine, chine, half keel, bottom]. `dress` may finish a face its own way: 0 deck, 1 and 2 port above and below, 3 keel, 4 and 5 starboard below and above. */
export type Station = readonly [x: number, tw: number, yt: number, cw: number, yc: number, bw: number, yb: number];
export function skin(k: Kit, at: readonly Station[], s: Skin = {}, dress?: (q: Quad, i: number, j: number) => boolean) {
  k.hull(at.map(([x, ...r]) => chined(x, r)), (q, i, j) => { if (!dress?.(q, i, j)) face(k, q, s); });
  for (const [e, d] of [[at[0]!, -1], [at[at.length - 1]!, 1]] as const) { const [x, tw, yt, cw, yc, bw, yb] = e, c: P = [x - d * 5, yc, 0]; if (Math.max(tw, cw) < 2.5) continue; face(k, away([[x, yc, -cw], [x, yc, cw], [x, yt, tw], [x, yt, -tw]], c), s); face(k, away([[x, yb, -bw], [x, yb, bw], [x, yc, cw], [x, yc, -cw]], c), s); }
}
/** A square body with its corners cut, through stations of [x, y, z, wide, high]. */
export function box(k: Kit, at: readonly (readonly [x: number, y: number, z: number, w: number, h: number])[], cut: number, s: Skin = {}, dress?: (q: Quad, i: number, j: number) => boolean) {
  const c = (w: number, h: number) => Math.min(cut, w * 0.3, h * 0.3); k.hull(at.map(([x, y, z, w, h]) => rib(x, y, z, w, h, c(w, h), c(w, h))), (q, i, j) => { if (dress?.(q, i, j)) return; face(k, q, s); });
  for (const [e, d] of [[at[0]!, -1], [at[at.length - 1]!, 1]] as const) { const [x, y, z, w, h] = e, a = w / 2 - c(w, h), b = h / 2; face(k, away([[x + d * 0.3, y - b, z - a], [x + d * 0.3, y - b, z + a], [x + d * 0.3, y + b, z + a], [x + d * 0.3, y + b, z - a]], [x - d * 9, y, z]), s); }
}
/** A blade: thin at its edges, thickest inboard. Its root's trailing and leading corners, then its tip's leading and trailing. */
export function blade(k: Kit, [a, b, c, d]: Quad, thick: number, s: Skin = {}, tip = 0.45, rim: Solid = "armour") {
  const q: Quad = [a, b, c, d], n = k.frame(q).n, e = 0.09, inner = sub4(q, e, 1 - e, 0, 1 - 0.03);
  for (const f of [1, -1]) {
    const top: Quad = [V(inner[0], n, f * thick / 2), V(inner[1], n, f * thick / 2), V(inner[2], n, f * thick * tip / 2), V(inner[3], n, f * thick * tip / 2)], under: P = V(on(q, 0.5, 0.5), n, -f * 50);
    face(k, away(top, under), s);
    for (const [i, j] of [[0, 3], [1, 2], [2, 3]] as const) k.quad(s.theirs ? "frame" : rim, away([q[i], q[j], top[j], top[i]], under));
  }
  k.quad("dark", away([V(a, n, -thick / 2), V(b, n, -thick / 2), V(b, n, thick / 2), V(a, n, thick / 2)], on(q, 0.5, 0.5)));
}
/** The hinge a blade folds on: knuckles on a pin from `a` to `b`, and the ram that swings it. */
export function hinge(k: Kit, a: P, b: P, r: number, n = 4) {
  k.tube("metal", a, b, r * 0.62, r * 0.62, 12, true);
  for (let i = 0; i < n; i++) k.tube(i % 2 ? "dark" : "armour", mix(a, b, (i + 0.08) / n), mix(a, b, (i + 0.92) / n), r, r, 16, true);
}
/** Glass in a steel frame: the studio skins "bay" as thick dark glass. */
export function pane(k: Kit, q: Quad, bars = 1, w = 0.9) {
  const f = k.frame(q); k.quad("bay", push(q, 0.1));
  const line = (a: P, b: P) => bar(k, V(a, f.n, 0.25), V(b, f.n, 0.25), w, 1.3, "dark", f.n, 0.2);
  for (let i = 0; i < 4; i++) line(q[i]!, q[(i + 1) % 4]!);
  for (let i = 1; i < bars; i++) line(on(q, i / bars, 0), on(q, i / bars, 1));
}
/** A cockpit: flat panes under an armoured roof. `x0` to `x1` along her, `y` its sill, `h` its height, `w` its width; `rake` how far the windscreen leans back. */
export function cab(k: Kit, o: { x0: number; x1: number; y: number; z?: number; h: number; w: number; rake: number; tail?: number; roof?: Solid; sill?: number; skin?: Skin }) {
  const { x0, x1, y, z = 0, h, w, rake, tail = h * 0.9, roof, sill = 0.24, skin: s = {} } = o, a = w / 2, r = a * 0.74, lo = y + h * sill, c: P = [(x0 + x1) / 2, y, z];
  const foot = (x: number, e: number): P => [x, y, z + e * a * 1.06], mid = (x: number, e: number): P => [x, lo, z + e * a], top = (x: number, e: number): P => [x, y + h, z + e * r];
  const lean = (h - h * sill) / h, X = { f0: x1, f1: x1 - rake * sill * 0.5, f2: x1 - rake, b0: x0, b1: x0 + tail * (1 - lean) * 0.5, b2: x0 + tail };
  for (const e of [1, -1]) { face(k, away([foot(X.b0, e), foot(X.f0, e), mid(X.f1, e), mid(X.b1, e)], c), s); pane(k, away([mid(X.b1 + (X.b2 - X.b1) * 0.55, e), mid(X.f1, e), top(X.f2, e), top(X.b2, e)], c), 2); face(k, away([mid(X.b1, e), mid(X.b1 + (X.b2 - X.b1) * 0.55, e), top(X.b2, e), top(X.b2 - 0.5, e)], c), s); }
  face(k, away([foot(X.f0, -1), foot(X.f0, 1), mid(X.f1, 1), mid(X.f1, -1)], c), s); pane(k, away([mid(X.f1, -1), mid(X.f1, 1), top(X.f2, 1), top(X.f2, -1)], c), 2);
  face(k, away([mid(X.b1, -1), mid(X.b1, 1), top(X.b2, 1), top(X.b2, -1)], c), s);
  // Who flies it: a seat, a harness, a helmet with its visor down, and a row of dials that lights them.
  const px = (X.f2 + X.b2) / 2 + 1, head = Math.min(2.5, w * 0.15), sit = y + h * 0.66; for (const e of w > 22 ? [-w * 0.2, w * 0.2] : [0]) { k.block("dark", px - 4, y + h * 0.42, z + e, 2.4, h * 0.8, head * 3.4, 0.5); k.block(s.theirs ? "olive" : "armour", px - 1, y + h * 0.28, z + e, 5, h * 0.42, head * 3.3, 1); k.lathe(s.theirs ? "band" : "armour", [px - 1, sit - head * 0.8, z + e], [0, 1, 0], [[0, head * 0.7], [head * 0.5, head], [head * 1.2, head * 0.98], [head * 1.8, head * 0.6], [head * 2, 0]], 18); k.block("dark", px + head * 0.62, sit + head * 0.2, z + e, head * 0.9, head * 0.8, head * 1.5, 0.5); }
  k.block("dark", X.f2 + 3, y + h * 0.3, z, 4, h * 0.5, w * 0.8, 0.4); k.ports([[X.f2 + 0.8, y + h * 0.36, z + w * 0.34], [X.f2 + 0.8, y + h * 0.36, z - w * 0.34], [X.f2 + 2, y + h * 0.52, z - w * 0.34], [X.f2 + 2, y + h * 0.52, z + w * 0.34]], 1, 1.2); k.block("dark", (x0 + x1) / 2, y + 0.4, z, (x1 - x0) * 0.8, 0.8, w * 0.8);
  const lid = away([top(X.b2 - 1, -1), top(X.f2 + 1, -1), top(X.f2 + 1, 1), top(X.b2 - 1, 1)], c); if (roof) k.slab(lid, 1.6, 1, { size: [20, 12], thick: [0.3, 0.7], gap: 0.3, bevel: 0.2, coat: roof, open: 0 }); else pane(k, lid, 1);
}
/** An engine as the navy builds them: a square pod, a flange, the bell. `x`: the bell's throat; `l`: how long the pod is ahead of it. */
export function pod(k: Kit, x: number, y: number, z: number, r: number, l: number, s: Skin = {}, w = r * 2.5, h = r * 2.5) {
  const a = x + r * 0.42; k.hot(0.12, () => box(k, [[a, y, z, w * 0.94, h * 0.94], [a + l * 0.24, y, z, w, h], [a + l, y, z, w, h]], Math.min(w, h) * 0.16, { size: [15, 9], ...s }));
  k.hot(0.3, () => { k.block("dark", a - r * 0.1, y, z, r * 0.24, h * 0.86, w * 0.86, 0.4); k.block("metal", a + l * 0.24, y, z, 1.4, h * 1.05, w * 1.05, 0.3); });
  drive(k, x, y, z, r);
}
export const lip = (x: number, y: number, z: number, r: number): Fire => [x - r * 1.75, y, z, r * 0.95];
/** A block of four small jets: what turns a craft where there is no air. */
export function jets(k: Kit, x: number, y: number, z: number, s = 1) {
  k.block("dark", x, y, z, 6 * s, 4.4 * s, 4.4 * s, 0.6 * s);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) k.lathe("burn", [x, y + a * 2.2 * s, z + b * 2.2 * s], [0, a, b], [[0, 0.8 * s], [2.2 * s, 1.5 * s], [2.2 * s, 1.2 * s], [0.4 * s, 0.5 * s]], 14);
}
/** A rail gun small enough to fly: two bars clamped in a square frame. */
export function rail(k: Kit, x0: number, x1: number, y: number, z: number, r: number, coat: Solid = "armour", clamps = Math.max(3, Math.round((x1 - x0) / (r * 5)))) {
  for (const s of [1, -1]) k.block("metal", (x0 + x1) / 2, y, z + s * r * 0.55, x1 - x0, r * 1.2, r * 0.4, 0.15);
  k.block("dark", (x0 + x1) / 2, y - r * 0.72, z, x1 - x0 - r, r * 0.4, r * 1.3, 0.1); k.block("dark", (x0 + x1) / 2 - r, y + r * 0.72, z, x1 - x0 - r * 3, r * 0.4, r * 1.3, 0.1);
  // Long cheeks of plate either side, bolted through at each clamp; the bars run bare for the last quarter.
  const bare = x0 + (x1 - x0) * 0.76; for (const s of [1, -1]) { k.block(coat, (x0 + bare) / 2, y, z + s * r * 1.02, bare - x0, r * 1.9, r * 0.36, 0.3); k.block("dark", (x0 + bare) / 2, y + s * r * 1.02, z, bare - x0 - r, r * 0.34, r * 0.9, 0.2); }
  for (let i = 0; i < clamps; i++) { const x = x0 + ((i + 0.5) / clamps) * (x1 - x0); k.block("dark", x, y, z, r * 0.62, r * 2.5, r * 2.6, 0.3); for (const s of [1, -1]) for (const e of [0.7, -0.7]) k.tube("metal", [x, y + e * r, z + s * r * 1.3], [x, y + e * r, z + s * r * 1.42], r * 0.14, r * 0.14, 6, true); }
  k.hot(0.35, () => { for (const s of [1, -1]) k.block("works", x1 - r, y, z + s * r * 0.55, r * 2.2, r * 1.6, r * 0.5, 0.15); });
}
/** A powder gun: a thin tube out of a square jacket, slots cut near its end. */
export function tube(k: Kit, x0: number, x1: number, y: number, z: number, r: number, jacket = 0.45, coat: Solid = "armour") {
  const m = x0 + (x1 - x0) * jacket; k.block(coat, (x0 + m) / 2, y, z, m - x0, r * 3.4, r * 3.4, 0.4); k.block("dark", m + r * 0.6, y, z, r * 1.6, r * 2.6, r * 2.6, 0.2);
  k.lathe("dark", [m, y, z], [1, 0, 0], [[0, r], [x1 - m, r * 0.86]], 18); k.lathe("metal", [m + (x1 - m) * 0.28, y, z], [1, 0, 0], [[0, r], [0.2, r * 1.14], [r * 1.6, r * 1.14], [r * 1.6, r * 0.9]], 18); k.hot(0.3, () => { k.lathe("works", [x1 - r * 5, y, z], [1, 0, 0], [[0, r * 0.9], [0.2, r * 1.2], [r * 5, r * 1.2], [r * 5, r * 0.6]], 18); for (let i = 0; i < 3; i++) k.block("dark", x1 - r * (1.2 + i * 1.3), y, z, r * 0.5, r * 2.5, r * 1.1); });
  k.lathe("dark", [x1 + 0.1, y, z], [-1, 0, 0], [[0, r * 0.6], [r * 3, r * 0.55]], 14, { inside: true, ao: [0.3, 0.1] });
}
/** A torpedo, square because a crate is: a stripe, a seeker's blunt chisel, four stub vanes and a small drive. */
export function torpedo(k: Kit, x0: number, x1: number, y: number, z: number, w: number, o: { skin?: Skin; nose?: Solid; stripe?: Solid; h?: number } = {}) {
  const { skin: s = { coat: "haze" }, nose = "primer", stripe = "band", h = w } = o, c = w * 0.17, n = x1 - w * 0.95, L = n - x0;
  box(k, [[x0 + w * 0.3, y, z, w * 0.9, h * 0.9], [x0 + w * 0.7, y, z, w, h], [n, y, z, w, h]], c, { size: [Math.max(14, L * 0.2), w * 0.9], ...s });
  k.hull([rib(n, y, z, w * 0.98, h * 0.98, c, c), rib(n + w * 0.35, y, z, w * 0.94, h * 0.88, c, c), rib(x1, y, z, w * 0.72, h * 0.16, c * 0.4, h * 0.05)], (q) => k.quad(nose, q));
  k.hull([rib(n - w * 0.05, y, z, w * 1.03, h * 1.03, c, c), rib(n + w * 0.03, y, z, w * 1.03, h * 1.03, c, c)], (q) => k.quad("dark", q)); k.block("dark", x1 - w * 0.02, y, z, w * 0.14, h * 0.15, w * 0.66, 0.3); for (const e of [1, -1]) k.block("dark", n + w * 0.4, y + e * h * 0.3, z, w * 0.3, h * 0.2, w * 0.34, 0.4);
  for (const t of [0.24, 0.8]) k.hull([rib(x0 + L * t, y, z, w * 1.03, h * 1.03, c, c), rib(x0 + L * t + w * 0.26, y, z, w * 1.03, h * 1.03, c, c)], (q) => k.quad(stripe, q));
  for (const t of [0.42, 0.62]) k.block("frame", x0 + L * t, y, z, w * 0.07, h * 1.06, w * 1.06, 0.2);
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const p: P = [x0 + w * 0.3, y + a * h * 0.4, z + b * w * 0.4], u: P = [0, a * 0.707, b * 0.707]; bar(k, V(p, u, 0), V(V(p, u, w * 0.27), [1, 0, 0], -w * 0.1), w * 0.42, w * 0.05, "dark", [1, 0, 0], 0.2); }
  k.hot(0.35, () => { k.block("dark", x0 + w * 0.24, y, z, w * 0.2, h * 0.7, w * 0.7, 0.3); k.lathe("burn", [x0 + w * 0.2, y, z], [-1, 0, 0], [[0, w * 0.17], [w * 0.16, w * 0.27], [w * 0.3, w * 0.31], [w * 0.3, w * 0.27], [w * 0.1, w * 0.16], [w * 0.1, 0]], 24); });
}
/** A jaw round something `w` across, hung from (x, y, z): what holds a torpedo until it is let go. */
export function claw(k: Kit, x: number, y: number, z: number, w: number, drop: number, coat: Solid = "frame") {
  k.block(coat, x, y - 1.5, z, 7, 3, w * 0.9, 0.4); for (const s of [1, -1]) { bar(k, [x, y - 1, z + s * w * 0.42], [x, y - drop, z + s * w * 0.6], 6, 2.4, coat, [1, 0, 0], 0.3); bar(k, [x, y - drop, z + s * w * 0.6], [x, y - drop - 4, z + s * w * 0.44], 5, 2, "metal", [1, 0, 0], 0.2); k.tube("metal", [x - 3.6, y - drop, z + s * w * 0.6], [x + 3.6, y - drop, z + s * w * 0.6], 1.3, 1.3, 10, true); }
}
/** Two lifting eyes on her back: how a rack, a crane or a sled takes hold of her. */
export const eyes = (k: Kit, y: number, z: number, ...xs: readonly number[]) => { for (const x of xs) { k.block("dark", x, y + 0.6, z, 5, 1.4, 4, 0.3); for (const s of [1, -1]) k.block("metal", x, y + 2.4, z + s * 1.1, 3, 3.6, 0.7, 0.3); k.tube("metal", [x, y + 3, z - 1.6], [x, y + 3, z + 1.6], 0.55, 0.55, 8, true); } };
/** Hoses from `a` to `b`, `n` of them. */
export const hoses = (k: Kit, a: P, b: P, r: number, n: number, sag: number) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * r * 2.6; hose(k, V(a, [0, 0, 1], o), V(b, [0, 0, 1], o), r, sag * k.span(0.6, 1.3), i % 2 ? "metal" : "dark"); } };
/** Words on a face. The far side of a craft is a mirror, so they are laid to read either way. */
export const words = (k: Kit, q: Quad, row: number, chars: number, tall: number, u: number, v: number) => k.sign(q, row, chars, tall, u, v, 1);

/** A slab of the Liberation's plate, `t` thick, its raw edge and stiffened back showing. `q` is its outer face. */
export function slab(k: Kit, q: Quad, t: number, s: Skin = {}) {
  const f = k.frame(q), b = push(q, -t); face(k, q, { theirs: true, ...s }); k.quad("dark", [b[1], b[0], b[3], b[2]]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.quad("frame", [b[i]!, b[j]!, q[j]!, q[i]!]); }
  const n = Math.max(2, Math.round(f.w / 12)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; bar(k, V(on(b, u, 0.04), f.n, -0.6), V(on(b, u, 0.96), f.n, -0.6), 1.2, 1.6, "frame", f.n, 0); }
}
/** A block skinned over square ribs (`ring` in graft.ts). */
export function block(k: Kit, ribs: readonly ReturnType<typeof ring>[], s: Skin = {}) {
  const mid = (r: readonly P[]) => mix(r[0]!, r[2]!, 0.5), end = (r: readonly P[], c: P) => face(k, away([r[0]!, r[1]!, r[2]!, r[3]!], c), { theirs: true, ...s });
  for (let i = 0; i + 1 < ribs.length; i++) { const a = ribs[i]!, b = ribs[i + 1]!; for (let j = 0; j < 4; j++) { const m = (j + 1) % 4; face(k, away([a[j]!, b[j]!, b[m]!, a[m]!], mix(mid(a), mid(b), 0.5)), { theirs: true, ...s }); } }
  end(ribs[0]!, mid(ribs[1]!)); end(ribs[ribs.length - 1]!, mid(ribs[ribs.length - 2]!));
}
