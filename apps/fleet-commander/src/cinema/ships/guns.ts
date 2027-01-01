// The guns, for a close lens, each shaped by the job it does. A cannon is a long thin tube with its loading gear under
// armour. A rail gun is a box that holds two bars together. A laser is a telescope in a fork, with no barrel at all. A
// close-in gun is a bundle of thin barrels that carries its own radar and its own drum. Yard work: what holds pressure
// is turned and round, and the rest is flat plate, cut and bolted, because flat plate is what a yard at war has. No
// mouth is ever wider than its barrel needs. Each is in parts on the same frame, hinge and barrel ends (`ENDS`):
// `foot` is bolted to the deck, `head` turns on it, `arms` tilt about the hinge, and `slide` is what runs back through
// the arms when it fires (`firing.ts` says how far). Metres of a full-size mount: x the way it points, y up.
import * as THREE from "three";
import { lean } from "./lean.ts";
import { Kit, type P, type Plating, type Quad, type Solid, add, away } from "./kit.ts";
import type { Works } from "./specs.ts";

/** How far up the hinge is, and where the barrels end. */
export const HINGE: { readonly [W in Works]: number } = { phase: 52, rail: 58, heavy: 50, bay: 0, guard: 20, slag: 34, box: 46, horn: 78 };
export const ENDS: { readonly [W in Works]: readonly P[] } = {
  phase: [[54, -10, -19], [54, 14, 0], [54, -10, 19]], rail: [[352, 0, 0]], heavy: [[226, 0, -24], [226, 0, 24]], guard: [[58, 4, -5], [58, 4, 5], [58, -4, -5], [58, -4, 5]], slag: [[86, 0, -15], [86, 0, 15]], box: [[92, 14, -24], [92, 14, 24], [92, -14, -24], [92, -14, 24]], horn: [[1010, 0, 0]],
  bay: Array.from({ length: 8 }, (_, i): P => [(i % 4) * 38 - 57, 0, i < 4 ? -21 : 21]),
};
export type Gun = { foot: THREE.BufferGeometry; head: THREE.BufferGeometry | null; arms: THREE.BufferGeometry | null; slide: THREE.BufferGeometry | null; /** One leaf of a bay's doors, its hinge along the outside edge. */ leaf: THREE.BufferGeometry | null };

/** Half as wide as the ring each turns on. The house above it is always wider. */
const FOOT: { readonly [W in Works]: number } = { phase: 48, rail: 54, heavy: 46, guard: 14, slag: 24, box: 42, horn: 102, bay: 0 };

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
export function ram(k: Kit, a: P, b: P, r: number, out = 0.42) {
  const m: P = [a[0] + (b[0] - a[0]) * (1 - out), a[1] + (b[1] - a[1]) * (1 - out), a[2] + (b[2] - a[2]) * (1 - out)], d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), n: P = [d[0] / l, d[1] / l, d[2] / l];
  k.tube("dark", a, m, r, r, 16, true); k.tube("metal", add(m, n, -r * 0.7), add(m, n, r * 0.25), r * 1.18, r * 1.18, 16, true); k.tube("metal", m, b, r * 0.52, r * 0.52, 12);
  for (const e of [a, b]) k.tube("dark", [e[0], e[1], e[2] - r * 1.1], [e[0], e[1], e[2] + r * 1.1], r * 0.95, r * 0.95, 14, true);
  hose(k, add(a, [0, 0, 1], r), add(m, [0, 1, 0], r), r * 0.18, l * 0.1);
}
/** A hose or a cable from `a` to `b` that hangs by `sag`. */
export function hose(k: Kit, a: P, b: P, r: number, sag: number, coat: Solid = "dark") {
  const n = 7, at = (t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i++) k.tube(coat, at(i / n), at((i + 1) / n), r, r, 7);
  for (const e of [a, b]) k.lathe("metal", [e[0], e[1] - r * 1.4, e[2]], Y, [[0, 0], [0, r * 1.6], [r * 2.8, r * 1.6], [r * 2.8, 0]], 8);
}
/** Several cables side by side, no two hanging the same. */
export const loom = (k: Kit, a: P, b: P, r: number, n: number, sag: number) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * r * 2.3; hose(k, [a[0], a[1], a[2] + o], [b[0], b[1], b[2] + o], r * k.span(0.8, 1.1), sag * k.span(0.6, 1.3), i % 3 ? "dark" : "metal"); } };
/** A flat bank of cooling fins standing on (x, y, z). */
export const fins = (k: Kit, x: number, y: number, z: number, l: number, h: number, w: number, n: number) => { k.block("dark", x, y + h * 0.12, z, l, h * 0.24, w, 0.3); for (let i = 0; i < n; i++) k.block("metal", x + ((i + 0.5) / n - 0.5) * l * 0.94, y + h * 0.6, z, (l / n) * 0.3, h * 0.8, w * 0.94); };
/** Four bars round a square hole, along x: `o` half its outside, `i` half the hole. */
const frame = (k: Kit, c: Solid, x: number, l: number, y: number, z: number, o: number, i: number, bevel = 0.4) => { const t = o - i, m = (o + i) / 2; for (const s of [1, -1]) { k.block(c, x, y + s * m, z, l, t, 2 * o, bevel); k.block(c, x, y, z + s * m, l, 2 * i, t, bevel); } };
/** A slab-sided steel box along x: sections of [x, bottom, top, half width], stern first, every face plated. */
export function shell(k: Kit, z: number, at: readonly (readonly [x: number, y0: number, y1: number, w: number])[], plating = PLATE) {
  const ribs = at.map(([x, a, b, w]): P[] => [[x, a, z - w], [x, b, z - w], [x, b, z + w], [x, a, z + w]]);
  for (let i = 0; i + 1 < ribs.length; i++) { const a = ribs[i]!, b = ribs[i + 1]!, c: P = [(at[i]![0] + at[i + 1]![0]) / 2, (at[i]![1] + at[i]![2]) / 2, z]; for (let j = 0; j < 4; j++) k.plates(away([a[j]!, b[j]!, b[(j + 1) % 4]!, a[(j + 1) % 4]!], c), plating); }
  const mid = (a: readonly [number, number, number, number], d: number): P => [a[0] + d, (a[1] + a[2]) / 2, z], first = ribs[0]!, last = ribs[ribs.length - 1]!;
  k.plates(away([first[0]!, first[1]!, first[2]!, first[3]!], mid(at[0]!, 9)), plating); k.plates(away([last[0]!, last[1]!, last[2]!, last[3]!], mid(at[at.length - 1]!, -9)), plating);
}
/** A square barrel along x in bolted lengths. `w`: half its width at each end. `fins`: a bank of coolers on each length, `stages`: what shows between them lights up, breech to mouth, as it charges. */
export function sleeve(k: Kit, y: number, z: number, x0: number, x1: number, w0: number, w1: number, n: number, { coat = "armour" as Solid, fins: cool = true, stages = false } = {}) {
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
export function muzzle(k: Kit, y: number, z: number, x0: number, x1: number, o: number, bore: number, slots = 3) {
  const l = (x1 - x0) / (slots * 2 + 1);
  for (let i = 0; i <= slots; i++) k.hot(0.45 + (0.5 * i) / slots, () => frame(k, "burn", x0 + l * (i * 2 + 0.5), l * (i === slots ? 1.1 : 1), y, z, o, bore * 1.25, o * 0.05));
  k.hot(0.6, () => { for (const s of [1, -1]) { k.block("burn", (x0 + x1) / 2, y + s * o * 0.86, z, x1 - x0 - l, o * 0.24, o * 1.96, 0.3); k.block("dark", (x0 + x1) / 2, y + s * o * 0.6, z, x1 - x0 - l, o * 0.12, o * 0.5); } });
  k.hot(0.8, () => k.lathe("burn", [x0, y, z], AX, [[0, bore * 1.36], [x1 - x0 - l * 0.25, bore * 1.36], [x1 - x0 - l * 0.25, bore * 1.08]], 24));
  k.lathe("dark", [x1 - bore * 5, y, z], AX, [[0, bore], [bore * 5, bore * 1.25]], 20, { inside: true, ao: [0.03, 0.5] });
}
/** A turned barrel along x: thick where the charge burns, down a step at `step`, then a long taper to a slotted brake hardly wider than itself. */
function barrel(k: Kit, y: number, z: number, x0: number, x1: number, r0: number, r1: number, bore: number, { step, brake }: { step: number; brake: number }) {
  const neck = x1 - brake, mid = r1 + (r0 - r1) * 0.55, o = r1 * 1.24, slots = 3, l = brake / (slots * 2 + 1);
  k.lathe("armour", [x0, y, z], AX, [[0, r0], [step - x0 - 3, r0 * 0.97], [step - x0, mid]], 32); k.lathe("metal", [step - 5, y, z], AX, [[0, r0 * 0.98], [0, r0 * 1.05], [2, r0 * 1.05], [2, r0 * 0.98]], 32);
  k.lathe("armour", [step, y, z], AX, [[0, mid], [(neck - step) * 0.62, r1 + (mid - r1) * 0.38]], 32); k.hot(0.45, () => k.lathe("burn", [step + (neck - step) * 0.62, y, z], AX, [[0, r1 + (mid - r1) * 0.38], [(neck - step) * 0.38, r1]], 32));
  k.hot(0.7, () => { k.lathe("dark", [neck, y, z], AX, [[0, r1 * 0.8], [brake - l, r1 * 0.8]], 24); for (let i = 0; i <= slots; i++) k.lathe("burn", [neck + i * 2 * l, y, z], AX, [[0, r1 * 0.7], [0, o * 0.96], [l * 0.2, o], [l * 0.8, o], [l, o * 0.96], [l, i === slots ? bore : r1 * 0.7]], 28); for (const s of [1, -1]) k.block("burn", neck + brake / 2, y + s * o * 0.8, z, brake - l, o * 0.3, o * 0.9, 0.1); });
  k.lathe("dark", [x1 - bore * 6, y, z], AX, [[0, bore], [bore * 6, bore]], 20, { inside: true, ao: [0.02, 0.4] });
}
/** A gun house along x, stern first: sections of [x, floor, belt, roof, and half as wide at each of the three], every face plated and both ends shut. */
function house(k: Kit, at: readonly (readonly [x: number, y0: number, y1: number, y2: number, w0: number, w1: number, w2: number])[]) {
  const ribs = at.map(([x, a, b, c, p, q, r]): P[] => [[x, a, -p], [x, b, -q], [x, c, -r], [x, c, r], [x, b, q], [x, a, p]]), core = (i: number): P => [at[i]![0], at[i]![2], 0];
  for (let i = 0; i + 1 < ribs.length; i++) { const a = ribs[i]!, b = ribs[i + 1]!, m: P = [(core(i)[0] + core(i + 1)[0]) / 2, at[i]![2], 0]; for (let j = 0; j < 6; j++) k.lay(away([a[j]!, b[j]!, b[(j + 1) % 6]!, a[(j + 1) % 6]!], m), PLATE); }
  for (const [r, m] of [[ribs[0]!, core(1)], [ribs[ribs.length - 1]!, core(0)]] as const) { k.lay(away([r[0]!, r[1]!, r[4]!, r[5]!], m), PLATE); k.lay(away([r[1]!, r[2]!, r[3]!, r[4]!], m), PLATE); }
}
/** A flat-sided ring round x, its outline from `sec`, `l` thick. */
function frame8(k: Kit, c: Solid, x: number, l: number, sec: (x: number, y: number, z: number) => P[], y: number, z: number) {
  const a = sec(x - l / 2, y, z), b = sec(x + l / 2, y, z), n = a.length; for (let j = 0; j < n; j++) { const m = (j + 1) % n; k.quad(c, away([a[j]!, b[j]!, b[m]!, a[m]!], [x, 0, 0])); for (const [r, s] of [[a, 1], [b, -1]] as const) k.quad(c, away([[r[0]![0], 0, 0], r[j]!, r[m]!, r[m]!], [x + s * l, 0, 0])); }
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
  // Twin cannon. A powder gun is a long thin tube that wants to be left alone: everything that feeds it is under armour.
  // Rounds stand in a drum below the deck, come up a hoist through the middle of the ring, swing into line and are
  // rammed home. The whole barrel then slides back into the house on rams, and the spent case goes out of the back.
  heavy: {
    foot: (k) => base(k, FOOT.heavy, 14),
    head: (k) => {
      house(k, [[-100, 24, 46, 66, 34, 42, 30], [-84, 20, 46, 82, 42, 54, 36], [4, 20, 46, 84, 46, 58, 38]]);
      for (const s of [1, -1]) shell(k, 49 * s, [[2, 20, 76, 8], [30, 20, 68, 8], [56, 20, 40, 6]]);
      k.block("dark", 22, 21, 0, 60, 5, 84, 1);
      // Out of the back: two flaps for the spent cases, and the slots it breathes through. On the roof: the loaders' hatch and the sight.
      for (const z of [-13, 13]) { k.block("dark", -101, 36, z, 3, 14, 17, 0.6); k.block("armour", -103, 37, z, 2, 11, 14, 0.5); } for (let i = 0; i < 4; i++) k.block("dark", -96 + i * 2, 54 + i * 5, 0, 5, 1.8, 48);
      k.block("dark", -52, 83.4, -14, 26, 2, 22, 0.5); k.block("armour", -52, 85, -14, 22, 2, 18, 0.6); eyes(k, -16, 92, 24, 5.4); k.tube("dark", [-74, 82, 22], [-74, 112, 22], 0.8, 0.35, 6);
    },
    // What tilts: a round shield that fills the slot whichever way the barrels point, a collar for each, and the rams.
    arms: (k) => {
      k.lathe("armour", [0, 0, -40], [0, 0, 1], [[0, 0], [0, 26], [2, 28], [78, 28], [80, 26], [80, 0]], 40); for (const z of [-38, 0, 38]) k.lathe("dark", [0, 0, z - 1], [0, 0, 1], [[0, 28], [0, 28.8], [2, 28.8], [2, 28]], 40);
      for (const z of [-24, 24]) { k.lathe("armour", [18, 0, z], AX, [[0, 14], [18, 13.4], [24, 11], [24, 8]], 32); k.lathe("dark", [42, 0, z], AX, [[0, 10.4], [4, 10.4], [5, 9.6], [5, 7]], 32); k.tube("dark", [20, 14.4, z], [52, 14.4, z], 3.2, 3.2, 14, true); }
    },
    slide: (k) => { for (const [x, y, z] of ENDS.heavy) { barrel(k, y, z, 20, x, 7.6, 4.3, 2.5, { step: 100, brake: 22 }); k.tube("metal", [30, 14.4, z], [66, 14.4, z], 1.7, 1.7, 12); k.block("metal", 66, 10.4, z, 5, 11, 6, 0.6); } },
  },
  // A rail gun: no powder and no moving barrel, only two copper bars that hate each other. All its shape is what holds
  // them together, one long box in bolted lengths, deepest at the breech where the push is hardest. Power comes in by cable.
  rail: {
    foot: (k) => base(k, FOOT.rail, 15, 4),
    head: (k) => {
      k.block("dark", -20, 26, 0, 150, 8, 96, 1); for (const s of [1, -1] as const) { shell(k, 40 * s, [[-34, 24, 62, 8], [-20, 24, 80, 8], [18, 24, 80, 8], [44, 24, 42, 7]]); ram(k, [-60, 32, 20 * s], [40, 46, 9 * s], 4.4, 0.5); }
      // The bank that fires it, boxed in, with its coolers on top; as thick a run of cable as will bend goes from it to the breech.
      house(k, [[-116, 26, 44, 62, 34, 40, 32], [-104, 24, 44, 70, 38, 44, 36], [-58, 24, 44, 70, 38, 44, 36]]); fins(k, -82, 70, 0, 36, 9, 58, 12); for (const s of [1, -1]) loom(k, [-60, 56, 22 * s], [-40, 62, 9 * s], 2, 4, 5);
      pin(k, 58, 48, 11); eyes(k, 0, 94, 40, 5.6);
    },
    arms: (k) => {
      k.block("dark", -30, 0, 0, 44, 38, 34, 2); k.block("metal", -56, 0, 0, 10, 26, 26, 1.5);
      const n = 7, x0 = -8, x1 = 352, h = (t: number) => 18 - 7.5 * t, w = (t: number) => 14.5 - 5 * t;
      for (let i = 0; i < n; i++) {
        const a = x0 + ((x1 - x0) * i) / n + 0.9, b = x0 + ((x1 - x0) * (i + 1)) / n - 0.9, ta = i / n, tb = (i + 1) / n, ring = (x: number, t: number) => ({ x, h: h(t), w: w(t) }), p = ring(a, ta), q = ring(b, tb), mid: P = [(a + b) / 2, 0, 0];
        k.hot(Math.max(0, ta - 0.55), () => {
          k.block("dark", mid[0], 0, 0, (x1 - x0) / n, 2 * q.h - 3, 2 * q.w - 3);
          // Top and bottom halves of the box, bolted through along both edges, and between them the slot where the bars show.
          for (const u of [1, -1]) {
            const e = (r: typeof p): P[] => [[r.x, u * 4.6, -r.w], [r.x, u * (r.h - 4.5), -r.w], [r.x, u * r.h, -r.w + 4.5], [r.x, u * r.h, r.w - 4.5], [r.x, u * (r.h - 4.5), r.w], [r.x, u * 4.6, r.w]], A = e(p), B = e(q);
            for (let j = 0; j < 5; j++) k.plates(away([A[j]!, B[j]!, B[j + 1]!, A[j + 1]!], [mid[0], u * 4, 0]), { ...PLATE, size: [30, 14] });
            for (let m = 0; m < 4; m++) { const t = (m + 0.5) / 4, x = a + (b - a) * t, r = p.w + (q.w - p.w) * t, y = p.h + (q.h - p.h) * t; for (const s of [1, -1]) k.block("metal", x, u * (y - 7.5), s * r, 2.6, 2.6, 1.8, 0.3); }
          }
        });
        for (const s of [1, -1]) { k.block("metal", mid[0], 0, s * (q.w - 3.4), b - a, 8, 3, 0.4); k.hot((i + 0.5) / n, () => k.block("radiator", mid[0], 0, s * (q.w - 1.4), (b - a) * 0.86, 3, 1.4, 0.2)); }
      }
      // Its mouth is just the end of the box, scorched, with a square hole.
      k.hot(0.8, () => frame(k, "burn", x1 - 3, 8, 0, 0, 11.6, 4.4, 0.8)); k.block("dark", x1 - 5, 0, 0, 4, 9, 9);
    },
  },
  // The laser. It has no barrel, because light needs none: what turns and tilts is a telescope in a fork. The lasers
  // themselves are below the deck; their light comes up the hollow arms of the fork and through the pivots. Three beams
  // leave by three windows and only meet on the mark. Around the back are the cells that charge, one ring after another.
  phase: {
    foot: (k) => base(k, FOOT.phase, 15, 4),
    head: (k) => {
      k.lathe("armour", [0, 15, 0], Y, [[0, 50], [6, 50], [9, 47], [9, 0]], 48);
      for (const s of [1, -1] as const) {
        shell(k, 48 * s, [[-34, 20, 44, 8], [-20, 20, 74, 8], [16, 20, 74, 8], [32, 20, 44, 7]]); k.lathe("armour", [0, 52, 40 * s], [0, 0, s], [[0, 25], [16, 25], [19, 22], [19, 12]], 40); k.lathe("dark", [0, 52, 58 * s], [0, 0, s], [[0, 12], [3, 12], [4, 10], [4, 0]], 28);
        // The light pipe up the outside of the arm, and the coolant beside it.
        k.block("metal", 0, 30, 60 * s, 13, 34, 8, 1); k.block("dark", 0, 14, 60 * s, 17, 6, 12, 0.8); for (const x of [-14, 13]) k.tube("dark", [x, 12, 59 * s], [x, 44, 59 * s], 2.2, 2.2, 10);
      }
      // Its chiller: most of what goes into a laser comes out as heat.
      house(k, [[-82, 20, 36, 50, 28, 32, 24], [-74, 18, 36, 56, 32, 36, 28], [-44, 18, 36, 56, 32, 36, 28]]); fins(k, -60, 56, 0, 28, 9, 48, 11); loom(k, [-46, 40, 0], [-30, 34, 0], 2, 5, 4);
    },
    arms: (k) => {
      const cut = 11, back = -46, front = 44, sec = (x: number, y: number, z: number): P[] => [[x, y, -z + cut], [x, y, z - cut], [x, y - cut, z], [x, -y + cut, z], [x, -y, z - cut], [x, -y, -z + cut], [x, -y + cut, -z], [x, y - cut, -z]];
      const skin = (a: P[], b: P[], coat: Solid = "armour") => { const c: P = [(a[0]![0] + b[0]![0]) / 2, 0, 0]; for (let j = 0; j < 8; j++) k.plates(away([a[j]!, b[j]!, b[(j + 1) % 8]!, a[(j + 1) % 8]!], c), { ...PLATE, coat }); };
      skin(sec(6, 33, 37), sec(front, 33, 37)); skin(sec(front, 33, 37), sec(front + 5, 30, 34)); k.block("dark", -20, 0, 0, 52, 50, 58, 2);
      // Rings of cells, each with a cooling fin before it.
      for (let i = 0; i < 6; i++) { const x = back + 4 + i * 8.6, y = 24 + i * 1.5, z = 28 + i * 1.5; frame8(k, "dark", x + 5.6, 2, sec, y + 3, z + 3); k.hot((i + 0.5) / 6, () => frame8(k, "radiator", x + 2, 4.4, sec, y, z)); }
      k.block("metal", back - 2, 0, 0, 10, 34, 40, 3);
      // The face: a dark plate, and three windows sunk in it behind hoods.
      const face = sec(front + 5, 30, 34), c: P = [front + 5, 0, 0]; for (let j = 0; j < 8; j++) k.quad("dark", away([c, face[j]!, face[(j + 1) % 8]!, face[(j + 1) % 8]!], [0, 0, 0]));
      for (const [x, y, z] of ENDS.phase) {
        k.lathe("metal", [front, y, z], AX, [[0, 13.4], [x - front - 1, 13.4], [x - front, 12.8], [x - front, 11.4]], 40); k.lathe("dark", [front - 6, y, z], AX, [[0, 11.4], [x - front + 6, 11.4]], 40, { inside: true, ao: [0.25, 0.9] });
        k.hot(0.55, () => k.lathe("burn", [front + 4, y, z], AX, [[0, 11.4], [1.6, 9], [2.6, 6], [3, 4]], 40)); k.hot(1, () => k.lathe("radiator", [front + 4, y, z], AX, [[2.9, 4.2], [3.3, 2.4], [3.4, 0]], 32));
      }
      // The lid that comes down over them, held open; and the little eye that keeps the beam on the same spot.
      k.at(front - 6, 33, 0, () => { k.block("armour", 14, 1.5, 0, 34, 4, 62, 0.8); for (const z of [-20, 0, 20]) k.block("dark", 12, -1.4, z, 26, 2, 4, 0.3); }, [0, 0, 0.42]); eyes(k, 26, -40, 0, 4.6);
    },
  },
  // The last ditch: six thin barrels that spin, so each has time to cool. It carries its own drum and its own two
  // radars, one going round to find what is coming and one that watches the target and the gun's own rounds, and moves
  // the second onto the first. Nobody aims it.
  guard: {
    foot: (k) => base(k, FOOT.guard, 8, 1),
    head: (k) => {
      const small: Plating = { ...PLATE, size: [9, 7], thick: [0.2, 0.5] };
      k.block("dark", -5, 10.5, 0, 32, 3, 27, 0.5); for (const s of [1, -1] as const) shell(k, 12.4 * s, [[-9, 10, 23, 2], [-4, 10, 28, 2], [4, 10, 28, 2], [9, 10, 20, 1.8]], small); pin(k, 20, 14.4, 3.6);
      // The search radar turns under the cap; the mast it stands on is behind the gun, clear of the barrels.
      for (const z of [-5, 5]) k.block("dark", -17, 22, z, 5, 26, 2.4, 0.3); k.block("armour", -17, 33, 0, 15, 5, 17, 0.8); k.lathe("armour", [-17, 35, 0], Y, [[0, 8.6], [13, 8.6], [18, 6.4], [20.5, 2.8], [21, 0]], 8); k.lathe("dark", [-17, 36.5, 0], Y, [[0, 8.7], [0, 9.1], [1.4, 9.1], [1.4, 8.7]], 8);
    },
    arms: (k) => {
      // The drum lies under the breech. One chute carries rounds up and the other brings the empties back.
      k.lathe("dark", [-13, -5, -10], [0, 0, 1], [[0, 0], [0, 8.4], [1, 9], [19, 9], [20, 8.4], [20, 0]], 28); for (const z of [-6, 0, 6]) k.lathe("metal", [-13, -5, z - 0.6], [0, 0, 1], [[0, 9], [0, 9.5], [1.2, 9.5], [1.2, 9]], 28); for (const s of [1, -1]) belt(k, [-9, 2, 8 * s], [6, 4, 5 * s], 5, 4);
      k.block("dark", 3, 0, 0, 20, 12, 12, 1); k.lathe("armour", [12, 0, 0], AX, [[0, 7.4], [5, 7.4], [7, 6.4], [7, 0]], 24);
      round(6, (c, s) => { k.tube("metal", [18, c * 4.5, s * 4.5], [44, c * 4.5, s * 4.5], 1.35, 1.25, 10); k.hot(0.7, () => k.tube("burn", [44, c * 4.5, s * 4.5], [57.6, c * 4.5, s * 4.5], 1.25, 1.15, 10)); k.lathe("dark", [54, c * 4.5, s * 4.5], AX, [[0, 0.7], [3.7, 0.75]], 8, { inside: true, ao: [0.05, 0.4] }); }); k.tube("dark", [18, 0, 0], [50, 0, 0], 1.6, 1.4, 8);
      for (const x of [30, 42, 53]) k.lathe("dark", [x, 0, 0], AX, [[0, 2], [0, 6.4], [1.6, 6.4], [1.6, 2]], 24);
      // The tracking dish rides with the barrels, so it always looks where they do.
      k.lathe("armour", [6, 13.5, 0], AX, [[0, 1.5], [1.5, 4], [4, 6]], 24, { inside: true, ao: [0.6, 0.8, 1] }); k.lathe("armour", [5.6, 13.5, 0], AX, [[0, 1.8], [1.5, 4.4], [4.4, 6.2]], 24); k.tube("metal", [6, 13.5, 0], [11, 13.5, 0], 0.5, 0.4, 6); k.block("dark", 2, 10, 0, 5, 9, 5, 0.4);
    },
  },
  // A slag thrower: a flak gun. Two light barrels in perforated jackets, quick rather than hard-hitting, and behind them
  // the pot that keeps the slag runny. It isn't aimed at a craft but at the patch of sky a wing of them has to cross.
  slag: {
    foot: (k) => base(k, FOOT.slag, 11, 2),
    head: (k) => {
      k.block("dark", -6, 15, 0, 62, 5, 54, 0.8); for (const s of [1, -1] as const) shell(k, 28 * s, [[-20, 14, 34, 3.4], [-10, 14, 46, 3.4], [10, 14, 46, 3.4], [22, 14, 28, 3.2]], { ...PLATE, size: [16, 12], thick: [0.3, 0.8] });
      pin(k, 34, 31, 5.4); eyes(k, 4, 53, -28, 3.2);
      k.hot(0.35, () => { k.lathe("dark", [-32, 18, 0], Y, [[0, 0], [0, 12], [2.5, 14], [22, 14], [26, 11], [28, 0]], 28); for (const y of [23, 30, 37]) k.lathe("metal", [-32, y, 0], Y, [[0, 14], [0, 15.2], [1.8, 15.2], [1.8, 14]], 28); }); for (const z of [-9, 9]) belt(k, [-24, 40, z], [-6, 40, z * 1.4], 6, 5);
    },
    arms: (k) => { k.block("dark", -4, 0, 0, 26, 18, 44, 1); k.block("armour", 11, 0, 0, 6, 22, 48, 1); for (const z of [-15, 15]) k.tube("dark", [6, -9, z], [40, -7, z], 1.7, 1.7, 10, true); },
    slide: (k) => {
      for (const [x, y, z] of ENDS.slag) {
        k.block("metal", 10, y, z, 14, 11, 11, 0.8); k.lathe("dark", [16, y, z], AX, [[0, 5.4], [44, 4.9], [45, 4]], 20); for (let i = 0; i < 9; i++) k.lathe(i % 2 ? "metal" : "armour", [18 + i * 4.8, y, z], AX, [[0, 5], [0, 5.9 - i * 0.05], [2.4, 5.9 - i * 0.05], [2.4, 5]], 20);
        barrel(k, y, z, 58, x, 3.4, 3, 1.9, { step: 62, brake: 9 });
      }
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
  const k = new Kit(path.length * 5 + 3, lean() ? 1 : 2); k.unit = size;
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
  const k = new Kit(23, lean() ? 1 : 2), r = FOOT[works] * 1.14; k.unit = size;
  if (works === "bay") for (const s of [1, -1]) { k.block("dark", 0, 2 - deep / 2, s * 66, 226, deep + 8, 14, 1); k.block("dark", s * 108, 2 - deep / 2, 0, 14, deep + 8, 130, 1); }
  else { k.lathe("armour", [0, -deep - 6, 0], [0, 1, 0], [[0, r * 1.05], [deep, r * 1.05], [deep + 6, r * 0.99], [deep + 6, 0]], 40, { ao: [0.4, 0.9, 1, 1] }); round(12, (c, s) => k.box("dark", [c * r * 1.05, -deep - 6, s * r * 1.05], { u: [c, 0, s], n: [0, 1, 0], v: [-s, 0, c] }, [r * 0.05, deep + 2, r * 0.03], 0.5)); }
  return k.geometry().get("solid") ?? null;
}
/** What holds the next shot, beside the gun: a rack of cells with their coolers, standing at 0. */
const banks = new Map<number, THREE.BufferGeometry>();
export function bank(size: number): THREE.BufferGeometry { const had = banks.get(size); if (had) return had; const k = new Kit(17, lean() ? 1 : 2); k.unit = size; k.block("dark", 0, 2, 0, 66, 6, 44, 0.8); for (let i = 0; i < 4; i++) { k.block(i === 2 ? "armour" : "metal", (i - 1.5) * 15.4, 12, 0, 13, 18, 36, 0.9); k.block("dark", (i - 1.5) * 15.4, 22, 0, 4, 4, 30, 0.4); } for (const z of [-19, 19]) k.block("dark", 0, 14, z, 64, 3, 3, 0.4); hose(k, [-30, 14, 20], [30, 14, 20], 1.4, 5); const g = k.geometry().get("solid"); if (!g) throw new Error("an empty bank"); banks.set(size, g); return g; }

/** The barrel of a gun the ship is built round: it never turns, so all there is of it is what runs back. The hull holds
 *  the rest. Drawn on the ship's own lines, then put in the frame every gun has, for a mount of `size` whose foot is at `foot`. */
export function slung(size: number, foot: P): THREE.BufferGeometry | null {
  const k = new Kit(31, lean() ? 1 : 2), y = foot[1] + HINGE.horn * size, end = foot[0] + ENDS.horn[0]![0] * size;
  sleeve(k, y, 0, end - 552, end - 106, 50, 38, 9, { coat: "haze", stages: true }); muzzle(k, y, 0, end - 114, end - 2, 62, 25, 4);
  // What it slides in on, and the shoes it rides the rails with.
  k.tube("metal", [end - 760, y, 0], [end - 552, y, 0], 40, 40, 32, true);
  for (const s of [1, -1]) for (let i = 0; i < 7; i++) k.block("dark", end - 526 + i * 56, y - 58, s * 38, 14, 20, 20, 1);
  const g = k.geometry().get("solid"); if (!g) return null;
  g.translate(-foot[0], -y, -foot[2]).scale(1 / size, 1 / size, 1 / size); return g;
}

const made = new Map<string, Gun>();
/** One kind of gun as `size` of the full thing, drawn once: its paint, bolts and wear stay the size they are. */
export function gun(works: Works, size: number): Gun {
  const key = `${works}-${size}`, had = made.get(key); if (had) return had;
  const lay = (draw: ((k: Kit) => void) | undefined) => { if (!draw) return null; const k = new Kit(works.length * 7 + 3, lean() ? 1 : 2); k.unit = size; draw(k); return k.geometry().get("solid") ?? null; }, d = GUNS[works], one: Gun = { foot: lay(d.foot)!, head: lay(d.head), arms: lay(d.arms), slide: lay(d.slide), leaf: lay(d.leaf) };
  made.set(key, one); return one;
}
