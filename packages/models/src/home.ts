// The things in a home (#8640; home-list.ts is the whole list), built in code at real sizes: `home("sofa")` is one ready to
// put in a room. It stands on y = 0 round the middle of its footprint with its front toward -z, the way a seat looks in
// Qollab Studio. Its `spots` say where a person sits, lies or stands to use it, and where their hands go. `far: true` is
// the same thing from across a room: the same outline and colours for a few hundred triangles.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { bar, bent, board, bowed, homeLook, lathed, made, piping, ring, soft, type Bit, type HomeColors, type HomeLook, type HomeSlot, type V3 } from "./home-look.ts";

/** Where a body goes: `sit` at the top of the seat, under the thighs; `lie` at the top of the bed under the hips, with
 *  the head toward `yaw`'s back; `stand` at the feet. `yaw` 0 looks toward -z. `hands`: what they hold or touch there. */
export interface Spot { does: "sit" | "lie" | "stand"; at: V3; yaw: number; hands?: readonly V3[] }
export interface HomeOptions {
  /** Metres across, for a thing that comes in sizes; held to what it can be. */
  wide?: number;
  colors?: HomeColors;
  /** The room's own materials, in place of ours. */
  look?: HomeLook;
  far?: boolean;
  seed?: number;
}
interface Making { w: number; far: boolean; rnd: () => number; tone(): number }
interface Thing {
  /** How wide it can be: least, usual, most. */
  wide: readonly [number, number, number];
  /** The slot its first colour choice paints. */
  main: HomeSlot;
  /** Triangles it may cost, near and far. */
  budget: readonly [near: number, far: number];
  bits(m: Making): Bit[];
  spots(w: number): Spot[];
}

const both = [-1, 1] as const, Q = Math.PI / 2;
/** Four legs at the corners of `w` by `d`, tapering to the floor and leaning out by `out`. */
const legs = (slot: HomeSlot, w: number, d: number, top: number, r: number, { out = 0.03, seg = 10 } = {}): Bit[] =>
  both.flatMap((x) => both.map((z) => bar(slot, [x * (w / 2 + out), 0, z * (d / 2 + out)], [x * w / 2, top, z * d / 2], r * 0.6, { r2: r, seg })));
/** A cupboard's front in its frame: a flat panel set back in four rails, and its handle. */
function front(w: number, h: number, at: V3, far: boolean, handle: "bar" | "knob" | "none", side: -1 | 1 = 1): Bit[] {
  const [x, y, z] = at, t = 0.02, rail = Math.min(0.07, h * 0.24);
  if (far) return [board("paint", [w, h, t], at, { edge: 0 })];
  const out: Bit[] = [board("paint", [w - rail, h - rail, t * 0.5], [x, y, z + t * 0.25], { edge: 0.001 })];
  for (const s of both) out.push(board("paint", [w, rail, t], [x, y + s * (h - rail) / 2, z], { edge: 0.002 }), board("paint", [rail, h - rail * 2, t], [x + s * (w - rail) / 2, y, z], { edge: 0.002 }));
  const f = z - t / 2;
  if (handle === "knob") out.push(lathed("brass", [[0.006, 0], [0.006, 0.012], [0.014, 0.018], [0.014, 0.026], [0, 0.029]], [x, y, f], { rot: [-Q, 0, 0], seg: 12 }));
  if (handle === "bar") {
    const hx = x + side * (w / 2 - rail / 2), hy = y + h / 2 - rail - 0.07;
    out.push(bar("steel", [hx, hy - 0.07, f - 0.028], [hx, hy + 0.07, f - 0.028], 0.005, { seg: 8 }));
    for (const s of both) out.push(bar("steel", [hx, hy + s * 0.05, f], [hx, hy + s * 0.05, f - 0.028], 0.004, { seg: 6 }));
  }
  return out;
}

const SOFA = { arm: 0.17, seat: 0.43, d: 0.92 };
const cushionsOf = (w: number) => Math.max(1, Math.round((w - SOFA.arm * 2) / 0.62));
const BED = { l: 2.05, top: 0.54 };
const COOK = { w: 0.6, d: 0.6, h: 0.91 }, BURNERS: readonly (readonly [number, number, number])[] = [[-0.145, -0.12, 0.045], [0.145, -0.12, 0.055], [-0.145, 0.14, 0.055], [0.145, 0.14, 0.04]];

const THINGS = {
  sofa: {
    wide: [1.5, 2.1, 2.8], main: "cloth", budget: [9000, 500],
    bits({ w, far, rnd }) {
      const { arm, seat, d } = SOFA, n = cushionsOf(w), inner = w - arm * 2, cw = inner / n, cut = far ? 1 : 7, out: Bit[] = [];
      for (const x of both) for (const z of both) out.push(bar("woodDark", [x * (w / 2 - 0.09), 0, z * (d / 2 - 0.09)], [x * (w / 2 - 0.1), 0.13, z * (d / 2 - 0.1)], 0.016, { r2: 0.026, seg: far ? 4 : 10 }));
      if (far) out.push(board("cloth", [w - 0.02, 0.16, d - 0.04], [0, 0.2, 0], { edge: 0 }), board("cloth", [inner, 0.5, 0.17], [0, 0.5, d / 2 - 0.1], { edge: 0 }));
      else out.push(soft("cloth", [w - 0.02, 0.17, d - 0.04], [0, 0.205, 0], { r: 0.03, puff: 0, n: 4, tone: 0.93 }), soft("cloth", [inner + 0.04, 0.56, 0.17], [0, 0.5, d / 2 - 0.1], { r: 0.05, puff: 0.005, n: 5, rot: [0.1, 0, 0], tone: 0.95 }));
      for (const x of both) out.push(soft("cloth", [arm, 0.45, d - 0.02], [x * (w - arm) / 2, 0.355, 0], { r: 0.065, puff: 0.012, n: far ? 2 : 6 }));
      for (let i = 0; i < n; i++) {
        const x = -inner / 2 + cw * (i + 0.5), sag = (rnd() - 0.5) * 0.012;
        out.push(soft("cloth", [cw - 0.008, 0.16, 0.66], [x, seat - 0.075, -0.09], { r: 0.05, puff: 0.028, n: cut, rot: [-0.03, 0, sag], tone: 1.03 }));
        out.push(soft("cloth", [cw - 0.012, 0.46, 0.19], [x, seat + 0.215, 0.235], { r: 0.075, puff: 0.04, n: cut, rot: [0.2, 0, sag], tone: 1.03 }));
        if (!far) out.push(piping(cw - 0.012, 0.655, [x, seat - 0.028, -0.09], { r: 0.05, rot: [-0.03, 0, sag] }));
      }
      if (!far) out.push(soft("cloth2", [0.44, 0.44, 0.13], [-(inner / 2 - 0.2), seat + 0.215, 0.06], { r: 0.06, puff: 0.05, n: 7, rot: [0.36, 0.22, 0.12], tone: 1 }));
      return out;
    },
    spots(w) {
      const n = cushionsOf(w), inner = w - SOFA.arm * 2, cw = inner / n;
      return Array.from({ length: n }, (_, i): Spot => {
        const x = -inner / 2 + cw * (i + 0.5), end = i === 0 ? -1 : i === n - 1 ? 1 : 0;
        return { does: "sit", at: [x, SOFA.seat, -0.14], yaw: 0, ...(end ? { hands: [[end * (w / 2 - SOFA.arm / 2), 0.6, -0.18] as V3] } : {}) };
      });
    },
  },
  armchair: {
    wide: [0.7, 0.74, 0.85], main: "cloth", budget: [4500, 420],
    bits({ w, far }) {
      const x0 = w / 2 - 0.03, seg = far ? 4 : 10, out: Bit[] = [];
      for (const x of both) {
        // each side: a front leg leaning back, a back leg leaning forward, a rail between them and the arm on top
        out.push(bar("wood", [x * x0, 0, -0.33], [x * x0, 0.55, -0.27], 0.014, { r2: 0.021, seg }), bar("wood", [x * x0, 0, 0.36], [x * x0, 0.53, 0.2], 0.014, { r2: 0.021, seg }), bar("wood", [x * x0, 0.27, -0.3], [x * x0, 0.24, 0.29], 0.016, { seg }));
        out.push(far ? board("wood", [0.065, 0.024, 0.68], [x * x0, 0.56, -0.03], { edge: 0 }) : soft("wood", [0.07, 0.028, 0.7], [x * x0, 0.565, -0.03], { r: 0.013, puff: 0.004, n: 4, rot: [0.035, 0, 0] }));
      }
      for (const x of both) out.push(bar("wood", [x * x0, 0.24, 0.27], [x * x0, 0.76, 0.405], 0.018, { r2: 0.013, seg }));
      for (const [y, z] of [[0.27, -0.3], [0.24, 0.27], [0.74, 0.4]] as const) out.push(bar("wood", [-x0, y, z], [x0, y, z], 0.015, { seg }));
      if (!far) for (let i = 0; i < 5; i++) { const x = -0.22 + i * 0.11; out.push(bar("wood", [x, 0.24, 0.27], [x, 0.76, 0.405], 0.008, { seg: 6 })); }
      const iw = w - 0.11, n = far ? 2 : 8;
      out.push(soft("cloth", [iw, 0.15, 0.62], [0, 0.35, -0.04], { r: 0.055, puff: 0.03, n, rot: [0.06, 0, 0] }), soft("cloth", [iw, 0.56, 0.15], [0, 0.61, 0.215], { r: 0.06, puff: 0.035, n, rot: [0.27, 0, 0], tone: 1.03 }));
      if (!far) out.push(piping(iw - 0.004, 0.616, [0, 0.4, -0.04], { r: 0.055, rot: [0.06, 0, 0] }));
      return out;
    },
    spots: (w) => [{ does: "sit", at: [0, 0.42, -0.09], yaw: 0, hands: both.map((x): V3 => [x * (w / 2 - 0.03), 0.59, -0.25]) }],
  },
  "coffee-table": {
    wide: [0.8, 1.1, 1.4], main: "wood", budget: [1600, 200],
    bits({ w, far, tone }) {
      const d = 0.58, out = legs("wood", w - 0.2, d - 0.16, 0.37, 0.021, { out: 0.035, seg: far ? 4 : 12 });
      out.push(far ? board("wood", [w, 0.032, d], [0, 0.386, 0], { edge: 0 }) : soft("wood", [w, 0.034, d], [0, 0.385, 0], { r: 0.016, puff: 0, n: 5 }));
      if (far) out.push(board("wood", [w - 0.22, 0.012, d - 0.2], [0, 0.16, 0], { edge: 0 }));
      else {
        const n = 7, gap = (d - 0.2) / n;
        for (let i = 0; i < n; i++) out.push(board("wood", [w - 0.2, 0.012, gap - 0.016], [0, 0.166, -(d - 0.2) / 2 + gap * (i + 0.5)], { edge: 0.002, tone: tone() }));
        for (const x of both) out.push(bar("wood", [x * (w / 2 - 0.085), 0.153, -(d / 2 - 0.07)], [x * (w / 2 - 0.085), 0.153, d / 2 - 0.07], 0.01, { seg: 8 }));
      }
      return out;
    },
    spots: (w) => [{ does: "stand", at: [0, 0, -0.62], yaw: Math.PI, hands: [[-0.18, 0.41, -0.15], [Math.min(0.18, w / 2), 0.41, -0.15]] }],
  },
  "dining-chair": {
    wide: [0.42, 0.45, 0.52], main: "cloth", budget: [2200, 260],
    bits({ w, far }) {
      const seg = far ? 4 : 10, x0 = w / 2 - 0.035, out: Bit[] = [];
      for (const x of both) {
        out.push(bar("wood", [x * (x0 + 0.015), 0, -0.225], [x * x0, 0.435, -0.19], 0.011, { r2: 0.018, seg }));
        // the back leg goes on up to carry the back rail
        out.push(bar("wood", [x * (x0 + 0.01), 0, 0.25], [x * x0, 0.44, 0.18], 0.012, { r2: 0.018, seg }), bar("wood", [x * x0, 0.44, 0.18], [x * (x0 - 0.005), 0.8, 0.245], 0.018, { r2: 0.012, seg }));
        out.push(bar("wood", [x * x0, 0.4, -0.19], [x * x0, 0.4, 0.18], 0.012, { seg }));
      }
      for (const z of [-0.19, 0.18]) out.push(bar("wood", [-x0, 0.4, z], [x0, 0.4, z], 0.012, { seg }));
      out.push(far ? board("wood", [w, 0.02, 0.43], [0, 0.43, -0.01], { edge: 0 }) : soft("wood", [w, 0.02, 0.44], [0, 0.43, -0.01], { r: 0.009, puff: 0, n: 4 }));
      out.push(soft("cloth", [w - 0.03, 0.036, 0.4], [0, 0.452, -0.015], { r: 0.017, puff: 0.014, n: far ? 2 : 6 }));
      out.push(bowed("wood", [w - 0.03, 0.13, 0.014], [0, 0.735, 0.222], 0.035, { rot: [0.17, 0, 0], n: far ? 2 : 12 }));
      if (!far) out.push(bowed("wood", [w - 0.05, 0.045, 0.012], [0, 0.575, 0.196], 0.026, { rot: [0.17, 0, 0], n: 12 }));
      return out;
    },
    spots: (w) => [{ does: "sit", at: [0, 0.475, -0.05], yaw: 0 }, { does: "stand", at: [0, 0, 0.62], yaw: 0, hands: both.map((x): V3 => [x * (w / 2 - 0.06), 0.8, 0.24]) }],
  },
  "dining-table": {
    wide: [1.2, 1.6, 2.4], main: "wood", budget: [1200, 160],
    bits({ w, far, tone }) {
      const d = 0.88, h = 0.74, out = legs("wood", w - 0.24, d - 0.22, h - 0.035, 0.034, { out: 0.03, seg: far ? 4 : 14 });
      if (far) out.push(board("wood", [w, 0.035, d], [0, h - 0.0175, 0], { edge: 0 }));
      else {
        const n = 5, pw = d / n;
        for (let i = 0; i < n; i++) out.push(board("wood", [w, 0.034, pw - 0.0015], [0, h - 0.017, -d / 2 + pw * (i + 0.5)], { edge: 0.003, tone: tone() }));
      }
      for (const z of both) out.push(board("wood", [w - 0.26, 0.075, 0.02], [0, h - 0.075, z * (d / 2 - 0.12)], { edge: far ? 0 : 0.002, tone: 0.94 }));
      for (const x of both) out.push(board("wood", [0.02, 0.075, d - 0.26], [x * (w / 2 - 0.13), h - 0.075, 0], { edge: far ? 0 : 0.002, tone: 0.94 }));
      return out;
    },
    /** Where the chairs go: each spot is the person's, facing the table, the seat's height a dining chair's. */
    spots(w) {
      const n = Math.max(2, Math.floor((w - 0.1) / 0.6));
      return both.flatMap((s) => Array.from({ length: n }, (_, i): Spot => { const x = ((i + 0.5) / n - 0.5) * (w - 0.1); return { does: "sit", at: [x, 0.475, s * 0.62], yaw: s > 0 ? 0 : Math.PI, hands: both.map((k): V3 => [x + k * 0.17, 0.75, s * 0.34]) }; }));
    },
  },
  bed: {
    wide: [0.9, 1.6, 1.9], main: "duvet", budget: [9000, 420],
    bits({ w, far, tone }) {
      const { l, top } = BED, head = l / 2 + 0.03, fw = w + 0.08, out: Bit[] = [];
      // the frame: rails, a headboard of three boards between two posts, legs
      for (const x of both) out.push(board("wood", [0.028, 0.16, l], [x * (fw / 2 - 0.014), 0.26, 0], { edge: far ? 0 : 0.004 }), board("wood", [0.05, 1.02, 0.045], [x * (fw / 2 - 0.02), 0.51, head], { edge: far ? 0 : 0.006 }), bar("wood", [x * (fw / 2 - 0.05), 0, -l / 2 + 0.05], [x * (fw / 2 - 0.05), 0.2, -l / 2 + 0.05], 0.02, { r2: 0.028, seg: far ? 4 : 10 }));
      out.push(board("wood", [fw, 0.16, 0.028], [0, 0.26, -l / 2], { edge: far ? 0 : 0.004 }));
      if (far) out.push(board("wood", [fw - 0.06, 0.5, 0.024], [0, 0.73, head], { edge: 0 }));
      else for (let i = 0; i < 3; i++) out.push(board("wood", [fw - 0.08, 0.15, 0.024], [0, 0.55 + i * 0.17, head], { edge: 0.006, tone: tone() }));
      const n = far ? 2 : 9;
      out.push(soft("linen", [w, 0.24, l - 0.05], [0, 0.4, 0.005], { r: 0.05, puff: 0.004, n: far ? 1 : 5 }));
      // the duvet hangs over both sides and the foot, folded back below the pillows
      out.push(soft("duvet", [w + 0.14, 0.27, 1.44], [0, top - 0.11, -0.33], { r: 0.075, puff: 0.025, n: far ? 2 : 13, crease: far ? 0 : 0.016, seed: 5 }));
      out.push(soft("linen", [w + 0.11, 0.075, 0.27], [0, top + 0.02, 0.36], { r: 0.034, puff: 0.012, n, crease: far ? 0 : 0.008, seed: 8, tone: 1.02 }));
      const pillows = w > 1.2 ? 2 : 1, pw = Math.min(0.68, w / pillows - 0.06);
      for (let i = 0; i < pillows; i++) out.push(soft("linen", [pw, 0.15, 0.44], [(i - (pillows - 1) / 2) * (w / 2 - 0.01), top + 0.055, l / 2 - 0.26], { r: 0.072, puff: 0.035, n, rot: [-0.2, (i - 0.5) * 0.06, 0], crease: far ? 0 : 0.01, seed: 11 + i }));
      out.push(soft("cloth", [w + 0.17, 0.25, 0.48], [0, top - 0.068, -0.7], { r: 0.085, puff: 0.02, n: far ? 2 : 13, crease: far ? 0 : 0.016, seed: 5 }));
      return out;
    },
    spots(w) {
      const { top } = BED, sides: readonly (-1 | 0 | 1)[] = w > 1.2 ? [-1, 1] : [0];
      return [...sides.map((s): Spot => ({ does: "lie", at: [s * w / 4, top + 0.03, 0.02], yaw: 0 })), ...both.map((x): Spot => ({ does: "sit", at: [x * (w / 2 - 0.1), top - 0.02, -0.1], yaw: x > 0 ? -Q : Q, hands: both.map((k): V3 => [x * (w / 2 - 0.02), top, -0.1 + k * 0.28]) }))];
    },
  },
  "bedside-table": {
    wide: [0.38, 0.45, 0.55], main: "wood", budget: [900, 200],
    bits({ w, far }) {
      const d = 0.38, h = 0.52, y0 = 0.15, out = legs("wood", w - 0.1, d - 0.1, y0 + 0.01, 0.017, { out: 0.015, seg: far ? 4 : 10 }), e = far ? 0 : 0.003, bh = h - y0 - 0.02;
      out.push(board("wood", [w + 0.02, 0.02, d + 0.02], [0, h - 0.01, 0], { edge: far ? 0 : 0.005, tone: 1.03 }), board("wood", [w, 0.018, d], [0, y0 + 0.009, 0], { edge: e }), board("wood", [w, bh, 0.012], [0, y0 + bh / 2, d / 2 - 0.006], { edge: 0, grain: 0 }));
      for (const x of both) out.push(board("wood", [0.018, bh, d], [x * (w / 2 - 0.009), y0 + bh / 2, 0], { edge: e }));
      // an open shelf over a drawer
      out.push(board("wood", [w - 0.036, 0.014, d - 0.02], [0, y0 + 0.2, 0], { edge: 0.001 }));
      out.push(board("wood", [w - 0.044, 0.172, 0.018], [0, y0 + 0.106, -d / 2 + 0.012], { edge: far ? 0 : 0.004, tone: 0.93 }));
      if (!far) out.push(lathed("brass", [[0.005, 0], [0.005, 0.012], [0.013, 0.017], [0.013, 0.024], [0, 0.027]], [0, y0 + 0.106, -d / 2 + 0.003], { rot: [-Q, 0, 0], seg: 12 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.55], yaw: Math.PI, hands: [[0, 0.53, -0.05], [0, 0.256, -0.21]] }],
  },
  fridge: {
    wide: [0.55, 0.6, 0.7], main: "enamel", budget: [2600, 200],
    bits({ w, far }) {
      const d = 0.6, h = 1.8, split = 0.66, z = -d / 2 - 0.028, n = far ? 1 : 5, out: Bit[] = [];
      const slab = (hh: number, y: number) => far ? board("enamel", [w, hh, 0.055], [0, y, z], { edge: 0 }) : soft("enamel", [w, hh, 0.058], [0, y, z], { r: 0.02, puff: 0.004, n });
      out.push(board("enamel", [w - 0.006, h - 0.06, d], [0, 0.045 + (h - 0.06) / 2, 0], { edge: far ? 0 : 0.01, tone: 0.94 }), board("iron", [w - 0.05, 0.05, d - 0.06], [0, 0.03, 0.01], { edge: 0 }));
      out.push(slab(split - 0.055, 0.055 + (split - 0.055) / 2), slab(h - split - 0.02, split + 0.008 + (h - split - 0.02) / 2));
      if (far) return out;
      out.push(board("rubber", [w - 0.03, h - 0.1, 0.006], [0, h / 2 + 0.01, -d / 2 - 0.001], { edge: 0 }));
      const hx = -(w / 2 - 0.055), hz = z - 0.029;
      for (const [y0, y1] of [[split - 0.3, split - 0.06], [split + 0.08, split + 0.52]] as const) out.push(bent("chrome", [[hx, y0, hz + 0.004], [hx, y0 + 0.012, hz - 0.036], [hx, y0 + 0.05, hz - 0.045], [hx, y1 - 0.05, hz - 0.045], [hx, y1 - 0.012, hz - 0.036], [hx, y1, hz + 0.004]], 0.009, { seg: 8, steps: 24 }));
      for (const y of [split, h - 0.012]) out.push(board("steel", [0.05, 0.014, 0.05], [w / 2 - 0.04, y, z + 0.004], { edge: 0.003 }));
      for (const x of both) out.push(bar("rubber", [x * (w / 2 - 0.06), 0, -d / 2 + 0.05], [x * (w / 2 - 0.06), 0.02, -d / 2 + 0.05], 0.018, { seg: 8 }));
      return out;
    },
    spots: (w) => [{ does: "stand", at: [0, 0, -0.85], yaw: Math.PI, hands: [[-(w / 2 - 0.055), 1.02, -0.4]] }],
  },
  cooker: {
    wide: [0.6, 0.6, 0.6], main: "enamel", budget: [5200, 320],
    bits({ far }) {
      const { w, d, h } = COOK, z = -d / 2, e = far ? 0 : 0.004, out: Bit[] = [];
      out.push(board("enamel", [w, h - 0.11, d], [0, 0.08 + (h - 0.11) / 2, 0], { edge: e }), board("iron", [w - 0.04, 0.08, d - 0.06], [0, 0.04, 0.02], { edge: 0 }));
      out.push(board("steel", [w, 0.022, d + 0.015], [0, h - 0.011, -0.005], { edge: far ? 0 : 0.006 }), board("steel", [w, 0.07, 0.014], [0, h + 0.035, d / 2 - 0.007], { edge: e }));
      // the control strip, the oven with its window, the warming drawer
      out.push(board("enamel", [w - 0.006, 0.1, 0.022], [0, 0.825, z - 0.01], { edge: e, tone: 1.02 }), board("enamel", [w - 0.006, 0.5, 0.03], [0, 0.515, z - 0.014], { edge: far ? 0 : 0.008 }), board("enamel", [w - 0.006, 0.15, 0.026], [0, 0.18, z - 0.012], { edge: far ? 0 : 0.006 }));
      out.push(board("darkGlass", [w - 0.15, 0.27, 0.006], [0, 0.49, z - 0.03], { edge: far ? 0 : 0.002 }));
      out.push(bar("steel", [-(w / 2 - 0.06), 0.715, z - 0.068], [w / 2 - 0.06, 0.715, z - 0.068], 0.0095, { seg: far ? 4 : 10 }));
      if (far) { for (const [x, bz] of BURNERS) out.push(board("iron", [0.2, 0.03, 0.2], [x, h + 0.015, bz], { edge: 0 })); return out; }
      for (const x of both) out.push(bar("steel", [x * (w / 2 - 0.09), 0.715, z - 0.028], [x * (w / 2 - 0.09), 0.715, z - 0.068], 0.007, { seg: 8 }));
      for (let i = 0; i < 5; i++) { const x = -0.2 + i * 0.1; out.push(lathed("iron", [[0.021, 0], [0.021, 0.004], [0.017, 0.007], [0.0155, 0.026], [0, 0.028]], [x, 0.825, z - 0.021], { rot: [-Q, 0, 0], seg: 14 }), board("enamel", [0.003, 0.014, 0.002], [x, 0.834, z - 0.05], { edge: 0 })); }
      for (const [x, bz, r] of BURNERS) {
        out.push(lathed("iron", [[r + 0.012, 0], [r + 0.012, 0.006], [r, 0.008], [r, 0.016], [r * 0.7, 0.02], [0, 0.021]], [x, h, bz], { seg: 18 }));
        // the grate the pan stands on: a ring and four fingers
        out.push(ring("iron", 0.105, 0.005, [x, h + 0.032, bz], { seg: 20, tube: 5 }));
        for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Q, c = Math.cos(a), s = Math.sin(a); out.push(bar("iron", [x + c * 0.035, h + 0.034, bz + s * 0.035], [x + c * 0.112, h + 0.034, bz + s * 0.112], 0.005, { seg: 5 }), bar("iron", [x + c * 0.105, h, bz + s * 0.105], [x + c * 0.105, h + 0.034, bz + s * 0.105], 0.005, { seg: 5 })); }
      }
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.62], yaw: Math.PI, hands: [[BURNERS[0]![0], COOK.h + 0.1, -0.3], [0.2, 0.825, -0.35]] }],
  },
  "sink-unit": {
    wide: [0.8, 1.2, 2.4], main: "paint", budget: [4200, 320],
    bits({ w, far }) {
      const d = 0.6, h = 0.91, t = 0.035, bw = 0.5, bd = 0.38, deep = 0.18, bz = -0.03, y = h - t / 2, e = far ? 0 : 0.004, out: Bit[] = [];
      const n = Math.max(2, Math.round(w / 0.6)), fw = w / n;
      out.push(board("paint", [w - 0.004, h - t - 0.1, 0.018], [0, 0.1 + (h - t - 0.1) / 2, d / 2 - 0.01], { edge: 0 }), board("paint", [w - 0.004, 0.018, d - 0.04], [0, 0.11, 0.01], { edge: 0 }), board("iron", [w - 0.02, 0.1, 0.018], [0, 0.05, -d / 2 + 0.075], { edge: 0 }));
      for (const x of both) out.push(board("paint", [0.018, h - t - 0.0, d - 0.03], [x * (w / 2 - 0.009), (h - t) / 2, 0.005], { edge: 0 }));
      out.push(board("shadow", [w - 0.04, h - t - 0.13, 0.004], [0, 0.12 + (h - t - 0.13) / 2, -d / 2 + 0.03], { edge: 0 }));
      for (let i = 0; i < n; i++) out.push(...front(fw - 0.006, h - t - 0.115, [-w / 2 + fw * (i + 0.5), 0.105 + (h - t - 0.115) / 2, -d / 2 + 0.012], far, "bar", i % 2 ? -1 : 1));
      // the worktop is four slabs round the bowl
      const side = (w - bw) / 2, fz = bz - bd / 2 + d / 2 + 0.015, back = d / 2 - (bz + bd / 2);
      for (const x of both) out.push(board("stone", [side, t, d + 0.015], [x * (w - side) / 2, y, -0.0075], { edge: e }));
      out.push(board("stone", [bw, t, fz], [0, y, -d / 2 - 0.015 + fz / 2], { edge: e }), board("stone", [bw, t, back], [0, y, d / 2 - back / 2], { edge: e }));
      if (far) return [...out, board("steel", [bw, 0.01, bd], [0, h - 0.06, bz], { edge: 0 }), bar("chrome", [0, h, 0.22], [0, h + 0.28, 0.16], 0.012, { seg: 4 })];
      // the bowl: its walls lean in a little, a round waste in the floor, a rim you can see from standing
      const wall = 0.004, by = h - deep / 2 - 0.004;
      for (const x of both) out.push(board("steel", [wall, deep, bd], [x * (bw / 2 - 0.004), by, bz], { edge: 0, rot: [0, 0, x * -0.05] }));
      for (const z of both) out.push(board("steel", [bw, deep, wall], [0, by, bz + z * (bd / 2 - 0.004)], { edge: 0, rot: [z * 0.05, 0, 0] }));
      out.push(board("steel", [bw, wall, bd], [0, h - deep, bz], { edge: 0 }), ring("chrome", 0.036, 0.005, [0, h - deep + 0.004, bz], { seg: 18 }), lathed("shadow", [[0.031, 0], [0, 0.001]], [0, h - deep + 0.004, bz], { seg: 14 }));
      for (const x of both) out.push(board("steel", [0.012, 0.004, bd + 0.02], [x * bw / 2, h + 0.001, bz], { edge: 0.001 }));
      for (const z of both) out.push(board("steel", [bw + 0.02, 0.004, 0.012], [0, h + 0.001, bz + z * bd / 2], { edge: 0.001 }));
      // the tap: a foot, a swan neck out over the bowl, a lever at its side
      const tz = d / 2 - back / 2 + 0.005;
      out.push(lathed("chrome", [[0.026, 0], [0.026, 0.006], [0.018, 0.012], [0.018, 0.06], [0.012, 0.066], [0, 0.066]], [0, h, tz], { seg: 16 }));
      out.push(bent("chrome", [[0, h + 0.05, tz], [0, h + 0.22, tz], [0, h + 0.3, tz - 0.05], [0, h + 0.31, tz - 0.12], [0, h + 0.27, tz - 0.18], [0, h + 0.2, tz - 0.19]], 0.0105, { seg: 10, steps: 30 }));
      out.push(bar("chrome", [0.012, h + 0.04, tz], [0.045, h + 0.045, tz], 0.008, { seg: 8 }), bar("chrome", [0.042, h + 0.042, tz], [0.075, h + 0.1, tz - 0.02], 0.0045, { seg: 8 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.58], yaw: Math.PI, hands: [[-0.1, 0.82, -0.05], [0.1, 0.82, -0.05]] }],
  },
} as const satisfies Record<string, Thing>;
export type HomeId = keyof typeof THINGS;
export const HOME_IDS = Object.keys(THINGS) as HomeId[];

/** What there is to choose about a thing once it is picked: how wide it can be, and the slot its colour paints. */
export const homeChoices = (id: HomeId): { wide: readonly [number, number, number]; main: HomeSlot; budget: readonly [near: number, far: number] } => THINGS[id];
const widthOf = (t: Thing, wide?: number) => Math.min(t.wide[2], Math.max(t.wide[0], wide ?? t.wide[1]));
/** Where people use it, at this width. */
export const homeSpots = (id: HomeId, wide?: number): Spot[] => { const t: Thing = THINGS[id]; return t.spots(widthOf(t, wide)); };
/** One thing for a home, on y = 0, its front toward -z. */
export function home(id: HomeId, { wide, colors, look = homeLook(colors), far = false, seed = 1 }: HomeOptions = {}): THREE.Group {
  const t: Thing = THINGS[id], rnd = mulberry32(seed * 7919 + id.length * 31);
  return made(id, t.bits({ w: widthOf(t, wide), far, rnd, tone: () => 0.93 + rnd() * 0.12 }), look);
}
/** The same thing near and far, swapped by distance on its own. */
export function homeLod(id: HomeId, o: Omit<HomeOptions, "far"> = {}, away = 9): THREE.LOD {
  const lod = new THREE.LOD(); lod.name = id;
  lod.addLevel(home(id, o), 0); lod.addLevel(home(id, { ...o, far: true }), away, 0.1);
  return lod;
}
