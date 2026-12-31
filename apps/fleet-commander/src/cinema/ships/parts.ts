// What the navy bolts to a hull, whatever its shape: its drives, radiators, hangars, masts and bridge.
import { type Kit, type P, type Quad, add, on, push, sub4 } from "./kit.ts";
import { BELL } from "./specs.ts";

/** An eight-cornered rib: `w` across and `h` tall about (x, y, z), its corners cut by `cw` across and `ch` down. Stern-to-nose skins go round it from the top, starboard first. */
export const rib = (x: number, y: number, z: number, w: number, h: number, cw = w * 0.28, ch = h * 0.3): P[] => {
  const a = w / 2, b = h / 2;
  return [[x, y + b, z + a - cw], [x, y + b, z - a + cw], [x, y + b - ch, z - a], [x, y - b + ch, z - a], [x, y - b, z - a + cw], [x, y - b, z + a - cw], [x, y - b + ch, z + a], [x, y + b - ch, z + a]];
};
/** A hard-chined rib: half widths and heights of its deck, its chine and its keel.
 *  A hull skinned over these has six faces: 0 deck, 1 and 2 the port side above and below the chine, 3 keel, 4 and 5 the starboard side below and above. */
export const chined = (x: number, [tw, yt, cw, yc, bw, yb]: readonly [number, number, number, number, number, number]): P[] => [[x, yt, tw], [x, yt, -tw], [x, yc, -cw], [x, yb, -bw], [x, yb, bw], [x, yc, cw]];

/** `forced`: one of the navy's that the Liberation feeds more fuel than it was made for, so it burns two colours. A drive. A thrust cone and its struts, a ring of turbopumps, feed lines, and a bell: hoops outside, cooling tubes, burnt
 *  metal, and inside it what the surface lights when it burns. Its mouth looks aft (-x), its lip `BELL` radii behind `x`. */
export function drive(k: Kit, x: number, y: number, z: number, r: number, small = false, forced = false) {
  const l = r * BELL, seg = small ? 24 : 72, round = (a: number, q: number, at: number): P => [at, y + Math.cos(a) * q, z + Math.sin(a) * q];
  k.hot(0.3, () => {
    k.lathe("dark", [x + l * 0.42, y, z], [-1, 0, 0], [[0, r * 0.82], [l * 0.1, r * 0.8], [l * 0.12, r * 0.66], [l * 0.34, r * 0.5], [l * 0.42, r * 0.46]], small ? 16 : 36, { ao: [0.5, 0.6, 0.5, 0.6, 0.5] });
    if (small) return;
    for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; k.lathe("metal", round(a, r * 0.66, x + l * 0.3), [-1, 0, 0], [[0, 0], [0, r * 0.1], [l * 0.05, r * 0.13], [l * 0.17, r * 0.13], [l * 0.2, r * 0.09], [l * 0.24, r * 0.09], [l * 0.25, 0]], 14); k.tube("metal", round(a, r * 0.66, x + l * 0.06), round(a + 0.16, r * 0.62, x - l * 0.14), r * 0.045, r * 0.045, 9); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.tube("metal", round(a, r * 0.8, x + l * 0.36), round(a + (i % 2 ? 0.2 : -0.2), r * 0.84, x - l * 0.33), r * 0.022, r * 0.022, 6); }
  });
  const bell = Array.from({ length: small ? 6 : 12 }, (_, i, { length: n } = { length: small ? 6 : 12 }): [number, number] => { const t = i / (n - 1); return [l * t, r * (0.42 + 0.58 * Math.pow(Math.sin((t * 0.92 + 0.02) * Math.PI * 0.5), 0.72))]; }), wide = (t: number) => { const i = Math.min(bell.length - 2, Math.floor(t * (bell.length - 1))), [p0, r0] = bell[i]!, [p1, r1] = bell[i + 1]!; return r0 + ((r1 - r0) * (l * t - p0)) / (p1 - p0); };
  const o: P = [x, y, z], aft: P = [-1, 0, 0];
  for (let i = 0; i + 1 < bell.length; i++) k.hot(0.95 - 0.5 * (i / bell.length), () => k.lathe("burn", o, aft, [bell[i]!, bell[i + 1]!], seg));
  k.hot(0.55, () => { for (const t of small ? [0.5, 0.97] : [0.1, 0.22, 0.34, 0.46, 0.6, 0.76, 0.97]) { const q = wide(t), a = l * t, h = r * (t > 0.9 ? 0.05 : 0.032); k.lathe(t > 0.9 ? "metal" : "burn", o, aft, [[a - r * 0.035, q * 0.995], [a - r * 0.022, q + h], [a + r * 0.022, q + h], [a + r * 0.035, q * 0.995]], seg); }
    // The cooling tubes down her sides, a third of the way: the look of a real one.
    if (!small) k.near(() => { for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; k.tube("burn", round(a, wide(0.02) + r * 0.012, x - l * 0.02), round(a, wide(0.34) + r * 0.012, x - l * 0.34), r * 0.014, r * 0.018, 5); } });
  });
  const skin = bell.map(([p, q]) => [p, q * 0.965] as const), deep = bell.map(([p]) => 0.25 + (0.75 * p) / l);
  k.hot(0.9, () => { k.lathe("burn", o, aft, skin, seg, { inside: true, ao: deep }); k.lathe("metal", o, aft, [[l, r * 0.965], [l * 1.008, r * 0.98], [l, r]], seg); k.lathe("burn", o, aft, [[l * 0.07, 0], [l * 0.05, r * 0.42]], seg / 2, { inside: true, ao: [0.4, 0.3] }); });
  k.hot(forced ? 0.25 : 0, () => k.lathe("throat", o, aft, bell.map(([p, q]) => [p, q * 0.95] as const), seg, { inside: true, ao: bell.map(([p]) => p / l) }));
  k.hot(forced ? 0.75 : 1, () => k.lathe("throat", o, aft, [[l * 0.085, 0], [l * 0.08, r * 0.2], [l * 0.075, r * 0.41]], seg / 2, { inside: true, ao: [0, 0.3, 0.9] }));
}

/** A radiator on a face: long panels in a frame, heat pipes between, hottest along the side where `v` is 0. */
export function radiator(k: Kit, q: Quad, n: number, hot = 0.75) {
  const f = k.frame(q), g = 1 / k.unit, rows = Math.max(2, Math.round(f.h / (46 * g)));
  k.hot(hot * 0.6, () => k.quad("radiator", q, { ao: [0.4, 0.4, 0.4, 0.4] }));
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const c = sub4(q, (i + 0.05) / n, (i + 0.95) / n, (j + 0.03) / rows, (j + 0.97) / rows); k.hot(hot * (1 - (j + 0.5) / rows) ** 0.8 * k.span(0.82, 1.08), () => k.plate("radiator", c, 1.6 * g, 0.3 * g)); k.near(() => { for (let m = 1; m < 6; m++) k.hot(0.1, () => k.box("dark", on(c, m / 6, 0.5), { u: f.v, n: f.n, v: f.u }, [f.h / rows * 0.44, 2.2 * g, 0.22 * g])); }); }
  k.hot(0.12, () => { for (let i = 0; i <= n; i++) { const o = (p: P): P => add(p, f.n, 2.2 * g); k.tube("metal", o(on(q, i / n, 0)), o(on(q, i / n, 1)), (i % 2 ? 0.8 : 1.4) * g, (i % 2 ? 0.8 : 1.1) * g, 8); } });
}

/** A hangar's mouth in a face: a lit bay behind a heavy lip, with deck lines and stowage on its floor. */
export function hangar(k: Kit, q: Quad, deep: number) {
  const f = k.frame(q), back = push(q, -deep), g = 1 / k.unit;
  k.under(0.55, () => { k.works(back, 0.6, deep * 0.12); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.plates([q[j]!, q[i]!, back[i]!, back[j]!], { size: [40, 13], thick: [0.3, 0.7], gap: 0.2, bevel: 0.15, coat: "dark", open: 0 }); } });
  const n = Math.max(3, Math.round(f.w / (55 * g)));
  for (let i = 0; i < n; i++) k.quad("bay", push(sub4(q, (i + 0.15) / n, (i + 0.85) / n, 0.935, 0.96), -deep * 0.3));
  const lip = Math.max(5 * g, f.h * 0.05); for (let i = 0; i < 4; i++) k.tube("armour", q[i]!, q[(i + 1) % 4]!, lip * 0.6, lip * 0.6, 4);
}

/** Masts, dishes and a mast lamp: what she hears and speaks with. */
export function mast(k: Kit, x: number, y: number, z: number, h: number) {
  k.at(x, y, z, () => {
    k.tube("dark", [0, 0, 0], [0, h, 0], h * 0.028, h * 0.01, 10); k.box("dark", [0, 0, 0], { u: [1, 0, 0], n: [0, 1, 0], v: [0, 0, -1] }, [h * 0.07, h * 0.05, h * 0.07], h * 0.01);
    for (const t of [0.42, 0.56, 0.7, 0.82]) { k.block("metal", 0, h * t, 0, h * 0.016, h * 0.016, h * (0.5 - t * 0.35)); for (const s of [1, -1]) k.tube("dark", [0, h * (t - 0.07), 0], [0, h * t, s * h * (0.25 - t * 0.175)], h * 0.004, h * 0.004, 5); }
    for (const s of [1, -1]) k.tube("metal", [-h * 0.12, 0, s * h * 0.12], [0, h * 0.4, 0], h * 0.006, h * 0.006, 5);
    k.tube("dark", [-h * 0.2, 0, h * 0.12], [-h * 0.2, h * 0.66, h * 0.12], h * 0.014, h * 0.006, 8);
    const at: P = [h * 0.1, h * 0.3, 0], way: P = [0.8, 0.6, 0], bowl = [[0, h * 0.02], [h * 0.012, h * 0.07], [h * 0.04, h * 0.12], [h * 0.09, h * 0.17]] as const;
    k.lathe("armour", at, way, bowl, 32, { inside: true, ao: [0.5, 0.7, 0.85, 1] }); k.lathe("armour", add(at, way, -h * 0.004), way, bowl.map(([a, r]) => [a, r + h * 0.004] as const), 32); k.tube("metal", at, add(at, way, h * 0.12), h * 0.005, h * 0.003, 6);
    k.lamp(0, h * 1.02, 0, h * 0.012);
  });
}

/** A bridge house: a low armoured cowl with a raked, wrap-round window under a brow. `w` across, looking at the nose. */
export function bridge(k: Kit, x: number, y: number, z: number, l: number, h: number, w: number) {
  const g = 1 / k.unit, a = w / 2, p = [[-l / 2, a * 0.78, 0.8], [-l * 0.1, a, 1], [l * 0.32, a * 0.86, 0.92], [l / 2, a * 0.46, 0.72]] as const, o = { size: [26, 15] as const, thick: [0.8, 2.2] as const, bevel: 0.4, gap: 0.4, open: 0.01 };
  const foot = (i: number, s: number): P => [x + p[i]![0] * 1.06, y, z + s * p[i]![1] * 1.1], eave = (i: number, s: number, t = 1): P => [x + p[i]![0], y + h * t * p[i]![2], z + s * p[i]![1]], swap = (q: Quad, s: number): Quad => (s > 0 ? q : [q[1], q[0], q[3], q[2]]);
  const pane = (q: Quad) => { k.under(0.6, () => k.plates(q, { ...o, coat: "dark", open: 0, size: [9, 30], thick: [0.2, 0.4], gap: 0.3, bevel: 0.1 })); k.ports(push(q, 0.7 * g), 1, h * 0.12 * k.unit); };
  const brow = (q: Quad) => k.plates(push(q, 1.6 * g), o);
  for (let i = 0; i < 3; i++) {
    for (const s of [1, -1]) {
      const e = (t0: number, t1: number) => swap([eave(i, s, t0), eave(i + 1, s, t0), eave(i + 1, s, t1), eave(i, s, t1)], s), low = swap([foot(i, s), foot(i + 1, s), eave(i + 1, s, 0.6), eave(i, s, 0.6)], s);
      k.plates(low, o); if (i > 0) k.ports(push(sub4(low, 0.05, 0.95, 0.4, 0.75), 2.4 * g), 2); pane(e(0.6, 0.78)); brow(e(0.78, 1));
    }
    k.plates([eave(i, 1), eave(i + 1, 1), eave(i + 1, -1), eave(i, -1)], o);
  }
  const front = (t0: number, t1: number): Quad => [eave(3, 1, t0), eave(3, -1, t0), eave(3, -1, t1), eave(3, 1, t1)];
  k.plates([foot(3, 1), foot(3, -1), eave(3, -1, 0.6), eave(3, 1, 0.6)], o); pane(front(0.6, 0.78)); brow(front(0.78, 1)); k.plates([foot(0, -1), foot(0, 1), eave(0, 1), eave(0, -1)], o);
}

/** A lance: a rail gun the length of a ship, a square barrel clamped by coil rings that shrink toward the muzzle. */
export function lance(k: Kit, from: number, to: number, y: number, z: number, r: number) {
  for (const s of [1, -1]) k.block("metal", (from + to) / 2, y, z + s * r * 0.42, to - from, r * 1.15, r * 0.3, r * 0.05); k.block("dark", (from + to) / 2, y - r * 0.55, z, to - from, r * 0.3, r * 0.9);
  const n = Math.round((to - from) / (r * 3.1));
  for (let i = 0; i < n; i++) { const x = from + ((i + 0.5) / n) * (to - from), big = 1 - (i / n) * 0.18; k.lathe(i % 3 ? "dark" : "armour", [x - r * 0.55, y, z], [1, 0, 0], [[0, r * 0.8], [0, r * 1.2 * big], [r * 0.1, r * 1.3 * big], [r, r * 1.3 * big], [r * 1.1, r * 1.2 * big], [r * 1.1, r * 0.8]], 24); if (i % 2) k.block("armour", x, y + r * 1.32 * big, z, r * 0.8, r * 0.2, r * 1.1, r * 0.05); k.block("metal", x + r * 1.3, y + r * 0.72, z, r * 1.6, r * 0.12, r * 0.24); }
  k.hot(0.5, () => k.lathe("metal", [to - r, y, z], [1, 0, 0], [[0, r * 0.8], [0, r * 1.35], [r * 0.3, r * 1.42], [r * 1.7, r * 1.25], [r * 1.9, r * 1.1], [r * 1.9, r * 0.62]], 32)); k.lathe("dark", [to - r, y, z], [1, 0, 0], [[0, r * 0.62], [r * 1.9, r * 0.62]], 32, { inside: true, ao: [0.2, 0.7] }); k.lathe("dark", [to - r, y, z], [1, 0, 0], [[r * 0.1, r * 0.62], [0, 0]], 32, { ao: [0.15, 0.15] });
}

/** A square armoured beam from `a` to `b`. */
export function beam(k: Kit, a: P, b: P, w: number, h: number) {
  const d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), u: P = [d[0] / l, d[1] / l, d[2] / l], side: P = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], dot = side[0] * u[0] + side[1] * u[1] + side[2] * u[2];
  const n0: P = [side[0] - u[0] * dot, side[1] - u[1] * dot, side[2] - u[2] * dot], m = Math.hypot(...n0), n: P = [n0[0] / m, n0[1] / m, n0[2] / m], v: P = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], at = (t: number, drop: number): P => add([a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t], n, -drop);
  const parts = Math.max(1, Math.round((l * k.unit) / 60)); for (let i = 0; i < parts; i++) k.box("armour", at((i + 0.5) / parts, h / 2), { u, n, v }, [l / parts / 2 - 0.5 / k.unit, h, w / 2], Math.min(w, h) * 0.1);
  k.box("dark", at(0.5, h * 0.44), { u, n, v }, [l / 2, h * 0.88, w * 0.44]);
}
