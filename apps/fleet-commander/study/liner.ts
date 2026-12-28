// A civilian liner, to hold up against the warships: everything they leave out. A smooth pale hull with brass along it,
// big windows in rows, open decks stepped up the back, pools, boats, and a garden under glass. No guns, no bare frame.
import { type Coat, type Kit, type P, type Quad, away, push } from "./kit.ts";
import { drive } from "./parts.ts";

const STERN = -1180, BOW = 1220, FULL = 0.42, POW = 2.5;
const along = (x: number) => (x - STERN) / (BOW - STERN);
/** How full the hull is at `x`, 0 to 1: a rounded stern, her widest a little aft of the middle, a long fine bow. */
const full = (x: number) => { const s = along(x); return s < FULL ? 0.5 + 0.5 * Math.sin((Math.PI / 2) * (s / FULL)) : Math.max(0, 1 - ((s - FULL) / (1 - FULL)) ** 2.3) ** 0.62; };
/** Her middle line rises toward the bow. */
const lift = (x: number) => 46 * Math.max(0, along(x) - 0.45) ** 1.6;
/** A point on the skin: `t` is how far round, 0 at starboard, a quarter turn at the top. */
const on = (x: number, t: number, out = 0): P => {
  const f = full(x), c = Math.cos(t), s = Math.sin(t), e = 2 / POW;
  return [x, lift(x) + (126 * f + out) * Math.sign(s) * Math.abs(s) ** e, (212 * f + out) * Math.sign(c) * Math.abs(c) ** e];
};
const normal = (x: number, t: number): P => {
  const h = 2, d = 0.004, a = on(x - h, t), b = on(x + h, t), p = on(x, t - d), q = on(x, t + d), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, v = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const, l = Math.hypot(...n) || 1, o = n[1] * (on(x, t)[1] - lift(x)) + n[2] * on(x, t)[2] < 0 ? -1 : 1;
  return [(n[0] / l) * o, (n[1] / l) * o, (n[2] / l) * o];
};
const mid = (q: Quad): P => [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, (q[0][2] + q[2][2]) / 2];

/** A band of smooth skin from `x0` to `x1` and `t0` to `t1`, standing `out` from the hull. */
function shell(k: Kit, c: Coat, x0: number, x1: number, t0: number, t1: number, nx: number, nt: number, out = 0) {
  const X = (i: number) => x0 + ((x1 - x0) * i) / nx, T = (j: number) => t0 + ((t1 - t0) * j) / nt, tone = [0.4, 0.5] as const;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nt; j++) {
    const q: Quad = [on(X(i), T(j), out), on(X(i), T(j + 1), out), on(X(i + 1), T(j + 1), out), on(X(i + 1), T(j), out)], n: Quad = [normal(X(i), T(j)), normal(X(i), T(j + 1)), normal(X(i + 1), T(j + 1)), normal(X(i + 1), T(j))];
    const same = away(q, [mid(q)[0], lift(X(i)), 0]) === q; k.quad(c, same ? q : [q[3], q[2], q[1], q[0]], tone, false, [X(i), T(j) * 160], same ? n : [n[3], n[2], n[1], n[0]]);
  }
}
/** A row of windows round the skin at `t`, each `w` by `h`. */
function row(k: Kit, x0: number, x1: number, t: number, w: number, h: number, pitch: number) {
  for (let x = x0; x < x1; x += pitch) { const s = h / 150, q: Quad = [on(x, t, 0.8), on(x + w, t, 0.8), on(x + w, t + s, 0.8), on(x, t + s, 0.8)]; k.quad(k.r() < 0.95 ? "window" : "blind", away(q, [x, lift(x), 0])); }
}

/** One deck of the stepped upper works: a glazed wall under a broad white eave, planked on top. */
function tier(k: Kit, x0: number, x1: number, wide: number, y: number, h: number, last: boolean) {
  const n = 96, edge = (i: number, out = 0): P => { const u = -1 + (2 * i) / n, r = (1 - Math.abs(u) ** 5) ** 0.5, x = (x0 + x1) / 2 + (u * (x1 - x0)) / 2; return [x + Math.sign(u) * out * Math.abs(u) ** 8, 0, (wide * full(x) + out) * r]; };
  const up = (p: P, yy: number): P => [p[0], yy, p[2]];
  for (let i = 0; i < n; i++) {
    const a = edge(i), b = edge(i + 1), A = edge(i, 13), C = edge(i + 1, 13), c: P = [(a[0] + b[0]) / 2, y + h / 2, 0], len = Math.hypot(b[0] - a[0], b[2] - a[2]), parts = Math.max(1, Math.round(len / 11));
    k.quad("cream", away([up(a, y), up(b, y), up(b, y + h), up(a, y + h)], c));
    // Tall panes between slim white posts, two storeys to a deck.
    for (let j = 0; j < parts; j++) for (const [lo, hi] of [[0.1, 0.44], [0.54, 0.9]] as const) { const m = (s: number): P => [a[0] + (b[0] - a[0]) * s, 0, a[2] + (b[2] - a[2]) * s], p = m((j + 0.1) / parts), q = m((j + 0.9) / parts); k.quad(k.r() < 0.96 ? "window" : "blind", push(away([up(p, y + h * lo), up(q, y + h * lo), up(q, y + h * hi), up(p, y + h * hi)], c), 0.6)); }
    const t = y + h, o: P = [c[0], t + 2, 0];
    k.quad("cream", away([up(A, t), up(C, t), up(C, t + 5), up(A, t + 5)], o)); k.quad("brass", push(away([up(A, t + 4), up(C, t + 4), up(C, t + 5.4), up(A, t + 5.4)], o), 0.4));
    k.quad("cream", away([up(a, t), up(b, t), up(C, t), up(A, t)], [c[0], t + 40, 0])); k.quad(last ? "cream" : "teak", away([up(A, t + 5), up(C, t + 5), [C[0], t + 5, 0], [A[0], t + 5, 0]], [c[0], t - 60, A[2] / 2]));
  }
}

export function liner(k: Kit) {
  shell(k, "cream", STERN, BOW, -Math.PI, Math.PI, 150, 72);
  { const c: P = [STERN, 0, 0]; for (let j = 0; j < 72; j++) { const a = on(STERN, (j / 36) * Math.PI), b = on(STERN, ((j + 1) / 36) * Math.PI); k.quad("cream", away([c, a, b, b], [0, 0, 0])); } }
  // Brass along the widest line, and a dark blue belly line under it.
  k.both(() => {
    shell(k, "brass", STERN + 6, BOW - 14, -0.035, 0.0, 150, 1, 1.6); shell(k, "band", STERN + 6, BOW - 40, -0.3, -0.1, 150, 2, 0.8); shell(k, "brass", STERN + 6, BOW - 40, -0.325, -0.308, 150, 1, 1.2);
    for (const [i, t] of [0.07, 0.17, 0.27].entries()) row(k, -1080 + i * 30, 1010 - i * 40, t, 8, 7, 12);
    row(k, 640, 1130, 0.42, 13, 15, 16);
    for (const [i, t] of [-0.42, -0.52].entries()) row(k, -900 + i * 50, 860 - i * 70, t, 6, 4, 13);
    // The boats: one long rank under the lowest deck.
    for (let i = 0; i < 19; i++) { const x = -640 + i * 58, p = on(x, 0.47, 7); k.lathe(i % 2 ? "cream" : "brass", [p[0] - 18, p[1], p[2]], [1, 0, 0], [[0, 0], [3, 4], [10, 6.5], [27, 6.5], [34, 3.5], [37, 0]], 16); }
    // A swept tail, thin as a sail, edged in brass.
    const root = (x: number): P => [x, 40, 96], tip = (x: number): P => [x, 210, 420], f: Quad = [root(-1130), root(-690), tip(-1130), tip(-1290)], c = mid(f);
    for (const s of [6, -6]) k.quad("cream", push(away(f, [c[0], c[1] - s * 20, c[2]]), 6));
    for (const [a, b, r] of [[f[1], f[2], 8], [f[2], f[3], 6], [f[3], f[0], 7]] as [P, P, number][]) k.tube("brass", a, b, r, r, 12, true);
    drive(k, STERN - 6, -10, 74, 40);
  });
  drive(k, STERN - 10, 6, 0, 52); k.lathe("brass", [STERN - 4, 0, 0], [1, 0, 0], [[0, 57], [0, 62], [14, 62], [14, 57]], 60);
  // The upper works: four decks stepped back like a hillside town, with pools on the open ends.
  const decks = [[-900, 720, 172, 92], [-800, 560, 142, 126], [-690, 400, 112, 160], [-560, 250, 84, 194]] as const;
  decks.forEach(([a, b, w, y], i) => tier(k, a, b, w, y, 29, i === 3));
  for (const [x, y, l, w] of [[-850, 126.6, 34, 40], [-745, 160.6, 30, 32], [-625, 194.6, 34, 24], [480, 160.6, 44, 34], [325, 194.6, 36, 28]] as const) { k.block("pool", x, y, 0, l * 2, 1.4, w * 2); for (const s of [1, -1]) { k.block("cream", x, y, s * (w + 2), l * 2 + 8, 3, 4, 0.5); k.block("cream", x + s * (l + 2), y, 0, 4, 3, w * 2, 0.5); } }
  // The garden: trees and lawns under a long glass roof with brass ribs.
  const G = [-420, 130] as const, y = 228, R = (x: number) => { const u = (2 * (x - G[0])) / (G[1] - G[0]) - 1; return Math.max(0, 1 - Math.abs(u) ** 2.6) ** 0.5; }, arch = (x: number, a: number, r = 1): P => [x, y + 54 * R(x) * r * Math.sin(a), 66 * R(x) * r * Math.cos(a)];
  for (let i = 0; i < 40; i++) { const a = G[0] + ((G[1] - G[0]) * i) / 40, b = G[0] + ((G[1] - G[0]) * (i + 1)) / 40; for (let j = 0; j < 14; j++) { const t = (j / 14) * Math.PI, u = ((j + 1) / 14) * Math.PI; k.quad("glass", away([arch(a, t), arch(b, t), arch(b, u), arch(a, u)], [(a + b) / 2, y - 20, 0])); if (i % 4 === 0) k.tube("brass", arch(a, t), arch(a, u), 1.1, 1.1, 6); if (j % 3 === 1) k.tube("brass", arch(a, t), arch(b, t), 0.7, 0.7, 6); } k.quad("leaf", [[a, y + 0.6, 60 * R(a)], [b, y + 0.6, 60 * R(b)], [b, y + 0.6, -60 * R(b)], [a, y + 0.6, -60 * R(a)]]); }
  for (let i = 0; i < 230; i++) { const x = k.span(G[0] + 24, G[1] - 24), z = k.span(-46, 46) * R(x), r = k.span(3.5, 8), h = k.span(7, 26) * R(x); if (Math.abs(z) < 5) continue; k.tube("teak", [x, y, z], [x, y + h, z], 0.7, 0.5, 5); k.lathe("leaf", [x, y + h - r * 0.4, z], [0, 1, 0], [[0, 0], [r * 0.3, r * 0.8], [r * 0.8, r], [r * 1.4, r * 0.7], [r * 1.8, 0]], 9); }
  for (let i = 0; i < 12; i++) k.block("lamp", G[0] + 40 + i * 42, y + 5, 0, 1.6, 1.6, 1.6);
  // The bridge is a lounge with a view: one low curved house, all window, at the head of the decks.
  tier(k, 575, 690, 96, 126, 20, true);
}
