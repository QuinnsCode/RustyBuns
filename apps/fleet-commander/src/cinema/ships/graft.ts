// The Liberation's cruiser and corvette. Each is a graft: two dead ships' halves on one bare truss, a tanker's drum behind
// and a freighter's bow in front, with the long gun on the bone between. Nothing on her was made for her, and no two plates
// agree, but the frame is straight, the drives are good and somebody has tuned her. Metres; x to the nose, y up, z to
// starboard. The owner picked this shape: how she is built and worn is here, her guns and drives are in `specs.ts`.
import { type Kit, type P, type Quad, type Solid, add as V, away, mix, on, push, sub4 } from "./kit.ts";
import { drive, radiator, rib } from "./parts.ts";
import { DRIVES } from "./specs.ts";

const D = (a: P, b: P): P => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const L = (a: P) => Math.hypot(a[0], a[1], a[2]);
const N = (a: P): P => { const l = L(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const X = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A square bar from `a` to `b`, `w` wide and `h` deep, its depth nearest `up`. */
export function bar(k: Kit, a: P, b: P, w: number, h: number, coat: Solid = "frame", up: P = [0, 1, 0], bevel = 0.5) {
  const u = N(D(a, b)); let v = X(u, up); if (L(v) < 1e-3) v = X(u, [1, 0, 0]); v = N(v); const n = N(X(v, u)), c = V(mix(a, b, 0.5), n, -h / 2);
  k.box(coat, c, { u, n, v: [-v[0], -v[1], -v[2]] }, [L(D(a, b)) / 2, h, w / 2], bevel);
}
/** An I-beam: two flanges and a web, with stiffeners. */
export function ibeam(k: Kit, a: P, b: P, w: number, h: number, coat: Solid = "frame", up: P = [0, 1, 0]) {
  const u = N(D(a, b)), v = N(X(u, up)), n = N(X(v, u)), t = Math.max(1.2, h * 0.09), l = L(D(a, b));
  for (const s of [1, -1]) bar(k, V(a, n, s * (h - t) / 2), V(b, n, s * (h - t) / 2), w, t, coat, up, 0.3);
  bar(k, a, b, w * 0.16, h - t, coat, up, 0); const m = Math.max(2, Math.round(l / (h * 1.1)));
  for (let i = 0; i <= m; i++) { const p = mix(a, b, (0.02 + (i / m) * 0.96)); bar(k, V(p, u, -t / 2), V(p, u, t / 2), w * 0.92, h - t, coat, up, 0); }
}
/** A run of weld along a line. */
const bead = (k: Kit, a: P, b: P, r = 0.5) => k.tube("weld", a, b, r, r, 5);
/** An open box girder along the ship, (`y`, `z`) its middle: four chords, posts, a diagonal a bay, a plate at each joint. `gone`: which bays have been cut and bridged with a splint. */
export function girder(k: Kit, x0: number, x1: number, y: number, z: number, h: number, w: number, bays: number, t = 9, gone: readonly number[] = []) {
  const c = (x: number, i: number): P => [x, y + ([1, 1, -1, -1][i]! * h) / 2, z + ([1, -1, -1, 1][i]! * w) / 2], d = (x1 - x0) / bays;
  for (let i = 0; i < 4; i++) for (let b = 0; b < bays; b += 2) bar(k, c(x0 + b * d + 0.6, i), c(Math.min(x1, x0 + (b + 2) * d) - 0.6, i), t, t);
  for (let b = 0; b <= bays; b++) { const x = x0 + b * d; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, side = i % 2 === 1;
    bar(k, c(x, i), c(x, j), t * 0.7, t * 0.7, "frame", [1, 0, 0]);
    if (b < bays && side) { const [p, q] = b % 2 ? [c(x, i), c(x + d, j)] : [c(x, j), c(x + d, i)]; bar(k, p, q, t * 0.5, t * 0.75, b % 3 ? "frame" : "armour"); }
    if (side) { const o = i === 1 ? -1 : 1; for (const e of [i, j]) { const p = c(x, e), s = t * 1.15, f = o * t * 0.52, up = p[1] > y ? -1 : 1; k.plate("frame", away([[p[0] - s, p[1] + up * s * 0.4 - s, p[2] + f], [p[0] + s, p[1] + up * s * 0.4 - s, p[2] + f], [p[0] + s, p[1] + up * s * 0.4 + s, p[2] + f], [p[0] - s, p[1] + up * s * 0.4 + s, p[2] + f]], [x, y, z]), 0.9, 0.2); } }
  } if (gone.includes(b)) for (const s of [1, -1]) k.box("armour", [x + d / 2, y, z + s * (w / 2 + t * 0.4)], { u: [1, 0, 0], n: [0, 0, s], v: [0, 1, 0] }, [d * 0.62, 3.4, h * 0.66], 0.6); }
}
const OTHERS: readonly Solid[] = ["armour", "band", "primer", "haze", "olive", "metal"];
type Hide = { size?: readonly [number, number]; /** Plates left off. */ gaps?: number; /** Patches laid over, one to so many square metres. */ over?: number; coat?: Solid; beads?: number };
/** Armour the Liberation's way: whatever plate there was, lapped, no two alike, and welded round; then patches on the patches. */
export function hide(k: Kit, q: Quad, o: Hide = {}) {
  const { size = [44, 27], gaps = 0.025, over = 7000, coat = "armour", beads = 0.3 } = o, f = k.frame(q), W = Math.max(f.w, L(D(q[3], q[2]))), H = Math.max(f.h, L(D(q[1], q[2])));
  if (!k.detail) return k.quad(coat, q);
  k.quad("dark", q); if (W < 3 || H < 3) return;
  const lay = (cell: Quad, h: number, c: Solid = coat) => { k.plate(c, cell, h, 0.35); if (k.r() < beads) for (let i = 0; i < 4; i++) if (k.r() < 0.85) bead(k, V(cell[i]!, f.n, h * 0.55), V(cell[(i + 1) % 4]!, f.n, h * 0.55), 0.3);
    // Now and then what a plate carries: a hatch, a few rungs, a lifting eye.
    const p = k.r(), at = on(cell, k.span(0.25, 0.75), k.span(0.3, 0.7)), s = V(at, f.n, h); if (p < 0.06) { k.box("dark", s, f, [1.7, 0.5, 1.1], 0.2); k.box(c, V(s, f.n, 0.5), f, [1.3, 0.4, 0.8], 0.15); } else if (p < 0.13) for (let i = 0; i < 7; i++) k.box("metal", V(s, f.v, i * 1.3 - 4), f, [0.8, 0.5, 0.12]); else if (p < 0.2) k.tube("metal", s, V(s, f.n, k.span(1.5, 5)), 0.3, 0.16, 6); };
  // The face is cut in two, and each half again, wherever the last piece happened to end: never courses, never brick.
  const other = () => OTHERS[Math.floor(k.r() * OTHERS.length)]!;
  const cut = (u0: number, u1: number, v0: number, v1: number, deep: number) => {
    const w = (u1 - u0) * W, h = (v1 - v0) * H, big = Math.max(w / size[0], h / size[1]);
    if (big > 2 || (big > 1 && k.r() < 0.72) || (big > 0.45 && k.r() < 0.16)) { const t = k.span(0.26, 0.74); if (w / size[0] > h / size[1]) { cut(u0, u0 + (u1 - u0) * t, v0, v1, deep + 1); cut(u0 + (u1 - u0) * t, u1, v0, v1, deep + 1); } else { cut(u0, u1, v0, v0 + (v1 - v0) * t, deep + 1); cut(u0, u1, v0 + (v1 - v0) * t, v1, deep + 1); } return; }
    if (deep > 1 && k.r() < gaps) { for (let i = 1; i < 4; i++) { const a = on(q, u0 + ((u1 - u0) * i) / 4, v0), b = on(q, u0 + ((u1 - u0) * i) / 4, v1); bar(k, V(a, f.n, 0.9), V(b, f.n, 0.9), 1.4, 1.8, "frame", f.n, 0); } return; }
    const g = 0.25, lap = k.r() < 0.14 ? 1.1 : -g, lu = lap / W, lv = lap / H, j = () => (k.r() - 0.5) * 0.5, at = (a: number, b: number): P => on(q, Math.min(1, Math.max(0, a + j() / W)), Math.min(1, Math.max(0, b + j() / H)));
    lay([at(u0 - lu, v0 - lv), at(u1 + lu, v0 - lv), at(u1 + lu, v1 + lv), at(u0 - lu, v1 + lv)], lap > 0 ? k.span(1.7, 2.6) : k.span(0.9, 1.25), k.r() < 0.045 ? other() : coat);
  };
  cut(0, 1, 0, 1, 0);
  const more = Math.floor((W * H) / over + k.r());
  for (let i = 0; i < more; i++) { const a = k.span(6, 15), b = k.span(4, 10), t = k.span(-0.1, 0.1), c = on(q, Math.min(0.9, Math.max(0.1, k.r())), Math.min(0.85, Math.max(0.15, k.r()))); if (a > W * 0.3 || b > H * 0.36) continue;
    const e = (s: number, r: number): P => V(V(V(c, f.u, s * a * Math.cos(t) - r * b * Math.sin(t)), f.v, s * a * Math.sin(t) + r * b * Math.cos(t)), f.n, 1.2); lay([e(-1, -1), e(1, -1), e(1, 1), e(-1, 1)], k.span(1.8, 2.8), k.r() < 0.4 ? other() : coat); }
}
/** A slab of armour hung on a frame, `t` thick: hide outside, bare stiffened back, raw edges. `q` is its outer face. */
export function slab(k: Kit, q: Quad, t: number, o: Hide = {}) {
  const f = k.frame(q), b = push(q, -t); hide(k, q, o); k.quad("dark", [b[1], b[0], b[3], b[2]]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.quad("frame", [b[i]!, b[j]!, q[j]!, q[i]!]); bead(k, q[i]!, q[j]!, 0.7); }
  const n = Math.max(2, Math.round(f.w / 24)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; bar(k, V(on(b, u, 0.04), f.n, -2), V(on(b, u, 0.96), f.n, -2), 3, 5, "frame", f.n, 0); }
}
/** A skinned block over ribs (each a ring of corners), hide on every face. */
export const block = (k: Kit, ribs: readonly (readonly P[])[], o: Hide = {}, skip: (i: number, j: number) => boolean = () => false) => {
  const all = ribs.flat(), c = all.reduce<P>((m, p) => V(m, p, 1 / all.length), [0, 0, 0]);
  const cap = (r: readonly P[]) => { const m = r.reduce<P>((s, p) => V(s, p, 1 / r.length), [0, 0, 0]); if (r.length === 4) hide(k, away([r[0]!, r[1]!, r[2]!, r[3]!], c), o); else r.forEach((p, i) => { const q = r[(i + 1) % r.length]!, h = mix(p, q, 0.5); hide(k, away([m, p, h, mix(m, h, 0.5)], c), { ...o, over: 1e9 }); hide(k, away([m, mix(m, h, 0.5), h, q], c), { ...o, over: 1e9 }); }); };
  for (let i = 0; i + 1 < ribs.length; i++) { const a = ribs[i]!, b = ribs[i + 1]!; for (let j = 0; j < a.length; j++) { const m = (j + 1) % a.length; if (!skip(i, j)) hide(k, away([a[j]!, b[j]!, b[m]!, a[m]!], mix(mix(a[0]!, a[a.length >> 1]!, 0.5), mix(b[0]!, b[b.length >> 1]!, 0.5), 0.5)), o); } }
  cap(ribs[0]!); cap(ribs.at(-1)!);
};
/** A box's rib: its corners at x, half width `w` about `z`, from `lo` to `hi`. */
export const ring = (x: number, z: number, w: number, lo: number, hi: number, w2 = w, rake = 0): P[] => [[x - rake, hi, z + w2], [x - rake, hi, z - w2], [x, lo, z - w], [x, lo, z + w]];
/** A tank between saddles: domed ends, straps, a seam. Its middle, its radius, its half length, and which way it lies. */
export function tank(k: Kit, c: P, r: number, half: number, along: P = [1, 0, 0], coat: Solid = "armour", straps = 3) {
  const a = V(c, along, -half), cyl = half * 2 - r * 0.7;
  k.lathe(coat, a, along, [[0, 0], [r * 0.04, r * 0.45], [r * 0.15, r * 0.78], [r * 0.35, r]], 40);
  const n = Math.max(2, Math.round(cyl / 34)); for (let i = 0; i < n; i++) { const x0 = r * 0.35 + (cyl * i) / n, x1 = r * 0.35 + (cyl * (i + 1)) / n; k.lathe(k.r() < 0.16 ? "band" : coat, a, along, [[x0, r], [x1, r]], 40); k.lathe("weld", a, along, [[x1 - 0.6, r], [x1, r + 0.5], [x1 + 0.6, r]], 40); }
  k.lathe(coat, a, along, [[half * 2 - r * 0.35, r], [half * 2 - r * 0.15, r * 0.78], [half * 2 - r * 0.04, r * 0.45], [half * 2, 0]], 40);
  for (let i = 0; i < straps; i++) { const x = half * 2 * ((i + 0.5) / straps); k.lathe("frame", a, along, [[x - 4, r], [x - 4, r + 2.4], [x + 4, r + 2.4], [x + 4, r]], 40); }
}
/** Pipes side by side through a list of points. */
export function pipes(k: Kit, pts: readonly P[], n: number, r: number, side: P, coat: Solid = "metal") {
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * r * 2.7; for (let j = 0; j + 1 < pts.length; j++) { const a = V(pts[j]!, side, o), b = V(pts[j + 1]!, side, o); k.tube(coat, a, b, r, r, 12, true); const l = L(D(a, b)), m = Math.floor(l / 40), u = N(D(a, b)); for (let c = 1; c <= m; c++) k.tube("frame", V(a, u, (c * l) / (m + 1) - 1.2), V(a, u, (c * l) / (m + 1) + 1.2), r * 1.35, r * 1.35, 12, true); } }
}
/** Missile cells let into a face: a plain plate with rows of round lids, one standing open. */
function cells(k: Kit, q: Quad, nu: number, nv: number, r: number, open = -1) {
  const f = k.frame(q); k.plate("frame", q, 3, 0.6);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const c = V(on(q, (i + 0.5) / nu, (j + 0.5) / nv), f.n, 3), up = i * nv + j === open;
    k.lathe("dark", c, f.n, [[0, r * 1.24], [2, r * 1.24], [2, r * 1.02], [0.4, r * 1.02]], 24); if (up) { k.lathe("dark", c, f.n, [[0.5, r], [0.5, 0]], 24); k.lathe("band", V(V(c, f.u, -r * 1.2), f.n, r * 1.1), f.u, [[0, 0], [0, r], [1.6, r], [1.6, 0]], 24); }
    else { k.lathe(k.r() < 0.3 ? "band" : "armour", c, f.n, [[0.4, r], [2.2, r], [3.2, r * 0.86], [3.2, 0]], 24); bar(k, V(V(c, f.u, -r * 0.7), f.n, 3.8), V(V(c, f.u, r * 0.7), f.n, 3.8), r * 0.22, 1.4, "metal", f.n, 0.2); } }
}
/** The bridge: a low cowl of the thickest plate aboard, with one slit in it. Looks at the nose. */
export function slit(k: Kit, x: number, y: number, z: number, l: number, h: number, w: number) {
  const a = w / 2, o: Hide = { size: [l * 0.5, h * 0.7], over: 5000, gaps: 0 };
  k.at(x, y, z, () => {
    block(k, [ring(-l / 2, 0, a * 0.8, -4, h * 0.6), ring(-l * 0.2, 0, a, -4, h), ring(l * 0.28, 0, a, -4, h * 0.98)], o);
    const lo = (f: number): Quad => away([[l * 0.28 + 1, h * f, -a * 0.96], [l * 0.28 + 1, h * f, a * 0.96], [l * 0.28 + 1, h * (f + 0.26), a * 0.96], [l * 0.28 + 1, h * (f + 0.26), -a * 0.96]], [0, h / 2, 0]);
    // A thick lower lip and a brow, the slit in the shadow between them.
    k.quad("dark", push(lo(0.46), 0.6)); k.ports(push(lo(0.46), 0.7), 1, h * 0.13);
    slab(k, away([[l * 0.5, -4, -a * 0.86], [l * 0.5, -4, a * 0.86], [l * 0.44, h * 0.36, a], [l * 0.44, h * 0.36, -a]], [0, 0, 0]), l * 0.1, o); slab(k, away([[l * 0.16, h * 1.04, -a * 1.03], [l * 0.4, h * 0.95, -a * 1.03], [l * 0.4, h * 0.95, a * 1.03], [l * 0.16, h * 1.04, a * 1.03]], [0, 0, 0]), 5, o);
    k.tube("dark", [-l * 0.2, h, a * 0.6], [-l * 0.2, h * 1.55, a * 0.6], 0.9, 0.5, 6); k.tube("dark", [-l * 0.3, h * 0.8, -a * 0.5], [-l * 0.3, h * 1.35, -a * 0.5], 0.7, 0.4, 6);
  });
}
/** The mark, `s` metres across, painted on a face at (`u`, `v`). */
export function mark(k: Kit, q: Quad, u: number, v: number, s: number, up = 4.6) { const n = k.frame(q).n, c = V(on(q, u, v), n, up), was = k.unit, top = N(D([n[0] * n[1], n[1] * n[1], n[2] * n[1]], [0, 1, 0])), r = X(top, n), e = (a: number, b: number) => V(V(c, r, (a * s) / 2), top, (b * s) / 2); k.unit = 1 / s; k.quad("mark", [e(-1, -1), e(1, -1), e(1, 1), e(-1, 1)]); k.unit = was; }
/** A drive on its thrust block. `x`: the bell's throat. */
export function thruster(k: Kit, x: number, y: number, z: number, r: number, long = r) {
  k.heat = 0.3; k.lathe("frame", [x + r * 0.7, y, z], [1, 0, 0], [[0, r * 0.7], [4, r * 0.92], [long, r * 0.92], [long + 4, r * 0.6]], 32); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); bar(k, [x + r * 0.7, y + c * r * 0.95, z + s * r * 0.95], [x + r * 0.7 + long, y + c * r * 0.95, z + s * r * 0.95], r * 0.12, r * 0.12, "frame", [0, c, s]); } k.heat = 0;
  drive(k, x, y, z, r);
}
/** A navy drive pod, cut out of a wreck: straight, pale and well made, on the end of something that is none of those. It is
 *  held in a cage, and round its bell sits the Liberation's own idea: a ring of injectors that squirts in more fuel than
 *  the thing was ever meant to burn, from bottles strapped down its sides. `x`: the bell's throat. `l`, `h`, `w`: the pod. */
export function stolen(k: Kit, x: number, y: number, z: number, r: number, l: number, h: number, w: number, bottles: readonly (1 | -1)[] = [1, -1]) {
  const a = x + r * 0.42, b = a + l, cut = Math.min(h, w) * 0.2, u = r / 54, neat = { size: [34, 26] as const, thick: [0.8, 1.6] as const, gap: 0.3, bevel: 0.3, open: 0 }, near = (d: number, e: number, grow = 0) => [rib(d, y, z, w + grow, h + grow, cut, cut), rib(e, y, z, w + grow, h + grow, cut, cut)];
  k.hot(0.15, () => {
    k.hull(near(a, b), (q, _, j) => { k.lay(q, { ...neat, coat: "haze" }); if (j === 2 || j === 6) radiator(k, push(sub4(q, 0.12, 0.88, 0.08, 0.92), 2 * u), Math.max(4, Math.round(l / (22 * u))), 0.8); });
    k.quad("dark", away([[a - 0.5, y - h / 2 + cut, z - w / 2], [a - 0.5, y - h / 2 + cut, z + w / 2], [a - 0.5, y + h / 2 - cut, z + w / 2], [a - 0.5, y + h / 2 - cut, z - w / 2]], [b, y, z]));
    k.lathe("haze", [a, y, z], [-1, 0, 0], [[0, r * 1.06], [6 * u, r * 1.04], [12 * u, r * 0.94], [12 * u, r * 0.8]], 48);
  });
  // The clamps it was held by in its own ship, burnt through.
  for (const s of [1, -1]) for (const e of [1, -1]) { k.block("dark", a + l * 0.5 + s * l * 0.3, y + e * (h / 2 + 3 * u), z, 13 * u, 8 * u, w * 0.34, 0.6); bead(k, [a + l * 0.5 + s * l * 0.3 - 6 * u, y + e * (h / 2 + 7 * u), z - w * 0.17], [a + l * 0.5 + s * l * 0.3 - 6 * u, y + e * (h / 2 + 7 * u), z + w * 0.17], 1.1 * u); }
  // The cage.
  for (const t of [0.12, 0.86]) k.hull(near(a + l * t - 5 * u, a + l * t + 5 * u, 9 * u), (q) => k.quad("frame", q));
  for (const sy of [1, -1]) for (const sz of [1, -1]) bar(k, [a + 4 * u, y + sy * (h / 2 - cut * 0.4), z + sz * (w / 2 - cut * 0.4 + 5 * u)], [b + 20 * u, y + sy * (h / 2 - cut * 0.4), z + sz * (w / 2 - cut * 0.4 + 5 * u)], 8 * u, 8 * u);
  drive(k, x, y, z, r, false, true);
  // The injector ring: a fat pipe round the bell, twelve nozzles through its wall, and lines to it that nobody measured.
  const rx = x - r * 0.62, R = r * 1.08, n = 32, p = (i: number, d = R, at = rx): P => { const v = (i / n) * Math.PI * 2; return [at, y + Math.cos(v) * d, z + Math.sin(v) * d]; };
  for (let i = 0; i < n; i++) k.tube("primer", p(i), p(i + 1), 5.4 * u, 5.4 * u, 12);
  for (let i = 0; i < 12; i++) { const v = (i * n) / 12; k.tube("metal", p(v, R, rx), p(v, r * 0.84, rx - r * 0.2), 2.6 * u, 1.7 * u, 10, true); k.tube("band", p(v, R + 7 * u), p(v, R - 7 * u), 3.6 * u, 3.6 * u, 10, true); }
  for (const v of [2, 7, 13, 18, 24, 29]) { const q = p(v, R + 3 * u), e = p(v + 1.4, r * 1.02, a + 10 * u), m = p(v + 0.7, R + 13 * u, (rx + a) / 2); k.tube(v % 2 ? "metal" : "dark", q, m, 2.7 * u, 2.7 * u, 10); k.tube(v % 2 ? "metal" : "dark", m, e, 2.7 * u, 2.7 * u, 10); }
  for (const s of bottles) { const c: P = [a + l * 0.52, y + h * 0.2, z + s * (w / 2 + 15 * u)]; tank(k, c, 13 * u, l * 0.42, [1, 0, 0], "primer", 2); const d = p(s > 0 ? 6 : 26, R + 2 * u); k.tube("metal", [c[0] - l * 0.4, c[1], c[2]], [rx + 12 * u, c[1], c[2]], 3.2 * u, 3.2 * u, 10); k.tube("metal", [rx + 12 * u, c[1], c[2]], d, 3.2 * u, 3.2 * u, 10); }
}
/** Work lights and a handrail along an edge: the only things aboard that are the size of a person. */
export function edge(k: Kit, a: P, b: P) {
  k.small(() => { const l = L(D(a, b)), n = Math.max(1, Math.round(l / 9)); for (let i = 0; i <= n; i++) { const p = mix(a, b, i / n); k.tube("metal", p, V(p, [0, 1, 0], 2.6), 0.17, 0.17, 4); if (i % 4 === 2) { k.tube("dark", p, V(p, [0, 1, 0], 4.4), 0.25, 0.2, 5); k.lamp(p[0], p[1] + 4.7, p[2], 0.6); } } for (const h of [1.4, 2.6]) k.tube("metal", V(a, [0, 1, 0], h), V(b, [0, 1, 0], h), 0.13, 0.13, 4); });
}
export const lamp = (k: Kit, x: number, y: number, z: number, s = 2) => k.lamp(x, y, z, s * 0.6);
/** C. The graft: two dead ships' halves on one truss: a tanker's drum behind, a freighter's bow in front, the gun on the bare bone between. */
export function graft(k: Kit) {
  k.seamless = true;
  const n = 18, R = 116, cz = 34, bays = [-340, -262, -184, -106], p = (x: number, j: number, r = R): P => { const a = (j / n) * Math.PI * 2; return [x, Math.cos(a) * r, cz + Math.sin(a) * r]; };
  // The drum: an inner tank, ring frames, and the skin that is left.
  tank(k, [-223, 0, cz], 88, 137, [1, 0, 0], "primer", 3); for (const x of bays) for (let j = 0; j < n; j++) { const a = p(x, j, R - 9), b = p(x, j + 1, R - 9), m = mix(a, b, 0.5); ibeam(k, a, b, 11, 18, "frame", N([0, m[1], m[2] - cz])); }
  const bare = new Set(["0-2", "0-3", "0-4", "1-3", "1-4", "1-15", "2-15", "2-14", "2-9", "1-9"]);
  for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) { const q = away([p(bays[i]!, j), p(bays[i + 1]!, j), p(bays[i + 1]!, j + 1), p(bays[i]!, j + 1)], [bays[i]! + 39, 0, cz]); if (bare.has(`${i}-${j}`)) { const m = mix(p(bays[i]!, j, R - 4), p(bays[i]!, j + 1, R - 4), 0.5), e = mix(p(bays[i + 1]!, j, R - 4), p(bays[i + 1]!, j + 1, R - 4), 0.5); bar(k, m, e, 6, 7, "frame", N([0, m[1], m[2] - cz])); } else slab(k, q, 5, { coat: "band", over: 5200 }); }
  for (const j of [4, 15]) mark(k, away([p(-184 + 0, j), p(-106, j), p(-106, j + 1), p(-184, j + 1)], [-145, 0, cz]), 0.5, 0.5, 40, 5);
  // Cross-braces fore and aft of it, and the drives: two alike, one not.
  for (const x of [-350, -96]) for (const [a, b] of [[0, 9], [4.5, 13.5], [2.25, 11.25], [6.75, 15.75]] as const) ibeam(k, p(x, a, R - 4), p(x, b, R - 4), 18, 18, "frame", [1, 0, 0]);
  k.heat = 0.25; for (let j = 0; j < n; j++) hide(k, away([p(-356, j, R - 6), p(-356, j + 1, R - 6), p(-358, j + 1, 34), p(-358, j, 34)], [0, 0, cz]), { over: 1e9 }); k.heat = 0;
  DRIVES.cruiser.forEach(([x, y, z, r], i) => stolen(k, x, y, z, r, 96, 128, 108, [i ? -1 : 1]));
  // The waist: bare truss, three trunks through it, a deck across its middle for the gun.
  girder(k, -96, 262, -14, 0, 118, 112, 6, 14); for (const [y, z, r] of [[6, 22, 15], [-24, -20, 20], [22, -26, 9]] as const) pipes(k, [[-110, y, z], [270, y, z]], 1, r, [0, 0, 1], r > 14 ? "armour" : "metal");
  slab(k, away([[-26, 96, -88], [142, 96, -88], [142, 96, 88], [-26, 96, 88]], [58, 0, 0]), 11); for (const x of [-14, 130]) for (const e of [1, -1]) { bar(k, [x, 88, e * 76], [x > 0 ? 114 : 2, 46, e * 56], 12, 14); bar(k, [x, 86, e * 56], [x, 46, e * 56], 10, 10); } k.lathe("frame", [58, 44, 0], [0, 1, 0], [[0, 50], [44, 50]], 40);
  tank(k, [84, -108, 0], 32, 116, [1, 0, 0], "band", 3); for (const x of [0, 84, 168]) bar(k, [x, -70, 0], [x, -90, 0], 44, 14, "frame", [1, 0, 0]);
  // The bow: a slab-sided freighter's, cut off with a torch and turned to armour. It sits a little to port.
  const z = -46, bow = [ring(268, z, 84, -112, 78), ring(400, z, 88, -118, 78), ring(490, z, 82, -114, 72), ring(588, z, 42, -86, 22)]; block(k, bow, { coat: "olive" });
  const pf = away([[280, -96, z - 90], [470, -96, z - 90], [470, 62, z - 88], [280, 62, z - 88]], [380, 0, z]); slab(k, push(pf, 12), 9, { coat: "primer" }); mark(k, push(pf, 12), 0.45, 0.5, 100, 5); const sf = away([[300, -60, z + 92], [430, -66, z + 92], [430, 58, z + 92], [300, 64, z + 92]], [380, 0, z]); slab(k, push(sf, 10), 8, { coat: "haze" }); for (const e of [1, -1]) { edge(k, [-24, 97, e * 86], [140, 97, e * 86]); edge(k, [150, 52, e * 56], [250, 52, e * 56]); } edge(k, [290, 82, z - 78], [410, 82, z - 78]); edge(k, [-330, 118, cz + 18], [-190, 118, cz + 18]); mark(k, push(sf, 10), 0.5, 0.52, 82, 5);
  for (const y of [-92, 58]) for (const e of [1, -1]) { bar(k, [214, y * 0.62, e * 56], [286, y * 0.9, z + e * 78], 15, 16, "armour"); bar(k, [-60, y * 0.62, e * 56], [-112, y * 1.1, cz + e * 62], 15, 16, "armour"); } ibeam(k, [262, -16, z - 96], [262, -16, z + 96], 24, 150, "frame");
  cells(k, away([[290, 80, z - 60], [380, 80, z - 60], [380, 80, z + 30], [290, 80, z + 30]], [330, 0, z]), 4, 4, 9, 6);
  slit(k, 448, 72, z + 34, 78, 25, 70);
  for (const x of [-300, -160]) k.block("frame", x, 113, cz, 46, 10, 44, 1); k.block("frame", -230, -113, cz, 60, 10, 58, 1);
  for (const x of [-60, 100, 220]) lamp(k, x, 40, -44, 3);
  bracket(k, 196, 40, 118, 34, 56);
}
/** What a searchlight is hung on: a plate out beside her, on two arms and a stay from the truss. */
export function bracket(k: Kit, x: number, y: number, z: number, r: number, from: number) {
  k.block("frame", x, y - 2, z, r * 2, r * 0.22, r * 1.7, 0.6); for (const s of [1, -1]) bar(k, [x + s * r * 0.7, y - r * 0.2, z + r * 0.6], [x + s * r * 0.7, y - r * 0.2, from - r * 0.3], r * 0.24, r * 0.3); bar(k, [x, y - r * 0.24, z + r * 0.4], [x - r * 0.3, y - r * 1.8, from], r * 0.2, r * 0.24);
}
export function runt(k: Kit) {
  k.seamless = true;
  const n = 14, R = 54, cz = 13, b = [-146, -96, -46], p = (x: number, j: number, r = R): P => { const a = (j / n) * Math.PI * 2; return [x, Math.cos(a) * r, cz + Math.sin(a) * r]; };
  tank(k, [-96, 0, cz], 40, 57, [1, 0, 0], "primer", 2); for (const x of b) for (let j = 0; j < n; j++) { const a = p(x, j, R - 5), e = p(x, j + 1, R - 5), m = mix(a, e, 0.5); ibeam(k, a, e, 7, 10, "frame", N([0, m[1], m[2] - cz])); } const bare = new Set(["0-2", "0-3", "1-3", "1-10", "0-10"]);
  for (let i = 0; i < 2; i++) for (let j = 0; j < n; j++) { const q = away([p(b[i]!, j), p(b[i + 1]!, j), p(b[i + 1]!, j + 1), p(b[i]!, j + 1)], [b[i]! + 25, 0, cz]); if (bare.has(`${i}-${j}`)) continue; slab(k, q, 3, { over: 5000, coat: "band" }); if (i === 1 && (j === 4 || j === 9)) mark(k, q, 0.5, 0.5, 26, 4); }
  for (const x of [-151, -41]) for (const [a, c] of [[0, 7], [3.5, 10.5], [1.75, 8.75], [5.25, 12.25]] as const) ibeam(k, p(x, a, R - 2), p(x, c, R - 2), 10, 10, "frame", [1, 0, 0]); k.heat = 0.25; for (let j = 0; j < n; j++) hide(k, away([p(-154, j, R - 3), p(-154, j + 1, R - 3), p(-155, j + 1, 16), p(-155, j, 16)], [0, 0, cz]), { over: 1e9 }); k.heat = 0; DRIVES.corvette.forEach(([x, y, z, r]) => stolen(k, x, y, z, r, 40, 84, 84));
  girder(k, -42, 118, -6, 0, 54, 50, 5, 7); pipes(k, [[-46, 0, 8], [122, 0, 8]], 1, 8, [0, 0, 1], "armour"); pipes(k, [[-46, -14, -10], [122, -14, -10]], 2, 4, [0, 0, 1]); slab(k, away([[2, 44, -42], [84, 44, -42], [84, 44, 42], [2, 44, 42]], [40, 0, 0]), 5); for (const x of [10, 76]) for (const e of [1, -1]) bar(k, [x, 40, e * 34], [x, 20, e * 25], 6, 7);
  const z = -20; block(k, [ring(120, z, 38, -52, 36), ring(186, z, 40, -54, 36), ring(226, z, 38, -52, 33), ring(270, z, 20, -39, 9)], { over: 5000, coat: "olive" }); const q = away([[126, -42, z - 45], [212, -42, z - 45], [212, 28, z - 44], [126, 28, z - 44]], [170, 0, z]); slab(k, push(q, 2), 5, { coat: "haze" }); mark(k, push(q, 2), 0.5, 0.5, 44, 4); const s = away([[136, -34, z + 47], [196, -36, z + 47], [196, 24, z + 46], [136, 28, z + 46]], [170, 0, z]); slab(k, s, 5, { coat: "primer" }); mark(k, s, 0.5, 0.5, 38, 4);
  cells(k, away([[128, 37, z - 28], [170, 37, z - 28], [170, 37, z + 14], [128, 37, z + 14]], [150, 0, z]), 3, 3, 5.6, 4); slit(k, 200, 34, z + 14, 40, 14, 34); for (const y of [-40, 26]) for (const e of [1, -1]) { bar(k, [100, y * 0.6, e * 25], [128, y * 0.9, z + e * 34], 8, 8, "armour"); bar(k, [-26, y * 0.6, e * 25], [-48, y * 1.1, cz + e * 28], 8, 8, "armour"); } lamp(k, 40, 24, -20); bracket(k, 88, 14, 60, 18, 25);
}