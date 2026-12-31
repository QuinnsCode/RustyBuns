// The road's things made with the region props' kit (prop-models/kit.ts): signposts you can read, a lamp, a radio in a tree, a
// scarecrow, a tea table. `roadModel` answers for these and for the animals (road-animals.ts); the rest is road-view.ts `prop`.
import type * as THREE from "three";
import type { Prop } from "../road.ts";
import { Kit } from "./prop-models/kit.ts";
import { ANIMALS, roadAnimal } from "./road-animals.ts";
import { lettering } from "./road-letters.ts";

const SIDES = [1, -1] as const, TAU = Math.PI * 2, WOOD = 0x7a5c3c, PALE = 0xe2d4b0, INK = 0x3a2c22, STRAW = 0xd8b45c;

/** A board on the x-y plane with `text` on it, its end cut to an arrow when `point` says which way. */
function board(k: Kit, w: number, h: number, x: number, y: number, z: number, text: string, o: { rz?: number; point?: 1 | -1; hex?: number; ink?: number; size?: number } = {}) {
  k.at(x, y, z, { rz: o.rz ?? 0 }, () => {
    k.box(w, h, 0.045, 0, 0, 0, o.hex ?? PALE, { b: 0.01 });
    if (o.point) for (const s of [0.022, -0.022]) k.sheet([[o.point * w / 2, h / 2, s], [o.point * (w / 2 + h * 0.55), 0, s], [o.point * w / 2, -h / 2, s]], o.hex ?? PALE, 0.004);
    for (const s of SIDES) k.ball(0.011, 0.011, 0.006, s * (w / 2 - 0.035), h * 0.32, 0.024, 0x4a4640, { seg: 6 });
    lettering(k, text, 0, 0, 0.026, o.size ?? h * 0.42, o.ink ?? INK, w - 0.12);
  });
}
function sign(k: Kit, id: string) {
  if (id === "punt") {
    for (const s of SIDES) k.cyl(0.05, 0.045, 2.15, s * 0.62, 0, 0, WOOD);
    board(k, 1.42, 0.36, 0, 1.92, 0.06, "BOATS EVERY|TEN MINUTES", { size: 0.105 }); board(k, 1.2, 0.18, 0, 1.6, 0.06, "WHEN THERE IS A LAKE", { hex: 0xb8a888, ink: 0x7a6a58, size: 0.075 });
    // the bench somebody keeps clean, and the bell
    for (const z of [0.34, 0.47, 0.6]) k.box(1.15, 0.035, 0.11, 0, 0.46, z, 0xb08a5a, { b: 0.008 }); for (const s of SIDES) { k.box(0.06, 0.44, 0.34, s * 0.45, 0.22, 0.47, WOOD); }
    k.tube([[0.62, 1.4, 0.03], [0.78, 1.42, 0.05], [0.8, 1.36, 0.05]], 0.012, 0x4a4c50); k.lathe([[0.012, 0.11], [0.04, 0.1], [0.05, 0.04], [0.075, 0]], 0.8, 1.24, 0.05, 0xc9973a); k.ball(0.016, 0.016, 0.016, 0.8, 1.235, 0.05, 0x5a4a30, { seg: 7 }); k.tube([[0.8, 1.23, 0.05], [0.81, 1.08, 0.05]], 0.006, 0xc4a872);
    return;
  }
  k.cyl(0.075, 0.062, 2.36, 0, 0, 0, WOOD); k.lathe([[0.085, 0], [0.09, 0.03], [0.001, 0.13]], 0, 2.35, 0, 0x5a4330, { seg: 8 });
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; k.rock(0.075, Math.cos(a) * 0.13, 0.03, Math.sin(a) * 0.13, 0x8f8676); }
  if (id === "signpost") { board(k, 1, 0.25, 0.38, 2.1, 0.09, "TOWN, 3 MILES", { rz: 0.06, point: 1 }); board(k, 1, 0.25, 0.38, 1.76, 0.09, "TOWN, 4 MILES", { rz: -0.09, point: 1 }); board(k, 0.62, 0.27, 0.02, 1.36, 0.09, "ONE OF US|IS LYING", { rz: 0.05, hex: 0xc8a878, ink: 0x8a2a22, size: 0.075 }); }
  else board(k, 1, 0.28, 0.36, 2, 0.09, "LANDING", { rz: 0.03, point: 1 });
}

/** A lantern, hung where a hand would hold it: only its flame and glass glow. */
function lamp(k: Kit) {
  const iron = 0x35332f, y = 0.98;
  k.lathe([[0, 0], [0.115, 0], [0.125, 0.02], [0.105, 0.05], [0.06, 0.07], [0.055, 0.09]], 0, y, 0, iron, { seg: 18 });
  k.lit(() => { k.lathe([[0.05, 0], [0.085, 0.05], [0.09, 0.12], [0.06, 0.2], [0.045, 0.23]], 0, y + 0.085, 0, 0xe8a04a, { seg: 18 }); }, 0.75);
  k.lit(() => { k.lathe([[0.002, 0], [0.03, 0.035], [0.022, 0.075], [0.001, 0.14]], 0, y + 0.13, 0.066, 0xfff0b8, { seg: 10 }); });
  k.lathe([[0.05, 0], [0.13, 0.015], [0.135, 0.03], [0.065, 0.075], [0.055, 0.1], [0.075, 0.11], [0.03, 0.14], [0, 0.145]], 0, y + 0.31, 0, iron, { seg: 18 });
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU, c = Math.cos(a), s = Math.sin(a); k.tube([[c * 0.105, y + 0.03, s * 0.105], [c * 0.118, y + 0.18, s * 0.118], [c * 0.108, y + 0.325, s * 0.108]], 0.0075, iron); }
  for (const h of [0.12, 0.24]) k.tube(Array.from({ length: 17 }, (_, i) => [Math.cos(i / 16 * TAU) * 0.114, y + h, Math.sin(i / 16 * TAU) * 0.114] as const), 0.005, iron, { seg: 4, steps: 32 });
  k.tube([[-0.12, y + 0.33, 0], [-0.13, y + 0.45, 0], [0, y + 0.56, 0], [0.13, y + 0.45, 0], [0.12, y + 0.33, 0]], 0.008, iron, { steps: 20 }); k.log([-0.04, y + 0.557, 0], [0.04, y + 0.557, 0], 0.016, WOOD);
}

function radio(k: Kit) {
  const bark = 0x5f4a36;
  for (const b of [[[0.03, 1.24, 0], [0.4, 1.42, 0.05], [0.95, 1.5, 0.11]], [[0.08, 1.95, 0], [-0.2, 2.2, -0.03], [-0.48, 2.6, -0.06]], [[0.1, 2.25, 0], [0.22, 2.55, 0.02], [0.48, 2.85, 0.04]], [[0.09, 2.2, 0], [0.02, 2.55, -0.05], [0.08, 2.85, -0.12]]] as const) k.tube(b, [0.085, 0.055, 0.014], bark, { seg: 9, steps: 10 });
  k.flesh([{ a: [0, 0.1, 0], b: [0.03, 1.2, 0], r: 0.17, r1: 0.125 }, { a: [0.03, 1.2, 0], b: [0.1, 2.3, 0], r: 0.125, r1: 0.07 },
    ...[0.3, 1.7, 2.9, 4.2, 5.4].map((a) => ({ a: [Math.cos(a) * 0.08, 0.16, Math.sin(a) * 0.08] as const, b: [Math.cos(a) * 0.36, 0.0, Math.sin(a) * 0.36] as const, r: 0.075, r1: 0.03 }))],
  (x, y, z) => (Math.sin(Math.atan2(z, x - y * 0.04) * 9 + Math.sin(y * 7) * 1.4) > 0.35 ? 0x4a3828 : bark), 0.034, 0.035);
  for (let i = 0; i < 150; i++) { const [x, y, z] = ([[-0.42, 2.56, -0.06], [0.42, 2.8, 0.04], [0.93, 1.52, 0.1], [0.05, 2.78, -0.08]] as const)[i % 4]!, r = i % 4 === 2 ? 0.15 : 0.36, a = k.roll(0, TAU), q = k.roll(0.3, 1) * r; k.ball(0.095, 0.02, 0.055, x + Math.cos(a) * q, y + k.roll(-0.6, 0.7) * r, z + Math.sin(a) * q, [0x5c7a3a, 0x4a6a34, 0x7a8a3e][i % 3]!, { rx: k.roll(-0.7, 0.7), ry: a, rz: k.roll(-0.7, 0.7), seg: 5 }); }
  k.at(0.52, 1.63, 0.12, { rz: 0.09 }, () => {
    k.box(0.46, 0.3, 0.19, 0, 0, 0, 0x9a5a34, { b: 0.03 }); k.box(0.42, 0.26, 0.012, 0, 0, 0.096, 0x6a3c22, { b: 0 });
    for (let i = 0; i < 7; i++) k.box(0.2, 0.011, 0.012, -0.095, -0.09 + i * 0.03, 0.106, PALE, { b: 0 });
    k.lit(() => k.box(0.15, 0.075, 0.01, 0.115, 0.065, 0.104, 0xffc868, { b: 0 }), 0.8); k.box(0.005, 0.075, 0.012, 0.135, 0.065, 0.107, 0xa8322a, { b: 0 });
    for (const x of [0.075, 0.155]) { k.at(x, -0.055, 0.1, { rx: Math.PI / 2 }, () => k.lathe([[0.028, 0], [0.028, 0.022], [0.022, 0.03], [0, 0.03]], 0, 0, 0, 0xe8dcc0, { seg: 14 })); k.box(0.004, 0.02, 0.004, x, -0.046, 0.132, INK, { b: 0 }); }
    k.tube([[-0.16, 0.15, 0], [-0.13, 0.205, 0], [0.13, 0.205, 0], [0.16, 0.15, 0]], 0.012, 0x4a2c1c); k.tube([[0.19, 0.14, -0.05], [0.33, 0.62, -0.08]], 0.005, 0xb9b2a4); k.ball(0.011, 0.011, 0.011, 0.33, 0.62, -0.08, 0xb9b2a4, { seg: 7 });
  });
}

function hat(k: Kit, x: number, y: number, z: number, rz: number) {
  k.at(x, y, z, { rz }, () => { k.lathe([[0.1, 0.0], [0.2, -0.012], [0.29, -0.035], [0.285, -0.02], [0.15, 0.02], [0.145, 0.05], [0.115, 0.17], [0.06, 0.27], [0, 0.3]], 0, 0, 0, 0x5a4430, { seg: 22 }); k.lathe([[0.152, 0.022], [0.15, 0.062], [0.14, 0.07]], 0, 0, 0, 0x8a3a2a, { seg: 22 }); });
}
/** Straw out of a cuff or a collar at (x, y, z), leaning (dx, dy). */
const straw = (k: Kit, n: number, x: number, y: number, z: number, dx: number, dy: number, w: number) => { for (let i = 0; i < n; i++) { const a = k.roll(-w, w), b = k.roll(-w, w); k.tube([[x, y + a * 0.3, z + b * 0.3], [x + dx * k.roll(0.7, 1.2) + (dy ? a : 0), y + dy + (dx ? a : 0), z + b]], [0.008, 0.003], [STRAW, 0xc49a48, 0xe6cc80][i % 3]!, { seg: 3, steps: 2 }); } };
function scarecrow(k: Kit) {
  const coat = 0x7a4a34, sack = 0xcdb184;
  k.log([0, 0, 0], [0, 1.6, 0], 0.045, WOOD); k.log([-0.95, 1.35, -0.02], [0.95, 1.33, -0.02], 0.03, WOOD);
  k.flesh([{ a: [0, 1.05, 0], b: [0, 1.3, 0], r: 0.17, r1: 0.215, sz: 0.68 }, ...SIDES.map((s) => ({ a: [s * 0.17, 1.35, 0] as const, b: [s * 0.74, 1.31, 0.01] as const, r: 0.095, r1: 0.075 }))], (x, y, z) => (Math.abs(x) < 0.012 && z > 0 ? 0x4e2c1e : Math.hypot(x - 0.12, y - 0.95) < 0.06 && z > 0 ? 0x5a7a8a : Math.hypot(x + 0.5, y - 1.33) < 0.055 ? 0xb8944a : coat), 0.026, 0.03);
  // the skirt of the coat, open at the front, its hem in rags
  for (let i = 0; i < 18; i++) { const a0 = 1.65 + i / 18 * (TAU - 0.16), a1 = a0 + TAU / 18, rag = 0.62 + (i * 7 % 5) * 0.028, at = (a: number, r: number, y: number) => [Math.cos(a) * r, y, Math.sin(a) * r * 0.7] as const; k.sheet([at(a0, 0.168, 1.06), at(a1, 0.168, 1.06), at(a1, 0.285, rag + 0.07), at((a0 + a1) / 2, 0.295, rag), at(a0, 0.285, rag + 0.05)], i === 14 ? 0x5a7a8a : i % 3 ? coat : 0x6c4030, 0.012); }
  k.tube(Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * TAU) * 0.182, 1.06, Math.sin(i / 12 * TAU) * 0.13] as const), 0.013, 0xc4a872, { seg: 5, steps: 24 });
  for (const y of [1.13, 1.2, 1.27]) k.ball(0.018, 0.018, 0.01, 0.028, y, 0.146, 0xe8dcc0, { seg: 8 });
  straw(k, 22, 0, 1.42, 0.02, 0, 0.1, 0.17); for (const s of SIDES) straw(k, 16, s * 0.77, 1.31, 0.01, s * 0.17, -0.03, 0.09); straw(k, 26, 0, 0.6, 0, 0, -0.13, 0.2);
  k.at(0, 1.63, 0.01, { rz: 0.12 }, () => {
    k.flesh([{ a: [0, 0.02, 0], r: 0.145 }, { a: [0, -0.07, 0.01], r: 0.115 }, { a: [0, -0.16, 0], r: 0.055 }], (x, y) => (Math.abs(x + 0.055) < 0.004 && y > 0.02 ? 0x8a6a44 : sack), 0.0125, 0.02);
    // two buttons that don't match, a stitched mouth, a patch of a nose
    for (const [s, r, c] of [[1, 0.027, 0x23201e], [-1, 0.034, 0x3a5a7a]] as const) k.at(s * 0.055, 0.035, 0.133, { rx: Math.PI / 2, rz: 0 }, () => { k.lathe([[0, 0.012], [r * 0.7, 0.01], [r, 0.014], [r, 0]], 0, 0, 0, c, { seg: 14 }); for (const q of SIDES) k.ball(0.0045, 0.004, 0.0045, q * 0.008, 0.013, 0, PALE, { seg: 5 }); });
    k.sheet([[-0.018, -0.005, 0.152], [0.02, -0.003, 0.152], [0.003, -0.04, 0.158]], 0xb0552e, 0.008);
    const m = [-0.075, -0.045, -0.015, 0.015, 0.045, 0.075].map((x) => [x, -0.085 + x * x * 5, 0.128 - x * x * 5.5] as const); k.tube(m, 0.0045, INK, { seg: 4 }); for (const [x, y, z] of m) k.tube([[x, y - 0.014, z + 0.003], [x, y + 0.014, z + 0.003]], 0.004, INK, { seg: 4, steps: 1 });
    k.tube(Array.from({ length: 13 }, (_, i) => [Math.cos(i / 12 * TAU) * 0.075, -0.155, Math.sin(i / 12 * TAU) * 0.075] as const), 0.011, 0xc4a872, { seg: 5, steps: 24 });
  });
  hat(k, 0.0, 1.735, 0, 0.2);
}
function cactus(k: Kit) {
  const green = 0x4f7a4a, rib = (x: number, y: number, z: number) => (Math.cos(Math.atan2(z, x) * 12) > 0.45 ? 0x6a9258 : y < 0.08 ? 0x6f6a44 : green);
  k.flesh([{ a: [0, 0.05, 0], b: [0, 1.76, 0], r: 0.21, r1: 0.19 }], rib, 0.028, 0.02);
  for (const s of SIDES) { k.flesh([{ a: [s * 0.18, 1.02, 0], b: [s * 0.5, 1.06, 0], r: 0.085, r1: 0.09 }, { a: [s * 0.52, 1.08, 0], b: [s * 0.55, 1.52 + s * 0.1, 0], r: 0.092, r1: 0.08 }], (x, y, z) => (Math.cos((y > 1.12 ? Math.atan2(z, x - s * 0.53) : Math.atan2(z, y - 1.04)) * 8) > 0.5 ? 0x6a9258 : green), 0.02, 0.02); k.ball(0.035, 0.03, 0.035, s * 0.55, 1.62 + s * 0.1, 0, 0xe86a8a, { seg: 8 }); }
  for (let i = 0; i < 90; i++) { const a = Math.round(k.roll(0, 12)) / 12 * TAU, y = i % 2 ? k.roll(0.12, 0.6) : k.roll(1.36, 1.8), r = 0.205; k.tube([[Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * (r + 0.045), y + k.roll(-0.015, 0.02), Math.sin(a) * (r + 0.045)]], [0.004, 0.001], 0xf0e8d0, { seg: 3, steps: 1 }); }
  // the waistcoat, buttoned, with the card in its pocket
  k.flesh([{ a: [0, 0.72, 0], b: [0, 1.22, 0], r: 0.228, r1: 0.222 }], (x, y, z) => (z > 0 && Math.abs(x) < 0.012 || z > 0 && Math.abs(Math.abs(x) - (y - 1.0) * 0.42) < 0.011 && y > 1.06 ? 0x4a1a24 : z > 0 && y > 1.06 && Math.abs(x) < (y - 1.0) * 0.42 ? green : 0x7a2e3a), 0.022, 0.01);
  for (const y of [0.72, 0.84, 0.96]) k.ball(0.017, 0.017, 0.01, 0.028, y, 0.236, 0xe0b03c, { seg: 8 });
  k.at(-0.11, 0.86, 0.212, { ry: -0.5, rz: 0.1 }, () => { k.box(0.1, 0.1, 0.006, 0, 0.03, 0, 0xf4eeda, { b: 0 }); k.box(0.12, 0.05, 0.012, 0, -0.025, 0.006, 0x5f222c, { b: 0 }); });
  hat(k, 0.01, 1.93, 0, -0.12);
}

function table(k: Kit, id: string) {
  const china = 0x7aa0b8, cream = 0xf4eddc;
  k.lathe([[0, 0.02], [0.63, 0.02], [0.65, 0], [0.665, -0.07], [0.664, -0.1], [0.663, -0.105], [0.655, -0.15], [0.648, -0.15], [0.63, 0]], 0, 0.73, 0, (_x, y) => (y < -0.102 ? 0xc85a4a : 0xf0e8d8), { seg: 40 });
  k.lathe([[0.3, 0], [0.3, 0.035], [0.12, 0.08], [0.05, 0.16], [0.075, 0.28], [0.045, 0.4], [0.055, 0.55], [0.2, 0.7]], 0, 0, 0, WOOD, { seg: 18 });
  for (let i = 0; i < 4; i++) k.at(0, 0, 0, { ry: i * Math.PI / 2 + 0.25 }, () => {
    k.lathe([[0.17, -0.02], [0.18, 0], [0.17, 0.03], [0, 0.036]], 0, 0.43, 1.02, 0x8a6a44, { seg: 20 }); for (let j = 0; j < 3; j++) { const a = j / 3 * TAU + 0.4; k.log([Math.cos(a) * 0.09, 0.42, 1.02 + Math.sin(a) * 0.09], [Math.cos(a) * 0.15, 0, 1.02 + Math.sin(a) * 0.15], 0.018, WOOD); }
    k.lathe([[0, 0.004], [0.05, 0.004], [0.095, 0.016], [0.093, 0.022], [0.05, 0.012], [0, 0.012]], 0, 0.75, 0.42, cream, { seg: 20 });
    k.lathe([[0.022, 0], [0.028, 0.006], [0.05, 0.035], [0.058, 0.075], [0.054, 0.075], [0.044, 0.035], [0, 0.014]], 0, 0.762, 0.42, china, { seg: 18 }); k.tube([[0.053, 0.825, 0.42], [0.088, 0.82, 0.42], [0.08, 0.79, 0.42], [0.044, 0.785, 0.42]], 0.0065, china, { seg: 6 });
    if (!i) { k.lathe([[0.052, 0], [0, 0.001]], 0, 0.828, 0.42, 0x8a4e22, { seg: 16 }); k.at(0.16, 0.755, 0.44, { ry: 0.25, rx: -0.35 }, () => { k.box(0.11, 0.075, 0.004, 0, 0.034, 0, 0xfbf6e6, { b: 0 }); if (id === "teaparty") lettering(k, "YOU", 0, 0.036, 0.003, 0.028, INK, 0.08); }); } // the full one, and your name
  });
  k.at(0, 0.752, 0, { ry: -0.5 }, () => {
    k.lathe([[0, 0], [0.06, 0], [0.066, 0.012], [0.115, 0.06], [0.128, 0.105], [0.105, 0.155], [0.062, 0.178], [0.062, 0.184]], 0, 0, 0, (_x, y) => (y > 0.088 && y < 0.112 ? cream : china), { seg: 26 }); k.lathe([[0.066, 0.18], [0.062, 0.196], [0.03, 0.212], [0.01, 0.216], [0.01, 0.226], [0.02, 0.238], [0.012, 0.252], [0, 0.254]], 0, 0, 0, china, { seg: 20 });
    k.tube([[0.1, 0.07, 0], [0.165, 0.09, 0], [0.185, 0.15, 0], [0.225, 0.185, 0]], [0.034, 0.024, 0.016, 0.013], china, { seg: 10, steps: 14 }); k.tube([[-0.095, 0.155, 0], [-0.17, 0.175, 0], [-0.195, 0.11, 0], [-0.165, 0.055, 0], [-0.108, 0.05, 0]], 0.0115, china, { seg: 8, steps: 18 });
  });
}

const THINGS: { readonly [p in Prop]?: (k: Kit, id: string) => void } = { sign, light: lamp, radio, table, scarecrow: (k, id) => (id === "cactus" ? cactus(k) : scarecrow(k)) };
/** Whether `roadModel` draws `p`. */
export const modelled = (p: Prop) => ANIMALS.has(p) || !!THINGS[p];
/** Road thing `id`, on the ground and facing z; undefined when `p` is one road-view.ts draws. */
export function roadModel(p: Prop, id: string): THREE.BufferGeometry | undefined {
  const f = THINGS[p];
  if (!f) return roadAnimal(p, id);
  const k = new Kit(0, 11, true);
  f(k, id);
  return k.done(0).deleteAttribute("limb");
}
