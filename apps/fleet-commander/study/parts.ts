// What all three designs carry, whatever their shape: the navy's own drives, guns, radiators, hangars and bridge.
import * as THREE from "three";
import { type Kit, type P, type Quad, on, sub4 } from "./kit.ts";

/** An eight-cornered rib: `w` across and `h` tall about (x, y, z), its corners cut by `cw` across and `ch` down. Stern-to-nose skins go round it from the top, starboard first. */
export const rib = (x: number, y: number, z: number, w: number, h: number, cw = w * 0.28, ch = h * 0.3): P[] => {
  const a = w / 2, b = h / 2;
  return [[x, y + b, z + a - cw], [x, y + b, z - a + cw], [x, y + b - ch, z - a], [x, y - b + ch, z - a], [x, y - b, z - a + cw], [x, y - b, z + a - cw], [x, y - b + ch, z + a], [x, y + b - ch, z + a]];
};

/** A drive: a gimballed bell with cooling hoops, burnt metal outside, white-blue within. Its mouth looks aft (-x). */
export function drive(k: Kit, x: number, y: number, z: number, r: number) {
  const l = r * 1.75, was = k.heat;
  k.heat = 0.35; k.tube("dark", [x + l * 0.55, y, z], [x, y, z], r * 0.62, r * 0.7, 32);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); k.tube("metal", [x + l * 0.4, y + c * r * 0.8, z + s * r * 0.8], [x - l * 0.35, y + c * r * 0.74, z + s * r * 0.74], r * 0.035, r * 0.035, 8); }
  k.heat = 0.85; const bell: [number, number][] = [[0, r * 0.44], [l * 0.12, r * 0.6], [l * 0.3, r * 0.76], [l * 0.55, r * 0.91], [l * 0.8, r * 0.98], [l, r]];
  k.lathe("burn", [x, y, z], [-1, 0, 0], bell, 56);
  for (const at of [0.2, 0.38, 0.56, 0.74, 0.97]) { const b = bell.findIndex(([p]) => p >= l * at), [p0, r0] = bell[b - 1]!, [p1, r1] = bell[b]!, rr = r0 + ((r1 - r0) * (l * at - p0)) / (p1 - p0); k.lathe("burn", [x - l * at, y, z], [-1, 0, 0], [[-r * 0.03, rr], [-r * 0.02, rr + r * 0.045], [r * 0.02, rr + r * 0.045], [r * 0.03, rr]], 56); }
  k.heat = 1; k.lathe("burn", [x, y, z], [-1, 0, 0], bell.map(([p, q]) => [p, q * 0.955]), 56, true);
  k.lathe("drive", [x, y, z], [-1, 0, 0], [[l * 0.06, 0], [l * 0.07, r * 0.42]], 40, true); k.lathe("drive", [x, y, z], [-1, 0, 0], [[l * 0.12, r * 0.3], [l * 0.3, r * 0.1], [l * 0.45, 0]], 24);
  k.heat = was;
}

/** A main turret facing the nose: a drum let into the deck, a wedge-cheeked house, twin barrels in sleeves. `r`: the drum's radius. */
export function turret(k: Kit, x: number, y: number, z: number, r: number, turn = 0, lift = 0.06, under = false) {
  k.at(x, y, z, () => {
    k.lathe("dark", [0, -r * 0.1, 0], [0, 1, 0], [[0, r * 1.12], [r * 0.16, r * 1.12], [r * 0.2, r * 1.04]], 40); k.lathe("armour", [0, 0, 0], [0, 1, 0], [[0, r], [r * 0.22, r], [r * 0.26, r * 0.95], [r * 0.26, 0]], 40);
    const w = r * 0.86, y0 = r * 0.26, y1 = r * 0.86, plan: [number, number][] = [[-1.05, 0.62], [-0.7, 0.98], [0.35, 0.98], [0.95, 0.6]];
    for (const s of [1, -1] as const) for (let i = 0; i < 3; i++) { const [a, wa] = plan[i]!, [b, wb] = plan[i + 1]!, lo = 1, hi = 0.84, p = (t: number, q: number, v: number, yy: number): P => [t * r, yy, s * q * v * w], h1 = i === 2 ? y1 * 0.8 : y1;
      const q: Quad = s > 0 ? [p(a, wa, lo, y0), p(b, wb, lo, y0), p(b, wb, hi, h1), p(a, wa, hi, y1)] : [p(b, wb, lo, y0), p(a, wa, lo, y0), p(a, wa, hi, y1), p(b, wb, hi, h1)]; k.plates(q, { size: [r * 0.7, r * 0.5], thick: [r * 0.02, r * 0.05], bevel: r * 0.02, gap: r * 0.012, open: 0 }); }
    for (let i = 0; i < 3; i++) { const [a, wa] = plan[i]!, [b, wb] = plan[i + 1]!, h1 = i === 2 ? y1 * 0.8 : y1; k.plates([[a * r, y1, wa * w * 0.84], [b * r, h1, wb * w * 0.84], [b * r, h1, -wb * w * 0.84], [a * r, y1, -wa * w * 0.84]], { size: [r * 0.6, r * 0.6], thick: [r * 0.02, r * 0.06], bevel: r * 0.02, gap: r * 0.012, open: 0, band: i === 1 ? 0.4 : 0 }); }
    k.quad("dark", [[0.95 * r, y0, 0.6 * w], [0.95 * r, y0, -0.6 * w], [0.95 * r, y1 * 0.8, -0.5 * w], [0.95 * r, y1 * 0.8, 0.5 * w]]); k.block("dark", -1.12 * r, (y0 + y1) / 2, 0, r * 0.3, r * 0.42, w * 0.9, r * 0.05);
    for (const s of [1, -1]) k.at(r * 0.8, y1 * 0.62, s * r * 0.3, () => { k.tube("dark", [0, 0, 0], [r * 0.75, 0, 0], r * 0.15, r * 0.13, 20, true); k.tube("metal", [r * 0.6, 0, 0], [r * 2.7, 0, 0], r * 0.085, r * 0.07, 20); for (const p of [1.15, 1.7, 2.62]) k.tube("dark", [r * p, 0, 0], [r * (p + 0.14), 0, 0], r * 0.115, r * 0.115, 20, true); }, [0, 0, lift]);
    k.block("metal", -r * 0.3, y1 + r * 0.05, r * 0.3, r * 0.3, r * 0.1, r * 0.22, r * 0.02); k.tube("dark", [-r * 0.45, y1, -r * 0.3], [-r * 0.45, y1 + r * 0.4, -r * 0.3], r * 0.03, r * 0.02, 8);
  }, [under ? Math.PI : 0, turn, 0]);
}

/** A point-defence mount: a ball in a collar with a short cluster of barrels. */
export function guard(k: Kit, p: P, r: number, up: 1 | -1 = 1) {
  k.at(p[0], p[1], p[2], () => { k.tube("dark", [0, -r * 0.2, 0], [0, r * 0.5, 0], r * 1.25, r * 1.1, 18, true); k.lathe("armour", [0, r * 0.5, 0], [0, 1, 0], [[0, r], [r * 0.45, r * 0.9], [r * 0.8, r * 0.6], [r, 0]], 18); for (const s of [1, -1]) k.tube("metal", [r * 0.5, r * 0.95, s * r * 0.18], [r * 2.2, r * 1.15, s * r * 0.18], r * 0.1, r * 0.08, 8); }, [up < 0 ? Math.PI : 0, k.span(-0.6, 0.6), 0]);
}

/** A radiator on a face: long panels in a frame, heat pipes between, hottest along the side where `v` is 0. */
export function radiator(k: Kit, q: Quad, n: number, hot = 0.75) {
  const f = k.frame(q), was = k.heat, rows = Math.max(2, Math.round(f.h / 46)); k.heat = hot * 0.6; k.quad("radiator", q);
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const c = sub4(q, (i + 0.07) / n, (i + 0.93) / n, (j + 0.04) / rows, (j + 0.96) / rows); k.heat = hot * (1 - (j + 0.5) / rows) ** 0.8 * k.span(0.82, 1.08); if (k.r() < 0.04) { k.heat = 0; k.works(c, 0.5, 4); continue; } k.plate("radiator", c, 2.4, 0.5); }
  k.heat = 0.1;
  for (let i = 0; i <= n; i += 2) { const a = on(q, i / n, 0), b = on(q, i / n, 1), o = (p: P): P => [p[0] + f.n[0] * 3.4, p[1] + f.n[1] * 3.4, p[2] + f.n[2] * 3.4]; k.tube("metal", o(a), o(b), 1.5, 1.1, 8); }
  k.heat = was;
}

/** A lance: a rail gun the length of the ship, a square barrel clamped by coil rings that shrink toward the muzzle. */
export function lance(k: Kit, from: number, to: number, y: number, z: number, r: number) {
  for (const s of [1, -1]) k.block("metal", (from + to) / 2, y, z + s * r * 0.42, to - from, r * 1.15, r * 0.3, r * 0.05); k.block("dark", (from + to) / 2, y - r * 0.55, z, to - from, r * 0.3, r * 0.9);
  const n = Math.round((to - from) / (r * 3.1));
  for (let i = 0; i < n; i++) { const x = from + ((i + 0.5) / n) * (to - from), big = 1 - (i / n) * 0.18; k.lathe("dark", [x - r * 0.55, y, z], [1, 0, 0], [[0, r * 0.8], [0, r * 1.2 * big], [r * 0.1, r * 1.3 * big], [r * 1, r * 1.3 * big], [r * 1.1, r * 1.2 * big], [r * 1.1, r * 0.8]], 12); if (i % 2) k.block("armour", x, y + r * 1.32 * big, z, r * 0.8, r * 0.2, r * 1.1, r * 0.05); k.block("metal", x + r * 1.3, y + r * 0.72, z, r * 1.6, r * 0.12, r * 0.24); }
  k.lathe("metal", [to - r, y, z], [1, 0, 0], [[0, r * 0.8], [0, r * 1.35], [r * 0.3, r * 1.42], [r * 1.7, r * 1.25], [r * 1.9, r * 1.1], [r * 1.9, r * 0.62]], 28); k.lathe("dark", [to - r, y, z], [1, 0, 0], [[0, r * 0.62], [r * 1.9, r * 0.62]], 28, true);
}

/** A hangar's mouth in a face: a lit bay behind a heavy lip, deck lines and a rack of craft-sized shapes inside. */
export function hangar(k: Kit, q: Quad, deep: number) {
  const f = k.frame(q), back = q.map((p): P => [p[0] - f.n[0] * deep, p[1] - f.n[1] * deep, p[2] - f.n[2] * deep]) as unknown as Quad;
  k.works(back, 0.8, deep * 0.12, "dark"); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.works([q[j]!, q[i]!, back[i]!, back[j]!], 0.6, deep * 0.06); }
  const n = Math.max(3, Math.round(f.w / 55)); for (let i = 0; i < n; i++) k.quad("bay", sub4(q, (i + 0.15) / n, (i + 0.85) / n, 0.93, 0.965).map((p): P => [p[0] - f.n[0] * deep * 0.3, p[1] - f.n[1] * deep * 0.3, p[2] - f.n[2] * deep * 0.3]) as unknown as Quad);
  const lip = Math.max(5, f.h * 0.07); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, a = q[i]!, b = q[j]!; k.tube("armour", a, b, lip * 0.6, lip * 0.6, 4); } k.quad("bay", sub4(q, 0.02, 0.98, 0.02, 0.035));
}

/** Masts, dishes and a mast lamp: what she hears and speaks with. */
export function mast(k: Kit, x: number, y: number, z: number, h: number) {
  k.at(x, y, z, () => { k.tube("dark", [0, 0, 0], [0, h, 0], h * 0.035, h * 0.014, 8); for (const t of [0.45, 0.62, 0.78]) k.block("metal", 0, h * t, 0, h * 0.04, h * 0.02, h * (0.5 - t * 0.3), 0); k.tube("dark", [-h * 0.2, 0, h * 0.12], [-h * 0.2, h * 0.66, h * 0.12], h * 0.02, h * 0.01, 8); k.lathe("armour", [h * 0.1, h * 0.36, 0], [0.8, 0.6, 0], [[0, h * 0.02], [h * 0.03, h * 0.1], [h * 0.09, h * 0.17]], 28, true); k.lathe("armour", [h * 0.1, h * 0.36, 0], [0.8, 0.6, 0], [[-1, h * 0.02], [h * 0.03 - 1, h * 0.105], [h * 0.09, h * 0.175]], 28); k.lathe("lamp", [0, h, 0], [0, 1, 0], [[0, h * 0.02], [h * 0.03, h * 0.02], [h * 0.03, 0]], 8); });
}

/** A bridge house: a low armoured cowl with a raked, wrap-round window. `w` across, looking at the nose. */
export function bridge(k: Kit, x: number, y: number, z: number, l: number, h: number, w: number) {
  const a = w / 2, p: [number, number, number][] = [[-l / 2, a * 0.78, 0.8], [-l * 0.1, a, 1], [l * 0.32, a * 0.86, 0.92], [l / 2, a * 0.46, 0.72]], o = { size: [w * 0.22, h * 0.4] as const, thick: [1.5, 4] as const, bevel: 1, gap: 0.8, open: 0.01 };
  const foot = (i: number, s: number): P => [x + p[i]![0] * 1.06, y, z + s * p[i]![1] * 1.1], eave = (i: number, s: number, t = 1): P => [x + p[i]![0], y + h * t * p[i]![2], z + s * p[i]![1]];
  for (let i = 0; i < 3; i++) {
    for (const s of [1, -1]) { const q: Quad = s > 0 ? [foot(i, s), foot(i + 1, s), eave(i + 1, s, 0.6), eave(i, s, 0.6)] : [foot(i + 1, s), foot(i, s), eave(i, s, 0.6), eave(i + 1, s, 0.6)], g: Quad = s > 0 ? [eave(i, s, 0.6), eave(i + 1, s, 0.6), eave(i + 1, s, 0.78), eave(i, s, 0.78)] : [eave(i + 1, s, 0.6), eave(i, s, 0.6), eave(i, s, 0.78), eave(i + 1, s, 0.78)], c: Quad = s > 0 ? [eave(i, s, 0.78), eave(i + 1, s, 0.78), eave(i + 1, s), eave(i, s)] : [eave(i + 1, s, 0.78), eave(i, s, 0.78), eave(i, s), eave(i + 1, s)];
      k.plates(q, o); if (i > 0) k.ports(sub4(q, 0.05, 0.95, 0.3, 0.8), 2, 6, 0.4); k.quad("blind", g); k.ports(g, 1, h * 0.12 * k.unit, 0.85, [h * 0.095 * k.unit, h * 0.13 * k.unit]); k.plates(c, o); }
    k.plates([eave(i, 1), eave(i + 1, 1), eave(i + 1, -1), eave(i, -1)], { ...o, size: [w * 0.25, w * 0.2] });
  }
  k.plates([foot(3, 1), foot(3, -1), eave(3, -1, 0.6), eave(3, 1, 0.6)], o); const g: Quad = [eave(3, 1, 0.6), eave(3, -1, 0.6), eave(3, -1, 0.78), eave(3, 1, 0.78)]; k.quad("blind", g); k.ports(g, 1, h * 0.12 * k.unit, 1, [h * 0.095 * k.unit, h * 0.13 * k.unit]); k.plates([eave(3, 1, 0.78), eave(3, -1, 0.78), eave(3, -1), eave(3, 1)], o);
  k.plates([foot(0, -1), foot(0, 1), eave(0, 1), eave(0, -1)], o);
}

/** Square trusswork between two frames, open to space. */
export function truss(k: Kit, x0: number, x1: number, y: number, h: number, w: number, bays: number) {
  const c = (x: number, i: number): P => [x, y + ([1, 1, -1, -1][i]! * h) / 2, ([1, -1, -1, 1][i]! * w) / 2], t = Math.min(h, w) * 0.045;
  for (let i = 0; i < 4; i++) k.tube("dark", c(x0, i), c(x1, i), t * 1.5, t * 1.5, 8);
  for (let b = 0; b <= bays; b++) { const x = x0 + ((x1 - x0) * b) / bays, n = x + (x1 - x0) / bays; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.tube("dark", c(x, i), c(x, j), t, t, 8); if (b < bays) k.tube("metal", c(x, b % 2 ? i : j), c(n, b % 2 ? j : i), t * 0.7, t * 0.7, 8); } }
}
export const turn = (x: number, y: number, z: number) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));

/** A hard-chined rib: half widths and heights of its deck, its chine and its keel, about `z`. `rake`: how much further forward each metre up is.
 *  A hull skinned over these has six faces: 0 deck, 1 and 2 the port side above and below the chine, 3 keel, 4 and 5 the starboard side below and above. */
export const chined = (x: number, [tw, yt, cw, yc, bw, yb]: readonly [number, number, number, number, number, number], z = 0, rake = 0): P[] =>
  [[x + rake * yt, yt, z + tw], [x + rake * yt, yt, z - tw], [x + rake * yc, yc, z - cw], [x + rake * yb, yb, z - bw], [x + rake * yb, yb, z + bw], [x + rake * yc, yc, z + cw]];

/** A square armoured beam from `a` to `b`. */
export function beam(k: Kit, a: P, b: P, w: number, h: number, coat: "armour" | "dark" = "armour") {
  const d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), u: P = [d[0] / l, d[1] / l, d[2] / l], side: P = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], dot = side[0] * u[0] + side[1] * u[1] + side[2] * u[2];
  const n0: P = [side[0] - u[0] * dot, side[1] - u[1] * dot, side[2] - u[2] * dot], m = Math.hypot(...n0), n: P = [n0[0] / m, n0[1] / m, n0[2] / m], v: P = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], at = (t: number, drop: number): P => [a[0] + d[0] * t - n[0] * drop, a[1] + d[1] * t - n[1] * drop, a[2] + d[2] * t - n[2] * drop];
  const parts = Math.max(1, Math.round(l / 140)); for (let i = 0; i < parts; i++) k.box(coat, at((i + 0.5) / parts, h / 2), { u, n, v }, [l / parts / 2 - 1.2, h, w / 2], Math.min(w, h) * 0.12);
  k.box("dark", at(0.5, h * 0.44), { u, n, v }, [l / 2, h * 0.88, w * 0.44]);
}
