// The Liberation's cruiser and corvette, three ways. None of them is a hull with things on it: each is an open frame with
// the working parts let into it and what armour could be found hung on the outside. Metres; x to the nose, y up, z to
// starboard. The cruiser is 1,180 m, the corvette 540 m. The long gun on her back turns all the way round, so nothing
// within its reach stands higher than its barrel.
import type { Coat, Kit, P, Quad } from "./kit.ts";
import { away, mix, on, push, sub4 } from "./kit.ts";
import { drive } from "./parts.ts";

const V = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const D = (a: P, b: P): P => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
const L = (a: P) => Math.hypot(a[0], a[1], a[2]);
const N = (a: P): P => { const l = L(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const X = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A square bar from `a` to `b`, `w` wide and `h` deep, its depth nearest `up`. */
function bar(k: Kit, a: P, b: P, w: number, h: number, coat: Coat = "frame", up: P = [0, 1, 0], bevel = 0.5) {
  const u = N(D(a, b)); let v = X(u, up); if (L(v) < 1e-3) v = X(u, [1, 0, 0]); v = N(v); const n = N(X(v, u)), c = V(mix(a, b, 0.5), n, -h / 2);
  k.box(coat, c, { u, n, v: [-v[0], -v[1], -v[2]] }, [L(D(a, b)) / 2, h, w / 2], bevel);
}
/** An I-beam: two flanges and a web, with stiffeners. */
function ibeam(k: Kit, a: P, b: P, w: number, h: number, coat: Coat = "frame", up: P = [0, 1, 0]) {
  const u = N(D(a, b)), v = N(X(u, up)), n = N(X(v, u)), t = Math.max(1.2, h * 0.09), l = L(D(a, b));
  for (const s of [1, -1]) bar(k, V(a, n, s * (h - t) / 2), V(b, n, s * (h - t) / 2), w, t, coat, up, 0.3);
  bar(k, a, b, w * 0.16, h - t, coat, up, 0); const m = Math.max(2, Math.round(l / (h * 1.1)));
  for (let i = 0; i <= m; i++) { const p = mix(a, b, (0.02 + (i / m) * 0.96)); bar(k, V(p, u, -t / 2), V(p, u, t / 2), w * 0.92, h - t, coat, up, 0); }
}
/** A run of weld along a line. */
const bead = (k: Kit, a: P, b: P, r = 0.5) => k.tube("weld", a, b, r, r, 5);

/** An open box girder along the ship, (`y`, `z`) its middle: four chords, posts, a diagonal a bay, a plate at each joint. `gone`: which bays have been cut and bridged with a splint. */
function girder(k: Kit, x0: number, x1: number, y: number, z: number, h: number, w: number, bays: number, t = 9, gone: readonly number[] = []) {
  const c = (x: number, i: number): P => [x, y + ([1, 1, -1, -1][i]! * h) / 2, z + ([1, -1, -1, 1][i]! * w) / 2], d = (x1 - x0) / bays;
  for (let i = 0; i < 4; i++) for (let b = 0; b < bays; b += 2) bar(k, c(x0 + b * d + 0.6, i), c(Math.min(x1, x0 + (b + 2) * d) - 0.6, i), t, t);
  for (let b = 0; b <= bays; b++) { const x = x0 + b * d; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, side = i % 2 === 1;
    bar(k, c(x, i), c(x, j), t * 0.7, t * 0.7, "frame", [1, 0, 0]);
    if (b < bays && side) { const [p, q] = b % 2 ? [c(x, i), c(x + d, j)] : [c(x, j), c(x + d, i)]; bar(k, p, q, t * 0.5, t * 0.75, b % 3 ? "frame" : "armour"); }
    if (side) { const o = i === 1 ? -1 : 1; for (const e of [i, j]) { const p = c(x, e), s = t * 1.15, f = o * t * 0.52, up = p[1] > y ? -1 : 1; k.plate("frame", away([[p[0] - s, p[1] + up * s * 0.4 - s, p[2] + f], [p[0] + s, p[1] + up * s * 0.4 - s, p[2] + f], [p[0] + s, p[1] + up * s * 0.4 + s, p[2] + f], [p[0] - s, p[1] + up * s * 0.4 + s, p[2] + f]], [x, y, z]), 0.9, 0.2); } }
  } if (gone.includes(b)) for (const s of [1, -1]) k.box("armour", [x + d / 2, y, z + s * (w / 2 + t * 0.4)], { u: [1, 0, 0], n: [0, 0, s], v: [0, 1, 0] }, [d * 0.62, 3.4, h * 0.66], 0.6); }
}

const OTHERS: readonly Coat[] = ["armour", "band", "primer", "haze", "olive", "metal"];
type Hide = { size?: readonly [number, number]; /** Plates left off. */ gaps?: number; /** Patches laid over, one to so many square metres. */ over?: number; coat?: Coat; beads?: number };
/** Armour the Liberation's way: whatever plate there was, lapped, no two alike, and welded round; then patches on the patches. */
export function hide(k: Kit, q: Quad, o: Hide = {}) {
  const { size = [44, 27], gaps = 0.025, over = 7000, coat = "armour", beads = 0.3 } = o, f = k.frame(q), W = Math.max(f.w, L(D(q[3], q[2]))), H = Math.max(f.h, L(D(q[1], q[2])));
  k.quad("dark", q); if (W < 3 || H < 3) return;
  const lay = (cell: Quad, h: number, c: Coat = coat) => { k.plate(c, cell, h, 0.35); if (k.r() < beads) for (let i = 0; i < 4; i++) if (k.r() < 0.85) bead(k, V(cell[i]!, f.n, h * 0.55), V(cell[(i + 1) % 4]!, f.n, h * 0.55), 0.3);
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
function slab(k: Kit, q: Quad, t: number, o: Hide = {}) {
  const f = k.frame(q), b = push(q, -t); hide(k, q, o); k.quad("dark", [b[1], b[0], b[3], b[2]]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.quad("frame", [b[i]!, b[j]!, q[j]!, q[i]!]); bead(k, q[i]!, q[j]!, 0.7); }
  const n = Math.max(2, Math.round(f.w / 24)); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; bar(k, V(on(b, u, 0.04), f.n, -2), V(on(b, u, 0.96), f.n, -2), 3, 5, "frame", f.n, 0); }
}
/** A skinned block over ribs (each a ring of corners), hide on every face. */
const block = (k: Kit, ribs: readonly (readonly P[])[], o: Hide = {}, skip: (i: number, j: number) => boolean = () => false) => {
  const all = ribs.flat(), c = all.reduce<P>((m, p) => V(m, p, 1 / all.length), [0, 0, 0]);
  const cap = (r: readonly P[]) => { const m = r.reduce<P>((s, p) => V(s, p, 1 / r.length), [0, 0, 0]); if (r.length === 4) hide(k, away([r[0]!, r[1]!, r[2]!, r[3]!], c), o); else r.forEach((p, i) => { const q = r[(i + 1) % r.length]!, h = mix(p, q, 0.5); hide(k, away([m, p, h, mix(m, h, 0.5)], c), { ...o, over: 1e9 }); hide(k, away([m, mix(m, h, 0.5), h, q], c), { ...o, over: 1e9 }); }); };
  for (let i = 0; i + 1 < ribs.length; i++) { const a = ribs[i]!, b = ribs[i + 1]!; for (let j = 0; j < a.length; j++) { const m = (j + 1) % a.length; if (!skip(i, j)) hide(k, away([a[j]!, b[j]!, b[m]!, a[m]!], mix(mix(a[0]!, a[a.length >> 1]!, 0.5), mix(b[0]!, b[b.length >> 1]!, 0.5), 0.5)), o); } }
  cap(ribs[0]!); cap(ribs.at(-1)!);
};
/** A box's rib: its corners at x, half width `w` about `z`, from `lo` to `hi`. */
const ring = (x: number, z: number, w: number, lo: number, hi: number, w2 = w, rake = 0): P[] => [[x - rake, hi, z + w2], [x - rake, hi, z - w2], [x, lo, z - w], [x, lo, z + w]];

/** A tank between saddles: domed ends, straps, a seam. Its middle, its radius, its half length, and which way it lies. */
function tank(k: Kit, c: P, r: number, half: number, along: P = [1, 0, 0], coat: Coat = "armour", straps = 3) {
  const a = V(c, along, -half), cyl = half * 2 - r * 0.7;
  k.lathe(coat, a, along, [[0, 0], [r * 0.04, r * 0.45], [r * 0.15, r * 0.78], [r * 0.35, r]], 40);
  const n = Math.max(2, Math.round(cyl / 34)); for (let i = 0; i < n; i++) { const x0 = r * 0.35 + (cyl * i) / n, x1 = r * 0.35 + (cyl * (i + 1)) / n; k.lathe(k.r() < 0.16 ? "band" : coat, a, along, [[x0, r], [x1, r]], 40); k.lathe("weld", a, along, [[x1 - 0.6, r], [x1, r + 0.5], [x1 + 0.6, r]], 40); }
  k.lathe(coat, a, along, [[half * 2 - r * 0.35, r], [half * 2 - r * 0.15, r * 0.78], [half * 2 - r * 0.04, r * 0.45], [half * 2, 0]], 40);
  for (let i = 0; i < straps; i++) { const x = half * 2 * ((i + 0.5) / straps); k.lathe("frame", a, along, [[x - 4, r], [x - 4, r + 2.4], [x + 4, r + 2.4], [x + 4, r]], 40); }
}
/** Pipes side by side through a list of points. */
function pipes(k: Kit, pts: readonly P[], n: number, r: number, side: P, coat: Coat = "metal") {
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * r * 2.7; for (let j = 0; j + 1 < pts.length; j++) { const a = V(pts[j]!, side, o), b = V(pts[j + 1]!, side, o); k.tube(coat, a, b, r, r, 12, true); const l = L(D(a, b)), m = Math.floor(l / 40), u = N(D(a, b)); for (let c = 1; c <= m; c++) k.tube("frame", V(a, u, (c * l) / (m + 1) - 1.2), V(a, u, (c * l) / (m + 1) + 1.2), r * 1.35, r * 1.35, 12, true); } }
}
/** Missile cells let into a face: a plain plate with rows of round lids, one standing open. */
function cells(k: Kit, q: Quad, nu: number, nv: number, r: number, open = -1) {
  const f = k.frame(q); k.plate("frame", q, 3, 0.6);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const c = V(on(q, (i + 0.5) / nu, (j + 0.5) / nv), f.n, 3), up = i * nv + j === open;
    k.lathe("dark", c, f.n, [[0, r * 1.24], [2, r * 1.24], [2, r * 1.02], [0.4, r * 1.02]], 24); if (up) { k.lathe("dark", c, f.n, [[0.5, r], [0.5, 0]], 24); k.lathe("band", V(V(c, f.u, -r * 1.2), f.n, r * 1.1), f.u, [[0, 0], [0, r], [1.6, r], [1.6, 0]], 24); }
    else { k.lathe(k.r() < 0.3 ? "band" : "armour", c, f.n, [[0.4, r], [2.2, r], [3.2, r * 0.86], [3.2, 0]], 24); bar(k, V(V(c, f.u, -r * 0.7), f.n, 3.8), V(V(c, f.u, r * 0.7), f.n, 3.8), r * 0.22, 1.4, "metal", f.n, 0.2); } }
}

/** The long gun, facing the nose before it is turned: a ring let into the deck, two cheeks, and a square barrel in bolted lengths, finned, with a blunt slotted end. `s`: 1 for the cruiser's, whose barrel reaches 500 m. */
export function longGun(k: Kit, x: number, y: number, z: number, turn: number, s = 1, lift = 0.045) {
  k.at(x, y, z, () => {
    k.lathe("frame", [0, -4, 0], [0, 1, 0], [[0, 66], [6, 66], [8, 63], [8, 0]], 56); for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; k.block("metal", Math.cos(a) * 61, 5.4, Math.sin(a) * 61, 3.4, 3.4, 3.4, 0.5); }
    k.lathe("armour", [0, 4, 0], [0, 1, 0], [[0, 57], [11, 57], [13, 55], [13, 0]], 56);
    // The cheeks: two thick plates cut from the same piece, one of them mended.
    for (const e of [1, -1] as const) { const z0 = e * 31, p = (a: number, b: number): P => [a, b, z0 + e * 6], poly: P[] = [p(-50, 16), p(44, 16), p(22, 74), p(-24, 74)]; slab(k, away([poly[0]!, poly[1]!, poly[2]!, poly[3]!], [0, 40, 0]), 12, { over: 5000, gaps: 0 }); k.tube("metal", [0, 58, z0 - e * 8], [0, 58, z0 + e * 15], 12, 12, 24, true); k.tube("dark", [0, 58, z0 + e * 14], [0, 58, z0 + e * 18], 6, 6, 16, true); }
    k.at(0, 58, 0, () => {
      // Breech and counterweight, slides, then the barrel in its cradle.
      block(k, [ring(-112, 0, 17, -17, 17), ring(-96, 0, 23, -22, 24), ring(-6, 0, 23, -22, 24), ring(22, 0, 19, -17, 19)], { over: 5000, gaps: 0, beads: 0.5 }); k.lathe("metal", [-112, 0, 0], [-1, 0, 0], [[0, 13], [9, 13], [11, 10], [11, 0]], 28);
      for (const e of [1, -1]) { k.tube("metal", [10, 21, e * 11], [138, 19, e * 11], 5, 5, 16, true); k.tube("dark", [-70, 27, e * 11], [16, 25, e * 11], 7.5, 7.5, 16, true); }
      const bars = (c: "armour" | "frame" | "metal" | "burn" | "dark", x: number, l: number, o: number, i: number) => { const t = o - i, m = (o + i) / 2; for (const e of [1, -1]) { k.block(c, x, e * m, 0, l, t, 2 * o, 0.5); k.block(c, x, 0, e * m, l, 2 * i, t, 0.5); } };
      k.block("dark", 80, 0, 0, 130, 34, 34, 1.5); k.block("dark", 290, 0, 0, 330, 19, 19, 1);
      for (let i = 0; i < 8; i++) {
        const a = 52 + i * 48, o = 20.5 - i * 0.7; bars("metal", a + 2.5, 5, o + 1.6, 9); k.block(i % 3 === 1 ? "armour" : "frame", a + 14, 0, 0, 18, o * 1.9, o * 1.9, 1.2);
        for (const e of [1, -1]) for (const f of [1, -1]) k.block("dark", a + 5.6, e * (o - 3), f * (o - 3), 1.6, 3, 3);
        for (let j = 0; j < 6; j++) bars(j % 3 === 1 ? "metal" : "dark", a + 26 + j * 3.6, 1.5, o * (j % 2 ? 0.96 : 0.88), 9);
      }
      // Stays, so it does not droop.
      for (const e of [1, -1]) { bar(k, [20, -17, e * 9], [250, -25, e * 4], 3, 4, "frame"); bar(k, [250, -25, e * 4], [420, -14, e * 5], 3, 4, "frame"); } for (const at of [110, 180, 250, 330]) bar(k, [at, -12, 0], [at, -25, 0], 5, 10, "frame", [1, 0, 0]);
      k.heat = 0.7; for (let i = 0; i < 4; i++) bars("burn", 442 + i * 15, 8, 18, 8.4); for (const e of [1, -1]) k.block("burn", 464, e * 15.6, 0, 50, 4.6, 35, 0.5); k.lathe("burn", [436, 0, 0], [1, 0, 0], [[0, 8.6], [54, 8.6], [54, 6.6]], 28); k.lathe("dark", [450, 0, 0], [1, 0, 0], [[0, 6.6], [40, 6.6]], 28, true); k.heat = 0;
    }, [0, 0, lift]);
    k.block("armour", -34, 24, 0, 44, 22, 44, 1.5); k.tube("dark", [-52, 22, 18], [-52, 46, 18], 1.2, 1, 6);
  }, [0, turn, 0], s);
}
/** A lesser gun: one fat barrel between two plates on a ring. */
function gun(k: Kit, x: number, y: number, z: number, r: number, turn = 0, under = false) {
  k.at(x, y, z, () => {
    k.lathe("frame", [0, -r * 0.2, 0], [0, 1, 0], [[0, r * 1.12], [r * 0.24, r * 1.12], [r * 0.24, 0]], 32); k.lathe("armour", [0, 0, 0], [0, 1, 0], [[0, r], [r * 0.2, r], [r * 0.24, r * 0.95], [r * 0.24, 0]], 32); const o: Hide = { size: [r * 1.1, r * 0.8], over: 1e9, gaps: 0, beads: 0 };
    for (const e of [1, -1]) slab(k, away([[-r * 0.9, r * 0.24, e * r * 0.62], [r * 0.8, r * 0.24, e * r * 0.62], [r * 0.5, r * 1.05, e * r * 0.5], [-r * 0.7, r * 1.05, e * r * 0.5]], [0, r * 0.6, 0]), r * 0.12, o);
    slab(k, away([[r * 0.78, r * 0.26, -r * 0.6], [r * 0.78, r * 0.26, r * 0.6], [r * 0.5, r * 1.05, r * 0.48], [r * 0.5, r * 1.05, -r * 0.48]], [0, r * 0.6, 0]), r * 0.1, o); slab(k, away([[-r * 0.7, r * 1.05, -r * 0.5], [r * 0.5, r * 1.05, -r * 0.5], [r * 0.5, r * 1.05, r * 0.5], [-r * 0.7, r * 1.05, r * 0.5]], [0, 0, 0]), r * 0.1, o);
    k.block("dark", -r * 0.75, r * 0.62, 0, r * 0.5, r * 0.6, r * 0.7, 0.4); k.at(r * 0.4, r * 0.68, 0, () => { k.block("dark", r * 0.5, 0, 0, r, r * 0.5, r * 0.5, 0.4); k.block("frame", r * 1.7, 0, 0, r * 1.5, r * 0.32, r * 0.32, 0.4); for (let i = 0; i < 5; i++) k.block("dark", r * (1.15 + i * 0.2), 0, 0, r * 0.07, r * 0.42, r * 0.42, 0.2); for (const e of [2.4, 2.62, 2.84]) k.block("metal", r * e, 0, 0, r * 0.13, r * 0.44, r * 0.44, 0.3); k.tube("dark", [r * 2.3, 0, 0], [r * 2.92, 0, 0], r * 0.13, r * 0.13, 16, true); }, [0, 0, 0.08]);
  }, [under ? Math.PI : 0, turn, 0]);
}
/** The bridge: a low cowl of the thickest plate aboard, with one slit in it. Looks at the nose. */
function slit(k: Kit, x: number, y: number, z: number, l: number, h: number, w: number) {
  const a = w / 2, o: Hide = { size: [l * 0.5, h * 0.7], over: 5000, gaps: 0 };
  k.at(x, y, z, () => {
    block(k, [ring(-l / 2, 0, a * 0.8, -4, h * 0.6), ring(-l * 0.2, 0, a, -4, h), ring(l * 0.28, 0, a, -4, h * 0.98)], o);
    const lo = (f: number): Quad => away([[l * 0.28 + 1, h * f, -a * 0.96], [l * 0.28 + 1, h * f, a * 0.96], [l * 0.28 + 1, h * (f + 0.26), a * 0.96], [l * 0.28 + 1, h * (f + 0.26), -a * 0.96]], [0, h / 2, 0]);
    // A thick lower lip and a brow, the slit in the shadow between them.
    k.quad("blind", push(lo(0.46), 0.6)); const g = k.frame(lo(0.46)), n = Math.floor(w / 5.4); for (let i = 0; i < n; i++) if (k.r() < 0.8) k.quad("port", sub4(push(lo(0.46), 1), (i + 0.12) / n, (i + 0.88) / n, 0.22, 0.72)); void g;
    slab(k, away([[l * 0.5, -4, -a * 0.86], [l * 0.5, -4, a * 0.86], [l * 0.44, h * 0.36, a], [l * 0.44, h * 0.36, -a]], [0, 0, 0]), l * 0.1, o); slab(k, away([[l * 0.16, h * 1.04, -a * 1.03], [l * 0.4, h * 0.95, -a * 1.03], [l * 0.4, h * 0.95, a * 1.03], [l * 0.16, h * 1.04, a * 1.03]], [0, 0, 0]), 5, o);
    k.tube("dark", [-l * 0.2, h, a * 0.6], [-l * 0.2, h * 1.55, a * 0.6], 0.9, 0.5, 6); k.tube("dark", [-l * 0.3, h * 0.8, -a * 0.5], [-l * 0.3, h * 1.35, -a * 0.5], 0.7, 0.4, 6);
  });
}
/** The mark, `s` metres across, painted on a face at (`u`, `v`). */
function mark(k: Kit, q: Quad, u: number, v: number, s: number, up = 4.6) { const n = k.frame(q).n, c = V(on(q, u, v), n, up), was = k.unit, top = N(D([n[0] * n[1], n[1] * n[1], n[2] * n[1]], [0, 1, 0])), r = X(top, n), e = (a: number, b: number) => V(V(c, r, (a * s) / 2), top, (b * s) / 2); k.unit = 1 / s; k.quad("mark", [e(-1, -1), e(1, -1), e(1, 1), e(-1, 1)]); k.unit = was; }
/** A drive on its thrust block. `x`: the bell's throat. */
function thruster(k: Kit, x: number, y: number, z: number, r: number, long = r) {
  k.heat = 0.3; k.lathe("frame", [x + r * 0.7, y, z], [1, 0, 0], [[0, r * 0.7], [4, r * 0.92], [long, r * 0.92], [long + 4, r * 0.6]], 32); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); bar(k, [x + r * 0.7, y + c * r * 0.95, z + s * r * 0.95], [x + r * 0.7 + long, y + c * r * 0.95, z + s * r * 0.95], r * 0.12, r * 0.12, "frame", [0, c, s]); } k.heat = 0;
  drive(k, x, y, z, r);
}
/** Work lights and a handrail along an edge: the only things aboard that are the size of a person. */
function edge(k: Kit, a: P, b: P, lights = true) {
  const l = L(D(a, b)), n = Math.max(1, Math.round(l / 9)); for (let i = 0; i <= n; i++) { const p = mix(a, b, i / n); k.tube("metal", p, V(p, [0, 1, 0], 2.6), 0.17, 0.17, 4); if (lights && i % 4 === 2) { k.tube("dark", p, V(p, [0, 1, 0], 4.4), 0.25, 0.2, 5); k.block("lamp", p[0], p[1] + 4.7, p[2], 1.1, 0.7, 1.1); } } for (const h of [1.4, 2.6]) k.tube("metal", V(a, [0, 1, 0], h), V(b, [0, 1, 0], h), 0.13, 0.13, 4);
}
const lamp = (k: Kit, x: number, y: number, z: number, s = 2) => k.block("lamp", x, y, z, s, s, s);
/** A side of armour: outer face from x0 to x1, `lo` to `hi` tall, at `z` (leaning in by `lean` at the top). */
const wall = (x0: number, x1: number, z: number, lo: number, hi: number, lean = 0, skew = 0): Quad => { const s = Math.sign(z); return away([[x0, lo, z], [x1, lo + skew, z], [x1, hi + skew, z - s * lean], [x0, hi, z - s * lean]], [(x0 + x1) / 2, (lo + hi) / 2, 0]); };

export const FAMILIES = ["a", "b", "c"] as const;
export type Family = (typeof FAMILIES)[number];

/** A. The sledge: two rails that don't match, rungs between them, a part let into each gap, and a plough of armour in front. */
function sledge(k: Kit, turn: number) {
  const R = 104, rungs = [-446, -300, -92, 96, 254, 404];
  girder(k, -470, 446, 0, R, 70, 50, 15, 9, [4, 11]);
  // The port rail was a pipeline once.
  k.lathe("armour", [-470, 0, -R], [1, 0, 0], [[0, 0], [0, 27], [6, 30], [300, 30]], 36); for (const [a, b, c] of [[300, 520, "band"], [520, 730, "armour"], [730, 906, "frame"]] as const) k.lathe(c, [-470, 0, -R], [1, 0, 0], [[a, 30], [b, 30]], 36);
  for (const x of [-420, -335, -170, -50, 50, 165, 260, 350, 425]) k.lathe("frame", [x, 0, -R], [1, 0, 0], [[-5, 30], [-5, 36], [5, 36], [5, 30]], 36); pipes(k, [[-440, 38, -R - 4], [-140, 38, -R - 4], [420, 38, -R - 4]], 2, 3, [0, 0, 1]);
  for (const x of rungs) for (const y of [27, -27]) ibeam(k, [x, y, -R - 16], [x, y, R + 22], 20, 24);
  // Aft: the reactor lies across her, in the open. Behind it, the lines to the drives.
  tank(k, [-372, 0, -4], 54, 86, [0, 0, 1], "armour", 4); for (const e of [1, -1]) { bar(k, [-446, -34, e * 44], [-300, -34, e * 44], 12, 14); bar(k, [-446, 27, e * 44], [-400, 40, e * 44], 8, 8); } pipes(k, [[-372, 20, 84], [-430, 8, R], [-470, 0, R]], 2, 5, [0, 1, 0]); pipes(k, [[-372, 20, -90], [-440, 34, -R], [-474, 34, -R]], 2, 4, [0, 1, 0]);
  // Fuel: two tanks where three would go.
  tank(k, [-196, 4, 46], 40, 92, [1, 0, 0], "band"); tank(k, [-196, -2, -34], 34, 92); for (const x of [-262, -130]) bar(k, [x, -44, -R], [x, -44, R], 10, 10);
  // Amidships: the magazine, and the gun's deck on top of it.
  block(k, [ring(-78, 0, 62, -70, 34), ring(84, 0, 62, -70, 34)]); const deck: Quad = [[-100, 46, -R - 34], [104, 46, -R - 34], [104, 46, R + 30], [-100, 46, R + 30]]; slab(k, away(deck, [0, 0, 0]), 9);
  longGun(k, 2, 52, 0, turn);
  // Forward: missiles, then a gap you can see through.
  block(k, [ring(110, 0, 58, -56, 38), ring(240, 0, 58, -56, 38)]); cells(k, away([[116, 40, -50], [234, 40, -50], [234, 40, 50], [116, 40, 50]], [0, 0, 0]), 6, 5, 8, 13);
  bar(k, [264, 0, -R + 26], [394, 0, R - 30], 9, 12, "armour"); bar(k, [264, 0, R - 30], [394, 0, -R + 26], 9, 12); pipes(k, [[250, -20, -18], [410, -20, -18]], 3, 5, [0, 0, 1]);
  slit(k, 330, 36, R + 4, 86, 32, 64);
  // The plough: two faces, one taller, welded up out of whatever was thickest.
  const face = (z0: number, z1: number, y0: number, y1: number, x: number): Quad => away([[x + 88 - Math.abs(z0) * 0.32, y0, z0], [x + 88 - Math.abs(z1) * 0.32, y0, z1], [x - Math.abs(z1) * 0.32, y1, z1], [x - Math.abs(z0) * 0.32, y1, z0]], [0, 0, 0]);
  const p = face(-4, -166, -100, 78, 492), s = face(4, 152, -118, 62, 498); slab(k, p, 20, { coat: "olive" }); slab(k, s, 22, { coat: "armour" }); slab(k, push(sub4(s, 0.12, 0.86, 0.14, 0.6), 9), 9, { coat: "haze" }); mark(k, p, 0.5, 0.52, 92, 5);
  for (const z of [-R, R]) for (const y of [30, -30]) { bar(k, [404, y, z], [476 - y * 0.35, y - 24, z * 0.9], 14, 16); bar(k, [404, y, z], [488 - y * 0.4, y * 1.3, z * 0.35], 9, 10); } bar(k, [400, -40, 0], [530, -80, 0], 16, 20); ibeam(k, [472, -30, -136], [472, -30, 126], 14, 18);
  // What is hung on the sides, and what never was.
  const st: Quad[] = [wall(-420, -322, R + 72, -58, 34, 6), wall(-296, -44, R + 60, -86, 44, 14, -5), wall(96, 284, R + 52, -44, 38, 6, 6)]; st.forEach((q, i) => slab(k, q, 9, { coat: (["olive", "armour", "haze"] as const)[i]! })); slab(k, push(wall(-250, -120, R + 58, -62, 6, 6), 9), 7, { coat: "primer" }); const pt = [wall(-330, 6, -R - 56, -80, 42, 12, 5), wall(150, 330, -R - 58, -62, 48, 12)]; pt.forEach((q, i) => slab(k, q, 9, { coat: i ? "band" : "haze" })); mark(k, pt[1]!, 0.5, 0.5, 84); mark(k, st[1]!, st[1]![0]![0] < st[1]![1]![0] ? 0.8 : 0.2, 0.54, 84); for (const z of [-R - 30, R + 26]) edge(k, [-98, 47, z], [102, 47, z]); edge(k, [-300, 40, R + 20], [-100, 40, R + 20]); edge(k, [110, 40, R - 22], [280, 40, R - 22]);  edge(k, [400, 32, -84], [400, 32, 84]);
  for (const x of [-420, -250, -160, 0, 100, 230]) for (const y of [24, -36]) bar(k, [x, y, R + 20], [x, y, R + 50], 8, 8); for (const x of [-280, -170, -60, 110, 230, 370]) for (const y of [24, -36]) bar(k, [x, y, -R - 24], [x, y, -R - 48], 8, 8);
  gun(k, -404, 44, R + 2, 24, 0.5); gun(k, -240, 44, R + 2, 22, 0.2); gun(k, 180, 44, R, 22, -0.25); gun(k, -250, 42, -R, 22, -0.3); gun(k, 300, 42, -R, 24, -0.15); for (const [x, z] of [[-404, R], [-240, R], [180, R], [-250, -R], [300, -R]] as const) k.block("frame", x, 38, z, 62, 9, 60, 1); gun(k, 170, -58, 0, 24, 0, true); gun(k, -196, -52, 0, 22, 0, true); k.block("frame", -196, -47, 0, 60, 10, 70, 1);
  thruster(k, -470, 0, R, 62, 58); k.at(0, 0, 0, () => { thruster(k, -480, 40, -R, 34, 30); thruster(k, -480, -38, -R, 34, 30); }); slab(k, away([[-466, -76, -R - 40], [-466, -76, -R + 40], [-466, 78, -R + 40], [-466, 78, -R - 40]], [0, 0, -R]), 12);
  for (const x of [-380, -200, 180, 330]) lamp(k, x, 34, -R + 34); for (const x of [-120, 90]) lamp(k, x, 52, 120);
}

/** B. The ribs: a ship begun and never finished: a keel, a row of great hoops, the machinery hanging inside, a skull of armour in front. */
function ribs(k: Kit, turn: number) {
  const at = [-392, -296, -200, -104, 40, 136, 232, 328] as const, hw = [92, 122, 142, 150, 150, 142, 126, 104], hi = [66, 84, 92, 94, 94, 90, 80, 64], lo = [-84, -104, -114, -118, -118, -114, -106, -94], n = 14;
  /** A point on hoop `i` (or between two), `a` round from the top, starboard first; `out` metres off it. */
  const pt = (i: number, a: number, out = 0): P => { const j = Math.min(at.length - 2, Math.floor(i)), f = i - j, w = hw[j]! + (hw[j + 1]! - hw[j]!) * f + out, t = hi[j]! + (hi[j + 1]! - hi[j]!) * f + out, b = lo[j]! + (lo[j + 1]! - lo[j]!) * f - out, c = Math.cos(a), s = Math.sin(a), e = 0.72; return [at[j]! + (at[j + 1]! - at[j]!) * f, (c >= 0 ? t : -b) * Math.sign(c) * Math.abs(c) ** e, w * Math.sign(s) * Math.abs(s) ** e]; };
  const A = (j: number) => ((j + 0.5) / n) * Math.PI * 2;
  at.forEach((_, i) => { for (let j = 0; j < n; j++) { const a = pt(i, A(j)), b = pt(i, A(j + 1)); if (i === 2 && j === 3) continue; const m = mix(a, b, 0.5), up = N([0, m[1], m[2]]); ibeam(k, V(a, N(D(a, b)), -4), V(b, N(D(a, b)), 4), 17, 21, k.r() < 0.12 ? "armour" : "frame", up); bead(k, V(a, [1, 0, 0], -9), V(a, [1, 0, 0], 9), 1); } });
  // The keel, the stringers.
  ibeam(k, [-440, -112, 0], [350, -112, 0], 54, 44); bar(k, [-440, -138, 0], [380, -138, 0], 30, 12, "armour");
  for (const j of [1, 3, 6, 10, 12]) for (let i = 0; i < 7; i++) { if (j === 10 && i === 4) continue; bar(k, pt(i, A(j), 4), pt(i + 1, A(j), 4), 7, 8, "frame", N([0, pt(i, A(j))[1], pt(i, A(j))[2]])); }
  // Inside: the reactor, its shaft, the gun's well, the missile cells.
  tank(k, [-254, -10, 0], 66, 112, [1, 0, 0], "armour", 4); for (const x of [-296, -200]) for (const e of [1, -1]) { bar(k, [x, -62, e * 34], [x, -100, e * 60], 10, 12); bar(k, [x, 40, e * 44], [x, 70, e * 72], 7, 8); }
  pipes(k, [[-366, 24, 52], [-428, 30, 40]], 3, 6, [0, 0, 1]); k.lathe("frame", [-32, -100, 0], [0, 1, 0], [[0, 62], [10, 62], [10, 54], [176, 54], [186, 62], [196, 62]], 44); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; bar(k, [-32 + Math.cos(a) * 55, -88, Math.sin(a) * 55], [-32 + Math.cos(a) * 55, 74, Math.sin(a) * 55], 4, 5, "armour", [Math.cos(a), 0, Math.sin(a)], 0); } pipes(k, [[-142, -10, 0], [-84, -10, 0]], 3, 13, [0, 0, 1], "metal");
  block(k, [ring(66, 0, 62, -50, 74), ring(166, 0, 58, -50, 72)], { coat: "olive" }); cells(k, away([[72, 76, -48], [160, 74, -48], [160, 74, 48], [72, 76, 48]], [0, 0, 0]), 4, 4, 9, 5); for (const e of [1, -1]) bar(k, [116, -52, e * 40], [116, -96, e * 22], 14, 16); pipes(k, [[166, -20, 0], [326, -20, 0]], 2, 10, [0, 0, 1], "armour");
  // The gun stands on the two middle hoops.
  slab(k, away([[-122, 102, -84], [58, 102, -84], [58, 102, 84], [-122, 102, 84]], [0, 0, 0]), 10); for (const e of [1, -1]) for (const x of [-104, 40]) bar(k, [x, 94, e * 78], [x, 78, e * 122], 12, 14); longGun(k, -32, 107, 0, turn);
  // The skin there is: over the reactor to port, one shoulder to starboard, and the skull.
  const skin = (i0: number, i1: number, j: number, out = 12, o: Hide = {}) => slab(k, away([pt(i0, A(j), out), pt(i1, A(j), out), pt(i1, A(j + 1), out), pt(i0, A(j + 1), out)], [(pt(i0, 0)[0] + pt(i1, 0)[0]) / 2, 0, 0]), 7, { over: 5000, ...o });
  for (const j of [9, 10, 11]) { skin(0.92, 2.06, j, 12, { coat: "band" }); if (j === 9) skin(2.14, 3.3, j, 14, { coat: "primer" }); } for (const j of [2, 3]) skin(4.9, 6.05, j, 12, { coat: "olive" }); for (const j of [2, 3]) skin(1.1, 2.7, j, 13, { coat: "haze" }); skin(5.1, 6.1, 10, 12, { coat: "olive" }); skin(4.0, 4.9, 4, 12, { coat: "primer" }); for (const e of [1, -1]) edge(k, [-120, 103, e * 82], [56, 103, e * 82]); for (const e of [1, -1]) edge(k, [-380, -90, e * 24], [320, -90, e * 24]);
  { const q = away([pt(1, A(10), 12), pt(2, A(10), 12), pt(2, A(11), 12), pt(1, A(11), 12)], [-250, 0, 0]); mark(k, q, 0.5, 0.5, 58, 5); const s = away([pt(1.1, A(2), 13), pt(2.7, A(2), 13), pt(2.7, A(3), 13), pt(1.1, A(3), 13)], [-250, 0, 0]); mark(k, s, 0.62, 0.5, 58, 5); }
  // The skull: closed plate from the last hoops to a blunt, split snout.
  const head = (x: number, w: number, t: number, b: number, z = 0): P[] => { const c = 0.42; return [[x, t, z + w * (1 - c)], [x, t, z - w * (1 - c)], [x, t * 0.42, z - w], [x, b * 0.42, z - w], [x, b, z - w * (1 - c)], [x, b, z + w * (1 - c)], [x, b * 0.42, z + w], [x, t * 0.42, z + w]]; };
  const upper = [head(318, 116, 72, -20), head(420, 100, 64, -14), head(520, 74, 44, -8), head(578, 46, 22, -4)], jaw = [head(318, 112, -34, -108), head(430, 92, -32, -102), head(520, 62, -30, -78), head(552, 40, -30, -58)];
  const flat = (r: P[][], lid: number) => r.map((h) => h.map((p): P => (lid > 0 ? (p[1] < 0 ? [p[0], -14, p[2]] : p) : p[1] > -36 ? [p[0], -34, p[2]] : p))); block(k, flat(upper, 1), { coat: "haze" }); block(k, flat(jaw, -1));
  k.block("dark", 440, -24, 0, 190, 22, 120); k.block("frame", 330, -20, 0, 40, 180, 60);
  slit(k, 392, 66, 26, 84, 26, 74);
  // Drives: one from a far bigger ship, and four to turn her.
  thruster(k, -442, -8, 0, 84, 40); for (const [y, z] of [[62, 74], [62, -74], [-74, 78], [-74, -78]] as const) { thruster(k, -424, y * 0.86, z * 0.95, 20, 26); bar(k, [-400, y * 0.86, z * 0.95], [-392, y * 0.9, z * 1.0], 18, 18); } for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39; bar(k, [-392, Math.cos(a) * 74, Math.sin(a) * 84], [-376, Math.cos(a) * 66 - 8, Math.sin(a) * 66], 9, 10, "frame", [1, 0, 0]); }
  for (const [i, j, r] of [[1, 0, 18], [2, 13, 16], [6, 0, 20]] as const) { const p = mix(pt(i, A(j)), pt(i, A(j === 0 ? -1 : j)), 0.5); k.block("frame", p[0], p[1] + 10, p[2], 46, 10, 44, 1); gun(k, p[0], p[1] + 15, p[2], r, j ? -0.4 : 0.3); } for (const x of [-250, 160]) gun(k, x, -146, 0, 24, 0, true);
  for (const x of [-330, -150, 90, 250]) lamp(k, x, -84, 30, 3);
}

/** C. The graft: two dead ships' halves on one truss: a tanker's drum behind, a freighter's bow in front, the gun on the bare bone between. */
function graft(k: Kit, turn: number) {
  const n = 18, R = 116, cz = 34, bays = [-418, -340, -262, -184, -106], p = (x: number, j: number, r = R): P => { const a = (j / n) * Math.PI * 2; return [x, Math.cos(a) * r, cz + Math.sin(a) * r]; };
  // The drum: an inner tank, ring frames, and the skin that is left.
  tank(k, [-262, 0, cz], 88, 176, [1, 0, 0], "primer", 4); for (const x of bays) for (let j = 0; j < n; j++) { const a = p(x, j, R - 9), b = p(x, j + 1, R - 9), m = mix(a, b, 0.5); ibeam(k, a, b, 11, 18, "frame", N([0, m[1], m[2] - cz])); }
  const bare = new Set(["1-2", "1-3", "1-4", "2-3", "2-4", "2-15", "3-15", "3-14", "0-10", "3-9", "2-9", "0-4"]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < n; j++) { const q = away([p(bays[i]!, j), p(bays[i + 1]!, j), p(bays[i + 1]!, j + 1), p(bays[i]!, j + 1)], [bays[i]! + 39, 0, cz]); if (bare.has(`${i}-${j}`)) { const m = mix(p(bays[i]!, j, R - 4), p(bays[i]!, j + 1, R - 4), 0.5), e = mix(p(bays[i + 1]!, j, R - 4), p(bays[i + 1]!, j + 1, R - 4), 0.5); bar(k, m, e, 6, 7, "frame", N([0, m[1], m[2] - cz])); } else slab(k, q, 5, { coat: "band", over: 5200 }); }
  for (const j of [4, 15]) mark(k, away([p(-184 + 0, j), p(-106, j), p(-106, j + 1), p(-184, j + 1)], [-145, 0, cz]), 0.5, 0.5, 40, 5);
  // Cross-braces fore and aft of it, and the drives: two alike, one not.
  for (const x of [-430, -96]) for (const [a, b] of [[0, 9], [4.5, 13.5], [2.25, 11.25], [6.75, 15.75]] as const) ibeam(k, p(x, a, R - 4), p(x, b, R - 4), 18, 18, "frame", [1, 0, 0]);
  k.heat = 0.25; for (let j = 0; j < n; j++) hide(k, away([p(-438, j, R - 6), p(-438, j + 1, R - 6), p(-440, j + 1, 34), p(-440, j, 34)], [0, 0, cz]), { over: 1e9 }); k.heat = 0;
  thruster(k, -474, -34, cz + 58, 54, 26); thruster(k, -474, -34, cz - 58, 54, 26); thruster(k, -470, 64, cz, 38, 22);
  // The waist: bare truss, three trunks through it, a deck across its middle for the gun.
  girder(k, -96, 262, -14, 0, 118, 112, 6, 14); for (const [y, z, r] of [[6, 22, 15], [-24, -20, 20], [22, -26, 9]] as const) pipes(k, [[-110, y, z], [270, y, z]], 1, r, [0, 0, 1], r > 14 ? "armour" : "metal");
  slab(k, away([[-26, 96, -88], [142, 96, -88], [142, 96, 88], [-26, 96, 88]], [58, 0, 0]), 11); for (const x of [-14, 130]) for (const e of [1, -1]) { bar(k, [x, 88, e * 76], [x > 0 ? 114 : 2, 46, e * 56], 12, 14); bar(k, [x, 86, e * 56], [x, 46, e * 56], 10, 10); } k.lathe("frame", [58, 44, 0], [0, 1, 0], [[0, 50], [44, 50]], 40);
  longGun(k, 58, 101, 0, turn);
  tank(k, [84, -108, 0], 32, 116, [1, 0, 0], "band", 3); for (const x of [0, 84, 168]) bar(k, [x, -70, 0], [x, -90, 0], 44, 14, "frame", [1, 0, 0]);
  // The bow: a slab-sided freighter's, cut off with a torch and turned to armour. It sits a little to port.
  const z = -46, bow = [ring(268, z, 84, -112, 78), ring(400, z, 88, -118, 78), ring(490, z, 82, -114, 72), ring(588, z, 42, -86, 22)]; block(k, bow, { coat: "olive" });
  const pf = away([[280, -96, z - 90], [470, -96, z - 90], [470, 62, z - 88], [280, 62, z - 88]], [380, 0, z]); slab(k, push(pf, 12), 9, { coat: "primer" }); mark(k, push(pf, 12), 0.45, 0.5, 100, 5); const sf = away([[300, -60, z + 92], [430, -66, z + 92], [430, 58, z + 92], [300, 64, z + 92]], [380, 0, z]); slab(k, push(sf, 10), 8, { coat: "haze" }); for (const e of [1, -1]) { edge(k, [-24, 97, e * 86], [140, 97, e * 86]); edge(k, [150, 52, e * 56], [250, 52, e * 56]); } edge(k, [290, 82, z - 78], [410, 82, z - 78]); edge(k, [-340, 118, cz + 18], [-190, 118, cz + 18]); mark(k, push(sf, 10), 0.5, 0.52, 82, 5);
  for (const y of [-92, 58]) for (const e of [1, -1]) { bar(k, [214, y * 0.62, e * 56], [286, y * 0.9, z + e * 78], 15, 16, "armour"); bar(k, [-60, y * 0.62, e * 56], [-112, y * 1.1, cz + e * 62], 15, 16, "armour"); } ibeam(k, [262, -16, z - 96], [262, -16, z + 96], 24, 150, "frame");
  cells(k, away([[290, 80, z - 60], [380, 80, z - 60], [380, 80, z + 30], [290, 80, z + 30]], [330, 0, z]), 4, 4, 9, 6);
  slit(k, 448, 72, z + 34, 78, 25, 70);
  gun(k, 420, 80, z - 48, 24, -0.2); gun(k, -300, 118, cz, 17, 0.3); gun(k, -160, 118, cz, 17, -0.35); for (const x of [-300, -160]) k.block("frame", x, 113, cz, 46, 10, 44, 1); gun(k, 350, -118, z, 24, 0, true); gun(k, -230, -118, cz, 24, 0, true); k.block("frame", -230, -113, cz, 60, 10, 58, 1);
  for (const x of [-60, 100, 220]) lamp(k, x, 40, -44, 3);
}

/** The corvettes: the same three ideas with less of everything. */
function corvetteA(k: Kit) {
  const R = 46; girder(k, -210, 196, 0, R, 34, 24, 11, 5, [3]); k.lathe("armour", [-214, 0, -R], [1, 0, 0], [[0, 0], [0, 14], [250, 14]], 28); k.lathe("band", [-214, 0, -R], [1, 0, 0], [[250, 14], [372, 14]], 28); for (const x of [-190, -120, -40, 40, 110]) k.lathe("frame", [x, 0, -R], [1, 0, 0], [[-3, 14], [-3, 17.5], [3, 17.5], [3, 14]], 28);
  for (const x of [-198, -112, -20, 66, 150]) for (const y of [13, -13]) ibeam(k, [x, y, -R - 8], [x, y, R + 10], 10, 12);
  tank(k, [-155, 0, 0], 28, 38, [0, 0, 1], "armour", 3); tank(k, [-66, 0, 14], 20, 40, [1, 0, 0], "band", 2); block(k, [ring(-14, 0, 28, -32, 18), ring(60, 0, 28, -32, 18)], { over: 5000 }); slab(k, away([[-26, 23, -58], [72, 23, -58], [72, 23, 60], [-26, 23, 60]], [0, 0, 0]), 5); gun(k, 20, 26, 0, 27, -0.25);
  cells(k, away([[80, 14, -26], [138, 14, -26], [138, 14, 26], [80, 14, 26]], [100, 0, 0]), 4, 3, 6, 5); block(k, [ring(78, 0, 28, -26, 13), ring(140, 0, 28, -26, 13)]); slit(k, 128, 18, R + 2, 46, 17, 34);
  const f = (z0: number, z1: number, y0: number, y1: number, x: number): Quad => away([[x + 44 - Math.abs(z0) * 0.32, y0, z0], [x + 44 - Math.abs(z1) * 0.32, y0, z1], [x - Math.abs(z1) * 0.32, y1, z1], [x - Math.abs(z0) * 0.32, y1, z0]], [0, 0, 0]), p = f(-2, -78, -48, 36, 226), s = f(2, 70, -56, 28, 230); slab(k, p, 9, { over: 5000, coat: "olive" }); slab(k, s, 10, { over: 5000 }); slab(k, push(sub4(s, 0.14, 0.82, 0.16, 0.6), 5), 5, { coat: "band", over: 5000 }); mark(k, p, 0.5, 0.52, 44, 4);
  for (const z of [-R, R]) for (const y of [14, -14]) bar(k, [160, y, z], [222 - y * 0.4, y - 10, z * 0.9], 7, 8); bar(k, [150, -14, 0], [244, -34, 0], 8, 9);
  const q = [wall(-148, -34, R + 30, -36, 22, 5), wall(-20, 96, R + 27, -34, 18, 5, 3)], o = [wall(-150, 40, -R - 25, -36, 22, 5, 2)]; [...q, ...o].forEach((w, i) => slab(k, w, 5, { over: 5000, coat: (["haze", "armour", "olive"] as const)[i]! })); mark(k, q[0]!, 0.5, 0.5, 40, 4); mark(k, o[0]!, 0.5, 0.5, 40, 4); for (const x of [-130, -60, 10, 70]) bar(k, [x, -4, R + 9], [x, -4, R + 25], 5, 6); for (const x of [-130, -40, 20]) bar(k, [x, -4, -R - 12], [x, -4, -R - 21], 5, 6);
  thruster(k, -206, 0, R, 40, 26); thruster(k, -214, 0, -R, 20, 12); gun(k, -150, 32, R, 11, 0.4); lamp(k, 100, 20, -40);
}
function corvetteB(k: Kit) {
  const at = [-150, -96, -42, 32, 86, 132], hw = [48, 64, 70, 70, 62, 50], hi = [34, 42, 45, 45, 40, 32], lo = [-46, -56, -60, -60, -56, -48], n = 12, A = (j: number) => ((j + 0.5) / n) * Math.PI * 2;
  const pt = (i: number, a: number, o = 0): P => { const c = Math.cos(a), s = Math.sin(a), e = 0.72; return [at[i]!, (c >= 0 ? hi[i]! + o : -lo[i]! + o) * Math.sign(c) * Math.abs(c) ** e, (hw[i]! + o) * Math.sign(s) * Math.abs(s) ** e]; };
  at.forEach((_, i) => { for (let j = 0; j < n; j++) { const a = pt(i, A(j)), b = pt(i, A(j + 1)), m = mix(a, b, 0.5), u = N(D(a, b)); ibeam(k, V(a, u, -2), V(b, u, 2), 9, 11, k.r() < 0.12 ? "armour" : "frame", N([0, m[1], m[2]])); } }); for (const j of [1, 3, 8, 10]) for (let i = 0; i < 5; i++) bar(k, pt(i, A(j), 2), pt(i + 1, A(j), 2), 4, 5, "frame", N([0, pt(i, A(j))[1], pt(i, A(j))[2]]));
  ibeam(k, [-176, -58, 0], [150, -58, 0], 28, 22); tank(k, [-84, -6, 0], 33, 54, [1, 0, 0], "armour", 3); k.lathe("frame", [-5, -48, 0], [0, 1, 0], [[0, 28], [92, 28]], 36); block(k, [ring(38, 0, 30, -40, 34), ring(82, 0, 28, -40, 32)], { over: 5000 }); cells(k, away([[40, 36, -25], [80, 34, -25], [80, 34, 25], [40, 36, 25]], [60, 0, 0]), 3, 4, 5.2, 4);
  slab(k, away([[-46, 50, -44], [36, 50, -44], [36, 50, 44], [-46, 50, 44]], [0, 0, 0]), 5); gun(k, -5, 53, 0, 27, -0.2);
  const skin = (i: number, j: number, coat: Coat, o = 7) => { const q = away([pt(i, A(j), o), pt(i + 1, A(j), o), pt(i + 1, A(j + 1), o), pt(i, A(j + 1), o)], [at[i]! + 20, 0, 0]); slab(k, q, 4, { over: 5000, coat }); return q; }; for (const j of [7, 8, 9]) skin(0, j, "band"); mark(k, skin(1, 8, "band"), 0.5, 0.5, 32, 4); for (const j of [1, 2]) skin(3, j, "olive"); mark(k, skin(1, 2, "haze"), 0.5, 0.5, 32, 4); skin(2, 3, "primer"); skin(4, 2, "olive");
  const head = (x: number, w: number, t: number, b: number): P[] => [[x, t, w * 0.58], [x, t, -w * 0.58], [x, t * 0.42, -w], [x, b, -w * 0.9], [x, b, w * 0.9], [x, t * 0.42, w]], jaw = (x: number, w: number, t: number, b: number): P[] => [[x, t, w * 0.9], [x, t, -w * 0.9], [x, t - 12, -w], [x, b, -w * 0.58], [x, b, w * 0.58], [x, t - 12, w]];
  block(k, [head(128, 56, 38, -7), head(180, 48, 33, -7), head(238, 34, 20, -6), head(268, 20, 9, -5)], { over: 5000, coat: "haze" }); block(k, [jaw(128, 54, -17, -54), jaw(188, 44, -17, -50), jaw(244, 26, -17, -36)], { over: 5000 }); k.block("dark", 180, -12, 0, 90, 14, 56);
  slit(k, 166, 34, 12, 42, 15, 38); thruster(k, -198, -4, 0, 46, 24); for (const [y, z] of [[30, 38], [30, -38], [-40, 42], [-40, -42]] as const) thruster(k, -180, y, z, 11, 16); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; bar(k, [-150, Math.cos(a) * 40 - 4, Math.sin(a) * 46], [-142, Math.cos(a) * 30 - 5, Math.sin(a) * 30], 5, 6, "frame", [1, 0, 0]); } gun(k, 30, -72, 0, 12, 0, true); lamp(k, -30, -40, 14);
}
function corvetteC(k: Kit) {
  const n = 14, R = 54, cz = 13, b = [-196, -146, -96, -46], p = (x: number, j: number, r = R): P => { const a = (j / n) * Math.PI * 2; return [x, Math.cos(a) * r, cz + Math.sin(a) * r]; };
  tank(k, [-121, 0, cz], 40, 82, [1, 0, 0], "primer", 3); for (const x of b) for (let j = 0; j < n; j++) { const a = p(x, j, R - 5), e = p(x, j + 1, R - 5), m = mix(a, e, 0.5); ibeam(k, a, e, 7, 10, "frame", N([0, m[1], m[2] - cz])); } const bare = new Set(["1-2", "1-3", "2-3", "0-11", "2-10", "1-10"]);
  for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) { const q = away([p(b[i]!, j), p(b[i + 1]!, j), p(b[i + 1]!, j + 1), p(b[i]!, j + 1)], [b[i]! + 25, 0, cz]); if (bare.has(`${i}-${j}`)) continue; slab(k, q, 3, { over: 5000, coat: "band" }); if (i === 2 && (j === 4 || j === 9)) mark(k, q, 0.5, 0.5, 26, 4); }
  for (const x of [-202, -41]) for (const [a, c] of [[0, 7], [3.5, 10.5], [1.75, 8.75], [5.25, 12.25]] as const) ibeam(k, p(x, a, R - 2), p(x, c, R - 2), 10, 10, "frame", [1, 0, 0]); k.heat = 0.25; for (let j = 0; j < n; j++) hide(k, away([p(-206, j, R - 3), p(-206, j + 1, R - 3), p(-207, j + 1, 16), p(-207, j, 16)], [0, 0, cz]), { over: 1e9 }); k.heat = 0; thruster(k, -226, -8, cz + 24, 25, 12); thruster(k, -226, -8, cz - 26, 25, 12); thruster(k, -222, 34, cz, 14, 10);
  girder(k, -42, 118, -6, 0, 54, 50, 5, 7); pipes(k, [[-46, 0, 8], [122, 0, 8]], 1, 8, [0, 0, 1], "armour"); pipes(k, [[-46, -14, -10], [122, -14, -10]], 2, 4, [0, 0, 1]); slab(k, away([[2, 44, -42], [84, 44, -42], [84, 44, 42], [2, 44, 42]], [40, 0, 0]), 5); for (const x of [10, 76]) for (const e of [1, -1]) bar(k, [x, 40, e * 34], [x, 20, e * 25], 6, 7); gun(k, 43, 47, 0, 28, -0.25);
  const z = -20; block(k, [ring(120, z, 38, -52, 36), ring(186, z, 40, -54, 36), ring(226, z, 38, -52, 33), ring(270, z, 20, -39, 9)], { over: 5000, coat: "olive" }); const q = away([[126, -42, z - 45], [212, -42, z - 45], [212, 28, z - 44], [126, 28, z - 44]], [170, 0, z]); slab(k, push(q, 2), 5, { coat: "haze" }); mark(k, push(q, 2), 0.5, 0.5, 44, 4); const s = away([[136, -34, z + 47], [196, -36, z + 47], [196, 24, z + 46], [136, 28, z + 46]], [170, 0, z]); slab(k, s, 5, { coat: "primer" }); mark(k, s, 0.5, 0.5, 38, 4);
  cells(k, away([[128, 37, z - 28], [170, 37, z - 28], [170, 37, z + 14], [128, 37, z + 14]], [150, 0, z]), 3, 3, 5.6, 4); slit(k, 200, 34, z + 14, 40, 14, 34); for (const y of [-40, 26]) for (const e of [1, -1]) { bar(k, [100, y * 0.6, e * 25], [128, y * 0.9, z + e * 34], 8, 8, "armour"); bar(k, [-26, y * 0.6, e * 25], [-48, y * 1.1, cz + e * 28], 8, 8, "armour"); } gun(k, -110, 56, cz, 12, 0.3); gun(k, 160, -54, z, 12, 0, true); lamp(k, 40, 24, -20);
}

/** A Liberation ship of a family. `turn`: which way the cruiser's long gun looks, radians to port. */
export function rebel(k: Kit, kind: "cruiser" | "corvette", family: Family, turn = 0.42) {
  // Turned metal has no plate edges of its own: its paint is told so.
  const lathe = k.lathe.bind(k); k.lathe = (c, ...rest) => { const from = k.slots.get(c)?.rect.length ?? 0; lathe(c, ...rest); const s = k.slots.get(c); if (s) s.rect.fill(-1, from); };
  if (kind === "cruiser") ({ a: sledge, b: ribs, c: graft })[family](k, turn); else ({ a: corvetteA, b: corvetteB, c: corvetteC })[family](k);
}
