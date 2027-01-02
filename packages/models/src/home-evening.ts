// An evening in (home.ts builds them; home-list.ts is the whole list): a fire, something deep to sit in with a book, a
// lamp over the page, and a guitar within reach.
import { Euler, Matrix4, Vector3 } from "three";
import { both, Q, type Thing } from "./home-kit.ts";
import { bar, bent, board, lathed, piping, plate, ring, shaped, soft, tinted, type Bit, type HomeSlot, type V3 } from "./home-look.ts";
import { books, leaf, mixed } from "./home-living.ts";

/** Turns a finished piece about its own middle and puts it at `at`. */
function put(b: Bit, at: V3, rot: V3 = [0, 0, 0]): Bit { b.geo.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...rot)).setPosition(...at)); return b; }
/** A tongue of fire `h` tall from `at`, blown a little to one side. */
function flame(slot: HomeSlot, at: V3, r: number, h: number, sway: number, far: boolean): Bit {
  return put(shaped(slot, [1, 1, 1], [0, 0, 0], far ? [2, 3, 1] : [6, 11, 1], (v) => {
    const u = v.y + 0.5, half = r * (Math.sin(Math.PI * Math.min(1, u * 0.72 + 0.18)) ** 1.3) * (1 - u) ** 0.75 * 1.5, a = v.x * Math.PI;
    const side = Math.sin(a), deep = v.z * 2 * Math.cos(a);
    v.set(side * half + sway * u * u + Math.sin(u * 5.5 + sway * 60) * r * 0.38 * u, u * h, deep * half * 0.6);
  }), at);
}
/** A loose cushion `w` across, thin at its edges, its corners drawn out into ears. */
function pillow(slot: HomeSlot, w: number, thick: number, at: V3, rot: V3, far: boolean): Bit[] {
  const edge = (a: number, b: number) => (w / 2) * a * (1 - 0.075 * (1 - b * b));
  const body = shaped(slot, [2, 2, 2], [0, 0, 0], far ? [3, 3, 1] : [14, 14, 2], (v) => {
    const a = Math.sin(v.x * Q), b = Math.sin(v.y * Q), full = Math.max(0, (1 - a ** 4) * (1 - b ** 4)) ** 0.55;
    v.set(edge(a, b), edge(b, a), v.z * (0.004 + (thick / 2) * full * (1 + 0.05 * Math.sin(a * 5 + b * 3))));
  });
  const out = [put(body, at, rot)];
  if (!far) {
    const cord: V3[] = [], n = 7;
    for (const [sx, sy, along] of [[1, -1, 0], [1, 1, 1], [-1, 1, 0], [-1, -1, 1]] as const) for (let i = 0; i < n; i++) {
      const u = -1 + (2 * i) / n, a = along ? sx * -u : sx, b = along ? sy : sy * -u * -1 * (sx * sy < 0 ? -1 : 1);
      cord.push([edge(a, b), edge(b, a), 0]);
    }
    cord.sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]));
    out.push(put(bent("piping", cord, 0.0045, { seg: 5, steps: 64, closed: true }), at, rot));
  }
  return out;
}

const HOOD: V3 = [0, 0.43, -0.1], TILT = 0.55;
/** An acoustic guitar's half width, `u` of the way up its body: wide hips, a waist, smaller shoulders. */
const hips = (u: number) => {
  const pts = [0.178, 0.19, 0.196, 0.197, 0.19, 0.172, 0.146, 0.126, 0.119, 0.124, 0.135, 0.143, 0.146, 0.146, 0.145], at = Math.min(pts.length - 1.001, u * (pts.length - 1)), i = Math.floor(at), k = at - i;
  const p = (j: number) => pts[Math.min(pts.length - 1, Math.max(0, j))]!, a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2), round = (v: number, n: number) => Math.max(0, 1 - (1 - Math.min(1, v)) ** n) ** (1 / n);
  return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k ** 3) * round(u / 0.36, 2.1) * round((1 - u) / 0.2, 2.3);
};

export const EVENING = {
  fireplace: {
    bits({ w, far, tone }) {
      const hw = w / 2 - 0.06, ow = 0.66, oh = 0.64, foot = 0.04, top = 1.05, fz = -0.085, back = 0.215, e = far ? 0 : 0.004, tile = 0.085;
      const deep = back - fz, mid = (back + fz) / 2, pw = hw - ow / 2 - tile, out: Bit[] = [];
      out.push(board("stone", [w, foot, 0.45], [0, foot / 2, 0], { edge: far ? 0 : 0.006, tone: 0.72 }));
      for (const x of both) out.push(board("paint", [pw, top - foot, deep], [x * (hw - pw / 2), foot + (top - foot) / 2, mid], { edge: e }));
      const over = top - foot - oh - tile;
      out.push(board("paint", [ow + tile * 2, over, deep], [0, top - over / 2, mid], { edge: 0 }));
      out.push(board("paint", [hw * 2 - 0.01, top - foot, 0.006], [0, foot + (top - foot) / 2, back + 0.002], { edge: 0 }));
      // the shelf over it, stepped out on two mouldings
      for (const [dw, dd, h, y] of [[-0.05, 0.03, 0.022, top + 0.011], [-0.02, 0.055, 0.022, top + 0.033], [0.06, 0.1, 0.045, top + 0.0665]] as const) out.push(board("paint", [hw * 2 + dw + 0.03, h, deep + dd], [0, y, back - (deep + dd) / 2], { edge: far ? 0 : 0.006 }));
      if (far) {
        for (const x of both) out.push(board("ceramic", [tile, oh + tile, 0.02], [x * (ow + tile) / 2, foot + (oh + tile) / 2, fz + 0.012], { edge: 0 }));
        out.push(board("ceramic", [ow, tile, 0.02], [0, foot + oh + tile / 2, fz + 0.012], { edge: 0 }), board("shadow", [ow, oh, 0.01], [0, foot + oh / 2, 0.1], { edge: 0 }), bar("woodDark", [-0.2, 0.15, 0.03], [0.2, 0.15, 0.03], 0.05, { seg: 5 }));
        for (const [x, h] of [[-0.11, 0.24], [0, 0.36], [0.12, 0.27]] as const) out.push(flame("flame", [x, 0.16, 0.04], 0.08, h, 0.02, true));
        return out.map((b) => (b.slot === "ceramic" ? tinted(b, "#4f7d74") : b));
      }
      // a raised panel on each side and one across the top, and a plinth at each foot
      for (const x of both) out.push(board("paint", [pw - 0.07, top - foot - 0.28, 0.014], [x * (hw - pw / 2), foot + 0.16 + (top - foot - 0.28) / 2, fz - 0.005], { edge: 0.006 }), board("paint", [pw + 0.018, 0.11, 0.05], [x * (hw - pw / 2), foot + 0.055, fz + 0.012], { edge: 0.006 }));
      out.push(board("paint", [ow - 0.02, over - 0.11, 0.014], [0, top - over / 2 + 0.005, fz - 0.005], { edge: 0.006 }));
      // glazed tiles round the opening, no two quite alike
      const glaze = (x: number, y: number, tw: number, th: number) => out.push({ ...tinted(board("ceramic", [tw - 0.003, th - 0.003, 0.012], [x, y, fz + 0.016], { edge: 0.002 }), "#4f7d74"), tone: tone() });
      const rows = 8, th = (oh + tile) / rows, cols = 8, tw = ow / cols;
      for (const x of both) { for (let i = 0; i < rows; i++) glaze(x * (ow + tile) / 2, foot + th * (i + 0.5), tile, th); out.push(board("shadow", [tile, oh + tile, 0.01], [x * (ow + tile) / 2, foot + (oh + tile) / 2, fz + 0.027], { edge: 0 })); }
      for (let i = 0; i < cols; i++) glaze(-ow / 2 + tw * (i + 0.5), foot + oh + tile / 2, tw, tile);
      out.push(board("shadow", [ow, tile, 0.01], [0, foot + oh + tile / 2, fz + 0.027], { edge: 0 }));
      // the firebox: sooty bricks at the back, splayed iron cheeks, a lintel
      for (const x of both) out.push(board("iron", [0.012, oh, 0.27], [x * (ow / 2 - 0.03), foot + oh / 2, 0.08], { edge: 0, rot: [0, x * -0.22, 0] }), board("iron", [tile, oh, 0.012], [x * (ow / 2 + 0.02), foot + oh / 2, fz + 0.04], { edge: 0 }));
      out.push(board("shadow", [ow, 0.01, deep - 0.04], [0, foot + oh + 0.004, mid], { edge: 0 }), board("shadow", [ow, oh, 0.01], [0, foot + oh / 2, back - 0.006], { edge: 0 }));
      for (let r = 0; r < 8; r++) for (let i = 0; i < 4; i++) { const bw = 0.135, x = (i - 1.5) * bw + (r % 2 ? 0.034 : -0.034); out.push({ ...tinted(board("linen", [bw - 0.006, oh / 8 - 0.006, 0.02], [x, foot + (oh / 8) * (r + 0.5), back - 0.02], { edge: 0.002 }), mixed("#553730", "#d9702f", 0.85 * Math.exp(-(x * x) / 0.03 - ((r - 2.5) / 3) ** 2))), tone: tone() }); }
      // a grate with its bars, and logs burning on it
      for (const y of [0.13, 0.185]) out.push(bar("iron", [-0.23, y, -0.04], [0.23, y, -0.04], 0.007, { seg: 8 }));
      for (let i = 0; i < 7; i++) out.push(bar("iron", [-0.21 + i * 0.07, 0.11, 0.13], [-0.21 + i * 0.07, 0.11, -0.04], 0.006, { seg: 6 }), bar("iron", [-0.21 + i * 0.07, 0.11, -0.04], [-0.21 + i * 0.07, 0.195, -0.045], 0.005, { seg: 6 }));
      for (const x of both) { out.push(bar("iron", [x * 0.23, foot, -0.045], [x * 0.23, 0.27, -0.045], 0.009, { seg: 10 }), lathed("brass", [[0, 0], [0.012, 0.003], [0.019, 0.016], [0.013, 0.03], [0, 0.034]], [x * 0.23, 0.268, -0.045], { seg: 14 }), bar("iron", [x * 0.2, foot, 0.13], [x * 0.2, 0.115, 0.13], 0.008, { seg: 8 })); }
      const logs: [V3, V3, number][] = [[[-0.2, 0.152, 0.015], [0.19, 0.15, 0.03], 0.036], [[-0.17, 0.155, 0.1], [0.2, 0.152, 0.09], 0.04], [[-0.15, 0.22, 0.03], [0.14, 0.215, 0.1], 0.033]];
      for (const [a, b, r] of logs) {
        out.push(bar("woodDark", a, b, r, { seg: 12, r2: r * 0.9 }));
        for (const [p, q] of [[a, b], [b, a]] as [V3, V3][]) { const d: V3 = [p[0] + (p[0] - q[0]) * 0.004, p[1], p[2] + (p[2] - q[2]) * 0.004]; out.push(bar("wood", p, d, r * 0.82, { seg: 12 })); }
      }
      for (let i = 0; i < 9; i++) out.push(soft(i % 3 ? "flame" : "iron", [0.05, 0.03, 0.045], [-0.18 + i * 0.045, 0.127, 0.02 + (i % 4) * 0.03], { r: 0.014, puff: 0, n: 2, rot: [0, i, 0.2] }));
      for (const [x, z, r, h, s] of [[-0.15, 0.07, 0.04, 0.15, -0.03], [-0.1, 0.05, 0.05, 0.25, 0.045], [-0.03, 0.08, 0.07, 0.38, -0.05], [0.035, 0.04, 0.055, 0.28, 0.05], [0.085, 0.08, 0.06, 0.33, 0.035], [0.135, 0.05, 0.042, 0.19, -0.035], [0.175, 0.07, 0.03, 0.12, 0.02]] as const) out.push(flame("flame", [x, 0.17, z], r, h, s, false), flame("light", [x, 0.175, z - r * 0.5], r * 0.5, h * 0.45, s * 0.35, false));
      return out;
    },
    spots: () => [{ does: "stand", at: [0.12, 0, -0.68], yaw: Math.PI, hands: [[-0.06, 0.82, -0.335], [0.3, 0.82, -0.335]] }],
  },
  "side-table": {
    bits({ w, far }) {
      const r = w / 2, h = 0.55, seg = far ? 12 : 48, flat = (b: Bit): Bit => ({ ...b, grain: 0 });
      // a round top with a raised lip, three splayed legs, and a small shelf between them
      const out: Bit[] = [flat(lathed("wood", far ? [[0, h - 0.025], [r, h - 0.02], [r, h], [0, h]] : [[0, h - 0.026], [r * 0.86, h - 0.026], [r * 0.97, h - 0.016], [r, h - 0.006], [r - 0.003, h], [r - 0.012, h], [r - 0.018, h - 0.008], [0, h - 0.008]], [0, 0, 0], { seg }))];
      for (let i = 0; i < 3; i++) { const a = Q + (i * Math.PI * 2) / 3, c = Math.cos(a), s = Math.sin(a); out.push(bar("wood", [c * r * 0.86, 0, s * r * 0.86], [c * r * 0.56, h - 0.022, s * r * 0.56], 0.0105, { r2: 0.0175, seg: far ? 4 : 14 })); }
      out.push(flat(lathed("wood", [[0, 0.17], [r * 0.7, 0.17], [r * 0.72, 0.177], [r * 0.7, 0.184], [0, 0.184]], [0, 0, 0], { seg })));
      return out.map((b, i) => (i === out.length - 1 ? { ...b, tone: 0.93 } : b));
    },
    spots: (w) => [{ does: "sit", at: [-w / 2 - 0.34, 0.475, 0], yaw: 0, bring: true, sink: 0.025, hands: [[-w * 0.18, 0.56, -0.08]] }],
  },
  footstool: {
    bits({ w, far }) {
      const d = 0.45, out: Bit[] = [];
      for (const x of both) for (const z of both) out.push(far ? bar("wood", [x * (w / 2 - 0.05), 0, z * (d / 2 - 0.05)], [x * (w / 2 - 0.06), 0.24, z * (d / 2 - 0.06)], 0.014, { r2: 0.022, seg: 4 })
        : lathed("wood", [[0, 0], [0.011, 0], [0.014, 0.012], [0.012, 0.03], [0.02, 0.12], [0.024, 0.165], [0.016, 0.178], [0.026, 0.19], [0.026, 0.2], [0.02, 0.21], [0.02, 0.25]], [x * (w / 2 - 0.055), 0, z * (d / 2 - 0.055)], { seg: 20 }));
      if (far) return [...out, board("cloth", [w, 0.15, d], [0, 0.305, 0], { edge: 0.02 })];
      out.push(soft("cloth", [w - 0.01, 0.085, d - 0.01], [0, 0.272, 0], { r: 0.02, puff: 0, n: 5, tone: 0.94 }), piping(w - 0.008, d - 0.008, [0, 0.312, 0], { r: 0.022 }), piping(w - 0.008, d - 0.008, [0, 0.236, 0], { r: 0.022 }));
      // the top is buttoned down in six places, and the stuffing stands up between them
      const nx = 3, nz = 2, px = (w - 0.06) / nx, pz = (d - 0.06) / nz, dots: [number, number][] = [];
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) dots.push([(i - (nx - 1) / 2) * px, (k - (nz - 1) / 2) * pz]);
      const dip = (x: number, z: number) => dots.reduce((s, [a, b]) => s + Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 0.0016), 0);
      const lift = (x: number, z: number) => 0.088 * Math.max(0, (1 - Math.abs(x / (w / 2)) ** 5) * (1 - Math.abs(z / (d / 2)) ** 5)) ** 0.5 - 0.032 * dip(x, z);
      out.push(shaped("cloth", [w - 0.008, 1, d - 0.008], [0, 0.31, 0], [26, 1, 20], (v: Vector3) => { v.y = v.y > 0 ? lift(v.x, v.z) + 0.002 : 0; }));
      for (const [x, z] of dots) out.push(soft("piping", [0.03, 0.013, 0.03], [x, 0.31 + lift(x, z) + 0.004, z], { r: 0.005, puff: 0.002, n: 3 }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, 0.395, 0], yaw: 0, sink: 0.03 }],
  },
  "wall-shelf": {
    bits(m) {
      const { w, far, rnd } = m, d = 0.22, y = 0.245, t = 0.026, x0 = w / 2 - 0.13, z = d / 2, top = y + t, out: Bit[] = [board("wood", [w, t, d], [0, y + t / 2, 0], { edge: far ? 0 : 0.004 })];
      // iron brackets: a strap down the wall, a strap under the board, a curl between them
      for (const x of both) out.push(board("iron", [0.022, 0.13, 0.005], [x * x0, y - 0.065, z - 0.003], { edge: 0 }), board("iron", [0.022, 0.005, 0.18], [x * x0, y - 0.003, z - 0.09], { edge: 0 }), ...(far ? [] : [bent("iron", [[x * x0, y - 0.112, z - 0.006], [x * x0, y - 0.08, z - 0.03], [x * x0, y - 0.045, z - 0.085], [x * x0, y - 0.006, z - 0.15]], 0.006, { seg: 8, steps: 20 }), ...[0.11, 0.03].map((v) => lathed("brass", [[0.006, 0], [0.005, 0.003], [0, 0.004]], [x * x0, y - v, z - 0.005], { rot: [-Q, 0, 0], seg: 10 }))]));
      const b0 = w * 0.02, pot: V3 = [-w / 2 + 0.14, top, 0.005];
      out.push(...books(b0, w / 2 - 0.06, top, 0.02, 0.25, m));
      if (far) return [...out, tinted(board("enamel", [0.1, 0.09, 0.1], [pot[0], top + 0.045, 0], { edge: 0 }), "#b06a4c"), tinted(board("paint", [0.2, 0.12, 0.15], [pot[0], top + 0.13, 0], { edge: 0 }), "#6b8f5c"), tinted(board("paint", [0.08, 0.26, 0.05], [pot[0] + 0.02, top - 0.136, -0.12], { edge: 0 }), "#5f8257"), tinted(board("ceramic", [0.07, 0.07, 0.07], [-w * 0.1, top + 0.035, 0], { edge: 0 }), "#c9a15c")];
      // a pot whose plant trails over the edge, and a mug
      out.push(tinted(lathed("enamel", [[0, 0], [0.042, 0], [0.058, 0.088], [0.061, 0.088], [0.061, 0.1], [0.053, 0.1], [0.05, 0.085], [0, 0.085]], pot, { seg: 28 }), "#b06a4c"), tinted(lathed("linen", [[0.051, 0.086], [0, 0.09]], pot, { seg: 20 }), "#4a3528"));
      for (let i = 0; i < 12; i++) out.push(leaf([pot[0], pot[1] + 0.085, pot[2]], i * 0.55, 0.1 + rnd() * 0.05, 0.05, 0.09 + rnd() * 0.06, i % 3 ? "#5f8257" : "#86a368", 4));
      for (const [i, dx] of [-0.055, 0.0, 0.06].entries()) {
        const fall = 0.2 + i * 0.05 - (i === 2 ? 0.14 : 0), path: V3[] = [[pot[0] + dx * 0.4, top + 0.09, -0.03], [pot[0] + dx, top + 0.1, -0.08], [pot[0] + dx * 1.2, top + 0.02, -0.125], [pot[0] + dx * 1.4, top - fall * 0.5, -0.122], [pot[0] + dx * 1.1, top - fall, -0.115]];
        out.push(tinted(bent("paint", path, 0.0034, { seg: 4, steps: 18 }), "#5f8257"));
        for (let k = 0; k < 8; k++) { const u = Math.min(1, (k + rnd() * 0.7) / 7), yy = top + 0.05 - (fall + 0.05) * u; out.push(leaf([pot[0] + dx * 1.3, yy, -0.12], -Q + (k % 2 ? 0.95 : -0.95) * (0.6 + rnd() * 0.7), 0.07 - u * 0.02, 0.05 - u * 0.014, 0.018, k % 3 ? "#6b8f5c" : "#86a368", 3)); }
      }
      const cup: V3 = [-w * 0.09, top, -0.01];
      out.push(tinted(lathed("ceramic", [[0, 0], [0.03, 0], [0.037, 0.008], [0.038, 0.078], [0.036, 0.08], [0.034, 0.077], [0.033, 0.012], [0, 0.01]], cup, { seg: 28 }), "#d8b26a"), tinted(bent("ceramic", [[cup[0] - 0.036, top + 0.064, -0.01], [cup[0] - 0.06, top + 0.06, -0.016], [cup[0] - 0.062, top + 0.032, -0.016], [cup[0] - 0.037, top + 0.02, -0.01]], 0.0046, { seg: 8, steps: 18 }), "#d8b26a"));
      return out;
    },
    spots: (w) => [{ does: "stand", at: [-w * 0.09, -1.29, -0.5], yaw: Math.PI, hands: [[-w * 0.09, 0.315, -0.05]] }],
  },
  cushions: {
    bits({ far }) {
      const out: Bit[] = [];
      // a throw folded over and over, its fringe at the front, and two cushions, one leaning on the other
      for (let i = 0; i < (far ? 1 : 4); i++) out.push(far ? board("cloth2", [0.38, 0.085, 0.36], [0.2, 0.0425, 0], { edge: 0.01 }) : soft("cloth2", [0.38 - i * 0.008, 0.0235, 0.36 - i * 0.006], [0.2 + Math.sin(i * 2.1) * 0.005, 0.0118 + i * 0.0215, i * 0.002], { r: 0.0115, puff: 0.003, n: 8, crease: 0.0022, seed: i + 3, tone: 0.94 + (i % 2) * 0.09 }));
      if (!far) {
        out.push(soft("cloth2", [0.376, 0.088, 0.03], [0.2, 0.044, 0.172], { r: 0.014, puff: 0.002, n: 5 })); // the fold, at the back
        for (let i = 0; i < 26; i++) { const x = 0.022 + i * 0.0143, s = Math.sin(i * 7.3); out.push(tinted(bent("linen", [[x, 0.08, -0.172], [x, 0.074, -0.187], [x + s * 0.004, 0.045, -0.191], [x + s * 0.008, 0.014, -0.189]], 0.0026, { seg: 4, steps: 7, r2: 0.0034 }), "#e6d9bd")); }
      }
      out.push(...pillow("cloth", 0.48, 0.17, [-0.16, 0.252, 0.1], [0.3, 0.12, 0.04], far), ...pillow("linen", 0.36, 0.14, [-0.06, 0.192, -0.075], [0.44, -0.2, -0.07], far));
      return out;
    },
    spots: () => [{ does: "stand", at: [-0.1, -0.43, -0.62], yaw: Math.PI, hands: [[-0.28, 0.43, 0.1], [0.1, 0.33, 0.0]] }],
  },
  beanbag: {
    bits({ w, far }) {
      const r = w / 2, n = far ? 4 : 18, seams = 6;
      const at = (v: Vector3) => {
        v.normalize(); const a = Math.atan2(v.z, v.x), up = (v.y + 1) / 2, back = 0.5 + 0.5 * Math.sin(a), flat = Math.hypot(v.x, v.z);
        // high behind, low in front, hollowed where you sit
        const tall = 0.36 + 0.36 * back ** 1.4 * Math.min(1, flat * 1.7), seat = 0.1 * Math.exp(-((v.x * r) ** 2 / 0.05 + (v.z * r - 0.02) ** 2 / 0.035)) * Math.max(0, v.y);
        const seam = far ? 0 : 0.014 * Math.exp(-(Math.sin((a * seams) / 2) ** 2) / 0.006) * flat, puff = far ? 0 : 0.008 * Math.sin(a * 5 + up * 9) * (1 - up) + 0.006 * Math.sin(a * 11 - up * 6);
        const out = flat ** 0.62 * r * (1 - 0.1 * up) - (seam + puff) * flat;
        v.set(Math.cos(a) * out, Math.max(0, up ** 0.8 * tall - seat), Math.sin(a) * out * 0.98);
      };
      const out: Bit[] = [shaped("cloth", [2, 2, 2], [0, 0, 0], [n, n, n], (v) => at(v))];
      if (far) return out;
      for (let k = 0; k < seams; k++) {
        const a = (k / seams) * Math.PI * 2, path = Array.from({ length: 13 }, (_, i): V3 => { const e = -0.9 + (i / 12) * 2.35, v = new Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); at(v); return [v.x * 1.006, v.y + 0.003, v.z * 1.006]; });
        out.push(bent("piping", path, 0.0045, { seg: 4, steps: 30 }));
      }
      out.push(lathed("piping", [[0.05, 0], [0.045, 0.008], [0, 0.012]], [0, 0.535, 0.2], { seg: 20, rot: [-0.55, 0, 0] }));
      out.push(bent("piping", [[-0.06, 0.6, 0.27], [-0.055, 0.7, 0.33], [0, 0.735, 0.35], [0.055, 0.7, 0.33], [0.06, 0.6, 0.27]], 0.011, { seg: 8, steps: 20 }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, 0.3, 0.05], yaw: 0, lean: 0.42, sink: 0.05 }],
  },
  "desk-lamp": {
    bits({ far }) {
      const seg = far ? 8 : 36, foot: V3 = [0, 0.03, 0.13], elbow: V3 = [0, 0.3, 0.2], [hx, hy, hz] = HOOD, neck: V3 = [hx, hy + 0.055, hz + 0.035], out: Bit[] = [lathed("iron", [[0, 0], [0.078, 0], [0.08, 0.006], [0.074, 0.018], [0.02, 0.026], [0, 0.026]], [0, 0, 0.13], { seg })];
      if (far) out.push(bar("enamel", foot, elbow, 0.012, { seg: 4 }), bar("enamel", elbow, neck, 0.012, { seg: 4 }));
      else {
        // two arms of paired rods, sprung, with a brass knuckle at each joint
        for (const [a, b] of [[foot, elbow], [elbow, neck]] as const) for (const x of both) out.push(bar("enamel", [x * 0.011, a[1], a[2]], [x * 0.011, b[1], b[2]], 0.0042, { seg: 10 }));
        for (const p of [foot, elbow, neck]) out.push(bar("brass", [-0.019, p[1], p[2]], [0.019, p[1], p[2]], 0.0095, { seg: 16 }));
        const coil: V3[] = Array.from({ length: 41 }, (_, i) => { const u = i / 40, a = u * Math.PI * 20; return [Math.cos(a) * 0.0055, foot[1] + (elbow[1] - foot[1]) * (0.1 + u * 0.3) + Math.sin(a) * 0.0015, foot[2] + (elbow[2] - foot[2]) * (0.1 + u * 0.3) + Math.sin(a) * 0.0055]; });
        out.push(bent("steel", coil, 0.0011, { seg: 4, steps: 120 }), bar("iron", [0, 0.02, 0.13], [0, 0.034, 0.13], 0.014, { seg: 16 }));
      }
      const head = (b: Bit) => put(b, HOOD, [TILT, 0, 0]);
      out.push(head(lathed("enamel", [[0.072, -0.05], [0.07, -0.035], [0.055, 0.015], [0.034, 0.045], [0.026, 0.05], [0.025, 0.082], [0.018, 0.088], [0, 0.088]], [0, 0, 0], { seg })), head(lathed("ceramic", [[0.022, 0.044], [0.052, 0.013], [0.067, -0.036], [0.07, -0.05]], [0, 0, 0], { seg })), head(lathed("light", [[0, -0.038], [0.02, -0.03], [0.028, -0.01], [0.02, 0.014], [0.012, 0.03]], [0, 0, 0], { seg: far ? 6 : 20 })));
      if (!far) out.push(head(ring("brass", 0.0715, 0.0018, [0, -0.05, 0], { seg: 36, tube: 5 })), head(bar("brass", [0, 0.088, 0], [0, 0.098, 0], 0.005, { seg: 10 })));
      return out;
    },
    spots: () => [{ does: "sit", at: [0.1, -0.265, -0.56], yaw: Math.PI, bring: true, sink: 0.025, hands: [[0, 0.5, -0.1]] }],
  },
  "reading-chair": {
    bits({ w, far }) {
      const inner = w - 0.28, out: Bit[] = [], n = far ? 2 : 8, tip = 0.19;
      for (const x of both) for (const z of both) out.push(bar("wood", [x * (w / 2 - 0.07), 0, z < 0 ? -0.33 : 0.37], [x * (w / 2 - 0.1), 0.19, z < 0 ? -0.3 : 0.27], 0.013, { r2: 0.023, seg: far ? 4 : 14 }));
      out.push(soft("cloth", [w - 0.06, 0.17, 0.68], [0, 0.25, -0.01], { r: 0.03, puff: 0, n: far ? 1 : 5, tone: 0.94 }));
      // the back, tall and hollowed a little, its top corners round
      const back = (z: number, t: number, bw: number, h: number, tone: number): Bit => ({ ...put(shaped("cloth", [bw, h, t], [0, 0, 0], far ? [2, 3, 1] : [12, 16, 3], (v) => {
        const a = v.x / (bw / 2), b = v.y / (h / 2), edge = (1 - 0.55 * a ** 6) * (1 - 0.5 * Math.abs(b) ** 8);
        v.z = v.z * edge + 0.035 * (1 - a * a) - 0.02 * Math.exp(-((b + 0.25) ** 2) / 0.1); v.y -= b > 0 ? 0.07 * a ** 4 * b : 0;
      }), [0, 0.3 + h / 2, z], [tip, 0, 0]), tone });
      out.push(back(0.29, 0.13, inner + 0.08, 0.76, 0.96));
      for (const x of both) {
        // a rolled arm on its panel, and a wing growing up out of it to keep the draught off
        out.push(soft("cloth", [0.1, 0.33, 0.6], [x * (w / 2 - 0.085), 0.44, -0.04], { r: 0.035, puff: 0.006, n: far ? 1 : 5, tone: 0.97 }), soft("cloth", [0.14, 0.11, 0.64], [x * (w / 2 - 0.075), 0.6, -0.05], { r: 0.053, puff: 0.006, n }));
        out.push(shaped("cloth", [0.075, 0.46, 0.3], [x * (inner / 2 + 0.035), 0.83, 0.2], far ? [1, 2, 2] : [3, 12, 10], (v) => {
          const u = v.y / 0.46 + 0.5, f = 0.5 - v.z / 0.3, reach = 0.42 + 0.58 * Math.sin(Math.PI * Math.min(1, 0.22 + u * 0.82)) ** 0.8;
          const e = 1 - 0.6 * (2 * f - 1) ** 6; v.z = 0.15 - f * 0.3 * reach + (u - 0.5) * 0.46 * Math.tan(tip); v.x = v.x * e * (1 - 0.35 * (2 * u - 1) ** 8) + x * 0.045 * f * f; v.y -= 0.05 * f * f * u;
        }));
        if (!far) out.push(piping(0.1, 0.1, [x * (w / 2 - 0.075), 0.6, -0.367], { r: 0.045, rot: [Q, 0, 0], thick: 0.004 }));
      }
      out.push(soft("cloth", [inner - 0.01, 0.14, 0.58], [0, 0.385, -0.075], { r: 0.045, puff: 0.026, n, rot: [-0.05, 0, 0], tone: 1.04 }));
      if (!far) {
        out.push(piping(inner - 0.012, 0.578, [0, 0.43, -0.075], { r: 0.05, rot: [-0.05, 0, 0] }), piping(inner - 0.012, 0.578, [0, 0.34, -0.075], { r: 0.05, rot: [-0.05, 0, 0] }));
        for (const [x, y] of [[-0.13, 0.13], [0, 0.13], [0.13, 0.13], [-0.065, 0.01], [0.065, 0.01]] as const) {
          const a = x / ((inner + 0.08) / 2), face = -0.065 * (1 - 0.55 * a ** 6) + 0.035 * (1 - a * a) - 0.02 * Math.exp(-((y / 0.38 + 0.25) ** 2) / 0.1);
          out.push(put(soft("piping", [0.024, 0.024, 0.012], [x, y, face - 0.002], { r: 0.006, puff: 0.002, n: 3 }), [0, 0.68, 0.29], [tip, 0, 0]));
        }
      }
      return out;
    },
    spots: (w) => [{ does: "sit", at: [0, 0.445, 0.1], yaw: 0, lean: 0.19, sink: 0.045, hands: both.map((x): V3 => [x * (w / 2 - 0.075), 0.66, -0.27]) }],
  },
  "book-open": {
    bits({ far }) {
      const W = 0.3, H = 0.215, out: Bit[] = [board("cloth", [W, 0.003, H], [0, 0.0015, 0], { edge: 0 })];
      /** How high the open page is, `u` of the way from the spine to its edge. */
      const rise = (u: number) => 0.011 + 0.019 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.14)) ** 0.7 * (1 - 0.35 * u);
      const len = W / 2 - 0.006;
      for (const x of both) out.push(shaped("linen", [1, 1, H - 0.01], [0, 0, 0], [far ? 4 : 18, 1, 1], (v) => { const u = v.x + 0.5; v.y = v.y > 0 ? rise(u) : 0.0032; v.x = x * u * len; }));
      // shaped() turns one side inside out when it is mirrored: put its faces right
      const left = out[1]!, p = left.geo.getAttribute("position"), nn = left.geo.getAttribute("normal"), swap = (a: typeof p, i: number, j: number) => { for (let k = 0; k < 3; k++) { const t = a.getComponent(i, k); a.setComponent(i, k, a.getComponent(j, k)); a.setComponent(j, k, t); } };
      for (let i = 0; i < p.count; i += 3) { swap(p, i, i + 1); swap(nn, i, i + 1); } for (let i = 0; i < nn.count; i++) for (let k = 0; k < 3; k++) nn.setComponent(i, k, -nn.getComponent(i, k));
      // what is printed lies on the page's curve
      const ink = (x: -1 | 1, u0: number, u1: number, z: number, dz: number, tint: string) => { const cut = Math.max(1, Math.ceil((u1 - u0) * (far ? 3 : 10))); for (let i = 0; i < cut; i++) {
        const a = u0 + ((u1 - u0) * i) / cut, b = u0 + ((u1 - u0) * (i + 1)) / cut, m = (a + b) / 2, run = (b - a) * len;
        out.push(tinted(board("print", [Math.hypot(run, rise(b) - rise(a)) * 1.02, 0.0004, dz], [x * m * len, (rise(a) + rise(b)) / 2 + 0.0004, z], { edge: 0, rot: [0, 0, x * Math.atan2(rise(b) - rise(a), run)] }), tint)); } };
      ink(-1, 0.16, 0.86, 0.03, 0.105, "#8fb0a6"); ink(-1, 0.16, 0.86, -0.008, 0.03, "#6b8f5c"); ink(-1, 0.56, 0.7, 0.055, 0.02, "#f0d28c"); ink(-1, 0.3, 0.44, 0.018, 0.034, "#a9674a");
      if (far) { ink(1, 0.16, 0.86, 0, 0.15, "#b5ab98"); return out; }
      ink(1, 0.16, 0.24, 0.075, 0.016, "#a9674a"); ink(1, 0.28, 0.86, 0.079, 0.0017, "#8a8174"); ink(1, 0.28, 0.86, 0.071, 0.0017, "#8a8174");
      for (let i = 0; i < 17; i++) ink(1, 0.16, i === 7 || i === 16 ? 0.5 : 0.82 + (i % 3) * 0.02, 0.061 - i * 0.0083, 0.0017, "#8a8174");
      for (let i = 0; i < 4; i++) ink(-1, 0.16, i === 3 ? 0.5 : 0.84, -0.041 - i * 0.0083, 0.0017, "#8a8174");
      out.push(tinted(bent("linen", [[0.002, 0.0155, 0.1], [0.002, 0.0152, 0], [0.003, 0.0155, -0.1], [0.008, 0.004, -0.114], [0.014, 0.002, -0.135]], 0.0016, { seg: 5, steps: 18 }), "#9c3f34"));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, -0.265, -0.44], yaw: Math.PI, bring: true, sink: 0.025, hands: both.map((x): V3 => [x * 0.13, 0.03, -0.06]) }],
  },
  "acoustic-guitar": {
    bits({ far }) {
      const L = 0.49, D = 0.1, zf = -D / 2, n = far ? 9 : 40, out: Bit[] = [], all = (b: Bit) => out.push(b);
      // y runs up from its foot; the sides of the outline are the same curve, one each way
      const shape = (k: number): [number, number][] => { const side = Array.from({ length: n + 1 }, (_, i): [number, number] => { const u = (1 - Math.cos((i / n) * Math.PI)) / 2; return [hips(u) * k, L / 2 + (u - 0.5) * L * (k + (1 - k) * 0.3)]; }); return [...side, ...side.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])]; };
      all(plate("woodDark", shape(1), D, [0, 0, 0], { edge: far ? 0 : 0.003 })); all(tinted({ ...plate("wood", shape(0.975), 0.004, [0, 0, zf - 0.002]), grain: 1 }, "#ffe3b4"));
      const hole = 0.325, neckTop = 0.845, fb = (y: number) => 0.0285 - (y - 0.36) * 0.0135;
      all(lathed("shadow", [[0.047, 0], [0, 0.0006]], [0, hole, zf - 0.0042], { rot: [-Q, 0, 0], seg: far ? 10 : 36 }));
      all(shaped("woodDark", [1, neckTop - L + 0.02, 0.024], [0, (neckTop + L) / 2, zf + 0.004], [far ? 1 : 6, 4, far ? 1 : 3], (v) => { const y = v.y + (neckTop + L) / 2, a = v.x * 2; v.x = a * fb(y) * 0.97; if (v.z > 0) v.z *= Math.sqrt(Math.max(0.04, 1 - a * a)) * 1.3; }));
      all(shaped("iron", [1, neckTop - 0.365, 0.006], [0, (neckTop + 0.365) / 2, zf - 0.008], [1, 1, 1], (v) => { v.x *= 2 * fb(v.y + (neckTop + 0.365) / 2); }));
      all(plate("woodDark", [[-0.024, neckTop - 0.005], [0.024, neckTop - 0.005], [0.034, neckTop + 0.03], [0.037, 1], [0.02, 1.014], [0, 1.006], [-0.02, 1.014], [-0.037, 1], [-0.034, neckTop + 0.03]], 0.015, [0, 0, zf + 0.004], { edge: far ? 0 : 0.0015 }));
      all(board("woodDark", [0.155, 0.032, 0.008], [0, 0.155, zf - 0.007], { edge: far ? 0 : 0.003, tone: 0.55 }));
      if (!far) {
        for (const [R, r, slot] of [[0.052, 0.0016, "iron"], [0.057, 0.0022, "ceramic"], [0.062, 0.0016, "iron"]] as const) all(ring(slot, R, r, [0, hole, zf - 0.0038], { rot: [0, 0, 0], seg: 48, tube: 4 }));
        const edge: V3[] = shape(1).map(([x, y]) => [x * 0.985, y, zf - 0.0012]); all(bent("ceramic", edge, 0.0022, { seg: 4, steps: 130, closed: true }));
        // a pick guard, the frets closing up as they climb, and dots to find your place by
        all(plate("iron", [[0.05, 0.3], [0.058, 0.33], [0.072, 0.335], [0.1, 0.27], [0.112, 0.215], [0.085, 0.22], [0.058, 0.265]].map(([x = 0, y = 0]): [number, number] => [-x, y]), 0.0012, [0, 0, zf - 0.0046]));
        const scale = neckTop - 0.158; for (let i = 1; i <= 18; i++) { const y = 0.158 + scale * 2 ** (-i / 12); if (y > 0.37) all(board("brass", [fb(y) * 2 - 0.001, 0.0016, 0.0016], [0, y, zf - 0.0115], { edge: 0 })); if ([3, 5, 7, 9].includes(i)) all(lathed("ceramic", [[0.0032, 0], [0, 0.0003]], [0, y + 0.012, zf - 0.0111], { rot: [-Q, 0, 0], seg: 12 })); }
        all(board("ceramic", [0.046, 0.005, 0.006], [0, neckTop, zf - 0.011], { edge: 0.001 })); all(board("ceramic", [0.078, 0.003, 0.006], [0, 0.16, zf - 0.0115], { edge: 0.0008 }));
        for (let i = 0; i < 6; i++) {
          const s = (i - 2.5) / 2.5, side = i < 3 ? -1 : 1, peg = 0.885 + (i < 3 ? i : 5 - i) * 0.042, px = side * 0.02;
          all(bar(i < 3 ? "brass" : "steel", [s * 0.029, 0.16, zf - 0.0152], [s * 0.019, neckTop, zf - 0.0142], 0.0006, { seg: 4 })); all(bar(i < 3 ? "brass" : "steel", [s * 0.019, neckTop, zf - 0.0142], [px, peg, zf - 0.009], 0.0006, { seg: 4 }));
          all(bar("chrome", [px, peg, zf - 0.003], [px, peg, zf - 0.012], 0.0036, { seg: 10 })); all(bar("chrome", [side * 0.03, peg, zf + 0.006], [side * 0.05, peg, zf + 0.006], 0.0025, { seg: 8 })); all(soft("ceramic", [0.011, 0.018, 0.007], [side * 0.054, peg, zf + 0.006], { r: 0.0034, puff: 0.001, n: 3 }));
          all(lathed("ceramic", [[0.0034, 0], [0.003, 0.002], [0, 0.003]], [s * 0.029, 0.148, zf - 0.011], { rot: [-Q, 0, 0], seg: 10 }));
        }
        all(plate("woodDark", [[-0.03, L - 0.055], [0.03, L - 0.055], [0.027, L + 0.01], [-0.027, L + 0.01]], 0.05, [0, 0, zf + 0.03], { edge: 0.003 }));
      }
      // it leans back against whatever is behind it, on the back edge of its foot
      return out.map((b) => { b.geo.translate(0, 0, zf); return put(b, [0, 0, 0.0], [0.17, 0, 0]); });
    },
    spots: () => [{ does: "stand", at: [0.12, 0, -0.46], yaw: Math.PI, hands: [[0, 0.74, 0.02]] }],
  },
} satisfies Record<string, Thing>;
