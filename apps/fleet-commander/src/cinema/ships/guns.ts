// The guns, for a close lens. Yard work: flat plate, cut, stacked and bolted, because flat plate is what a yard at war has.
// The bore is round; what is round it is a square sleeve in short lengths, finned, since with no air a gun can only
// glow its heat away or blow it off as gas. Its end is a blunt block slotted at the sides, so the blast goes sideways and
// not back over the deck. Only the ring it turns on is round. Each is in parts on the same frame, hinge and barrel ends
// as the stage's own mounts (`cinema/mounts.ts`), so they drop in: `foot` is bolted to the deck, `head` turns on it,
// `arms` tilt about the hinge, and `slide` is what runs back through the arms when it fires (`firing.ts` says how far).
// Metres of a full-size mount: x the way it points, y up.
import * as THREE from "three";
import { Kit, type P, type Plating, type Quad, type Solid, add, away } from "./kit.ts";
import type { Works } from "./specs.ts";

/** How far up the hinge is, and where the barrels end. */
export const HINGE: { readonly [W in Works]: number } = { phase: 52, rail: 58, heavy: 50, bay: 0, guard: 20, slag: 34, box: 46, horn: 78 };
export const ENDS: { readonly [W in Works]: readonly P[] } = {
  phase: [[176, 0, -30], [184, 12, 0], [176, 0, 30]], rail: [[352, 0, 0]], heavy: [[226, 0, -24], [226, 0, 24]], guard: [[58, 4, -5], [58, 4, 5], [58, -4, -5], [58, -4, 5]], slag: [[86, 0, -15], [86, 0, 15]], box: [[92, 14, -24], [92, 14, 24], [92, -14, -24], [92, -14, 24]], horn: [[1010, 0, 0]],
  bay: Array.from({ length: 8 }, (_, i): P => [(i % 4) * 38 - 57, 0, i < 4 ? -21 : 21]),
};
export type Gun = { foot: THREE.BufferGeometry; head: THREE.BufferGeometry | null; arms: THREE.BufferGeometry | null; slide: THREE.BufferGeometry | null; /** One leaf of a bay's doors, its hinge along the outside edge. */ leaf: THREE.BufferGeometry | null };

const AX: P = [1, 0, 0], Y: P = [0, 1, 0];
const PLATE: Plating = { size: [34, 24], thick: [0.6, 1.4], gap: 0.25, bevel: 0.25, open: 0, cut: 0.3 };
const round = (n: number, f: (c: number, s: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * Math.PI * 2; f(Math.cos(a), Math.sin(a), i); } };

/** What it stands on: a flange bolted to the deck, a toothed ring it turns by, and the motors that turn it. */
function base(k: Kit, r: number, h: number, motors = 3) {
  k.lathe("dark", [0, -8, 0], Y, [[0, r * 1.12], [9, r * 1.12], [10, r * 1.09], [10, r * 0.98]], 56, { ao: [0.5, 0.8, 0.9, 0.5] });
  round(28, (c, s) => { k.tube("metal", [c * r * 1.05, 2, s * r * 1.05], [c * r * 1.05, 4.2, s * r * 1.05], r * 0.014, r * 0.014, 6, true); });
  k.lathe("metal", [0, 2, 0], Y, [[0, r * 0.98], [h * 0.42, r * 0.98]], 64, { ao: [0.45, 0.7] });
  round(72, (c, s) => k.box("metal", [c * r * 0.985, 2.4, s * r * 0.985], { u: [c, 0, s], n: Y, v: [-s, 0, c] }, [r * 0.022, h * 0.36, r * 0.019]));
  k.lathe("armour", [0, 2 + h * 0.46, 0], Y, [[0, r * 0.86], [0, r * 0.99], [h * 0.12, r * 1.02], [h * 0.4, r * 1.02], [h * 0.52, r * 0.97], [h * 0.52, 0]], 56, { ao: [0.3, 0.5, 0.8, 1, 1, 0.8] });
  round(motors, (c, s) => { const at: P = [c * r * 1.1, 2, s * r * 1.1]; k.lathe("dark", at, Y, [[0, r * 0.1], [h * 0.5, r * 0.1], [h * 0.54, r * 0.075], [h * 0.86, r * 0.075], [h * 0.92, r * 0.05], [h * 0.92, 0]], 16); k.lathe("metal", at, Y, [[h * 0.2, r * 0.1], [h * 0.2, r * 0.112], [h * 0.28, r * 0.112], [h * 0.28, r * 0.1]], 16); }, 0.5);
}
/** A hydraulic ram from `a` to `b`: a dark cylinder, a bright rod, an eye at each end and its hose. */
function ram(k: Kit, a: P, b: P, r: number, out = 0.42) {
  const m: P = [a[0] + (b[0] - a[0]) * (1 - out), a[1] + (b[1] - a[1]) * (1 - out), a[2] + (b[2] - a[2]) * (1 - out)], d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), n: P = [d[0] / l, d[1] / l, d[2] / l];
  k.tube("dark", a, m, r, r, 16, true); k.tube("metal", add(m, n, -r * 0.7), add(m, n, r * 0.25), r * 1.18, r * 1.18, 16, true); k.tube("metal", m, b, r * 0.52, r * 0.52, 12);
  for (const e of [a, b]) k.tube("dark", [e[0], e[1], e[2] - r * 1.1], [e[0], e[1], e[2] + r * 1.1], r * 0.95, r * 0.95, 14, true);
  hose(k, add(a, [0, 0, 1], r), add(m, [0, 1, 0], r), r * 0.18, l * 0.1);
}
/** A hose or a cable from `a` to `b` that hangs by `sag`. */
function hose(k: Kit, a: P, b: P, r: number, sag: number, coat: Solid = "dark") {
  const n = 7, at = (t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i++) k.tube(coat, at(i / n), at((i + 1) / n), r, r, 7);
  for (const e of [a, b]) k.lathe("metal", [e[0], e[1] - r * 1.4, e[2]], Y, [[0, 0], [0, r * 1.6], [r * 2.8, r * 1.6], [r * 2.8, 0]], 8);
}
/** Several cables side by side, no two hanging the same. */
const loom = (k: Kit, a: P, b: P, r: number, n: number, sag: number) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * r * 2.3; hose(k, [a[0], a[1], a[2] + o], [b[0], b[1], b[2] + o], r * k.span(0.8, 1.1), sag * k.span(0.6, 1.3), i % 3 ? "dark" : "metal"); } };
/** A flat bank of cooling fins standing on (x, y, z). */
const fins = (k: Kit, x: number, y: number, z: number, l: number, h: number, w: number, n: number) => { k.block("dark", x, y + h * 0.12, z, l, h * 0.24, w, 0.3); for (let i = 0; i < n; i++) k.block("metal", x + ((i + 0.5) / n - 0.5) * l * 0.94, y + h * 0.6, z, (l / n) * 0.3, h * 0.8, w * 0.94); };
/** Four bars round a square hole, along x: `o` half its outside, `i` half the hole. */
const frame = (k: Kit, c: Solid, x: number, l: number, y: number, z: number, o: number, i: number, bevel = 0.4) => { const t = o - i, m = (o + i) / 2; for (const s of [1, -1]) { k.block(c, x, y + s * m, z, l, t, 2 * o, bevel); k.block(c, x, y, z + s * m, l, 2 * i, t, bevel); } };
/** A slab-sided steel box along x: sections of [x, bottom, top, half width], stern first, every face plated. */
function shell(k: Kit, z: number, at: readonly (readonly [x: number, y0: number, y1: number, w: number])[], plating = PLATE) {
  const ribs = at.map(([x, a, b, w]): P[] => [[x, a, z - w], [x, b, z - w], [x, b, z + w], [x, a, z + w]]);
  for (let i = 0; i + 1 < ribs.length; i++) { const a = ribs[i]!, b = ribs[i + 1]!, c: P = [(at[i]![0] + at[i + 1]![0]) / 2, (at[i]![1] + at[i]![2]) / 2, z]; for (let j = 0; j < 4; j++) k.plates(away([a[j]!, b[j]!, b[(j + 1) % 4]!, a[(j + 1) % 4]!], c), plating); }
  const mid = (a: readonly [number, number, number, number], d: number): P => [a[0] + d, (a[1] + a[2]) / 2, z], first = ribs[0]!, last = ribs[ribs.length - 1]!;
  k.plates(away([first[0]!, first[1]!, first[2]!, first[3]!], mid(at[0]!, 9)), plating); k.plates(away([last[0]!, last[1]!, last[2]!, last[3]!], mid(at[at.length - 1]!, -9)), plating);
}
/** A square barrel along x in bolted lengths. `w`: half its width at each end. `fins`: a bank of coolers on each length, `stages`: what shows between them lights up, breech to mouth, as it charges. */
function sleeve(k: Kit, y: number, z: number, x0: number, x1: number, w0: number, w1: number, n: number, { coat = "armour" as Solid, fins: cool = true, stages = false } = {}) {
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, l = b - a, w = w0 + ((w1 - w0) * (i + 0.5)) / n, m = (a + b) / 2, cooked = Math.max(0, i / n - 0.35) * 0.7;
    k.hot(cooked, () => {
      k.block("dark", m, y, z, l, w * 1.24, w * 1.24, 0.4);
      frame(k, "metal", a + l * 0.05, l * 0.09, y, z, w * 1.12, w * 0.6, 0.35);
      // Bolts through the flange, two to a side.
      for (const s of [1, -1]) for (const e of [1, -1]) for (const f of [1, -1]) { k.block("dark", a + l * 0.115, y + s * w * 0.88, z + e * w * 0.5 * f, l * 0.04, w * 0.17, w * 0.17); k.block("dark", a + l * 0.115, y + e * w * 0.5 * f, z + s * w * 0.88, l * 0.04, w * 0.17, w * 0.17); }
      const from = a + l * 0.13, to = b - l * 0.03, half = cool || stages ? from + (to - from) * 0.42 : to;
      k.block(coat, (from + half) / 2, y, z, half - from, w * 1.9, w * 1.9, w * 0.09);
      if (half < to) { const c = stages ? 2 : Math.max(4, Math.round((to - half) / (w * 0.3))); for (let j = 0; j < c; j++) frame(k, j % 3 === 1 ? "metal" : "dark", half + ((j + 0.6) / c) * (to - half), ((to - half) / c) * (stages ? 0.16 : 0.36), y, z, w * (stages ? 1.1 : j % 2 ? 0.98 : 0.9), w * 0.6, 0.12); }
    });
    if (stages) k.hot((i + 0.5) / n, () => k.block("radiator", b - l * 0.26, y, z, l * 0.48, w * 2.04, w * 2.04, w * 0.1));
  }
}
/** Its end: a blunt block, three slots cut through its sides, and the bore. */
function muzzle(k: Kit, y: number, z: number, x0: number, x1: number, o: number, bore: number, slots = 3) {
  const l = (x1 - x0) / (slots * 2 + 1);
  for (let i = 0; i <= slots; i++) k.hot(0.45 + (0.5 * i) / slots, () => frame(k, "burn", x0 + l * (i * 2 + 0.5), l * (i === slots ? 1.1 : 1), y, z, o, bore * 1.25, o * 0.05));
  k.hot(0.6, () => { for (const s of [1, -1]) { k.block("burn", (x0 + x1) / 2, y + s * o * 0.86, z, x1 - x0 - l, o * 0.24, o * 1.96, 0.3); k.block("dark", (x0 + x1) / 2, y + s * o * 0.6, z, x1 - x0 - l, o * 0.12, o * 0.5); } });
  k.hot(0.8, () => k.lathe("burn", [x0, y, z], AX, [[0, bore * 1.36], [x1 - x0 - l * 0.25, bore * 1.36], [x1 - x0 - l * 0.25, bore * 1.08]], 24));
  k.lathe("dark", [x1 - bore * 5, y, z], AX, [[0, bore], [bore * 5, bore * 1.25]], 20, { inside: true, ao: [0.03, 0.5] });
}
/** What it aims with: a hooded box with a big lens and a small one, on a stalk. */
function eyes(k: Kit, x: number, y: number, z: number, r: number) {
  k.tube("dark", [x, y - r * 2.2, z], [x, y, z], r * 0.4, r * 0.4, 12); k.block("armour", x, y + r * 0.5, z, r * 2.6, r * 2, r * 3, r * 0.2); k.block("dark", x + r * 0.5, y + r * 1.65, z, r * 2.6, r * 0.25, r * 3.2);
  for (const [o, q] of [[-0.55, 0.68], [0.85, 0.4]] as const) { k.lathe("metal", [x + r * 1.3, y + r * 0.5, z + o * r], AX, [[0, r * q * 1.15], [r * 0.35, r * q * 1.15], [r * 0.35, r * q * 0.95], [r * 0.1, r * q * 0.9]], 20); k.hot(0.7, () => k.lathe("burn", [x + r * 1.4, y + r * 0.5, z + o * r], AX, [[0, r * q * 0.92], [r * 0.12, r * q * 0.5], [r * 0.16, 0]], 20)); }
}
/** An ammunition belt in its flexible chute, link by link, from `a` up and over to `b`. */
function belt(k: Kit, a: P, b: P, w: number, over: number) {
  const n = 13, at = (t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + over * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n), d: P = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), u: P = [d[0] / l, d[1] / l, d[2] / l], side: P = [0, 0, 1], m: P = [u[1], -u[0], 0], ml = Math.hypot(...m) || 1; k.box(i % 2 ? "metal" : "dark", [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], { u, n: [-m[0] / ml, -m[1] / ml, 0], v: side }, [l * 0.42, w * 0.34, w * (i % 2 ? 0.5 : 0.46)], w * 0.03); }
}
/** The bearing the arms hang in: a great pin through both cheeks. */
const pin = (k: Kit, y: number, z: number, r: number) => { for (const s of [1, -1]) { k.lathe("metal", [0, y, z * s], [0, 0, s], [[0, r * 1.25], [r * 0.3, r * 1.25], [r * 0.36, r * 1.1], [r * 0.36, r * 0.7], [r * 0.6, r * 0.66], [r * 0.6, 0]], 28); round(8, (c, q) => k.tube("dark", [c * r, y + q * r, (z + r * 0.3) * s], [c * r, y + q * r, (z + r * 0.42) * s], r * 0.1, r * 0.1, 6, true)); } };

type Draw = { foot: (k: Kit) => void; head?: (k: Kit) => void; arms?: (k: Kit) => void; slide?: (k: Kit) => void; leaf?: (k: Kit) => void };
const GUNS: { readonly [W in Works]: Draw } = {
  // Twin cannon. Half of it is plain machinery: a charge goes off in it, and two great rams take the kick.
  heavy: {
    foot: (k) => base(k, 60, 20),
    head: (k) => {
      k.block("dark", -8, 24, 0, 120, 6, 104, 1);
      for (const s of [1, -1] as const) { shell(k, 47 * s, [[-60, 24, 60, 9], [-30, 24, 74, 9], [22, 24, 74, 9], [58, 24, 40, 8]]); ram(k, [-44, 29, 30 * s], [16, 40, 30 * s], 4.4); hose(k, [-56, 56, 38 * s], [-20, 66, 38 * s], 1.8, 7); }
      pin(k, 50, 56, 10);
      // The magazine behind, its hoists, its coolers, and the slots it blows its gas out of.
      shell(k, 0, [[-108, 26, 58, 44], [-94, 24, 70, 50], [-62, 24, 70, 50]]); for (const z of [-24, 24]) { belt(k, [-66, 66, z], [-34, 57, z], 14, 9); fins(k, -86, 70, z, 26, 9, 34, 8); } for (let i = 0; i < 5; i++) k.block("dark", -108.6, 34 + i * 5, 0, 2, 2.4, 66);
      eyes(k, -4, 86, 48, 5); k.tube("dark", [-40, 74, -48], [-40, 106, -48], 0.8, 0.35, 6);
    },
    arms: (k) => {
      // The cradle: a trough the barrels run in, and a slab of armour across the front of it.
      k.block("dark", 0, -15, 0, 92, 8, 72, 1); for (const z of [-36, 0, 36]) k.block("dark", 2, 0, z, 84, 30, 4, 0.8);
      k.at(52, 0, 0, () => { for (const s of [1, -1]) { k.block("armour", 0, s * 20, 0, 8, 12, 82, 1); k.block("armour", 0, 0, s * 39.5, 8, 28, 5, 0.8); } k.block("armour", 0, 0, 0, 8, 28, 16, 0.8); });
      for (const z of [-24, 24]) for (const s of [-9, 9]) k.tube("dark", [-34, 19, z + s], [48, 19, z + s], 4, 4, 16, true);
      loom(k, [-38, -8, 0], [44, -10, 0], 1.3, 4, 3);
    },
    slide: (k) => {
      for (const [x, y, z] of ENDS.heavy) {
        k.block("metal", -32, y, z, 30, 23, 23, 1.2); k.block("dark", -50, y, z, 8, 17, 17, 0.8); k.block("metal", -56, y + 5, z, 6, 3, 14, 0.4); for (const s of [-9, 9]) k.tube("metal", [-30, 19, z + s], [60, 19, z + s], 1.9, 1.9, 10);
        k.block("dark", 18, y, z, 74, 19, 19, 0.8); sleeve(k, y, z, 56, x - 30, 11, 8.6, 4); muzzle(k, y, z, x - 32, x, 11.6, 4.6);
      }
      frame(k, "dark", 132, 7, 0, 0, 36, 34, 0.5); k.block("dark", 132, 0, 0, 6, 8, 26, 0.5);
    },
  },
  // A rail gun with nothing hidden: two long bars, the clamps that stop them flying apart, and the banks that feed them.
  rail: {
    foot: (k) => { base(k, 70, 22, 4); },
    head: (k) => {
      k.block("dark", -20, 27, 0, 150, 7, 104, 1);
      for (const s of [1, -1] as const) {
        shell(k, 47 * s, [[-46, 30, 66, 9], [-26, 30, 84, 9], [22, 30, 84, 9], [52, 30, 44, 8]]); ram(k, [-66, 34, 30 * s], [30, 44, 28 * s], 5, 0.5);
        // Capacitors in a rack, four a side, with their leads.
        for (let i = 0; i < 4; i++) { const y = 41 + (i % 2) * 17, z = (17 + Math.floor(i / 2) * 19) * s; k.block("metal", -88, y, z, 58, 14, 15, 1); for (const x of [-110, -88, -66]) k.block("dark", x, y, z, 4, 16, 17, 0.4); k.block("dark", -119, y, z, 5, 8, 9, 0.6); hose(k, [-58, y, z], [-32, 62, 30 * s], 1.8, 5); }
      }
      pin(k, 58, 56, 12); eyes(k, -4, 98, 48, 6); fins(k, -46, 31, 0, 28, 20, 44, 9);
    },
    arms: (k) => {
      k.block("dark", -40, 0, 0, 96, 34, 40, 2); k.block("armour", -46, 18, 0, 72, 5, 46, 1); k.block("metal", -92, 0, 0, 12, 24, 28, 1.5); k.block("metal", -102, 0, 0, 12, 14, 14, 1);
      for (const z of [1, -1]) { k.block("metal", 176, 0, z * 7.4, 348, 15, 5.4, 0.8); k.block("dark", 170, 0, z * 11.2, 330, 7, 2, 0.3); }
      // Clamps: closer together toward the breech, where it pushes hardest. Between them, what charges stage by stage.
      const at = [22, 48, 76, 106, 138, 172, 208, 246, 286, 322];
      at.forEach((x, i) => {
        const h = 21 - i * 0.75, next = at[i + 1]; frame(k, i % 4 === 1 ? "armour" : "dark", x, 9, 0, 0, h, h - 6.5, 0.7);
        for (const s of [1, -1]) for (const y of [1, -1]) k.block("metal", x, y * (h - 3), s * (h - 3), 11.5, 3, 3, 0.4);
        if (next) { k.hot((i + 0.5) / 10, () => { for (const s of [1, -1]) k.block("radiator", (x + next) / 2, s * 11, 0, (next - x) * 0.6, 6, 12, 0.6); }); for (const s of [1, -1]) k.block("dark", (x + next) / 2, 0, s * 13.4, next - x, 3, 2.2, 0.3); }
      });
      for (let i = 0; i < 6; i++) hose(k, [at[i]! + 3, 22 - i * 0.7, 3], [at[i + 1]! - 3, 21.4 - i * 0.7, 3], 1.1, 2.6);
      for (const z of [1, -1]) k.tube("dark", [30, -24, z * 11], [300, -16, z * 8], 1.6, 1.2, 8);
      k.hot(0.85, () => { for (const s of [1, -1]) { k.block("burn", 341, s * 11.5, 0, 22, 8, 32, 0.8); k.block("burn", 341, 0, s * 13, 22, 15, 6, 0.8); } k.block("burn", 327, 0, 0, 4, 34, 36, 0.8); });
    },
  },
  // Three lenses that meet on the mark. Plasma is walked up each barrel a stage at a time, and every stage has its own coil and its own coolers.
  phase: {
    foot: (k) => base(k, 64, 22, 4),
    head: (k) => {
      k.block("dark", -8, 26, 0, 124, 7, 116, 1);
      for (const s of [1, -1] as const) { shell(k, 55 * s, [[-54, 28, 62, 9], [-30, 28, 80, 9], [20, 28, 80, 9], [52, 28, 44, 8]]); ram(k, [-44, 32, 40 * s], [22, 40, 40 * s], 4.6); loom(k, [-56, 58, 24 * s], [-8, 60, 30 * s], 1.6, 4, 6); }
      // The two chambers it is lit in, caged.
      for (const z of [-25, 25]) { k.block("dark", -80, 48, z, 48, 32, 34, 1.4); for (let i = 0; i < 5; i++) frame(k, i % 2 ? "metal" : "dark", -100 + i * 10, 4, 48, z, 20, 16.5, 0.4); k.hot(0, () => k.block("radiator", -80, 48, z, 42, 33.4, 35.4)); }
      pin(k, 52, 65, 12); eyes(k, -4, 94, 55, 6);
    },
    arms: (k) => {
      k.block("dark", 2, 0, 0, 66, 32, 84, 2); k.block("armour", 0, 18, 0, 54, 6, 84, 1); k.block("armour", 40, 2, 0, 8, 46, 92, 1.2);
      for (const [x, y, z] of ENDS.phase) {
        sleeve(k, y, z, 44, x - 16, 10.6, 9, 6, { stages: true });
        // A square hood over the lens, deep enough that the sun never gets on it.
        k.hot(0.35, () => frame(k, "burn", x - 8, 16, y, z, 11, 7.6, 0.6)); k.block("dark", x - 13, y, z, 2, 15.2, 15.2); k.hot(1, () => k.lathe("radiator", [x - 11.8, y, z], AX, [[0, 6.6], [1.8, 3.6], [2.4, 0]], 24));
      }
      // The ties that stop their ends from moving against each other.
      for (const x of [98, 150]) { k.block("dark", x, -11, 0, 5, 5, 62, 0.6); for (const s of [1, -1]) k.tube("dark", [x, -10, s * 26], [x, 4, s * 7], 1.6, 1.6, 8); }
    },
  },
  // The small quick ones: four barrels in a square cage, a box of rounds, its own radar.
  guard: {
    foot: (k) => { base(k, 18, 11, 1); },
    head: (k) => { k.block("dark", -2, 13.5, 0, 30, 3, 28, 0.5); for (const s of [1, -1] as const) shell(k, 12 * s, [[-10, 14, 28, 2.4], [-3, 14, 31, 2.4], [5, 14, 31, 2.4], [12, 14, 21, 2.2]], { ...PLATE, size: [9, 7], thick: [0.2, 0.5] }); pin(k, 20, 14.6, 4); k.block("armour", -17, 22, 0, 13, 15, 22, 0.8); for (const z of [-6, 6]) k.block("dark", -17, 22, z, 14, 16, 2, 0.3); belt(k, [-12, 29, 0], [0, 26, 0], 5, 2);
      // It finds its own marks: a flat search panel over the breech, tipped back, and a pair of eyes beside it. Nobody aboard is quick enough.
      k.block("dark", -14, 34, 0, 7, 9, 9, 0.5); k.at(-11, 45, 0, () => { k.block("armour", 0, 0, 0, 5, 17, 25, 0.7); k.block("dark", 2.8, 0, 0, 1, 14.4, 22.4, 0.2); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) k.block("metal", 3.5, (i - 1.5) * 3.5, (j - 2.5) * 3.6, 0.7, 2.6, 2.7, 0.15); k.block("dark", -3.4, 0, 0, 3, 11, 15, 0.4); }, [0, 0, 0.22]); eyes(k, 1, 36, -14, 3); },
    arms: (k) => { k.block("dark", 2, 0, 0, 22, 13, 16, 1); k.block("armour", 16, 0, 0, 12, 17, 17, 0.8); for (const [x, y, z] of ENDS.guard) { k.block("dark", 34, y, z, 30, 4, 4, 0.3); k.hot(0.8, () => { k.block("burn", x - 5, y, z, 10, 4.6, 4.6, 0.4); k.block("dark", x + 0.1, y, z, 0.6, 2.4, 2.4); }); } for (const x of [30, 41]) frame(k, "metal", x, 2, 0, 0, 9.4, 7, 0.3); },
  },
  // A slag thrower: two short square barrels as wide as they can be made, and behind them the pot that keeps the slag
  // hot. It isn't aimed at a craft but at where a wing of them has to fly.
  slag: {
    foot: (k) => base(k, 32, 17, 2),
    head: (k) => {
      k.block("dark", -4, 21, 0, 62, 5, 62, 0.8); for (const s of [1, -1] as const) { shell(k, 33 * s, [[-26, 21, 40, 3.6], [-12, 21, 50, 3.6], [12, 21, 50, 3.6], [28, 21, 33, 3.4]], { ...PLATE, size: [16, 12], thick: [0.3, 0.8] }); ram(k, [-26, 24, 25 * s], [16, 27, 25 * s], 2.8); }
      pin(k, 34, 35, 6); eyes(k, 6, 58, -33, 3.6);
      // The pot, hooped, with the two chutes that feed the breeches.
      k.hot(0.35, () => { k.lathe("dark", [-37, 24, 0], Y, [[0, 0], [0, 15], [3, 17], [24, 17], [28, 14], [30, 0]], 28); for (const y of [30, 38, 46]) k.lathe("metal", [-37, y, 0], Y, [[0, 17], [0, 18.4], [2.2, 18.4], [2.2, 17]], 28); }); for (const z of [-11, 11]) belt(k, [-30, 48, z], [-10, 42, z], 8, 5);
    },
    arms: (k) => {
      k.block("dark", -4, 0, 0, 34, 26, 56, 1.2); k.block("armour", 14, 0, 0, 10, 30, 60, 1); fins(k, -8, 14, 0, 26, 7, 50, 8);
      for (const z of [-15, 15]) { k.block("armour", 29, 0, z, 22, 24, 25, 1); for (const y of [1, -1]) k.tube("dark", [6, y * 15.5, z], [46, y * 15.5, z], 2.3, 2.3, 12, true); k.hot(0.35, () => { k.block("dark", 52, 0, z, 26, 17, 18, 0.5); for (let i = 0; i < 4; i++) frame(k, i % 2 ? "dark" : "metal", 43.5 + i * 5.4, 2.4, 0, z, 11, 7, 0.25); }); muzzle(k, 0, z, 63, 86, 12.5, 7.4, 2); }
    },
  },
  // Four torpedo cells in a rack, each with its own door, slung between two arms.
  box: {
    foot: (k) => base(k, 42, 19, 2),
    head: (k) => { k.block("dark", -4, 24, 0, 78, 6, 116, 1); for (const s of [1, -1] as const) { shell(k, 55 * s, [[-34, 24, 50, 5], [-18, 24, 64, 5], [14, 24, 64, 5], [32, 24, 40, 5]]); ram(k, [-34, 28, 44 * s], [24, 34, 44 * s], 3.8); } pin(k, 46, 61, 9); },
    arms: (k) => {
      shell(k, 0, [[-66, -27, 27, 47], [80, -27, 27, 47]], { ...PLATE, size: [40, 22] });
      for (const [x, y, z] of ENDS.box) { k.hot(0.5, () => frame(k, "burn", x - 6, 12, y * 0.96, z, 12.6, 10, 0.6)); k.block("dark", x - 10, y * 0.96, z, 3, 20, 20); k.block("armour", x - 7.4, y * 0.96, z, 2, 18.6, 18.6, 0.6); k.block("metal", x - 6, y * 0.96, z, 1.6, 3, 12, 0.3); k.block("dark", -72, y, z, 12, 16, 20, 1); hose(k, [-76, y, z], [-66, y * 1.8, z * 0.4], 1.2, -2); }
      for (const x of [-50, 8, 66]) for (const s of [1, -1]) { k.block("dark", x, s * 29, 0, 6, 4, 98, 0.8); k.block("dark", x, 0, s * 49, 6, 60, 4, 0.8); } fins(k, -22, 28, 0, 40, 8, 60, 10);
    },
  },
  // Eight silos under two doors.
  bay: {
    foot: (k) => {
      k.block("works", 0, 1, 0, 204, 18, 126); for (const s of [1, -1]) { k.block("armour", 0, 10, s * 66, 222, 26, 12, 1.6); k.block("armour", s * 107, 10, 0, 12, 26, 134, 1.6); for (let i = 0; i < 9; i++) k.block("dark", (i - 4) * 24, 19, s * 73, 9, 12, 4, 0.6); for (const x of [-80, 0, 80]) ram(k, [x + 9, 12, s * 54], [x + 9, 21, s * 44], 2.4); }
      for (const [x, , z] of ENDS.bay) { k.lathe("metal", [x, 8, z], Y, [[0, 17.8], [5, 17.8], [6, 16.4], [6, 14.2]], 32, { ao: [0.5, 0.8, 1, 0.7] }); k.lathe("dark", [x, 0, z], Y, [[0, 14.2], [14, 14.2]], 28, { inside: true, ao: [0.1, 0.7] }); k.hot(0.6, () => k.lathe("burn", [x, 2, z], Y, [[0, 14], [0, 0]], 28, { ao: [0.15, 0.3] })); round(6, (c, s) => k.box("dark", [x + c * 17.6, 11, z + s * 17.6], { u: [c, 0, s], n: Y, v: [-s, 0, c] }, [2, 3.6, 1.4], 0.3)); }
      for (const x of [-38, 0, 38]) k.block("dark", x, 10, 0, 3, 5, 112, 0.5); loom(k, [-92, 16, 0], [92, 16, 0], 1.4, 3, 2);
    },
    leaf: (k) => { const q: Quad = [[-100, 5, 0], [100, 5, 0], [100, 5, -60], [-100, 5, -60]]; k.plates(q, { ...PLATE, size: [44, 26], thick: [1, 2.4] }); k.block("dark", 0, 3, -30, 200, 4, 60, 0.8); for (const x of [-78, -26, 26, 78]) { k.block("dark", x, 0, -30, 6, 4, 54, 0.6); k.tube("metal", [x - 7, 3, 0], [x + 7, 3, 0], 3, 3, 12, true); } k.block("armour", 0, 9, -56, 196, 4, 5, 0.8); },
  },
  // The great gun some of theirs carry on their backs, half as long as the ship: stage on stage of whatever flat plate
  // could be had, bolted between two girders.
  horn: {
    foot: (k) => { base(k, 102, 30, 6); },
    head: (k) => {
      k.block("dark", -50, 34, 0, 290, 10, 170, 2);
      for (const s of [1, -1] as const) { shell(k, 76 * s, [[-100, 38, 104, 13], [-60, 38, 128, 13], [40, 38, 128, 13], [92, 38, 76, 11]]); ram(k, [-120, 46, 50 * s], [70, 62, 52 * s], 8.5, 0.45); for (let i = 0; i < 2; i++) { const y = 58 + i * 30; k.block("metal", -156, y, 38 * s, 112, 26, 44, 1.6); for (const x of [-196, -156, -116]) k.block("dark", x, y, 38 * s, 8, 29, 48, 0.8); } loom(k, [-90, 100, 40 * s], [-14, 112, 54 * s], 2.6, 4, 14); }
      pin(k, 78, 90, 18); eyes(k, -10, 150, -76, 9); fins(k, -156, 104, 0, 100, 22, 90, 15);
    },
    arms: (k) => {
      k.block("dark", -4, -40, 0, 180, 12, 112, 2); for (const s of [1, -1]) { k.block("dark", -4, 0, s * 53, 170, 76, 8, 2); for (const y of [1, -1]) k.tube("dark", [-60, y * 52, s * 30], [96, y * 52, s * 30], 9, 9, 18, true); }
      for (const s of [1, -1]) { k.block("armour", 98, s * 50, 0, 14, 22, 126, 2); k.block("armour", 98, 0, s * 56, 14, 78, 14, 2); }
    },
    slide: (k) => {
      k.block("dark", -40, 0, 0, 120, 66, 84, 3); k.block("metal", -112, 0, 0, 34, 52, 60, 3); k.block("dark", -136, 0, 0, 16, 36, 40, 2); for (const s of [1, -1]) for (const y of [1, -1]) k.tube("metal", [-30, y * 52, s * 30], [130, y * 52, s * 30], 4.4, 4.4, 12);
      sleeve(k, 0, 0, 40, 200, 37, 35, 2); sleeve(k, 0, 0, 200, 900, 31, 23, 11, { stages: true });
      for (const s of [1, -1]) { k.block("dark", 520, -36, s * 14, 740, 5, 9, 0.6); k.block("dark", 520, -44, s * 14, 740, 3, 14, 0.6); for (let i = 0; i < 12; i++) k.block("metal", 176 + i * 62, -34, s * 14, 9, 22, 11, 0.8); loom(k, [120, 40, s * 10], [420, 34, s * 8], 2.2, 3, 5); }
      muzzle(k, 0, 0, 896, 1010, 31, 12.5, 4);
    },
  },
};

/** Its power on the way out to it, laid along `path` on the deck: a tray of cables under bolted covers. `up` is -1 on the belly. */
export function trunk(path: readonly P[], size: number, up: 1 | -1): THREE.BufferGeometry | null {
  const k = new Kit(path.length * 5 + 3, 2); k.unit = size;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i]!, b = path[i + 1]!, d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); if (l < 4 || Math.abs(d[1]) > 70 * size) continue;
    const u: P = [d[0] / l, d[1] / l, d[2] / l], flat = Math.hypot(u[0], u[2]) || 1, v: P = [-u[2] / flat, 0, u[0] / flat], n: P = [(-u[1] * u[0]) / flat * up, flat * up, (-u[1] * u[2]) / flat * up], f = { u, n, v }, s = size, at = (t: number, y: number, o: number) => add(add(add(a, u, t * l), n, y * s), v, o * s);
    k.box("dark", at(0.5, -9, 0), f, [l / 2 + 6 * s, 5 * s, 12 * s], 0.6 * s); for (const o of [-7.4, -2.5, 2.5, 7.4]) k.tube(o < 0 ? "dark" : "metal", at(0, -1.6, o), at(1, -1.6, o), 2.1 * s, 2.1 * s, 8);
    const covers = Math.max(1, Math.round(l / (58 * s))); for (let j = 0; j < covers; j++) { const t = (j + 0.5) / covers; k.box(j % 4 === 2 ? "metal" : "armour", at(t, -5, 0), f, [(l / covers) * 0.3, 8.6 * s, 11.4 * s], 0.9 * s); k.box("dark", at(j / covers, -7, 0), f, [2.6 * s, 9.4 * s, 13.4 * s], 0.5 * s); }
  }
  return k.geometry().get("solid") ?? null;
}
/** What fills the gap under a mount where the deck falls away from it, `deep` metres of a full-size one. */
export function plinth(works: Works, size: number, deep: number): THREE.BufferGeometry | null {
  const k = new Kit(23, 2), r = works === "guard" ? 26 : works === "slag" ? 40 : 84; k.unit = size;
  if (works === "bay") for (const s of [1, -1]) { k.block("dark", 0, 2 - deep / 2, s * 66, 226, deep + 8, 14, 1); k.block("dark", s * 108, 2 - deep / 2, 0, 14, deep + 8, 130, 1); }
  else { k.lathe("dark", [0, -deep - 6, 0], [0, 1, 0], [[0, r * 1.05], [deep, r * 1.05], [deep + 6, r * 0.99], [deep + 6, 0]], 40, { ao: [0.4, 0.9, 1, 1] }); round(12, (c, s) => k.box("dark", [c * r * 1.05, -deep - 6, s * r * 1.05], { u: [c, 0, s], n: [0, 1, 0], v: [-s, 0, c] }, [r * 0.05, deep + 2, r * 0.03], 0.5)); }
  return k.geometry().get("solid") ?? null;
}
/** What holds the next shot, beside the gun: a rack of cells with their coolers, standing at 0. */
export function bank(size: number): THREE.BufferGeometry { const k = new Kit(17, 2); k.unit = size; k.block("dark", 0, 2, 0, 66, 6, 44, 0.8); for (let i = 0; i < 4; i++) { k.block(i === 2 ? "armour" : "metal", (i - 1.5) * 15.4, 12, 0, 13, 18, 36, 0.9); k.block("dark", (i - 1.5) * 15.4, 22, 0, 4, 4, 30, 0.4); } for (const z of [-19, 19]) k.block("dark", 0, 14, z, 64, 3, 3, 0.4); hose(k, [-30, 14, 20], [30, 14, 20], 1.4, 5); const g = k.geometry().get("solid"); if (!g) throw new Error("an empty bank"); return g; }

const made = new Map<string, Gun>();
/** One kind of gun as `size` of the full thing, drawn once: its paint, bolts and wear stay the size they are. */
export function gun(works: Works, size: number): Gun {
  const key = `${works}-${size}`, had = made.get(key); if (had) return had;
  const lay = (draw: ((k: Kit) => void) | undefined) => { if (!draw) return null; const k = new Kit(works.length * 7 + 3, 2); k.unit = size; draw(k); return k.geometry().get("solid") ?? null; }, d = GUNS[works], one: Gun = { foot: lay(d.foot)!, head: lay(d.head), arms: lay(d.arms), slide: lay(d.slide), leaf: lay(d.leaf) };
  made.set(key, one); return one;
}
