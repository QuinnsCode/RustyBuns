// What makes a bedroom and a living room somebody's (home.ts builds them; home-list.ts is the whole list): lamps, shelves
// with things on them, a rug, curtains, a plant, a mirror, clothes, and where they are all kept.
import { Color } from "three";
import { both, front, legs, Q, type Making, type Thing } from "./home-kit.ts";
import { bar, bent, board, lathed, ring, shaped, soft, tinted, type Bit, type HomeSlot, type V3 } from "./home-look.ts";

/** Dyes for cloth-bound books and clothes: laid over the pale linen, so each keeps its own colour. */
const DYES = ["#a9674a", "#2f6f66", "#c79a45", "#4a5560", "#6b4353", "#8b9b83", "#efe6d2", "#7d3f33", "#3f4f6b"] as const;
const dye = (rnd: () => number) => DYES[Math.floor(rnd() * DYES.length)]!;

/** A lampshade: linen outside, lit from inside, its foot at `at`. */
function shade(at: V3, r0: number, r1: number, h: number, far: boolean): Bit[] {
  const seg = far ? 8 : 32, out = [lathed("linen", [[r0, 0], [r1, h], [r1 - 0.003, h]], at, { seg }), lathed("light", [[r1 - 0.003, h], [r0 - 0.003, 0], [r0, 0]], at, { seg })];
  if (far) return out;
  const [x, y, z] = at;
  out.push(ring("brass", r0 - 0.001, 0.0022, [x, y + 0.001, z], { seg: 32, tube: 5 }), ring("brass", r1 - 0.001, 0.0022, [x, y + h - 0.001, z], { seg: 32, tube: 5 }), soft("light", [0.058, 0.075, 0.058], [x, y + h * 0.45, z], { r: 0.029, puff: 0, n: 4 }));
  for (let i = 0; i < 3; i++) { const a = i * Q * 4 / 3; out.push(bar("brass", [x, y + h - 0.03, z], [x + Math.cos(a) * (r1 - 0.004), y + h - 0.004, z + Math.sin(a) * (r1 - 0.004)], 0.0022, { seg: 4 })); }
  return out;
}
/** Between two colours, `k` of the way. */
export const mixed = (a: string, b: string, k: number) => `#${new Color(a).lerp(new Color(b), k).getHexString()}`;
/** A leaf from `at`, out along `a`, rising and then hanging over, creased down its middle and seen from both sides. */
export function leaf([x, y, z]: V3, a: number, len: number, wide: number, rise: number, tint: string, n: number): Bit {
  return tinted(shaped("paint", [1, 1, 1], [x, y, z], [2, 1, n], (v) => {
    const u = v.z + 0.5, half = wide * Math.sin(Math.PI * Math.min(1, u * 0.96 + 0.04)) ** 0.8 * 0.5, side = v.x * 2;
    const out = len * u * (1 - 0.16 * u), up = rise * u - len * 0.75 * u * u * u, lift = Math.abs(side) * half * 0.35 + v.y * 0.004;
    v.set(Math.cos(a) * out - Math.sin(a) * side * half, up + lift, Math.sin(a) * out + Math.cos(a) * side * half);
  }), tint);
}
/** Cloth hanging in pleats, `h` down from `at`: fuller at its hem than at its heading. */
const pleats = (slot: HomeSlot, w: number, h: number, at: V3, folds: number, far: boolean, seed = 0): Bit =>
  shaped(slot, [w, h, 0.012], [at[0], at[1] - h / 2, at[2]], far ? [folds * 2, 1, 1] : [folds * 7, 6, 1], (v) => {
    const u = v.x / w + 0.5, down = 0.5 - v.y / h;
    v.z += Math.sin(u * folds * Math.PI * 2 + 0.9 * Math.sin(u * 5 + seed) + seed) * (0.02 + 0.02 * down) + Math.sin(u * 5 + down * 3 + seed) * 0.008 * down;
    v.x *= 0.94 + 0.08 * down;
  });
/** Books along a shelf from `x0` to `x1`, their backs toward you, one now and then leaning on the rest. */
export function books(x0: number, x1: number, y: number, z: number, tall: number, { rnd, far }: Making): Bit[] {
  const out: Bit[] = [];
  if (far) { for (let x = x0; x < x1 - 0.05; x += 0.075) out.push(tinted(board("linen", [0.072, tall * (0.68 + rnd() * 0.28), 0.16], [x + 0.036, y + tall * 0.43, z], { edge: 0 }), dye(rnd))); return out; }
  for (let x = x0; ;) {
    const t = 0.016 + rnd() * 0.026, h = tall * (0.66 + rnd() * 0.3), d = 0.13 + rnd() * 0.045, lean = rnd() > 0.88 ? 0.12 : 0;
    if (x + t + lean * h > x1) return out;
    const c = dye(rnd), cx = x + t / 2 + (lean * h) / 2, cz = z - 0.09 + d / 2 + rnd() * 0.012;
    out.push(tinted(board("linen", [t, h, d], [cx, y + h / 2 + 0.001, cz], { edge: 0.002, rot: [0, 0, -lean], grain: 1 }), c));
    if (t > 0.026) out.push(board("brass", [t * 0.62, 0.004, 0.001], [cx + lean * h * 0.3, y + h * 0.8, cz - d / 2 - 0.0004], { edge: 0, rot: [0, 0, -lean] }));
    x += t + lean * h + 0.0015;
  }
}
/** A chest of drawers' front: a drawer face with its knobs. */
function drawer(w: number, h: number, [x, y, z]: V3, far: boolean, tone: number, knobs: readonly number[]): Bit[] {
  const out: Bit[] = [board("wood", [w, h, 0.02], [x, y, z], { edge: far ? 0 : 0.004, tone, grain: 0 })];
  if (far) out.push(...knobs.map((k) => board("brass", [0.03, 0.03, 0.02], [x + k, y, z - 0.02], { edge: 0 })));
  else for (const k of knobs) out.push(lathed("brass", [[0.006, 0], [0.006, 0.012], [0.015, 0.018], [0.015, 0.025], [0, 0.029]], [x + k, y, z - 0.01], { rot: [-Q, 0, 0], seg: 14 }));
  return out;
}
/** Something worn, on its hanger, side-on to you as it hangs on a rail at `x`, `y`. */
function garment(x: number, y: number, len: number, tint: string, far: boolean, seed: number): Bit[] {
  const top = y - 0.1, body = tinted(shaped("linen", [0.05, len, 0.44], [x, top - len / 2, 0], far ? [1, 3, 1] : [2, 7, 7], (v) => {
    const down = 0.5 - v.y / len, across = v.z / 0.22, flat = 1 - 0.55 * across * across;
    v.y -= Math.max(0, Math.abs(across) - 0.18) * 0.085 * Math.max(0, 1 - down * 5); // the shoulders slope away from the neck
    v.z *= 0.94 + 0.12 * down; v.x = v.x * (0.5 + 0.5 * flat) * (0.9 + 0.5 * down) + Math.sin(across * 7 + seed) * 0.007 * down;
  }), tint);
  if (far) return [body];
  const out = [body, bent("steel", [[x, y - 0.1, 0], [x, y - 0.03, 0], [x, y - 0.012, -0.018], [x, y + 0.016, -0.014], [x, y + 0.021, 0.004], [x, y + 0.008, 0.02]], 0.0022, { seg: 5, steps: 16 }), bent("wood", [[x, y - 0.17, -0.185], [x, y - 0.13, -0.09], [x, y - 0.108, 0], [x, y - 0.13, 0.09], [x, y - 0.17, 0.185]], 0.007, { seg: 6, steps: 14 })];
  out.push({ ...tinted(bent("linen", [[x - 0.016, top + 0.004, 0], [x, top - 0.004, -0.058], [x + 0.016, top + 0.004, 0], [x, top - 0.004, 0.058]], 0.009, { seg: 5, steps: 20, closed: true }), tint), tone: 0.8 });
  if (seed % 3) for (const s of both) out.push(tinted(bent("linen", [[x, top - 0.05, s * 0.2], [x + 0.006, top - 0.2, s * 0.232], [x, top - 0.42, s * 0.226], [x - 0.004, top - 0.56, s * 0.215]], 0.037, { seg: 8, steps: 12, r2: 0.022 }), tint));
  return out;
}

export const LIVING = {
  "floor-lamp": {
    bits({ far }) {
      const seg = far ? 6 : 32, out: Bit[] = [lathed("iron", [[0, 0], [0.14, 0], [0.142, 0.008], [0.135, 0.018], [0.03, 0.024], [0.014, 0.034], [0, 0.034]], [0, 0, 0], { seg }), bar("brass", [0, 0.03, 0], [0, 1.4, 0], 0.0095, { seg: far ? 4 : 12 }), ...shade([0, 1.26, 0], 0.21, 0.15, 0.27, far)];
      if (!far) out.push(lathed("brass", [[0.0095, 0], [0.018, 0.008], [0.018, 0.045], [0.0095, 0.055]], [0, 1.18, 0], { seg: 16 }), bar("brass", [0.05, 1.262, -0.05], [0.05, 1.15, -0.05], 0.0012, { seg: 4 }), soft("brass", [0.014, 0.02, 0.014], [0.05, 1.143, -0.05], { r: 0.007, puff: 0, n: 2 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0.05, 0, -0.5], yaw: Math.PI, hands: [[0.05, 1.15, -0.06]] }],
  },
  "table-lamp": {
    bits({ far }) {
      const out: Bit[] = [lathed("enamel", [[0, 0], [0.055, 0], [0.057, 0.008], [0.05, 0.016], [0.066, 0.05], [0.074, 0.09], [0.066, 0.13], [0.053, 0.15], [0.038, 0.165], [0.02, 0.18], [0.018, 0.2], [0, 0.2]], [0, 0, 0], { seg: far ? 7 : 40 }), ...shade([0, 0.235, 0], 0.14, 0.095, 0.19, far)];
      if (!far) out.push(lathed("brass", [[0.012, 0], [0.012, 0.09], [0, 0.09]], [0, 0.198, 0], { seg: 12 }), bar("brass", [0, 0.222, -0.01], [0, 0.222, -0.034], 0.004, { seg: 8 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, -0.52, -0.42], yaw: Math.PI, hands: [[0, 0.222, -0.035]] }],
  },
  bookcase: {
    bits(m) {
      const { w, far, rnd } = m, h = 2, d = 0.28, t = 0.022, n = 5, foot = 0.07, step = (h - foot - t) / n, e = far ? 0 : 0.002, in0 = -w / 2 + t + 0.004, in1 = w / 2 - t - 0.004, z = 0.02;
      const out: Bit[] = [board("wood", [w - 0.01, h - foot, 0.008], [0, foot + (h - foot) / 2, d / 2 - 0.006], { edge: 0, tone: 0.8, grain: 1 }), board("wood", [w - t * 2, foot, 0.018], [0, foot / 2, -d / 2 + 0.02], { edge: 0, tone: 0.9 })];
      for (const x of both) out.push(board("wood", [t, h, d], [x * (w - t) / 2, h / 2, 0], { edge: e }));
      for (let i = 0; i <= n; i++) out.push(board("wood", [w - t * 2, t, d - 0.012], [0, foot + t / 2 + i * step, -0.002], { edge: e }));
      const at = (i: number) => foot + t + i * step, mid = (in0 + in1) / 2, tall = step - t - 0.03;
      out.push(...books(in0, in1, at(0), z, tall, m), ...books(in0, mid + 0.1, at(1), z, tall * 0.92, m), ...books(mid - 0.06, in1, at(2), z, tall * 0.88, m), ...books(in0, mid + 0.02, at(3), z, tall * 0.85, m), ...books(mid - 0.12, in1 - 0.05, at(4), z, tall * 0.85, m));
      if (far) return [...out, tinted(board("ceramic", [0.1, 0.17, 0.1], [in1 - 0.12, at(1) + 0.085, 0], { edge: 0 }), "#7fa39b"), board("woodDark", [0.17, 0.21, 0.02], [in1 - 0.16, at(3) + 0.105, 0.03], { edge: 0 }), board("enamel", [0.09, 0.08, 0.09], [in0 + 0.1, at(4) + 0.04, 0], { edge: 0 }), tinted(board("paint", [0.17, 0.09, 0.14], [in0 + 0.1, at(4) + 0.125, 0], { edge: 0 }), "#6b8f5c")];
      // between the books: a vase, a pile lying flat, a framed photo, a box, a trailing plant
      out.push(tinted(lathed("ceramic", [[0, 0], [0.036, 0], [0.058, 0.05], [0.055, 0.1], [0.025, 0.15], [0.03, 0.18], [0.026, 0.18], [0.02, 0.15]], [in1 - 0.12, at(1), 0], { seg: 20 }), "#7fa39b"));
      for (let i = 0; i < 4; i++) out.push(tinted(board("linen", [0.2 - i * 0.012, 0.026, 0.15], [in0 + 0.14 + i * 0.004, at(2) + 0.013 + i * 0.0265, 0.01], { edge: 0.002, rot: [0, (rnd() - 0.5) * 0.2, 0] }), dye(rnd)));
      out.push(board("woodDark", [0.17, 0.22, 0.014], [in1 - 0.16, at(3) + 0.11, 0.03], { edge: 0.003, rot: [0.16, -0.12, 0] }), tinted(board("paint", [0.135, 0.185, 0.003], [in1 - 0.159, at(3) + 0.1112, 0.0214], { edge: 0, rot: [0.16, -0.12, 0] }), "#d9a679"), tinted(lathed("paint", [[0.036, 0], [0.036, 0.002], [0, 0.0025]], [in1 - 0.16, at(3) + 0.128, 0.0225], { seg: 16, rot: [-Q + 0.16, 0, 0] }), "#f2d9a8"));
      out.push(lathed("enamel", [[0, 0], [0.04, 0], [0.054, 0.08], [0.049, 0.08], [0.045, 0.066], [0, 0.066]], [in0 + 0.1, at(4), 0], { seg: 18 }));
      for (let i = 0; i < 9; i++) out.push(leaf([in0 + 0.1, at(4) + 0.07, 0], -2.9 + i * 0.63, 0.1 + rnd() * 0.05, 0.034, 0.1 + rnd() * 0.05, i % 2 ? "#5f8257" : "#7d9a62", 4));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.55], yaw: Math.PI, hands: [[-0.1, 1.35, -0.08]] }],
  },
  rug: {
    bits({ w, far }) {
      const d = w * 0.7, out: Bit[] = [board("cloth2", [w - 0.12, 0.009, d], [0, 0.0045, 0], { edge: far ? 0 : 0.003 }), board("cloth", [w - 0.42, 0.003, d - 0.3], [0, 0.0095, 0], { edge: 0 })];
      // three diamonds down the middle, one in another
      for (let i = -1; i < 2; i++) for (const [k, slot, y] of [[1, "linen", 0.0115], [0.72, "cloth", 0.0122], [0.38, "cloth2", 0.0129]] as const) { const g = board(slot, [d * 0.3 * k, 0.001, d * 0.3 * k], [0, 0, 0], { edge: 0, rot: [0, Q / 2, 0] }); g.geo.scale(1.15, 1, 1).translate(i * w * 0.235, y, 0); out.push(g); }
      const n = far ? 0 : Math.round(d / 0.034);
      for (const x of both) { if (far) out.push(board("linen", [0.06, 0.004, d - 0.02], [x * (w / 2 - 0.03), 0.002, 0], { edge: 0 })); for (let i = 0; i < n; i++) out.push(board("linen", [0.064, 0.005, 0.009], [x * (w / 2 - 0.03), 0.0025, -d / 2 + (i + 0.5) * (d / n)], { edge: 0, rot: [0, Math.sin(i * 12.9 + x) * 0.16, 0], tone: 0.92 + (i % 3) * 0.05 })); }
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0.013, 0], yaw: 0 }],
  },
  curtains: {
    bits({ w, far }) {
      const h = 2.3, y = h - 0.05, pw = w * 0.27, out: Bit[] = [bar("wood", [-w / 2 + 0.03, y, 0], [w / 2 - 0.03, y, 0], 0.014, { seg: far ? 4 : 12 })];
      for (const x of both) {
        out.push(pleats("cloth", pw, y - 0.036, [x * (w / 2 - 0.075 - pw / 2), y - 0.028, 0], 5, far, x));
        if (far) continue;
        out.push(lathed("wood", [[0.014, 0], [0.026, 0.012], [0.028, 0.026], [0.018, 0.04], [0, 0.044]], [x * (w / 2 - 0.045), y, 0], { rot: [0, 0, -x * Q], seg: 16 }), bar("brass", [x * (w / 2 - 0.06), y, 0.004], [x * (w / 2 - 0.06), y, 0.06], 0.006, { seg: 8 }), lathed("brass", [[0.024, 0], [0.024, 0.004], [0, 0.005]], [x * (w / 2 - 0.06), y, 0.062], { rot: [-Q, 0, 0], seg: 14 }));
        for (let i = 0; i < 6; i++) out.push(ring("brass", 0.02, 0.0028, [x * (w / 2 - 0.095 - (i / 5) * (pw - 0.045)), y - 0.004, 0], { seg: 14, tube: 4, rot: [0, Q, 0] }));
      }
      return out;
    },
    spots: (w) => [{ does: "stand", at: [w / 2 - w * 0.27 - 0.1, 0, -0.45], yaw: Math.PI, hands: [[w / 2 - w * 0.25, 1.25, -0.03]] }],
  },
  "house-plant": {
    bits({ far, rnd }) {
      const seg = far ? 7 : 28, y = 0.32, out: Bit[] = [lathed("enamel", [[0, 0], [0.12, 0], [0.128, 0.01], [0.168, 0.29], [0.176, 0.32], [0.172, 0.338], [0.158, 0.338], [0.155, 0.3]], [0, 0, 0], { seg }), tinted(lathed("cloth2", [[0.157, 0], [0.09, 0.008], [0, 0.012]], [0, 0.298, 0], { seg }), "#7d4a2e")];
      const n = far ? 7 : 15;
      for (let i = 0; i < n; i++) {
        // the young ones stand up in the middle, the old ones hang over the pot
        const u = i / (n - 1), a = i * 2.4, tall = 0.88 - 0.58 * u, out0 = 0.03 + 0.12 * u, len = 0.32 + 0.16 * Math.sin(Math.PI * u) + rnd() * 0.05, tip: V3 = [Math.cos(a) * out0, y + tall, Math.sin(a) * out0];
        out.push(tinted(bent("paint", [[Math.cos(a) * 0.02, y - 0.02, Math.sin(a) * 0.02], [Math.cos(a) * out0 * 0.45, y + tall * 0.55, Math.sin(a) * out0 * 0.45], tip], 0.0065, { seg: far ? 3 : 6, steps: far ? 2 : 8 }), "#6f8a4e"), leaf(tip, a, len * 0.72, 0.17 + rnd() * 0.05, 0.36 - 0.18 * u, ["#4f7a4a", "#5d8a52", "#3f6a45"][i % 3]!, far ? 2 : 8));
      }
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.62], yaw: Math.PI, hands: [[0.08, 0.95, -0.2]] }],
  },
  desk: {
    bits({ w, far, tone }) {
      const d = 0.65, h = 0.74, t = 0.028, e = far ? 0 : 0.005, bw = 0.38, out = legs("wood", w - 0.16, d - 0.14, h - t, 0.026, { out: 0.03, seg: far ? 4 : 12 });
      const n = far ? 1 : 4; for (let i = 0; i < n; i++) out.push(board("wood", [w, t, d / n - (far ? 0 : 0.001)], [0, h - t / 2, -d / 2 + (d / n) * (i + 0.5)], { edge: e, tone: tone() }));
      // a box of two drawers under one end, a rail along the back for the knees to clear
      const x = w / 2 - bw / 2 - 0.1, by = h - t - 0.13;
      out.push(board("wood", [bw, 0.25, d - 0.14], [x, by, 0.015], { edge: far ? 0 : 0.003, tone: 0.95, grain: 0 }), board("wood", [w - 0.2, 0.09, 0.02], [0, h - t - 0.045, d / 2 - 0.08], { edge: far ? 0 : 0.002 }));
      for (const s of both) out.push(...drawer(bw - 0.02, 0.112, [x, by + s * 0.06, -(d - 0.14) / 2 + 0.008], far, 1.03 - s * 0.02, [0]));
      return out;
    },
    spots: (w) => [{ does: "sit", at: [-0.15, 0.475, -0.5], yaw: Math.PI, bring: true, sink: 0.025, hands: both.map((x): V3 => [Math.max(-w / 2 + 0.1, -0.15 + x * 0.17), 0.75, -0.16]) }],
  },
  "long-mirror": {
    bits({ w, far }) {
      const h = 1.6, tilt = 0.09, e = far ? 0 : 0.005, r = 0.045, out: Bit[] = [];
      const lean = (b: Bit) => { b.geo.rotateX(tilt).translate(0, 0.022, -0.085); return b; };
      for (const x of both) out.push(lean(board("wood", [r, h, 0.03], [x * (w - r) / 2, h / 2, 0], { edge: e })));
      for (const y of [r / 2, h - r / 2]) out.push(lean(board("wood", [w - r * 2, r, 0.03], [0, y, 0], { edge: e })));
      out.push(lean(board("enamel", [w - r * 2 + 0.004, h - r * 2 + 0.004, 0.004], [0, h / 2, -0.002], { edge: 0 })), lean(board("woodDark", [w - r * 2, h - r * 2, 0.006], [0, h / 2, 0.006], { edge: 0 })));
      // the room it looks out on, painted: a pale wall going down into the shade, and the floor
      const gh = h - r * 2, cuts = far ? 3 : 12;
      for (let i = 0; i < cuts; i++) { const u = (i + 0.5) / cuts, c = u < 0.24 ? ["#8f8478", "#a89a89"] : ["#a9bdc6", "#e2edf2"], k = u < 0.24 ? u / 0.24 : (u - 0.24) / 0.76; out.push(lean(tinted(board("enamel", [w - r * 2, gh / cuts, 0.001], [0, r + gh * u, -0.0045], { edge: 0 }), mixed(c[0]!, c[1]!, k)))); }
      // the glint on it, and the legs it leans back on
      if (!far) for (const [o, t] of [[0, 0.022], [0.045, 0.008]] as const) out.push(lean(tinted(board("enamel", [t, 0.24, 0.0004], [-0.04 + o, h * 0.72, -0.0063], { edge: 0, rot: [0, 0, 0.6] }), "#d6e6f0")));
      for (const x of both) out.push(bar("wood", [x * w * 0.3, 0, 0.2], [x * w * 0.17, 1.18, 0.052], 0.013, { seg: far ? 4 : 10 }));
      if (!far) out.push(board("wood", [w * 0.5, 0.05, 0.024], [0, 1.18, 0.046], { edge: 0.003, rot: [tilt, 0, 0] }), bar("wood", [-w * 0.27, 0.3, 0.163], [w * 0.27, 0.3, 0.163], 0.009, { seg: 8 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.68], yaw: Math.PI }],
  },
  "clothes-rail": {
    bits({ w, far, rnd }) {
      const h = 1.55, x0 = w / 2 - 0.03, seg = far ? 4 : 12, out: Bit[] = [bar("iron", [-x0, h, 0], [x0, h, 0], 0.012, { seg })];
      for (const x of both) out.push(bar("iron", [x * x0, 0.03, 0], [x * x0, h, 0], 0.012, { seg }), bar("iron", [x * x0, 0.03, -0.21], [x * x0, 0.03, 0.21], 0.012, { seg }));
      for (const x of both) for (const z of both) out.push(bar("rubber", [x * x0, 0, z * 0.2], [x * x0, 0.024, z * 0.2], 0.017, { seg: far ? 4 : 10 }));
      for (const z of far ? [0] : [-0.15, -0.05, 0.05, 0.15]) out.push(board("wood", [w - 0.04, 0.014, far ? 0.4 : 0.092], [0, 0.05, z], { edge: far ? 0 : 0.003, tone: 0.95 + rnd() * 0.1 }));
      const n = Math.round((w - 0.3) / 0.095);
      for (let i = 0; i < n; i++) out.push(...garment(-w / 2 + 0.17 + i * 0.095 + (i > n / 2 ? 0.06 : 0), h - 0.006, 0.62 + (i % 3) * 0.12 + rnd() * 0.05, DYES[(i * 4 + 1) % DYES.length]!, far, i + 1));
      // a pair of boots on the board
      if (!far) for (const s of both) out.push(soft("woodDark", [0.085, 0.07, 0.25], [w / 2 - 0.19 + s * 0.052, 0.092, -0.02], { r: 0.033, puff: 0, n: 4 }), soft("woodDark", [0.085, 0.17, 0.105], [w / 2 - 0.19 + s * 0.052, 0.175, 0.052], { r: 0.03, puff: 0, n: 4 }), board("rubber", [0.055, 0.003, 0.072], [w / 2 - 0.19 + s * 0.052, 0.2605, 0.052], { edge: 0 }), board("rubber", [0.087, 0.014, 0.255], [w / 2 - 0.19 + s * 0.052, 0.063, -0.02], { edge: 0.003 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.62], yaw: Math.PI, hands: [[-0.05, 1.42, -0.17]] }],
  },
  wardrobe: {
    bits({ w, far }) {
      const h = 2.1, d = 0.58, foot = 0.11, n = Math.max(2, Math.round(w / 0.6)), fw = (w - 0.03) / n, e = far ? 0 : 0.003, out = legs("wood", w - 0.12, d - 0.12, foot + 0.01, 0.024, { out: 0.012, seg: far ? 4 : 10 });
      out.push(board("paint", [w, h - foot - 0.03, d - 0.02], [0, foot + (h - foot - 0.03) / 2, 0.01], { edge: e, tone: 0.97 }), board("wood", [w + 0.03, 0.03, d + 0.02], [0, h - 0.015, 0], { edge: far ? 0 : 0.007 }), board("shadow", [w - 0.06, h - foot - 0.06, 0.002], [0, foot + (h - foot - 0.03) / 2, -d / 2 + 0.019], { edge: 0 }));
      for (let i = 0; i < n; i++) {
        const x = -(w - 0.03) / 2 + fw * (i + 0.5), side = i % 2 ? -1 : 1, hx = x + side * (fw / 2 - 0.035);
        // a deep drawer across the foot of each side, a tall front over it
        out.push(...front(fw - 0.005, h - foot - 0.33, [x, foot + 0.28 + (h - foot - 0.33) / 2, -d / 2 + 0.008], far, "none"), ...front(fw - 0.005, 0.255, [x, foot + 0.143, -d / 2 + 0.008], far, "none"));
        out.push(bar("brass", [hx, 1.0, -d / 2 - 0.032], [hx, 1.24, -d / 2 - 0.032], 0.007, { seg: far ? 4 : 10 }));
        if (far) out.push(board("brass", [0.14, 0.014, 0.02], [x, foot + 0.225, -d / 2 - 0.02], { edge: 0 }));
        if (!far) { for (const y of [1.03, 1.21]) out.push(bar("brass", [hx, y, -d / 2], [hx, y, -d / 2 - 0.032], 0.005, { seg: 8 })); out.push(bar("brass", [x - 0.07, foot + 0.225, -d / 2 - 0.028], [x + 0.07, foot + 0.225, -d / 2 - 0.028], 0.006, { seg: 8 })); for (const k of both) out.push(bar("brass", [x + k * 0.055, foot + 0.225, -d / 2], [x + k * 0.055, foot + 0.225, -d / 2 - 0.028], 0.0045, { seg: 6 })); }
      }
      return out;
    },
    spots(w) { const n = Math.max(2, Math.round(w / 0.6)), fw = (w - 0.03) / n, x = -(w - 0.03) / 2 + fw; return [{ does: "stand", at: [x, 0, -0.75], yaw: Math.PI, hands: both.map((s): V3 => [x + s * 0.035, 1.12, -0.33]) }]; },
  },
  "chest-of-drawers": {
    bits({ w, far }) {
      const h = 0.85, d = 0.44, foot = 0.13, e = far ? 0 : 0.003, z = -d / 2 + 0.006, out = legs("wood", w - 0.12, d - 0.1, foot + 0.01, 0.022, { out: 0.02, seg: far ? 4 : 10 });
      out.push(board("wood", [w, h - foot - 0.024, d - 0.02], [0, foot + (h - foot - 0.024) / 2, 0.01], { edge: e, tone: 0.94, grain: 0 }), board("wood", [w + 0.024, 0.024, d + 0.02], [0, h - 0.012, 0], { edge: far ? 0 : 0.006, tone: 1.04 }));
      const rows = 4, rh = (h - foot - 0.024 - 0.02) / rows;
      out.push(board("shadow", [w - 0.06, rh * rows - 0.01, 0.002], [0, foot + 0.01 + (rh * rows) / 2, -d / 2 + 0.0195], { edge: 0 }));
      for (let i = 0; i < rows; i++) {
        const y = foot + 0.01 + rh * (i + 0.5), hh = rh - 0.008, ww = w - 0.034;
        if (i < rows - 1) out.push(...drawer(ww, hh, [0, y, z], far, 0.99 + (i % 2) * 0.04, [-ww * 0.28, ww * 0.28]));
        else for (const x of both) out.push(...drawer(ww / 2 - 0.004, hh, [x * ww / 4, y, z], far, 1.01 + x * 0.02, [0]));
      }
      return out;
    },
    spots: (w) => [{ does: "stand", at: [0, 0, -0.64], yaw: Math.PI, hands: both.map((x): V3 => [x * Math.min(0.3, (w - 0.034) / 4), 0.73, -0.25]) }],
  },
  "tv-bench": {
    bits({ w, far }) {
      const h = 0.45, d = 0.4, foot = 0.14, t = 0.022, e = far ? 0 : 0.003, mid = foot + (h - foot) / 2, pw = w * 0.34, out = legs("wood", w - 0.3, d - 0.14, foot + 0.01, 0.02, { out: 0.03, seg: far ? 4 : 10 });
      for (const y of [foot + t / 2, h - t / 2]) out.push(board("wood", [w, t, d], [0, y, 0], { edge: far ? 0 : 0.005, tone: 1.02 }));
      for (const x of [-w / 2 + t / 2, -w / 2 + pw, w / 2 - pw, w / 2 - t / 2]) out.push(board("wood", [t, h - foot - t * 2, d - 0.02], [x, mid, 0.005], { edge: e }));
      out.push(board("wood", [w - 0.02, h - foot - t, 0.008], [0, mid, d / 2 - 0.012], { edge: 0, tone: 0.8, grain: 0 }), board("wood", [w - pw * 2, 0.014, d - 0.04], [0, mid, 0.01], { edge: 0 }));
      // sliding panels of thin battens either side, the shelves between them open
      for (const x of both) {
        const cx = x * (w / 2 - pw / 2 - t / 4), ww = pw - t * 0.5, n = far ? 0 : Math.round(ww / 0.022);
        out.push(board("wood", [ww, h - foot - t * 2 - 0.006, 0.01], [cx, mid, -d / 2 + 0.028], { edge: 0, tone: far ? 0.95 : 0.7 }));
        if (!far) out.push(lathed("brass", [[0.02, 0], [0.02, 0.004], [0.016, 0.004], [0.014, 0.001], [0, 0.001]], [x * (w / 2 - pw + 0.05), mid, -d / 2 + 0.014], { rot: [-Q, 0, 0], seg: 18 }));
        for (let i = 0; i < n; i++) out.push(board("wood", [0.013, h - foot - t * 2 - 0.006, 0.01], [cx - ww / 2 + (i + 0.5) * (ww / n), mid, -d / 2 + 0.019], { edge: 0, tone: 0.95 + (i % 3) * 0.05 }));
      }
      return out;
    },
    spots: (w) => [{ does: "stand", at: [w * 0.3, 0, -0.55], yaw: Math.PI, hands: [[w * 0.16 + 0.05, 0.295, -0.2]] }],
  },
} satisfies Record<string, Thing>;
