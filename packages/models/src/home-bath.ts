// The bathroom's things (home.ts builds them; home-list.ts is the whole list).
import { both, Q, type Thing } from "./home-kit.ts";
import { bar, bent, board, cast, draped, lathed, ring, shaped, soft, tinted, type Bit, type V3 } from "./home-look.ts";

/** A mixer tap at `at`, its spout `reach` out toward -z, its lever on top. */
function tap([x, y, z]: V3, reach: number, far: boolean): Bit[] {
  if (far) return [board("chrome", [0.03, 0.12, reach], [x, y + 0.06, z - reach / 2], { edge: 0 })];
  return [
    lathed("chrome", [[0.024, 0], [0.024, 0.005], [0.019, 0.01], [0.019, 0.1], [0.016, 0.108], [0, 0.11]], [x, y, z], { seg: 16 }),
    bent("chrome", [[x, y + 0.06, z - 0.005], [x, y + 0.085, z - reach * 0.5], [x, y + 0.08, z - reach * 0.92], [x, y + 0.06, z - reach]], 0.011, { seg: 9, steps: 16 }),
    bar("chrome", [x, y + 0.108, z], [x, y + 0.145, z - 0.075], 0.0055, { seg: 8, r2: 0.0035 }),
  ];
}
/** A round waste in a floor of ceramic. */
const waste = (at: V3): Bit[] => [ring("chrome", 0.024, 0.004, at, { seg: 16, tube: 5 }), lathed("shadow", [[0.021, 0], [0, 0.001]], at, { seg: 12 })];
/** A bottle or a jar: how wide, how tall, its colour, and its lid. */
const bottle = (r: number, h: number, [x, y, z]: V3, tint: string, cap: number): Bit[] => [
  tinted(lathed("ceramic", [[0, 0], [r * 0.94, 0], [r, 0.006], [r, h * 0.78], [r * 0.8, h * 0.87], [cap, h * 0.9]], [x, y, z], { seg: 14 }), tint),
  lathed("iron", [[cap, h * 0.88], [cap, h - 0.003], [cap - 0.003, h], [0, h]], [x, y, z], { seg: 12 }),
];
/** A deep pile: rows of soft tufts with the edge falling away all round. */
const tufts = (w: number, d: number): Bit => ({ ...shaped("cloth2", [w, 0.02, d], [0, 0.026, 0], [22, 1, 10], (v) => {
  const i = Math.round((v.x / w + 0.5) * 22), k = Math.round((v.z / d + 0.5) * 10), edge = i === 0 || k === 0 || i === 22 || k === 10;
  if (v.y > 0) v.y = edge ? -0.004 : ((i + k) % 2 ? 0.0105 : 0.002);
}), tone: 1.12 });

export const BATH = {
  toilet: {
    bits({ far }) {
      const seg = far ? 8 : 28, z = -0.1, out: Bit[] = [];
      out.push(cast("ceramic", [[0, 0.105, 0.2, 0.04], [0.015, 0.11, 0.205, 0.04], [0.12, 0.1, 0.195, 0.03], [0.24, 0.125, 0.215, -0.03], [0.34, 0.172, 0.236, -0.09], [0.385, 0.182, 0.242, z], [0.4, 0.178, 0.238, z], [0.4, 0.14, 0.19, z], [0.37, 0.13, 0.178, z], [0.28, 0.095, 0.13, z + 0.01], [0.2, 0.045, 0.06, z + 0.03], [0.19, 0, 0, z + 0.03]], { seg, square: 2.3 }));
      // the block behind the bowl that the cistern stands on, the cistern and its lid
      out.push(soft("ceramic", [0.32, 0.42, 0.21], [0, 0.21, 0.23], { r: 0.04, puff: 0, n: far ? 1 : 4 }), soft("ceramic", [0.36, 0.41, 0.165], [0, 0.615, 0.2525], { r: 0.03, puff: 0.004, n: far ? 1 : 5 }), soft("ceramic", [0.38, 0.032, 0.18], [0, 0.835, 0.25], { r: 0.012, puff: 0.002, n: far ? 1 : 4 }));
      if (far) return out;
      out.push(cast("glass", [[0.232, 0.066, 0.09, z + 0.02], [0.234, 0.066, 0.09, z + 0.02]], { seg: 16 }));
      // the seat, a flat ring, and the lid stood up against the cistern
      const seat = Array.from({ length: 28 }, (_, i): V3 => { const a = (i / 28) * Math.PI * 2; return [Math.cos(a) * 0.158, 0.415, z + Math.sin(a) * 0.212]; });
      out.push(squashed(bent("ceramic", seat, 0.027, { seg: 8, steps: 44, closed: true }), 0.415, 0.42));
      const lid = cast("ceramic", [[0, 0, 0], [0, 0.176, 0.224], [0.006, 0.184, 0.232], [0.014, 0.184, 0.232], [0.02, 0.172, 0.22], [0.024, 0, 0]], { seg: 28, square: 2.3 });
      lid.geo.rotateX(-Q + 0.07).translate(0, 0.655, 0.142); out.push(lid);
      for (const x of both) out.push(bar("chrome", [x * 0.075, 0.42, 0.118], [x * 0.075 + 0.02, 0.42, 0.118], 0.009, { seg: 8 }));
      out.push(lathed("chrome", [[0.024, 0], [0.024, 0.004], [0.019, 0.007], [0, 0.008]], [0, 0.851, 0.25], { seg: 16 }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, 0.42, -0.07], yaw: 0 }, { does: "stand", at: [0, 0, -0.55], yaw: Math.PI, hands: [[0, 0.865, 0.25]] }],
  },
  basin: {
    bits({ far }) {
      const out: Bit[] = [cast("ceramic", [[0, 0.122, 0.112, 0.085], [0.03, 0.12, 0.11, 0.085], [0.055, 0.106, 0.097, 0.087], [0.14, 0.088, 0.081, 0.09], [0.45, 0.08, 0.074, 0.09], [0.54, 0.084, 0.078, 0.086], [0.6, 0.09, 0.083, 0.078], [0.645, 0.122, 0.106, 0.058], [0.69, 0.17, 0.143, 0.03], [0.735, 0.22, 0.18, 0.01], [0.785, 0.256, 0.208, 0], [0.84, 0.272, 0.22, 0], [0.86, 0.268, 0.217, 0], [0.86, 0.228, 0.152, -0.035], [0.84, 0.216, 0.142, -0.035], [0.77, 0.175, 0.115, -0.035], [0.73, 0.09, 0.06, -0.035], [0.725, 0, 0, -0.035]], { seg: far ? 8 : 32, square: 2.6 })];
      out.push(...tap([0, 0.86, 0.165], 0.13, far));
      if (!far) out.push(...waste([0, 0.731, -0.035]), tinted(soft("paint", [0.075, 0.024, 0.05], [0.135, 0.872, 0.158], { r: 0.011, puff: 0.004, n: 5 }), "#c9a37c"));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.5], yaw: Math.PI, hands: [[-0.06, 0.88, -0.03], [0.06, 0.88, -0.03]] }],
  },
  bath: {
    bits({ far }) {
      const out: Bit[] = [cast("ceramic", [[0, 0.72, 0.27], [0.02, 0.735, 0.285], [0.12, 0.765, 0.31], [0.4, 0.82, 0.35], [0.54, 0.845, 0.37], [0.575, 0.85, 0.375], [0.585, 0.838, 0.364], [0.58, 0.785, 0.312], [0.55, 0.772, 0.302], [0.3, 0.71, 0.258], [0.17, 0.655, 0.225], [0.135, 0.56, 0.165], [0.13, 0, 0]], { seg: far ? 10 : 40, square: 3 })];
      // the filler stands on the floor behind it and leans over the rim, with a hand shower on its cradle
      for (const x of far ? [0] : both) out.push(bar("chrome", [x * 0.075, 0, 0.415], [x * 0.075, 0.74, 0.415], 0.012, { seg: far ? 4 : 10 }));
      if (far) return [...out, board("chrome", [0.03, 0.03, 0.2], [0, 0.74, 0.33], { edge: 0 })];
      out.push(bar("chrome", [-0.11, 0.74, 0.415], [0.11, 0.74, 0.415], 0.019, { seg: 12 }), bent("chrome", [[0, 0.745, 0.41], [0, 0.785, 0.36], [0, 0.78, 0.29], [0, 0.735, 0.255]], 0.013, { seg: 10, steps: 16 }));
      for (const x of both) out.push(bar("chrome", [x * 0.11, 0.74, 0.415], [x * 0.15, 0.74, 0.415], 0.023, { seg: 12, r2: 0.02 }));
      out.push(bent("chrome", [[0.05, 0.72, 0.42], [0.2, 0.42, 0.44], [0.27, 0.55, 0.43], [0.16, 0.82, 0.42], [0.09, 0.84, 0.41]], 0.006, { seg: 6, steps: 34 }), bar("chrome", [0.02, 0.755, 0.412], [0.02, 0.846, 0.398], 0.008, { seg: 8 }), ...both.map((x) => lathed("chrome", [[0, 0.008], [0.028, 0.006], [0.03, 0]], [x * 0.075, 0, 0.415], { seg: 14 })), bar("chrome", [0.09, 0.84, 0.41], [-0.06, 0.86, 0.385], 0.009, { seg: 8, r2: 0.012 }), lathed("chrome", [[0, 0], [0.03, 0.004], [0.033, 0.018], [0.014, 0.03], [0, 0.032]], [-0.085, 0.845, 0.38], { seg: 14, rot: [0.2, 0, 0] }));
      return [...out, ...waste([0.36, 0.137, 0])];
    },
    spots: () => [{ does: "recline", at: [-0.44, 0.13, 0], yaw: -Q, lean: 0.5, hands: both.map((z): V3 => [-0.42, 0.6, z * 0.35]) }, { does: "sit", at: [0.35, 0.585, -0.33], yaw: 0, hands: [[0.6, 0.6, -0.33]] }],
  },
  shower: {
    bits({ w, far }) {
      const d = 0.9, h = 2.05, zb = d / 2, seg = far ? 4 : 10, out: Bit[] = [];
      out.push(board("ceramic", [w, 0.034, d], [0, 0.017, 0], { edge: 0, tone: far ? 1 : 0.94 }));
      if (!far) {
        for (const s of both) out.push(board("ceramic", [w, 0.055, 0.04], [0, 0.0275, s * (d / 2 - 0.02)], { edge: 0.008 }), board("ceramic", [0.04, 0.055, d - 0.07], [s * (w / 2 - 0.02), 0.0275, 0], { edge: 0.008 }));
        out.push(...waste([0, 0.035, 0]), bar("chrome", [0, 1.72, zb - 0.004], [0, 1.72, zb - 0.055], 0.008, { seg: 8 }));
        for (const [x, y] of [[-0.075, 1.02], [0.075, 1.02], [0, 1.72]] as const) out.push(lathed("chrome", [[0.03, 0], [0.03, 0.004], [0.014, 0.009]], [x, y, zb], { seg: 16, rot: [-Q, 0, 0] }));
      }
      // glass down one side and half across the front; you walk in past its end
      const fw = w * 0.5, fx = -w / 2 + fw / 2;
      out.push(board("glass", [0.008, h - 0.05, d - 0.03], [-w / 2 + 0.012, 0.045 + (h - 0.05) / 2, 0], { edge: 0 }), board("glass", [fw, h - 0.05, 0.008], [fx, 0.045 + (h - 0.05) / 2, -d / 2 + 0.012], { edge: 0 }));
      out.push(board("chrome", [0.02, 0.02, d], [-w / 2 + 0.012, h - 0.01, 0], { edge: 0 }), board("chrome", [0.012, h - 0.05, 0.014], [-w / 2 + fw, 0.045 + (h - 0.05) / 2, -d / 2 + 0.012], { edge: 0 }), board("chrome", [fw, 0.02, 0.02], [fx, h - 0.01, -d / 2 + 0.012], { edge: 0 }), board("chrome", [0.02, h - 0.05, 0.02], [-w / 2 + 0.012, 0.045 + (h - 0.05) / 2, -d / 2 + 0.012], { edge: 0 }), board("chrome", [0.02, h - 0.05, 0.02], [-w / 2 + 0.012, 0.045 + (h - 0.05) / 2, zb - 0.012], { edge: 0 }));
      // the riser on the wall side, the big head over you, the valve at hand height, a hand shower on its hose
      const z = zb - 0.055;
      out.push(bent("chrome", [[0, 1.02, z], [0, 1.7, z], [0, 1.96, z], [0, 2.02, z - 0.06], [0, 2.025, z - 0.2], [0, 2.02, z - 0.33]], 0.011, { seg: far ? 4 : 9, steps: far ? 8 : 30 }), lathed("chrome", [[0, 0], [0.105, 0.002], [0.11, 0.008], [0.1, 0.015], [0.02, 0.024], [0.014, 0.04], [0, 0.04]], [0, 1.985, z - 0.33], { seg: far ? 8 : 24 }));
      out.push(bar("chrome", [-0.13, 1.02, z], [0.13, 1.02, z], 0.021, { seg }));
      if (far) return out;
      for (const x of both) out.push(bar("chrome", [x * 0.13, 1.02, z], [x * 0.175, 1.02, z], 0.025, { seg: 12, r2: 0.022 }), bar("chrome", [x * 0.075, 1.02, zb - 0.005], [x * 0.075, 1.02, z], 0.014, { seg: 10 }));
      out.push(bent("chrome", [[0.03, 1.0, z], [0.1, 0.68, z - 0.02], [0.17, 0.8, z - 0.02], [0.1, 1.3, z - 0.02], [0.045, 1.46, z - 0.03]], 0.006, { seg: 6, steps: 32 }), bar("chrome", [0.04, 1.45, z - 0.03], [0.025, 1.6, z - 0.08], 0.01, { seg: 8, r2: 0.013 }), lathed("chrome", [[0, 0], [0.04, 0.003], [0.042, 0.012], [0.015, 0.026], [0, 0.028]], [0.022, 1.61, z - 0.1], { seg: 16, rot: [0.9, 0, 0] }), lathed("chrome", [[0.02, -0.018], [0.02, 0.018], [0, 0.019]], [0.02, 1.47, z], { seg: 10 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0.035, 0], yaw: Math.PI, hands: [[0.15, 1.02, 0.395]] }],
  },
  "bathroom-mirror": {
    bits({ w, far }) {
      const h = 0.7, d = 0.13, n = w > 0.55 ? 2 : 1, dw = w / n, e = far ? 0 : 0.003, out: Bit[] = [board("paint", [w, h, d - 0.02], [0, h / 2, 0.01], { edge: e })];
      for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); out.push(board("paint", [dw - 0.004, h - 0.004, 0.012], [x, h / 2, -d / 2 + 0.012], { edge: e }), tinted(board("enamel", [dw - 0.018, h - 0.018, 0.005], [x, h / 2, -d / 2 + 0.0035], { edge: 0 }), "#b4cbdc")); }
      if (!far) for (let i = 0; i < n; i++) out.push(board("steel", [0.08, 0.01, 0.024], [n === 1 ? w / 2 - 0.07 : (i ? 1 : -1) * 0.058, 0.005, -d / 2 + 0.002], { edge: 0.002 }), ...[[0, 0.016], [0.034, 0.006]].map(([o = 0, t = 0]) => tinted(board("enamel", [t, 0.13, 0.0004], [-w / 2 + dw * (i + 0.5) + o, h * 0.74, -d / 2 + 0.0008], { edge: 0, rot: [0, 0, 0.62] }), "#d6e6f0")));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, -1.2, -0.6], yaw: Math.PI, hands: [[0.05, 0.02, -0.07]] }],
  },
  "towel-rail": {
    bits({ w, far }) {
      const h = 0.8, x0 = w / 2 - 0.015, seg = far ? 4 : 8, out: Bit[] = [], rungs = far ? [0.1, 0.72] : [0.06, 0.12, 0.18, 0.34, 0.4, 0.46, 0.62, 0.68, 0.74];
      for (const x of both) { out.push(bar("chrome", [x * x0, 0, 0], [x * x0, h, 0], 0.015, { seg })); if (!far) for (const y of [0.09, h - 0.09]) out.push(bar("chrome", [x * x0, y, 0], [x * x0, y, 0.05], 0.009, { seg: 6 })); }
      for (const y of rungs) out.push(bar("chrome", [-x0, y, 0], [x0, y, 0], 0.0095, { seg: far ? 3 : 7 }));
      out.push(draped("cloth2", 0.29, [-0.115, far ? 0.72 : 0.74, 0], 0.47, 0.36, { n: far ? 1 : 8, seed: 3 }), draped("linen", 0.19, [0.15, far ? 0.72 : 0.46, 0], 0.27, 0.2, { n: far ? 1 : 6, seed: 9 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, -0.7, -0.55], yaw: Math.PI, hands: [[-0.22, 0.6, -0.04], [-0.02, 0.6, -0.04]] }],
  },
  "bath-mat": {
    bits: ({ w, far }) => far ? [board("cloth2", [w, 0.018, 0.5], [0, 0.009, 0], { edge: 0 })] : [soft("cloth2", [w, 0.022, 0.5], [0, 0.011, 0], { r: 0.0105, puff: 0, n: 4, tone: 0.86 }), tufts(w - 0.08, 0.42)],
    spots: () => [{ does: "stand", at: [0, 0.036, 0], yaw: 0 }],
  },
  "loo-roll": {
    bits({ far }) {
      const y = 0.062, z = -0.01;
      if (far) return [bar("linen", [-0.05, y, z], [0.05, y, z], 0.055, { seg: 8 }), board("linen", [0.098, 0.05, 0.002], [0, 0.025, z - 0.054], { edge: 0 })];
      return [
        lathed("chrome", [[0, 0], [0.024, 0], [0.024, 0.005], [0.02, 0.008], [0, 0.009]], [0.072, y + 0.03, 0.06], { seg: 28, rot: [-Q, 0, 0] }),
        bent("chrome", [[0.072, y + 0.03, 0.055], [0.072, y + 0.028, 0.012], [0.071, y + 0.008, z], [0.055, y, z], [0, y, z], [-0.062, y, z]], 0.006, { seg: 7, steps: 26 }),
        // the roll, open through its middle, and the end of it hanging down
        lathed("linen", [[0.021, -0.05], [0.055, -0.05], [0.055, 0.05], [0.021, 0.05]], [0, y - 0.012, z], { seg: 28, rot: [0, 0, Q] }), tinted(lathed("paint", [[0.021, 0.0505], [0.0185, 0.0505], [0.0185, -0.0505], [0.021, -0.0505]], [0, y - 0.012, z], { seg: 20, rot: [0, 0, Q] }), "#b08a5e"), shaped("linen", [0.098, 0.055, 0.0016], [0, 0.024, z - 0.054], [1, 5, 1], (v) => { const u = 0.5 - v.y / 0.055; v.z += 0.012 * u * u - 0.002; }),
      ];
    },
    spots: () => [{ does: "stand", at: [0, -0.62, -0.5], yaw: Math.PI, hands: [[0, 0.02, -0.065]] }],
  },
  "bathroom-shelf": {
    bits({ w, far }) {
      const y = 0.05, out: Bit[] = [board("wood", [w, 0.018, 0.13], [0, y - 0.009, 0], { edge: far ? 0 : 0.004 })];
      if (far) { out.push(board("brass", [w - 0.14, 0.032, 0.01], [0, 0.016, 0.055], { edge: 0 })); ["#2f6f66", "#c98a5a", "#e8e2d4"].forEach((c, i) => out.push(tinted(board("ceramic", [0.055, 0.15, 0.055], [-0.15 + i * 0.1, y + 0.075, 0.01], { edge: 0 }), c))); return out; }
      for (const x of both) { const bx = x * (w / 2 - 0.07); out.push(board("brass", [0.022, 0.03, 0.004], [bx, 0.015, 0.062], { edge: 0.001 }), board("brass", [0.014, 0.006, 0.13], [bx, y - 0.021, -0.003], { edge: 0.001 }), bar("brass", [bx, 0.004, 0.058], [bx, y - 0.022, -0.045], 0.004, { seg: 6 }), board("brass", [0.014, 0.024, 0.004], [bx, y - 0.012, -0.068], { edge: 0.001 })); }
      out.push(...bottle(0.031, 0.185, [-0.19, y, 0.015], "#2f6f66", 0.013), ...bottle(0.027, 0.155, [-0.118, y, 0.005], "#c98a5a", 0.011), ...bottle(0.036, 0.075, [-0.035, y, 0.01], "#e6d3b0", 0.03));
      // a cup with two brushes leaning in it
      out.push(lathed("ceramic", [[0, 0], [0.032, 0], [0.036, 0.09], [0.033, 0.09], [0.029, 0.006], [0, 0.006]], [0.12, y, 0.005], { seg: 18 }));
      for (const [k, tint] of [[-1, "#b5574a"], [1, "#4a7f9a"]] as const) out.push(tinted(bar("paint", [0.12 - k * 0.012, y + 0.01, 0.005], [0.12 + k * 0.036, y + 0.175, 0.012 * k], 0.0042, { seg: 6, r2: 0.0034 }), tint), board("linen", [0.01, 0.024, 0.011], [0.12 + k * 0.034, y + 0.17, 0.012 * k - 0.007], { edge: 0.001, rot: [0, 0, -k * 0.28] }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, -1.3, -0.5], yaw: Math.PI, hands: [[-0.118, 0.13, -0.02]] }],
  },
} satisfies Record<string, Thing>;

/** Pressed flat toward height `y`: a tube turned into a seat. */
function squashed(b: Bit, y: number, k: number): Bit { b.geo.translate(0, -y, 0).scale(1, k, 1).translate(0, y, 0); return b; }
