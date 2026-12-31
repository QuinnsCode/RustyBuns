// The kitchen's things past the fridge, the cooker and the sink (home.ts builds them; home-list.ts is the whole list).
// What stands on a worktop counts its spots from the worktop, so the floor is 0.91 m under it.
import { both, cupboards, front, Q, type Spot, type Thing } from "./home-kit.ts";
import { bar, bent, board, cast, lathed, ring, soft, tinted, type Bit, type V3 } from "./home-look.ts";

const TOP = 0.91, SLAB = 0.035;
/** Someone at the worktop with their hands here. */
const at = (...hands: V3[]): Spot[] => [{ does: "stand", at: [0, -TOP, -0.55], yaw: Math.PI, hands }];
const feet = (w: number, d: number, r = 0.012): Bit[] => both.flatMap((x) => both.map((z) => bar("rubber", [x * w / 2, 0, z * d / 2], [x * w / 2, 0.012, z * d / 2], r, { seg: 8 })));

export const KITCHEN = {
  counter: {
    bits: ({ w, far }) => [...cupboards(w, 0.6, TOP - SLAB, far, true), board("stone", [w, SLAB, 0.615], [0, TOP - SLAB / 2, -0.0075], { edge: far ? 0 : 0.004 })],
    spots: () => [{ does: "stand", at: [0, 0, -0.58], yaw: Math.PI, hands: [[-0.15, TOP + 0.02, -0.12], [0.12, TOP + 0.04, -0.12]] }],
  },
  "wall-cupboard": {
    bits({ w, far }) {
      const h = 0.7, d = 0.32, n = Math.max(1, Math.round(w / 0.45)), fw = w / n, out: Bit[] = [board("paint", [w, h, d - 0.022], [0, h / 2, 0.011], { edge: far ? 0 : 0.002, tone: 0.97 })];
      for (let i = 0; i < n; i++) out.push(...front(fw - 0.005, h - 0.005, [-w / 2 + fw * (i + 0.5), h / 2, -d / 2 + 0.01], far, "low", i % 2 ? -1 : 1));
      return out;
    },
    spots: (w) => { const n = Math.max(1, Math.round(w / 0.45)); return [{ does: "stand", at: [0, -1.42, -0.75], yaw: Math.PI, hands: [[-w / 2 + w / n - 0.035, 0.14, -0.19]] }]; },
  },
  "cooker-hood": {
    bits({ w, far }) {
      const d = 0.45, out: Bit[] = [board("steel", [w, 0.045, d], [0, 0.0225, 0], { edge: far ? 0 : 0.003 }), board("enamel", [0.24, 0.52, 0.22], [0, 0.54, d / 2 - 0.11], { edge: far ? 0 : 0.003 })];
      // the slope from the wide canopy in to the flue
      const g = cast("enamel", [[0.045, w / 2, d / 2, 0], [0.29, 0.12, 0.11, d / 2 - 0.11]], { seg: 4, square: 60 });
      g.geo.computeVertexNormals(); out.push(g);
      if (far) return out;
      out.push(board("shadow", [w - 0.05, 0.004, d - 0.05], [0, 0.001, 0], { edge: 0 }));
      for (const x of both) out.push(board("light", [0.07, 0.004, 0.07], [x * w * 0.3, 0, -0.12], { edge: 0 }));
      for (let i = 0; i < 3; i++) out.push(lathed("iron", [[0.008, 0], [0.008, 0.004], [0, 0.005]], [-0.04 + i * 0.04, 0.0225, -d / 2], { rot: [-Q, 0, 0], seg: 10 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, -1.6, -0.75], yaw: Math.PI, hands: [[0, 0.02, -0.23]] }],
  },
  "kitchen-island": {
    bits({ w, far, tone }) {
      const body = 0.54, d = 0.88, out = cupboards(w - 0.06, body, TOP - 0.04, far, true);
      // the cupboards stand to the cook's side; the top runs on past them for the stools
      for (const b of out) b.geo.translate(0, 0, -(d - body) / 2 + 0.02);
      const n = far ? 1 : 6, pw = d / n;
      for (let i = 0; i < n; i++) out.push(board("wood", [w, 0.04, pw - (far ? 0 : 0.0012)], [0, TOP - 0.02, -d / 2 + pw * (i + 0.5)], { edge: far ? 0 : 0.003, tone: tone() }));
      if (!far) for (const x of both) out.push(board("wood", [0.04, 0.3, 0.03], [x * w * 0.3, TOP - 0.19, 0.135], { edge: 0.003 }), board("wood", [0.04, 0.03, 0.26], [x * w * 0.3, TOP - 0.055, 0.25], { edge: 0.003 }), board("wood", [0.034, 0.03, 0.3], [x * w * 0.3, TOP - 0.17, 0.235], { edge: 0.003, rot: [-0.8, 0, 0] }));
      return out;
    },
    spots(w) {
      const n = Math.max(2, Math.floor((w - 0.1) / 0.55));
      return [{ does: "stand", at: [0, 0, -0.72], yaw: Math.PI, hands: [[-0.15, TOP + 0.02, -0.25], [0.12, TOP + 0.04, -0.25]] },
        ...Array.from({ length: n }, (_, i): Spot => { const x = ((i + 0.5) / n - 0.5) * (w - 0.1); return { does: "sit", at: [x, 0.66, 0.6], yaw: 0, bring: true, feet: [0.24, 0.24], hands: both.map((k): V3 => [x + k * 0.15, TOP + 0.01, 0.3]) }; })];
    },
  },
  "bar-stool": {
    bits({ far }) {
      const h = 0.66, seg = far ? 4 : 10, out: Bit[] = [];
      for (const x of both) for (const z of both) out.push(bar("wood", [x * 0.17, 0, z * 0.17], [x * 0.105, h - 0.025, z * 0.105], 0.012, { r2: 0.018, seg }));
      // a seat turned with a dip in it, and a ring of steel for the heels
      out.push(lathed("wood", [[0, 0], [0.15, 0], [0.172, 0.012], [0.175, 0.024], [0.166, 0.034], [0.1, 0.028], [0, 0.024]], [0, h - 0.026, 0], { seg: far ? 8 : 28 }));
      out.push(ring("chrome", 0.205, 0.008, [0, 0.23, 0], { seg: far ? 8 : 32, tube: far ? 3 : 7 }));
      return out;
    },
    spots: () => [{ does: "sit", at: [0, 0.66, 0], yaw: 0, feet: [0.24, 0.24] }, { does: "stand", at: [0, 0, 0.5], yaw: 0, hands: both.map((x): V3 => [x * 0.15, 0.66, 0.03]) }],
  },
  pans: {
    bits({ far }) {
      const seg = far ? 8 : 28, z = 0.09, fx = -0.145, sx = 0.155, out: Bit[] = [];
      out.push(lathed("iron", [[0, 0], [0.095, 0], [0.13, 0.038], [0.127, 0.04], [0.093, 0.005], [0, 0.005]], [fx, 0, z], { seg }), lathed("enamel", [[0, 0], [0.095, 0], [0.1, 0.006], [0.1, 0.105], [0.103, 0.108], [0.09, 0.112], [0, 0.124]], [sx, 0, z], { seg }));
      out.push(bar("iron", [fx, 0.034, z - 0.13], [fx, 0.062, -0.21], 0.0095, { seg: far ? 4 : 8, r2: 0.012 }), bar("iron", [sx, 0.086, z - 0.095], [sx, 0.1, -0.17], 0.0085, { seg: far ? 4 : 8, r2: 0.0105 }));
      if (!far) out.push(lathed("iron", [[0.007, 0], [0.007, 0.01], [0.017, 0.016], [0.016, 0.026], [0, 0.029]], [sx, 0.122, z], { seg: 14 }), bar("steel", [fx, 0.029, z - 0.12], [fx, 0.038, z - 0.146], 0.012, { seg: 10 }), bar("steel", [sx, 0.085, z - 0.097], [sx, 0.088, z - 0.122], 0.011, { seg: 10 }), ring("steel", 0.1015, 0.0025, [sx, 0.106, z], { seg: 28, tube: 5 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, -TOP - 0.035, -0.62], yaw: Math.PI, hands: [[-0.145, 0.06, -0.18], [0.155, 0.1, -0.14]] }],
  },
  kettle: {
    bits({ far }) {
      const seg = far ? 8 : 28, x = 0.015, out: Bit[] = [lathed("enamel", [[0, 0], [0.078, 0], [0.09, 0.01], [0.092, 0.03], [0.084, 0.075], [0.062, 0.115], [0.04, 0.13], [0, 0.133]], [x, 0, 0], { seg })];
      out.push(...far ? [bar("enamel", [x - 0.07, 0.05, 0], [x - 0.137, 0.118, 0], 0.021, { seg: 4, r2: 0.0105 })] : [bar("enamel", [x - 0.07, 0.045, 0], [x - 0.108, 0.07, 0], 0.023, { seg: 14, r2: 0.0165 }), bar("enamel", [x - 0.108, 0.07, 0], [x - 0.128, 0.105, 0], 0.0165, { seg: 14, r2: 0.0125 }), bar("enamel", [x - 0.128, 0.105, 0], [x - 0.14, 0.122, 0], 0.0125, { seg: 14, r2: 0.0105 }), bar("steel", [x - 0.1375, 0.1185, 0], [x - 0.141, 0.1235, 0], 0.0122, { seg: 14 })]);
      const loop: V3[] = [[x + 0.056, 0.11, 0], [x + 0.074, 0.17, 0], [x + 0.05, 0.215, 0], [x, 0.228, 0], [x - 0.05, 0.215, 0], [x - 0.07, 0.165, 0], [x - 0.056, 0.11, 0]];
      out.push(bent("steel", loop, 0.005, { seg: far ? 3 : 6, steps: far ? 6 : 28 }));
      if (!far) out.push(bent("woodDark", [[x + 0.042, 0.219, 0], [x, 0.229, 0], [x - 0.042, 0.219, 0]], 0.0115, { seg: 9, steps: 12 }), ...both.flatMap((s) => [bar("steel", [x + s * 0.0405, 0.2195, 0], [x + s * 0.0475, 0.2165, 0], 0.0125, { seg: 10 }), bar("steel", [x + s * 0.048, 0.108, 0], [x + s * 0.0585, 0.116, 0], 0.012, { seg: 10 })]), lathed("iron", [[0.006, 0], [0.006, 0.008], [0.013, 0.013], [0.012, 0.022], [0, 0.025]], [x, 0.132, 0], { seg: 12 }), ring("steel", 0.0435, 0.002, [x, 0.1285, 0], { seg: 24, tube: 4 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, -TOP - 0.035, -0.6], yaw: Math.PI, hands: [[0.015, 0.23, 0]] }],
  },
  toaster: {
    bits({ far }) {
      if (far) return [board("enamel", [0.28, 0.17, 0.16], [0, 0.095, 0], { edge: 0 }), board("shadow", [0.2, 0.004, 0.08], [0, 0.181, 0], { edge: 0 })];
      const out: Bit[] = [soft("enamel", [0.28, 0.172, 0.165], [0, 0.1, 0], { r: 0.036, puff: 0.006, n: 7 }), ...feet(0.2, 0.1, 0.017)];
      for (const z of both) out.push(board("steel", [0.21, 0.004, 0.044], [0, 0.19, z * 0.034], { edge: 0.001 }), board("shadow", [0.19, 0.003, 0.028], [0, 0.192, z * 0.034], { edge: 0 }), tinted(soft("paint", [0.13, 0.05, 0.015], [0, 0.185, z * 0.034], { r: 0.006, puff: 0.001, n: 3 }), "#a8713a"), tinted(board("paint", [0.114, 0.04, 0.0162], [0, 0.182, z * 0.034], { edge: 0.001 }), "#efd3a0"));
      out.push(board("shadow", [0.003, 0.09, 0.01], [0.141, 0.11, 0], { edge: 0 }), board("iron", [0.024, 0.014, 0.036], [0.15, 0.14, 0], { edge: 0.004 }), lathed("iron", [[0.014, 0], [0.012, 0.012], [0, 0.013]], [0.14, 0.05, 0], { rot: [0, 0, -Q], seg: 14 }));
      return out;
    },
    spots: () => at([0.15, 0.15, 0]),
  },
  "coffee-maker": {
    bits({ far }) {
      const e = far ? 0 : 0.008, z = -0.045, out: Bit[] = [board("iron", [0.2, 0.035, 0.29], [0, 0.0175, 0], { edge: e }), board("iron", [0.2, 0.31, 0.1], [0, 0.19, 0.095], { edge: e }), board("iron", [0.2, 0.095, 0.27], [0, 0.305, 0.01], { edge: e })];
      if (far) return [...out, board("steel", [0.17, 0.05, 0.006], [0, 0.315, -0.126], { edge: 0 }), board("darkGlass", [0.13, 0.14, 0.13], [0, 0.11, z], { edge: 0 })];
      // the jug: coffee inside clear glass, a lid, a handle toward you
      out.push(tinted(lathed("paint", [[0, 0.002], [0.058, 0.002], [0.066, 0.03], [0.062, 0.075], [0, 0.076]], [0, 0.04, z], { seg: 22 }), "#3a1f12"), lathed("glass", [[0, 0], [0.061, 0], [0.069, 0.03], [0.064, 0.085], [0.047, 0.125], [0.05, 0.135]], [0, 0.04, z], { seg: 24 }), lathed("iron", [[0.05, 0], [0.05, 0.01], [0.03, 0.017], [0, 0.017]], [0, 0.173, z], { seg: 20 }), lathed("steel", [[0.066, 0], [0.066, 0.004], [0, 0.005]], [0, 0.035, z], { seg: 24 }));
      out.push(bent("iron", [[0, 0.168, z - 0.045], [0, 0.168, z - 0.088], [0, 0.13, z - 0.102], [0, 0.085, z - 0.09], [0, 0.07, z - 0.062]], 0.0075, { seg: 7, steps: 18 }));
      out.push(lathed("iron", [[0.052, 0], [0.06, 0.05], [0, 0.05]], [0, 0.212, z], { seg: 20 }), board("steel", [0.17, 0.05, 0.004], [0, 0.315, -0.126], { edge: 0.001 }), board("glass", [0.03, 0.17, 0.004], [0.06, 0.2, 0.046], { edge: 0 }), board("steel", [0.004, 0.27, 0.09], [-0.1005, 0.19, 0.095], { edge: 0.001 }), board("steel", [0.004, 0.27, 0.09], [0.1005, 0.19, 0.095], { edge: 0.001 }), board("light", [0.014, 0.008, 0.003], [0.07, 0.0175, -0.146], { edge: 0 }), board("steel", [0.026, 0.016, 0.004], [0.035, 0.0175, -0.146], { edge: 0.001 }));
      return out;
    },
    spots: () => at([0, 0.13, -0.15], [0.035, 0.018, -0.15]),
  },
  microwave: {
    bits({ far }) {
      const w = 0.48, h = 0.27, d = 0.34, z = -d / 2, out: Bit[] = [board("enamel", [w, h - 0.012, d], [0, 0.012 + (h - 0.012) / 2, 0], { edge: far ? 0 : 0.008 }), board("darkGlass", [0.25, 0.15, 0.004], [0.075, h / 2 + 0.006, z - 0.017], { edge: 0 })];
      out.push(board("enamel", [0.335, h - 0.03, 0.016], [0.066, h / 2 + 0.006, z - 0.008], { edge: far ? 0 : 0.005, tone: 1.04 }));
      if (far) return [...out, board("iron", [w - 0.06, 0.012, d - 0.06], [0, 0.006, 0], { edge: 0 })];
      // the plate seen in the window's light, the handle, a clock over two dials
      out.push(tinted(board("light", [0.17, 0.004, 0.001], [0.075, 0.098, z - 0.0195], { edge: 0 }), "#8a6a40"), tinted(board("light", [0.23, 0.003, 0.001], [0.075, 0.208, z - 0.0195], { edge: 0 }), "#5a4630"));
      out.push(...feet(w - 0.08, d - 0.08), bar("steel", [-0.078, 0.06, z - 0.042], [-0.078, h - 0.045, z - 0.042], 0.007, { seg: 10 }), board("shadow", [0.003, h - 0.03, 0.002], [-0.106, h / 2 + 0.006, z - 0.0005], { edge: 0 }));
      for (const y of [0.075, h - 0.06]) out.push(bar("steel", [-0.078, y, z - 0.014], [-0.078, y, z - 0.042], 0.005, { seg: 7 }));
      out.push(board("iron", [0.09, 0.035, 0.003], [-0.172, h - 0.045, z - 0.001], { edge: 0 }), board("light", [0.05, 0.015, 0.003], [-0.172, h - 0.045, z - 0.0025], { edge: 0 }));
      for (const y of [0.155, 0.085]) out.push(lathed("steel", [[0.025, 0], [0.025, 0.008], [0.023, 0.011], [0, 0.011]], [-0.172, y, z], { rot: [-Q, 0, 0], seg: 20 }), board("iron", [0.003, 0.018, 0.002], [-0.172, y + 0.012, z - 0.0115], { edge: 0 }));
      for (let i = 0; i < 6; i++) out.push(board("shadow", [0.11, 0.004, 0.002], [0.1, 0.17 + i * 0.011, d / 2], { edge: 0 }));
      return out;
    },
    spots: () => at([-0.078, 0.14, -0.21]),
  },
  "knife-block": {
    bits({ far, tone }) {
      const e = far ? 0 : 0.004, out: Bit[] = [board("wood", [0.28, 0.022, 0.24], [-0.075, 0.011, -0.03], { edge: e, tone: tone() }), board("woodDark", [0.1, 0.2, 0.09], [0.16, 0.098, 0.05], { edge: e, rot: [0.32, 0, 0] })];
      if (far) return out;
      // five handles out of the block's top, leaning toward you as it does; the sixth knife lies on the board
      const up = new Float32Array([0, Math.cos(0.32), Math.sin(0.32)]);
      for (let i = 0; i < 5; i++) { const x = 0.16 - 0.032 + (i % 3) * 0.032, s = i < 3 ? 0.022 : -0.02, y0 = 0.098 + up[1]! * 0.1 - up[2]! * s, z0 = 0.05 + up[2]! * 0.1 + up[1]! * s, len = 0.075 + (i % 2) * 0.014; out.push(board("iron", [0.013, len, 0.02], [x, y0 + up[1]! * len / 2, z0 + up[2]! * len / 2], { edge: 0.004, rot: [0.32, 0, 0] })); }
      out.push(board("steel", [0.15, 0.0016, 0.03], [-0.12, 0.024, -0.075], { edge: 0, rot: [0, 0.25, 0] }), board("steel", [0.0212, 0.0016, 0.0212], [-0.193, 0.024, -0.0564], { edge: 0, rot: [0, 0.25 + Q / 2, 0] }), board("iron", [0.09, 0.014, 0.019], [-0.004, 0.03, -0.105], { edge: 0.004, rot: [0, 0.25, 0] }));
      return out;
    },
    spots: () => at([0.03, 0.04, -0.095], [-0.17, 0.03, -0.05]),
  },
  bin: {
    bits({ far }) {
      const seg = far ? 10 : 36, out: Bit[] = [lathed("iron", [[0, 0], [0.142, 0], [0.142, 0.035], [0.138, 0.04]], [0, 0, 0.01], { seg }), lathed("steel", [[0.138, 0.035], [0.138, 0.53]], [0, 0, 0.01], { seg }), lathed("iron", [[0.143, 0.525], [0.143, 0.545], [0.138, 0.548]], [0, 0, 0.01], { seg }), lathed("steel", [[0.141, 0.548], [0.1405, 0.558], [0.136, 0.572], [0.125, 0.585], [0.108, 0.595], [0.085, 0.602], [0.055, 0.607], [0, 0.61]], [0, 0, 0.01], { seg })];
      if (!far) out.push(board("steel", [0.075, 0.008, 0.045], [0, 0.028, -0.15], { edge: 0.003, rot: [-0.12, 0, 0] }), board("iron", [0.05, 0.03, 0.03], [0, 0.535, 0.158], { edge: 0.004 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.42], yaw: Math.PI, hands: [[0, 0.62, -0.03]] }],
  },
  "fruit-bowl": {
    bits({ far, rnd }) {
      const out: Bit[] = [lathed("ceramic", [[0, 0], [0.055, 0], [0.057, 0.012], [0.1, 0.03], [0.145, 0.065], [0.158, 0.09], [0.154, 0.091], [0.138, 0.068], [0.095, 0.037], [0, 0.026]], [0, 0, 0], { seg: far ? 9 : 32 })];
const apple: readonly (readonly [number, number])[] = [[0.004, 0.012], [0.02, 0], [0.034, 0.016], [0.038, 0.036], [0.033, 0.056], [0.018, 0.068], [0.007, 0.065], [0, 0.058]], pear: typeof apple = [[0, 0], [0.018, 0.001], [0.033, 0.014], [0.036, 0.032], [0.028, 0.052], [0.018, 0.068], [0.014, 0.082], [0.007, 0.09], [0, 0.091]];
      const seg = far ? 5 : 16, light = (p: typeof apple) => far ? p.filter((_, i) => i % 3 === 0 || i === p.length - 1) : p;
      (["#b23c2c", "#d98a2b", "#8fa03c", "#c4492f", "#b9a53a"] as const).forEach((c, i) => {
        const a = (i / 5) * Q * 4 + 0.3, x = Math.cos(a) * 0.076, z = Math.sin(a) * 0.076, k = 0.96 + rnd() * 0.08, lean: V3 = [z * 3, 0, -x * 3], tall = i === 4;
        out.push(tinted(lathed("paint", light(tall ? pear : apple).map(([r, y]) => [r * k, y * k] as const), [x, 0.045, z], { seg, rot: lean }), c));
        if (!far) out.push(bar("woodDark", [x + x * 0.17, tall ? 0.13 : 0.1, z + z * 0.17], [x + x * 0.2, tall ? 0.146 : 0.118, z + z * 0.2], 0.0018, { seg: 5 }));
      });
      for (const s of far ? [0] : both) out.push(tinted(bent("paint", [[-0.075, 0.13, s * 0.016 - 0.01], [-0.04, 0.119, s * 0.019], [0, 0.119, s * 0.02 + 0.005], [0.045, 0.131, s * 0.019], [0.072, 0.152, s * 0.01 - 0.005]], 0.0155, { seg: far ? 4 : 9, steps: far ? 4 : 14 }), "#dcb23e"), ...far ? [] : [bar("woodDark", [0.07, 0.15, s * 0.01 - 0.005], [0.088, 0.17, 0], 0.0075, { seg: 6, r2: 0.005 }), lathed("woodDark", [[0.0155, 0], [0.007, 0.007], [0, 0.008]], [-0.073, 0.13, s * 0.016 - 0.01], { seg: 9, rot: [0, 0, Q - 0.3] })]);
      return out;
    },
    spots: () => at([0.005, 0.15, -0.02]),
  },
  dishwasher: {
    bits({ far }) {
      const w = 0.6, d = 0.56, h = 0.85, z = -d / 2 - 0.012, e = far ? 0 : 0.005, out: Bit[] = [board("enamel", [w - 0.004, h - 0.09, d], [0, 0.09 + (h - 0.09) / 2, 0], { edge: e, tone: 0.95 }), board("iron", [w - 0.03, 0.09, d - 0.08], [0, 0.045, 0.02], { edge: 0 })];
      out.push(board("enamel", [w - 0.006, 0.61, 0.026], [0, 0.4, z], { edge: e }), board("enamel", [w - 0.006, 0.115, 0.026], [0, 0.77, z], { edge: e, tone: 1.02 }));
      if (far) return [...out, board("steel", [0.44, 0.02, 0.03], [0, 0.665, z - 0.03], { edge: 0 }), board("iron", [0.4, 0.03, 0.004], [0, 0.77, z - 0.014], { edge: 0 }), board("iron", [w - 0.01, 0.008, 0.004], [0, 0.709, z - 0.012], { edge: 0 })];
      out.push(board("iron", [0.17, 0.035, 0.002], [-0.02, 0.77, z - 0.0125], { edge: 0 }), bar("steel", [-0.22, 0.665, z - 0.048], [0.22, 0.665, z - 0.048], 0.0085, { seg: 10 }));
      for (const x of both) out.push(bar("steel", [x * 0.19, 0.665, z - 0.01], [x * 0.19, 0.665, z - 0.048], 0.006, { seg: 8 }));
      out.push(lathed("steel", [[0.022, 0], [0.022, 0.003], [0.018, 0.006], [0.016, 0.02], [0, 0.021]], [0.21, 0.77, z - 0.013], { rot: [-Q, 0, 0], seg: 16 }), board("light", [0.05, 0.014, 0.003], [-0.02, 0.77, z - 0.0135], { edge: 0 }));
      for (let i = 0; i < 4; i++) out.push(board("steel", [0.018, 0.01, 0.004], [-0.22 + i * 0.032, 0.77, z - 0.014], { edge: 0.001 }));
      return out;
    },
    spots: () => [{ does: "stand", at: [0, 0, -0.7], yaw: Math.PI, hands: [[0, 0.665, -0.34]] }],
  },
} satisfies Record<string, Thing>;
