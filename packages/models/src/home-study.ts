// Batch four of the home list (home.ts builds them; home-list.ts is the whole list): the things people work, play, wash and
// eat at. A television, a desk chair with a computer and a laptop, a piano and its stool, a washing machine, a lamp over
// the table, a place laid at it, and coats on their hooks.
import { both, Q, type Thing } from "./home-kit.ts";
import { bar, bent, board, lathed, ring, shaped, soft, tinted, type Bit, type V3 } from "./home-look.ts";

/** A flat patch of colour on a screen or a page. */
const patch = (w: number, h: number, at: V3, tint: string): Bit => tinted(board("print", [w, h, 0.0006], at, { edge: 0 }), tint);
/** A cut-out laid on a picture: lit as one flat sheet facing you, whatever its outline. */
function flat(b: Bit, tint: string): Bit { const n = b.geo.getAttribute("normal"); for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0, -1); return tinted(b, tint); }
/** What is on the television: an evening over hills, painted on its glass at `z`. */
function evening(w: number, h: number, y: number, z: number, far: boolean): Bit[] {
  const sky = ["#5f7f96", "#8fa3a5", "#c9b79a", "#e0a873", "#d98a5c"], out = sky.map((c, i) => patch(w, h / sky.length, [0, y + h / 2 - (h / sky.length) * (i + 0.5), z], c));
  if (!far) out.push(tinted(lathed("print", [[h * 0.1, 0], [0, 0.0004]], [w * 0.16, y - h * 0.08, z - 0.0004], { rot: [-Q, 0, 0], seg: 28 }), "#f7dfae"));
  for (const [i, [tall, tint, turns]] of ([[0.4, "#7c6a6b", 5], [0.27, "#4d6a5c", 7], [0.14, "#2f4a40", 4]] as const).entries())
    out.push(flat(shaped("print", [w, h, 0.0004], [0, y - h / 2, z - 0.0009 - i * 0.0005], [far ? 5 : 20, 1, 1], (v) => { v.y = v.y > 0 ? h * tall * (0.75 + 0.25 * Math.sin((v.x / w) * turns + i * 2)) : 0; }), tint));
  return out;
}
/** What is on a computer: a song laid out in rows, its blocks in the house colours. */
function song(w: number, h: number, y: number, z: number, far: boolean): Bit[] {
  const out = [patch(w, h, [0, y, z], "#34383c")], rows = far ? 3 : 6, rh = (h * 0.76) / rows, tints = ["#c77b58", "#4f8f84", "#d0a04c", "#8b9b83", "#a06a7c", "#7f95a8"];
  if (!far) out.push(patch(w, h * 0.1, [0, y + h * 0.45, z - 0.0006], "#4a4f54"), patch(w * 0.16, h * 0.9, [w * 0.42, y - h * 0.05, z - 0.0006], "#43484d"));
  for (let i = 0; i < rows; i++) for (let k = 0, x = w * 0.32; k < 3; k++) {
    const len = w * (0.12 + ((i * 5 + k * 3) % 4) * 0.045), gap = ((i + k) % 3) * w * 0.03;
    if (x - len < -w * 0.48) break;
    out.push(patch(len, rh * 0.72, [x - len / 2, y + h * 0.36 - rh * (i + 0.5), z - 0.0012], tints[i % tints.length]!));
    x -= len + gap + w * 0.012;
  }
  return out;
}
/** Rows of keys on something flat, their tops at `y`. */
function keys(w: number, d: number, y: number, z: number, x: number, rows: number, across: number, slot: "ceramic" | "rubber" = "ceramic"): Bit[] {
  const out: Bit[] = [], kw = w / across, kd = d / rows;
  for (let r = 0; r < rows; r++) {
    if (r === 0) { for (const [at, n] of [[-0.36, 3.2], [0, 6], [0.36, 3.2]] as const) out.push(board(slot, [kw * n - 0.003, 0.004, kd - 0.003], [x + at * w, y - 0.002, z - d / 2 + kd / 2], { edge: 0, tone: 0.9 })); continue; }
    for (let i = 0; i < across; i++) { const end = slot === "ceramic" && r === 2 && i === 0, b = board(slot, [kw - 0.003, 0.004, kd - 0.003], [x - w / 2 + kw * (i + 0.5), y - 0.002, z - d / 2 + kd * (r + 0.5)], { edge: 0, tone: 0.9 }); out.push(end ? tinted(b, "#c77b58") : b); }
  }
  return out;
}
/** A coat hung by its loop: shoulders, a body that falls in soft folds, two sleeves and a collar. */
function coat(x: number, y: number, z: number, len: number, tint: string, far: boolean, seed: number): Bit[] {
  const wide = 0.4, body = tinted(shaped("linen", [wide, len, 0.1], [x, y - len / 2, z], far ? [4, 5, 1] : [12, 9, 3], (v) => {
    const down = 0.5 - v.y / len, across = v.x / (wide / 2), a = Math.abs(across);
    v.x *= down < 0.12 ? 0.32 + 0.6 * Math.sqrt(Math.max(0, down) / 0.12) : 0.92 + 0.12 * down;
    v.y -= a * 0.05 * Math.max(0, 1 - down * 6);
    v.z = v.z * (1 - 0.45 * across * across) * (0.7 + 0.5 * Math.min(1, down * 3)) + Math.sin(across * 6 + seed) * 0.011 * down * Math.min(1, Math.abs(across) * 2.5);
  }), tint);
  if (far) return [body, ...both.map((s) => tinted(bar("linen", [x + s * 0.17, y - 0.12, z], [x + s * 0.2, y - 0.62, z - 0.03], 0.034, { r2: 0.04, seg: 4 }), tint))];
  const out = [body, bent("piping", [[x - 0.014, y - 0.03, z + 0.03], [x - 0.009, y + 0.012, z + 0.03], [x, y + 0.021, z + 0.024], [x + 0.009, y + 0.012, z + 0.03], [x + 0.014, y - 0.03, z + 0.03]], 0.003, { seg: 5, steps: 16 }), tinted(bent("linen", [[x - 0.052, y - 0.012, z + 0.02], [x - 0.036, y - 0.03, z - 0.05], [x, y - 0.085, z - 0.062], [x + 0.036, y - 0.03, z - 0.05], [x + 0.052, y - 0.012, z + 0.02]], 0.015, { seg: 8, steps: 18 }), tint)];
  for (const s of both) out.push(tinted(bent("linen", [[x + s * 0.135, y - 0.095, z], [x + s * 0.188, y - 0.19, z - 0.008], [x + s * 0.21, y - 0.42, z - 0.022], [x + s * 0.2, y - 0.62, z - 0.03]], 0.027, { seg: 8, steps: 10, r2: 0.041 }), tint));
  for (let i = 0; i < 4; i++) out.push(lathed("woodDark", [[0.011, 0], [0.011, 0.004], [0, 0.005]], [x + 0.012, y - 0.2 - i * ((len - 0.32) / 4), z - 0.066], { rot: [-Q, 0, 0], seg: 10 }));
  return out;
}
const NOTES = 52, CEILING = 0.9;

export const STUDY = {
  tv: {
    bits({ w, far }) {
      const h = w * 0.5625, y = 0.065 + h / 2, out: Bit[] = [board("iron", [w, h, 0.03], [0, y, 0], { edge: far ? 0 : 0.005 }), board("darkGlass", [w - 0.012, h - 0.012, 0.002], [0, y, -0.0155], { edge: 0 })];
      out.push(...evening(w - 0.026, h - 0.03, y + 0.004, -0.017, far));
      for (const x of both) for (const z of both) out.push(bar("iron", [x * w * 0.36, 0.006, z * 0.12], [x * w * 0.33, 0.08, 0], 0.008, { r2: 0.012, seg: far ? 4 : 10 }));
      if (!far) out.push(board("iron", [w * 0.6, h * 0.45, 0.026], [0, 0.065 + h * 0.3, 0.026], { edge: 0.006 }), board("shadow", [w * 0.2, 0.06, 0.001], [w * 0.14, 0.065 + h * 0.2, 0.0394], { edge: 0 }), ...[0, 1, 2, 3].map((i) => board("steel", [0.022, 0.012, 0.003], [w * 0.14 - 0.066 + i * 0.044, 0.065 + h * 0.2, 0.0405], { edge: 0 })), ...both.map((x) => board("iron", [0.05, 0.03, 0.034], [x * w * 0.33, 0.078, 0], { edge: 0.004 })), board("light", [0.012, 0.003, 0.001], [-w * 0.44, 0.0715, -0.0168], { edge: 0 }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, 0.025, -2.1], yaw: Math.PI, bring: true, sink: 0.025 }],
  },
  "hanging-lamp": {
    bits({ w, far }) {
      const r = w / 2, seg = far ? 10 : 56, out: Bit[] = [lathed("enamel", [[r, 0], [r * 0.99, 0.02], [r * 0.93, 0.07], [r * 0.83, 0.112], [r * 0.7, 0.145], [r * 0.53, 0.173], [r * 0.34, 0.195], [0.032, 0.215], [0.03, 0.235], [0, 0.236]], [0, 0, 0], { seg })];
      out.push(lathed("ceramic", [[0.03, 0.208], [r * 0.34, 0.189], [r * 0.69, 0.14], [r * 0.915, 0.068], [r - 0.004, 0.0]], [0, 0, 0], { seg }), bar("iron", [0, 0.23, 0], [0, CEILING - 0.02, 0], 0.0035, { seg: far ? 3 : 8 }), lathed("enamel", [[0.055, 0], [0.055, 0.012], [0.02, 0.028], [0, 0.028]].map(([a = 0, b = 0]) => [a, -b] as const).reverse(), [0, CEILING, 0], { seg: far ? 6 : 24 }));
      out.push(lathed("light", [[0, 0.03], [0.026, 0.038], [0.04, 0.066], [0.034, 0.1], [0.016, 0.135], [0.014, 0.16]], [0, 0, 0], { seg: far ? 6 : 20 }));
      if (!far) out.push(ring("brass", r * 0.998, 0.003, [0, 0.002, 0], { seg: 40, tube: 6 }), lathed("brass", [[0.02, 0.15], [0.02, 0.21]], [0, 0, 0], { seg: 16 }), lathed("brass", [[0.018, 0.234], [0.018, 0.262], [0.007, 0.275], [0, 0.276]], [0, 0, 0], { seg: 16 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, -1.5, -0.6], yaw: Math.PI }],
  },
  "place-setting": {
    bits({ far }) {
      const seg = far ? 10 : 40, plate = (R: number, y: number): Bit => lathed("ceramic", [[0, y + 0.003], [R * 0.58, y], [R * 0.6, y + 0.003], [R * 0.96, y + 0.017], [R, y + 0.02], [R * 0.97, y + 0.021], [R * 0.66, y + 0.009], [R * 0.6, y + 0.007], [0, y + 0.007]], [0, 0, -0.01], { seg });
      const out: Bit[] = [plate(0.13, 0.002), lathed("glass", [[0.027, 0.0], [0.031, 0.004], [0.036, 0.13], [0.034, 0.13], [0.029, 0.01], [0, 0.009]], [-0.092, 0, 0.118], { seg: far ? 8 : 28 })];
      if (far) return [...out, tinted(bar("ceramic", [-0.092, 0.01, 0.118], [-0.092, 0.115, 0.118], 0.027, { r2: 0.031, seg: 7 }), "#8fb3bf"), board("cloth2", [0.09, 0.006, 0.21], [0.17, 0.002, -0.02], { edge: 0 }), board("steel", [0.016, 0.004, 0.2], [-0.16, 0.002, -0.03], { edge: 0 }), board("steel", [0.016, 0.004, 0.18], [0.17, 0.007, -0.02], { edge: 0 })];
      out.push(plate(0.088, 0.0092), ring("brass", 0.1285, 0.0011, [0, 0.0222, -0.01], { seg: 40, tube: 4 }));
      // water in the glass, a napkin folded under the fork
      out.push(tinted(lathed("glass", [[0.029, 0.011], [0.033, 0.085], [0, 0.085]], [-0.092, 0, 0.118], { seg: 28 }), "#e2f1f5"));
      for (const [i, o] of [0, 0.004].entries()) out.push(soft("cloth2", [0.082 - o, 0.005, 0.2 - o * 2], [0.17 + o, 0.003 + i * 0.004, -0.02], { r: 0.002, puff: 0.0015, n: 4, tone: 1 + i * 0.06 }));
      // the fork's four tines, and the knife with its edge to the plate
      const fy = 0.0125, fx = 0.17;
      out.push(bent("chrome", [[fx, fy, -0.105], [fx, fy + 0.002, -0.05], [fx, fy + 0.004, 0.005], [fx, fy, 0.028]], 0.0036, { seg: 8, steps: 14, r2: 0.0026 }), board("chrome", [0.021, 0.0022, 0.02], [fx, fy, 0.035], { edge: 0.001 }));
      for (let i = 0; i < 4; i++) out.push(bent("chrome", [[fx - 0.0087 + i * 0.0058, fy, 0.043], [fx - 0.0087 + i * 0.0058, fy - 0.001, 0.06], [fx - 0.0087 + i * 0.0058, fy + 0.004, 0.079]], 0.0014, { seg: 5, steps: 6, r2: 0.0008 }));
      out.push(bent("chrome", [[-0.16, 0.0045, -0.115], [-0.16, 0.0045, -0.06], [-0.16, 0.0045, -0.02]], 0.0042, { seg: 8, steps: 8, r2: 0.0034 }));
      out.push(shaped("chrome", [0.017, 0.0018, 0.115], [-0.158, 0.0045, 0.036], [2, 1, 8], (v) => { const u = v.z / 0.115 + 0.5; if (v.x > 0) v.x *= 1 - 0.9 * Math.max(0, u - 0.62) ** 1.4 * 4; }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, -0.27, -0.42], yaw: Math.PI, bring: true, sink: 0.025, hands: [[0.17, 0.02, -0.08], [-0.092, 0.07, 0.083]] }],
  },
  "washing-machine": {
    bits({ w, far }) {
      const h = 0.85, d = 0.6, z = -d / 2 + 0.012, cy = 0.4, seg = far ? 12 : 48, face: V3 = [-Q, 0, 0], out: Bit[] = [];
      out.push(board("enamel", [w, h - 0.05, d - 0.03], [0, 0.03 + (h - 0.05) / 2, 0.012], { edge: far ? 0 : 0.008 }), board("enamel", [w, 0.022, d], [0, h - 0.011, 0], { edge: far ? 0 : 0.006, tone: 1.03 }));
      for (const x of both) for (const s of both) out.push(bar("rubber", [x * (w / 2 - 0.06), 0, s * (d / 2 - 0.07)], [x * (w / 2 - 0.06), 0.034, s * (d / 2 - 0.07)], 0.022, { seg: far ? 4 : 12 }));
      // the round window: a chrome rim, a dark bowl behind the glass and the washing in it
      out.push(lathed("chrome", [[0.2, 0], [0.2, 0.014], [0.188, 0.026], [0.156, 0.026], [0.148, 0.012]], [0, cy, z], { rot: face, seg }), lathed("darkGlass", [[0.152, 0.01], [0.13, 0.02], [0.075, 0.03], [0, 0.034]], [0, cy, z], { rot: face, seg }));
      out.push(board("enamel", [w - 0.014, 0.1, 0.014], [0, h - 0.08, z - 0.003], { edge: far ? 0 : 0.004, tone: 0.96 }), board("darkGlass", [0.12, 0.04, 0.004], [-0.06, h - 0.08, z - 0.0115], { edge: 0 }));
      out.push(lathed("chrome", [[0.03, 0], [0.03, 0.006], [0.025, 0.022], [0, 0.023]], [0.07, h - 0.08, z - 0.01], { rot: face, seg: far ? 8 : 28 }));
      if (far) return out;
      for (const [x, y, r, c] of [[-0.055, -0.075, 0.075, "#c77b58"], [0.05, -0.08, 0.075, "#e9e2d3"], [0.0, -0.045, 0.07, "#4f8f84"], [0.0, -0.1, 0.06, "#c79a45"]] as const) out.push(tinted(soft("linen", [r * 1.5, r * 1.05, 0.016], [x, cy + y, z - 0.022], { r: 0.0078, puff: 0.008, n: 6, crease: 0.012, seed: r * 900 + x * 300, rot: [0, 0, x * 8] }), c));
      out.push(lathed("glass", [[0.153, 0.02], [0.135, 0.036], [0.085, 0.048], [0, 0.053]], [0, cy, z], { rot: face, seg: 40 }));
      const b = d / 2 - 0.003;
      out.push(board("steel", [w - 0.08, h - 0.22, 0.003], [0, 0.42, b], { edge: 0, tone: 0.9 }), bent("rubber", [[0.2, 0.6, b], [0.2, 0.58, b + 0.02], [0.17, 0.35, b + 0.024], [0.22, 0.12, b + 0.022], [0.24, 0.03, b + 0.02]], 0.012, { seg: 8, steps: 20 }), bent("rubber", [[-0.2, 0.68, b], [-0.2, 0.66, b + 0.016], [-0.18, 0.4, b + 0.016], [-0.22, 0.02, b + 0.016]], 0.004, { seg: 6, steps: 14 }));
      out.push(bent("chrome", [[-0.166, cy + 0.045, z - 0.026], [-0.174, cy + 0.03, z - 0.05], [-0.176, cy, z - 0.054], [-0.174, cy - 0.03, z - 0.05], [-0.166, cy - 0.045, z - 0.026]], 0.0075, { seg: 10, steps: 18 }));
      for (const s of both) out.push(board("steel", [0.02, 0.05, 0.02], [0.2, cy + s * 0.05, z - 0.008], { edge: 0.003 }));
      // the soap drawer and its finger pull, the time left, two buttons, and the flap at the foot
      out.push(board("shadow", [0.153, 0.075, 0.001], [w / 2 - 0.1, h - 0.08, z - 0.0104], { edge: 0 }), board("enamel", [0.148, 0.07, 0.01], [w / 2 - 0.1, h - 0.08, z - 0.009], { edge: 0.003, tone: 1.02 }), board("shadow", [0.07, 0.012, 0.001], [w / 2 - 0.1, h - 0.102, z - 0.0145], { edge: 0 }), board("light", [0.045, 0.014, 0.001], [-0.045, h - 0.08, z - 0.014], { edge: 0 }));
      for (let i = 0; i < 3; i++) out.push(lathed("chrome", [[0.0085, 0], [0.0085, 0.004], [0, 0.005]], [-0.15 - i * 0.032, h - 0.08, z - 0.01], { rot: face, seg: 14 }));
      out.push(board("shadow", [w - 0.03, 0.002, 0.001], [0, 0.11, z - 0.0006], { edge: 0 }), board("shadow", [0.09, 0.05, 0.001], [w / 2 - 0.08, 0.07, z - 0.0006], { edge: 0 }), board("enamel", [0.086, 0.046, 0.002], [w / 2 - 0.08, 0.07, z - 0.001], { edge: 0 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0.04, 0, -0.84], yaw: Math.PI, hands: [[-0.175, 0.42, -0.35]] }],
  },
  "desk-chair": {
    bits({ far }) {
      const out: Bit[] = [], seg = far ? 5 : 16;
      for (let i = 0; i < 5; i++) {
        const a = Q + (i * Math.PI * 2) / 5, c = Math.cos(a), s = Math.sin(a), R = 0.28;
        out.push(bar("chrome", [0, 0.105, 0], [c * R, 0.072, s * R], 0.02, { r2: 0.012, seg: far ? 4 : 10 }));
        if (far) { out.push(board("rubber", [0.045, 0.055, 0.045], [c * R, 0.0275, s * R], { edge: 0 })); continue; }
        out.push(bar("chrome", [c * R, 0.05, s * R], [c * R, 0.08, s * R], 0.0065, { seg: 8 }));
        for (const k of both) out.push(bar("rubber", [c * R - s * k * 0.007, 0.025, s * R + c * k * 0.007], [c * R - s * k * 0.022, 0.025, s * R + c * k * 0.022], 0.025, { seg: 18 }));
      }
      out.push(bar("iron", [0, 0.09, 0], [0, 0.27, 0], 0.027, { seg }), bar("chrome", [0, 0.26, 0], [0, 0.4, 0], 0.014, { seg }), board("iron", [0.2, 0.03, 0.24], [0, 0.4, 0.01], { edge: far ? 0 : 0.006 }));
      out.push(far ? board("cloth", [0.48, 0.07, 0.46], [0, 0.445, -0.02], { edge: 0 }) : soft("cloth", [0.49, 0.07, 0.47], [0, 0.447, -0.02], { r: 0.033, puff: 0.012, n: 8 }));
      // the back: a padded shell that wraps a little, on one sprung upright
      out.push(shaped("cloth", [0.44, 0.44, 0.06], [0, 0.73, 0.23], far ? [2, 2, 1] : [14, 14, 2], (v) => { const x = v.x / 0.22, y = Math.sin((v.y / 0.22) * Q), round = Math.max(0.62, (1 - Math.abs(y) ** 5) ** 0.25); v.y = y * 0.22; v.z = v.z * (1 - 0.5 * x ** 4) * (1 - 0.5 * y ** 6) - 0.055 * x * x + 0.05 * y; v.x *= round * (1 - 0.06 * y); }));
      out.push(bent("iron", [[0, 0.4, 0.1], [0, 0.4, 0.23], [0, 0.45, 0.285], [0, 0.6, 0.272], [0, 0.72, 0.262]], 0.016, { seg: far ? 4 : 10, steps: far ? 4 : 20 }));
      if (!far) out.push(board("iron", [0.13, 0.16, 0.014], [0, 0.7, 0.256], { edge: 0.005 }));
      for (const x of both) {
        out.push(far ? board("rubber", [0.05, 0.02, 0.24], [x * 0.285, 0.665, -0.01], { edge: 0 }) : soft("rubber", [0.052, 0.024, 0.25], [x * 0.285, 0.665, -0.01], { r: 0.011, puff: 0, n: 4 }));
        out.push(bent("iron", [[x * 0.09, 0.4, 0.02], [x * 0.25, 0.4, 0.02], [x * 0.285, 0.44, 0.02], [x * 0.285, 0.656, 0.01]], 0.011, { seg: far ? 4 : 10, steps: far ? 3 : 18 }));
      }
      if (!far) out.push(bar("iron", [-0.09, 0.392, -0.05], [-0.235, 0.388, -0.05], 0.005, { seg: 8 }), bar("rubber", [-0.2, 0.389, -0.05], [-0.25, 0.3875, -0.05], 0.009, { seg: 10 }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, 0.49, 0.0], yaw: 0, lean: 0.14, sink: 0.035, hands: both.map((x): V3 => [x * 0.285, 0.69, -0.05]) }],
  },
  computer: {
    bits({ far }) {
      const out: Bit[] = [], back = 0.13, h = 0.335, y = 0.125 + h / 2, w = 0.58;
      out.push(board("iron", [w, h, 0.022], [0, y, back], { edge: far ? 0 : 0.005 }), ...song(w - 0.02, h - 0.022, y, back - 0.0118, far));
      out.push(board("steel", [0.22, 0.008, 0.17], [0, 0.004, back + 0.01], { edge: far ? 0 : 0.003 }), bar("steel", [0, 0.006, back + 0.045], [0, 0.3, back + 0.03], 0.016, { seg: far ? 4 : 14 }), board("steel", [0.1, 0.1, 0.022], [0, 0.29, back + 0.021], { edge: far ? 0 : 0.004 }));
      // the keyboard, and the mouse by the right hand
      const kx = 0.05, kz = -0.15;
      if (far) return [...out, board("ceramic", [0.36, 0.014, 0.125], [kx, 0.007, kz], { edge: 0, tone: 0.9 }), board("ceramic", [0.055, 0.025, 0.1], [-0.21, 0.0125, kz], { edge: 0 })];
      out.push(board("iron", [0.375, 0.011, 0.135], [kx, 0.0055, kz], { edge: 0.003 }), ...keys(0.36, 0.12, 0.0145, kz, kx, 5, 14));
      out.push(shaped("ceramic", [0.06, 0.034, 0.105], [-0.21, 0.017, kz], [8, 4, 10], (v) => { const x = v.x / 0.03, z = v.z / 0.0525, r = Math.sqrt(Math.max(0, 1 - Math.abs(z) ** 3 * 0.45)); v.x *= r; if (v.y > -0.016) v.y = -0.017 + (v.y + 0.017) * Math.max(0.12, 1 - 0.45 * x * x - 0.5 * z * z); }), board("rubber", [0.007, 0.006, 0.02], [-0.21, 0.0275, kz + 0.025], { edge: 0.002 }));
      out.push(bent("rubber", [[-0.21, 0.01, kz + 0.05], [-0.2, 0.003, kz + 0.1], [-0.16, 0.003, 0.05], [-0.09, 0.003, 0.17]], 0.002, { seg: 5, steps: 16 }), bent("rubber", [[0.2, 0.003, 0.235], [0.1, 0.003, 0.236], [0.045, 0.02, 0.225], [0.03, 0.12, 0.18], [0.03, 0.2, 0.142]], 0.003, { seg: 5, steps: 12 }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, -0.265, -0.46], yaw: Math.PI, bring: true, sink: 0.025, hands: [[0.12, 0.03, -0.18], [-0.21, 0.045, -0.17]] }],
  },
  laptop: {
    bits({ far }) {
      const w = 0.33, d = 0.225, tilt = 0.3, e = far ? 0 : 0.004, z0 = -0.025, hinge = z0 + d / 2, out: Bit[] = [board("steel", [w, 0.014, d], [0, 0.009, z0], { edge: e })];
      const lid = (b: Bit) => { b.geo.rotateX(tilt).translate(0, 0.016, hinge - 0.003); return b; };
      out.push(lid(board("steel", [w, 0.215, 0.007], [0, 0.1075, 0.0035], { edge: far ? 0 : 0.003 })), lid(board("iron", [w - 0.006, 0.207, 0.001], [0, 0.108, -0.0004], { edge: 0 })), ...evening(w - 0.02, 0.19, 0.11, -0.0013, far).map(lid));
      if (far) return [...out, board("iron", [0.28, 0.001, 0.1], [0, 0.0165, z0 + 0.04], { edge: 0 })];
      out.push(board("steel", [0.29, 0.001, 0.108], [0, 0.0163, z0 + 0.042], { edge: 0, tone: 0.7 }), ...keys(0.284, 0.102, 0.0185, z0 + 0.042, 0, 5, 13, "rubber"), board("steel", [0.108, 0.0008, 0.064], [0, 0.0164, z0 - 0.066], { edge: 0, tone: 0.82 }));
      for (const x of both) { out.push(bar("iron", [x * 0.09, 0.015, hinge - 0.003], [x * 0.13, 0.015, hinge - 0.003], 0.005, { seg: 10 })); for (const z of both) out.push(bar("rubber", [x * 0.14, 0, z0 + z * 0.09], [x * 0.14, 0.003, z0 + z * 0.09], 0.007, { seg: 10 })); }
      return out;
    },
    spots: () => [{ does: "sit", at: [0, -0.265, -0.44], yaw: Math.PI, bring: true, sink: 0.025, hands: both.map((x): V3 => [x * 0.08, 0.035, -0.04]) }],
  },
  "coat-hooks": {
    bits({ w, far }) {
      const y = 0.84, z = 0.1, n = Math.max(3, Math.round(w / 0.225)), at = (i: number) => -w / 2 + (w / n) * (i + 0.5), out: Bit[] = [board("wood", [w, 0.11, 0.022], [0, y, z], { edge: far ? 0 : 0.005 })];
      for (let i = 0; i < n; i++) {
        const x = at(i);
        if (far) { out.push(board("brass", [0.02, 0.05, 0.06], [x, y - 0.01, z - 0.04], { edge: 0 })); continue; }
        out.push(lathed("brass", [[0.02, 0], [0.02, 0.003], [0, 0.005]], [x, y, z - 0.011], { rot: [-Q, 0, 0], seg: 18 }), bent("brass", [[x, y, z - 0.012], [x, y - 0.012, z - 0.045], [x, y + 0.004, z - 0.075], [x, y + 0.034, z - 0.082]], 0.0058, { seg: 9, steps: 16 }), lathed("brass", [[0, -0.011], [0.008, -0.008], [0.011, 0], [0.008, 0.008], [0, 0.011]], [x, y + 0.038, z - 0.082], { seg: 14 }));
      }
      // a long coat, a short one, and on the last hook a scarf; one hook is left for you
      out.push(...coat(at(0) - 0.03, y - 0.015, z - 0.078, 0.82, "#4f7268", far, 1), ...(n > 3 ? coat(at(n - 2), y - 0.015, z - 0.078, 0.66, "#a9674a", far, 4) : []));
      const sx = at(n - 1) + 0.05;
      if (far) out.push(tinted(board("linen", [0.1, 0.6, 0.05], [sx, y - 0.3, z - 0.07], { edge: 0 }), "#c79a45"));
      else for (const [k, len] of [[-1, 0.62], [1, 0.5]] as const) {
        out.push(tinted(shaped("linen", [0.085, len, 0.022], [sx + k * 0.028, y - 0.01 - len / 2, z - 0.066 + k * 0.012], [5, 10, 1], (v) => { const down = 0.5 - v.y / len; v.x *= 0.4 + 0.6 * Math.min(1, down * 5); v.z += Math.sin(v.x * 70 + k) * 0.006 * Math.min(1, down * 4); v.y += 0.012 * (1 - Math.min(1, down * 8)); }), k < 0 ? "#c79a45" : "#b98a3a"));
        for (let i = 0; i < 6; i++) out.push(tinted(bar("linen", [sx + k * 0.028 - 0.036 + i * 0.0144, y - 0.008 - len, z - 0.066 + k * 0.012], [sx + k * 0.028 - 0.038 + i * 0.0152, y - 0.048 - len, z - 0.066 + k * 0.012], 0.0028, { seg: 4 }), "#c79a45"));
      }
      return out;
    },
    spots(w) { const n = Math.max(3, Math.round(w / 0.225)); return [{ does: "stand", at: [-w / 2 + (w / n) * 1.5, -0.86, -0.5], yaw: Math.PI, hands: [[-w / 2 + (w / n) * 1.5, 0.87, 0.0]] }]; },
  },
  "upright-piano": {
    bits({ w, far }) {
      const h = 1.22, d = 0.6, e = far ? 0 : 0.005, bed = 0.7, kz = -0.15, cheek = 0.06, kw = w - cheek * 2 - 0.02, out: Bit[] = [];
      // the case behind, the bed the keys lie on, two arms, two front legs on toes
      for (const x of both) out.push(board("wood", [0.032, h - 0.02, 0.34], [x * (w / 2 - 0.016), (h - 0.02) / 2, d / 2 - 0.17], { edge: e }), board("wood", [cheek, 0.13, 0.3], [x * (w - cheek) / 2, bed + 0.01, -d / 2 + 0.16], { edge: far ? 0 : 0.012 }), board("wood", [0.05, 0.05, 0.33], [x * (w / 2 - 0.035), 0.025, -d / 2 + 0.165], { edge: far ? 0 : 0.008 }), bar("wood", [x * (w / 2 - 0.035), 0.045, -d / 2 + 0.06], [x * (w / 2 - 0.035), bed - 0.05, -d / 2 + 0.06], 0.02, { r2: 0.027, seg: far ? 4 : 14 }));
      out.push(board("wood", [w + 0.02, 0.025, 0.37], [0, h - 0.0125, d / 2 - 0.175], { edge: far ? 0 : 0.008, tone: 1.05 }), board("wood", [w - 0.06, 0.045, 0.29], [0, bed - 0.04, -d / 2 + 0.16], { edge: e }), board("wood", [w - 0.064, bed - 0.14, 0.02], [0, 0.09 + (bed - 0.14) / 2, 0.0], { edge: e, tone: 0.94 }), board("wood", [w - 0.064, 0.07, 0.03], [0, 0.045, -0.005], { edge: e }), board("wood", [w - 0.06, h - 0.06, 0.012], [0, h / 2, d / 2 - 0.05], { edge: 0, tone: 0.72, grain: 1 }), ...(far ? [] : [-0.36, -0.12, 0.12, 0.36].map((x) => board("wood", [0.075, h - 0.06, 0.04], [x * w, h / 2, d / 2 - 0.024], { edge: 0.004, tone: 0.85, grain: 1 }))));
      out.push(board("wood", [w - 0.064, h - bed - 0.1, 0.02], [0, bed + 0.07 + (h - bed - 0.1) / 2, 0.012], { edge: e, rot: [0.08, 0, 0], tone: 0.98 }), board("wood", [w - 0.064, 0.09, 0.016], [0, bed + 0.07, -0.02], { edge: e, rot: [0.25, 0, 0], tone: 1.04 }));
      out.push(board("ceramic", [kw, 0.02, 0.15], [0, bed + 0.005, kz - 0.03], { edge: 0 }));
      if (far) return [...out, board("iron", [kw, 0.012, 0.09], [0, bed + 0.021, kz], { edge: 0 }), board("ceramic", [0.3, 0.22, 0.004], [0, bed + 0.26, -0.03], { edge: 0, rot: [0.15, 0, 0] })];
      // 52 white keys told apart by a dark line, 36 black ones standing over them; a strip of felt behind
      const k = kw / NOTES;
      for (let i = 1; i < NOTES; i++) out.push(board("shadow", [0.0013, 0.0008, 0.15], [-kw / 2 + k * i, bed + 0.0152, kz - 0.03], { edge: 0 }));
      // low notes are at the player's left, which is +x: the keys start on an A
      for (let i = 0; i < NOTES - 1; i++) if (![1, 4].includes(i % 7)) out.push(board("iron", [k * 0.56, 0.012, 0.095], [kw / 2 - k * (i + 1), bed + 0.021, kz - 0.002], { edge: 0.0015 }));
      out.push(tinted(board("linen", [kw, 0.006, 0.008], [0, bed + 0.018, kz + 0.049], { edge: 0 }), "#8a3f33"), board("wood", [w - cheek * 2, 0.026, 0.02], [0, bed - 0.008, -d / 2 + 0.03], { edge: 0.004 }));
      // the desk with a song open on it
      out.push(board("wood", [0.62, 0.02, 0.05], [0, bed + 0.135, -0.035], { edge: 0.004 }));
      for (const s of both) {
        const page = (k: Bit) => { k.geo.rotateX(0.1).rotateY(s * 0.05).translate(s * 0.106, bed + 0.146, -0.034); return k; };
        out.push(page(tinted(board("print", [0.21, 0.29, 0.002], [0, 0.145, 0], { edge: 0 }), "#f4ecd8")));
        for (let r = 0; r < 5; r++) {
          const y = 0.25 - r * 0.05;
          for (let l = 0; l < 3; l++) out.push(page(board("shadow", [0.176, 0.0013, 0.0004], [0, y - l * 0.0085, -0.0013], { edge: 0 })));
          for (let n = 0; n < 6; n++) out.push(page(board("shadow", [0.0085, 0.0065, 0.0004], [-0.07 + n * 0.028, y - ((n * 3 + r * 2) % 5) * 0.0042, -0.0016], { edge: 0 })));
        }
      }
      for (const x of [-0.07, 0, 0.07]) out.push(bent("brass", [[x, 0.055, -0.01], [x, 0.058, -0.06], [x, 0.046, -0.105]], 0.0095, { seg: 10, steps: 12, r2: 0.0165 }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, 0.475, -0.56], yaw: Math.PI, bring: true, sink: 0.025, hands: both.map((x): V3 => [x * 0.2, 0.735, -0.2]) }],
  },
  "piano-stool": {
    bits({ w, far }) {
      const d = 0.35, h = 0.5, out: Bit[] = [];
      for (const x of both) for (const z of both) out.push(bar("wood", [x * (w / 2 - 0.02), 0, z * (d / 2 - 0.02)], [x * (w / 2 - 0.045), h - 0.09, z * (d / 2 - 0.045)], 0.012, { r2: 0.019, seg: far ? 4 : 12 }));
      out.push(board("wood", [w - 0.04, 0.06, d - 0.04], [0, h - 0.105, 0], { edge: far ? 0 : 0.005 }), far ? board("cloth", [w, 0.075, d], [0, h - 0.0375, 0], { edge: 0 }) : soft("cloth", [w, 0.072, d], [0, h - 0.043, 0], { r: 0.03, puff: 0.012, n: 8 }));
      if (far) return out;
      // buttons pulled down into the pad, and the knobs that wind it up and down
      for (const x of [-0.3, 0, 0.3]) for (const z of both) out.push(lathed("piping", [[0.011, 0], [0.008, 0.004], [0, 0.005]], [x * w, h + 0.001, z * 0.075], { seg: 12 }));
      for (const x of both) out.push(lathed("brass", [[0.006, 0], [0.006, 0.014], [0.021, 0.018], [0.021, 0.032], [0, 0.035]], [x * (w / 2 - 0.02), h - 0.105, 0], { rot: [0, 0, -x * Q], seg: 18 }));
      return out;
    },
    spots: (w) => [{ does: "sit", at: [0, 0.505, 0], yaw: 0, sink: 0.03 }, { does: "stand", at: [0, 0, 0.42], yaw: 0, hands: both.map((x): V3 => [x * w * 0.36, 0.51, 0.06]) }],
  },
} satisfies Record<string, Thing>;
