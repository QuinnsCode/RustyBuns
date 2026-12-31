// The road's small animals (road-view.ts), which the camera goes right up to (../framing.ts): dogs, the two raccoons and
// the crows. Soft bodies from the region creatures' kit (prop-models/kit.ts), nose along x there and turned to face z here.
import type * as THREE from "three";
import type { Prop } from "../road.ts";
import { Kit, type V3 } from "./prop-models/kit.ts";

const SIDES = [1, -1] as const, BLACK = 0x2b2726, WHITE = 0xf3ece0;

/** Locks of fur, each from its root to its tip. */
const locks = (k: Kit, of: readonly (readonly [V3, V3])[], r: number, hex: number) => { for (const [a, b] of of) k.tube([a, [(a[0] + b[0]) / 2 + r * 0.6, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b], [r, r * 0.8, r * 0.1], hex, { seg: 5, steps: 3 }); };
/** A foot flat on the ground, its toes at the front. */
function paw(k: Kit, x: number, z: number, r: number, hex: number) {
  k.ball(r * 1.35, r * 0.72, r, x, r * 0.68, z, hex, { seg: 10 });
  for (const t of [-0.62, 0, 0.62]) k.ball(r * 0.52, r * 0.46, r * 0.36, x + r * (1.12 - Math.abs(t) * 0.35), r * 0.45, z + t * r, hex, { seg: 7 });
}

/** A black and white sheepdog: `sat`, or on its feet; `won`, the tuft of grey fur it will not discuss. */
function dog(k: Kit, sat: boolean, won: boolean) {
  const coat = (x: number, y: number, z: number) => (x > (sat ? 0.1 : 0.29) + Math.abs(z) * 0.75 && y < 0.62 ? WHITE : BLACK), sock = (_x: number, y: number) => (y < 0.17 ? WHITE : BLACK);
  if (sat) {
    k.flesh([{ a: [-0.2, 0.17, 0], r: 0.155 }, { a: [-0.17, 0.24, 0], b: [0.03, 0.45, 0], r: 0.15, r1: 0.135 }, { a: [0.05, 0.4, 0], r: 0.135 }, { a: [0.03, 0.48, 0], b: [0.075, 0.64, 0], r: 0.115, r1: 0.082 }], coat, 0.02, 0.03);
    for (const s of SIDES) {
      k.flesh([{ a: [-0.17, 0.17, s * 0.1], b: [-0.02, 0.2, s * 0.135], r: 0.12, r1: 0.075 }, { a: [-0.02, 0.18, s * 0.14], b: [-0.12, 0.06, s * 0.15], r: 0.055, r1: 0.04 }], BLACK, 0.02, 0.022);
      k.tube([[-0.14, 0.05, s * 0.15], [0.06, 0.04, s * 0.165]], [0.04, 0.038], WHITE, { seg: 8 }); paw(k, 0.08, s * 0.168, 0.044, WHITE);
      k.tube([[0.07, 0.42, s * 0.085], [0.085, 0.26, s * 0.088], [0.1, 0.13, s * 0.085], [0.11, 0.04, s * 0.085]], [0.075, 0.05, 0.036, 0.038], sock, { seg: 10, steps: 10 }); paw(k, 0.135, s * 0.085, 0.044, WHITE);
    }
    k.tube([[-0.3, 0.1, 0], [-0.44, 0.06, 0.03], [-0.56, 0.065, 0.14], [-0.6, 0.075, 0.27]], [0.04, 0.062, 0.058, 0.008], (_x, _y, z) => (z > 0.16 ? WHITE : BLACK), { seg: 9, steps: 14 });
  } else {
    k.flesh([{ a: [-0.24, 0.47, 0], b: [0.14, 0.47, 0], r: 0.13, r1: 0.15 }, { a: [0.18, 0.45, 0], r: 0.135 }, { a: [0.2, 0.5, 0], b: [0.275, 0.64, 0], r: 0.115, r1: 0.082 }], coat, 0.02, 0.03);
    for (const s of SIDES) {
      k.flesh([{ a: [-0.25, 0.44, s * 0.07], b: [-0.2, 0.28, s * 0.09], r: 0.11, r1: 0.055 }, { a: [-0.2, 0.28, s * 0.09], b: [-0.3, 0.17, s * 0.09], r: 0.048, r1: 0.032 }, { a: [-0.3, 0.17, s * 0.09], b: [-0.27, 0.05, s * 0.09], r: 0.032, r1: 0.032 }], sock, 0.018, 0.016); paw(k, -0.245, s * 0.09, 0.042, WHITE);
      k.tube([[0.17, 0.42, s * 0.085], [0.15, 0.27, s * 0.088], [0.17, 0.14, s * 0.085], [0.175, 0.04, s * 0.085]], [0.075, 0.05, 0.035, 0.037], sock, { seg: 10, steps: 10 }); paw(k, 0.2, s * 0.085, 0.043, WHITE);
    }
    k.tube([[-0.34, 0.52, 0], [-0.46, 0.47, 0], [-0.58, 0.5, 0], [-0.67, 0.62, 0]], [0.035, 0.058, 0.055, 0.008], (x) => (x < -0.57 ? WHITE : BLACK), { seg: 9, steps: 14 });
  }
  // the chest's long fur, and the rest from the collar up, which is the same dog either way
  k.at(sat ? 0 : 0.195, 0, 0, {}, () => {
    const chest = sat ? 0 : -0.045; // on its feet the chest is further back under the chin
    locks(k, [-2, -1, 0, 1, 2].flatMap((i): [V3, V3][] => { const a = Math.abs(i); return [[[0.12 - a * 0.012, 0.5, i * 0.036], [0.165 + chest - a * 0.02, 0.38, i * 0.034]], [[0.15 + chest - a * 0.014, 0.43, i * 0.03], [0.165 + chest * 1.2 - a * 0.02, 0.31, i * 0.022]]]; }), 0.028, WHITE);
    k.at(sat ? 0.058 : 0.062, sat ? 0.592 : 0.585, 0, { rz: sat ? -0.34 : -0.5, s: sat ? 1.1 : 1.02 }, () => { k.lathe([[0.098, -0.016], [0.108, -0.012], [0.108, 0.012], [0.098, 0.016]], 0, 0, 0, 0xb8382c, { seg: 22 }); k.ball(0.008, 0.021, 0.02, 0.112, -0.026, 0, 0xd8a83c, { seg: 9 }); });
    k.at(0.085, 0.685, 0, { rx: sat ? 0.13 : 0, s: 1.12 }, () => {
      const face = (x: number, y: number, z: number) => (x > 0.085 + Math.max(0, y) * 0.35 || Math.abs(z) < 0.02 + Math.max(0, x - 0.02) * 0.12 && x > 0 || y < -0.06 && x > 0 ? WHITE : BLACK);
      k.flesh([{ a: [0, 0.01, 0], b: [0.035, 0.022, 0], r: 0.088, r1: 0.08 }, { a: [0.03, -0.02, 0], r: 0.072 }, { a: [0.09, -0.018, 0], b: [0.18, -0.024, 0], r: 0.052, r1: 0.036 }], face, 0.0095, 0.012);
      k.flesh([{ a: [0.07, -0.056, 0], b: [0.155, -0.064, 0], r: 0.032, r1: 0.022 }], WHITE, 0.0095, 0.01);
      k.tube([[0.205, -0.041, 0], [0.18, -0.05, 0.026], [0.13, -0.05, 0.043], [0.085, -0.036, 0.055]], [0.004, 0.0045, 0.0045, 0.002], 0x1c1615, { seg: 4 }); k.tube([[0.205, -0.041, 0], [0.18, -0.05, -0.026], [0.13, -0.05, -0.043], [0.085, -0.036, -0.055]], [0.004, 0.0045, 0.0045, 0.002], 0x1c1615, { seg: 4 });
      k.ball(0.021, 0.018, 0.024, 0.209, -0.006, 0, 0x171314, { seg: 12 }); k.ball(0.005, 0.004, 0.009, 0.222, 0.005, 0.004, 0x8d8a90, { seg: 6 });
      for (const s of SIDES) {
        // eyes set a little in, and both on you
        k.ball(0.0195, 0.0195, 0.017, 0.09, 0.032, s * 0.039, 0x7c4a22, { seg: 14 }); k.ball(0.012, 0.0135, 0.0125, 0.1005, 0.032, s * 0.0415, 0x14100c, { seg: 12 }); k.ball(0.0042, 0.0042, 0.0042, 0.111, 0.0385, s * 0.0415 + 0.004, 0xffffff, { seg: 6 });
        k.ball(0.012, 0.007, 0.014, 0.093, 0.06, s * 0.038, 0xb07a48, { rz: 0.3, seg: 7 }); // the brows that do the talking
        k.tube([[-0.015, 0.06, s * 0.055], [-0.03, 0.125, s * 0.078], [-0.012, 0.165, s * 0.092], [0.036, 0.142, s * 0.105]], [0.04, 0.036, 0.024, 0.005], BLACK, { seg: 8, steps: 10, flat: 0.55 });
        k.tube([[0.004, 0.075, s * 0.062], [-0.006, 0.12, s * 0.082], [0.004, 0.145, s * 0.09]], [0.016, 0.02, 0.004], 0xb98a80, { seg: 6, flat: 0.5 });
        locks(k, [[[-0.015, 0.005, s * 0.058], [-0.045, -0.085, s * 0.094]], [[0.014, -0.015, s * 0.052], [-0.01, -0.1, s * 0.076]]], 0.024, BLACK);
      }
      if (won) { // a clump in the side of the mouth, hanging, and the ends of it out of the other
        const grey = [0x9a9890, 0x77757a, 0xb8b4aa] as const;
        k.flesh([{ a: [0.142, -0.052, 0.036], b: [0.146, -0.082, 0.056], r: 0.017, r1: 0.024 }], grey[0], 0.0095, 0.01);
        for (let i = 0; i < 26; i++) { const a = k.roll(0, 6.28), r = k.roll(0.004, 0.02), x = 0.144 + Math.cos(a) * r, z = 0.05 + Math.sin(a) * r, l = k.roll(0.055, 0.115); k.tube([[x, -0.066, z], [x + Math.cos(a) * 0.012, -0.066 - l * 0.5, z + Math.sin(a) * 0.012 + 0.008], [x + Math.cos(a) * 0.026 - 0.006, -0.066 - l, z + Math.sin(a) * 0.02 + 0.006]], [0.0095, 0.0085, 0.001], grey[i % 3]!, { seg: 4, steps: 4 }); }
        for (let i = 0; i < 6; i++) { const x = 0.125 + i * 0.007; k.tube([[x, -0.05, -0.03], [x + 0.004, -0.055, -0.052], [x + k.roll(-0.01, 0.01), -0.075 - k.roll(0, 0.02), -0.066]], [0.007, 0.007, 0.001], grey[i % 3]!, { seg: 4, steps: 4 }); }
      }
    });
  });
}

/** A raccoon on its haunches with both hands out in front. */
function raccoon(k: Kit, fur: number) {
  const dark = 0x2c2826, pale = 0xe6dfd2;
  k.flesh([{ a: [-0.12, 0.17, 0], r: 0.165 }, { a: [-0.08, 0.24, 0], b: [0.05, 0.33, 0], r: 0.135, r1: 0.105 }, { a: [0.05, 0.33, 0], b: [0.09, 0.4, 0], r: 0.1, r1: 0.085 }], (x, y, z) => (x > 0.03 + Math.abs(z) * 0.9 && y < 0.33 ? 0xb9afa0 : fur), 0.021, 0.028);
  for (const s of SIDES) {
    k.flesh([{ a: [-0.12, 0.13, s * 0.11], b: [0.02, 0.12, s * 0.14], r: 0.105, r1: 0.06 }, { a: [0.02, 0.09, s * 0.14], b: [0.055, 0.035, s * 0.14], r: 0.05, r1: 0.03 }], fur, 0.021, 0.02); paw(k, 0.06, s * 0.14, 0.036, dark);
    k.tube([[0.05, 0.32, s * 0.085], [0.14, 0.22, s * 0.11], [0.235, 0.15, s * 0.07]], [0.05, 0.036, 0.026], (x) => (x > 0.15 ? dark : fur), { seg: 8 });
    for (const t of [-1, 0, 1]) k.tube([[0.235, 0.15, s * 0.07], [0.275, 0.143, s * 0.07 + t * 0.022], [0.295, 0.118, s * 0.07 + t * 0.026]], [0.014, 0.011, 0.005], dark, { seg: 5 });
  }
  k.tube([[-0.24, 0.1, 0], [-0.38, 0.09, 0], [-0.52, 0.15, 0], [-0.64, 0.27, 0]], [0.05, 0.078, 0.074, 0.018], (x) => (x > -0.29 ? fur : Math.floor((-0.29 - x) / 0.052) % 2 ? 0xa39c90 : dark), { seg: 10, steps: 30 });
  k.at(0.1, 0.44, 0, {}, () => {
    const face = (x: number, y: number, z: number) => { const a = Math.abs(z); return x > 0.135 ? pale : x > 0.045 && y < 0.034 - a * 0.12 && y > -0.045 - a * 0.25 && a > 0.014 ? dark : x > 0.03 && y < 0.062 && y > -0.09 && a > 0.02 || y < -0.045 && x > 0.02 ? pale : fur; };
    k.flesh([{ a: [0, 0, 0], b: [0.035, 0, 0], r: 0.098, r1: 0.085 }, { a: [0.02, -0.025, 0.045], r: 0.06 }, { a: [0.02, -0.025, -0.045], r: 0.06 }, { a: [0.08, -0.024, 0], b: [0.155, -0.036, 0], r: 0.05, r1: 0.027 }], face, 0.0105, 0.014);
    k.ball(0.017, 0.015, 0.019, 0.18, -0.024, 0, 0x161214, { seg: 9 }); k.eyes(0.0175, 0.098, 0.012, 0.043, 0x4a2c18);
    for (const s of SIDES) { k.tube([[-0.005, 0.07, s * 0.062], [-0.012, 0.12, s * 0.082], [-0.014, 0.147, s * 0.088]], [0.036, 0.032, 0.012], pale, { seg: 9, flat: 0.55 }); k.tube([[0.008, 0.075, s * 0.063], [0.003, 0.112, s * 0.081], [0, 0.13, s * 0.086]], [0.022, 0.022, 0.006], dark, { seg: 8, flat: 0.55 }); }
  });
}

/** A crow with its wings shut. */
function crow(k: Kit, buckle: boolean) {
  const back = 0x20222c, sheen = 0x343c54, horn = 0x3d3c40;
  k.flesh([{ a: [-0.12, 0.15, 0], b: [0.03, 0.2, 0], r: 0.06, r1: 0.09 }, { a: [0.03, 0.21, 0], b: [0.075, 0.29, 0], r: 0.085, r1: 0.062 }, { a: [0.095, 0.325, 0], r: 0.064 }], (_x, y) => (y > 0.36 ? sheen : back), 0.0135, 0.016);
  k.tube([[0.14, 0.333, 0], [0.19, 0.328, 0], [0.238, 0.3, 0]], [0.026, 0.021, 0.003], horn, { seg: 8 }); k.tube([[0.14, 0.312, 0], [0.215, 0.303, 0]], [0.016, 0.004], 0x2c2b30, { seg: 7 });
  k.eyes(0.0135, 0.123, 0.342, 0.047, 0xc9c2b4);
  locks(k, [-1, 0, 1].map((i): [V3, V3] => [[0.115, 0.285, i * 0.026], [0.13, 0.215, i * 0.03]]), 0.017, sheen);
  for (const s of SIDES) {
    k.flesh([{ a: [0.04, 0.225, s * 0.076], b: [-0.13, 0.165, s * 0.066], r: 0.05, r1: 0.032, sz: 0.5 }], sheen, 0.0135, 0.01);
    for (let i = 0; i < 5; i++) k.sheet([[-0.02 - i * 0.012, 0.225 - i * 0.022, s * (0.1 - i * 0.003)], [-0.2 - (4 - i) * 0.018, 0.175 - i * 0.016, s * 0.062], [-0.215 - (4 - i) * 0.018, 0.155 - i * 0.016, s * 0.058], [-0.03 - i * 0.012, 0.185 - i * 0.018, s * (0.103 - i * 0.003)]], i % 2 ? back : sheen, 0.006);
    k.tube([[-0.01, 0.13, s * 0.036], [0.012, 0.07, s * 0.04], [0, 0.012, s * 0.04]], [0.024, 0.0105, 0.009], horn, { seg: 6 });
    for (const a of [-0.45, 0, 0.45, Math.PI]) k.tube([[0, 0.012, s * 0.04], [Math.cos(a) * 0.036, 0.012, s * 0.04 + Math.sin(a) * 0.034], [Math.cos(a) * 0.052, -0.008, s * 0.04 + Math.sin(a) * 0.044]], [0.009, 0.008, 0.003], horn, { seg: 5, steps: 3 });
  }
  for (const z of [-0.034, -0.017, 0, 0.017, 0.034]) k.sheet([[-0.13, 0.165, z * 0.6 + 0.014], [-0.315, 0.095, z * 1.35 + 0.014], [-0.33, 0.088, z * 1.35], [-0.315, 0.095, z * 1.35 - 0.014], [-0.13, 0.165, z * 0.6 - 0.014]], z ? back : sheen, 0.008);
  if (buckle) k.at(0.118, 0.245, 0, { ry: Math.PI / 2 }, () => { for (const s of SIDES) { k.box(0.062, 0.011, 0.011, 0, s * 0.022, 0.012, 0xe0b03c); k.box(0.011, 0.05, 0.011, s * 0.026, 0, 0.012, 0xe0b03c); } });
}

/** The road's things that are animals. */
export const ANIMALS: ReadonlySet<Prop> = new Set<Prop>(["dog", "pie", "bird"]);

/** The animals of road thing `id`, feet on the ground and facing z; undefined when `p` is not one of these. */
export function roadAnimal(p: Prop, id: string): THREE.BufferGeometry | undefined {
  const k = new Kit(0, 7, true), Z = -Math.PI / 2, wood = 0x7a5c3c;
  if (p === "dog") k.at(0, 0, 0, { ry: Z }, () => dog(k, id.startsWith("lost-dog/"), id === "lost-dog/dog"));
  else if (p === "pie") {
    for (const s of SIDES) k.at(s * 0.53, 0, 0, { ry: s > 0 ? Math.PI + 0.22 : -0.22 }, () => raccoon(k, s > 0 ? 0x77716b : 0x867c70));
    k.lathe([[0, 0], [0.2, 0], [0.27, 0.095]], 0, 0.02, 0.1, 0xb8b4ac, { seg: 28 }); k.lathe([[0.265, 0.085], [0.24, 0.12], [0.12, 0.15], [0, 0.16]], 0, 0.02, 0.1, 0xcf9448, { seg: 28 });
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; k.ball(0.034, 0.02, 0.026, Math.cos(a) * 0.25, 0.125, 0.1 + Math.sin(a) * 0.25, 0xb87a34, { ry: -a, seg: 6 }); }
    for (const a of [0.4, 1.97, 3.54, 5.11]) k.tube([[Math.cos(a) * 0.05, 0.178, 0.1 + Math.sin(a) * 0.05], [Math.cos(a) * 0.14, 0.166, 0.1 + Math.sin(a) * 0.14]], [0.011, 0.006], 0x7a2a34, { seg: 4 });
  } else if (p === "bird") {
    k.cyl(0.06, 0.05, 0.93, 0, 0, 0, wood); k.box(1.6, 0.07, 0.06, 0, 0.95, 0, wood);
    const row = id === "crow-2" ? [-0.65, -0.35, 0, 0.35, 0.65] : [0];
    for (const x of row) k.at(x, 0.988, 0, { ry: Z + (x ? k.roll(-0.4, 0.4) : 0.15), rx: x ? k.roll(-0.08, 0.08) : 0, s: 1.02 }, () => crow(k, row.length > 1 && !x));
  } else return undefined;
  return k.done(0).deleteAttribute("limb"); // they stand still, so no joints
}
