// Region 1, the Pine Barrens: a fire tower, a bog-iron furnace, a charcoal pit, a cranberry cart, a heron and a box turtle.
import { BufferGeometry, Float32BufferAttribute, SphereGeometry } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp01 } from "@rustybuns/util";
import { P } from "./paint.ts";
import type { Kit, V3 } from "./kit.ts";

/** A timber fire lookout, 27 m to its flag: splayed legs, a zigzag of stairs, a glazed cab you can see lit at night. */
export function fireTower(k: Kit) {
  k.apron(5.6, P.sand);
  k.legs(4, 1.9, 0, 20, 5, 0.42, P.oak, P.grey);
  for (let c = 0; c < 4; c++) { const a = Math.PI / 4 + (c * Math.PI) / 2; k.cyl(0.75, 0.6, 0.9, Math.cos(a) * 5.65, -0.3, Math.sin(a) * 5.65, P.stone, { seg: 8 }); }
  // Stairs, flight on flight, inside the legs.
  for (let f = 0; f < 6; f++) {
    const y0 = f * 3.3 + 0.1, y1 = y0 + 3.2, s = f % 2 ? 1 : -1, r = 2.1 - f * 0.16, z = f % 2 ? 0.55 : -0.55;
    for (const o of [0.42, -0.42]) k.beam([-r * s, y0, z + o], [r * s, y1, z + o], 0.16, P.plank);
    k.mid(() => { const n = k.d === 0 ? 11 : 5; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; k.box(0.3, 0.06, 0.9, -r * s + 2 * r * s * u, y0 + (y1 - y0) * u + 0.08, z, P.plank, { b: 0.01 }); } });
    k.box(0.9, 0.1, 2.1, (r + 0.25) * s, y1, 0, P.plank);
    k.fine(() => k.beam([-r * s, y0 + 1, z * 1.9], [r * s, y1 + 1, z * 1.9], 0.07, P.oak));
  }
  // The cab: a deck with a rail, walls to the waist, windows all round, a hipped roof.
  k.box(6.2, 0.28, 6.2, 0, 20.2, 0, P.oak);
  k.mid(() => { for (let q = 0; q < 4; q++) k.at(0, 20.3, 0, { ry: (q * Math.PI) / 2 }, () => {
    k.beam([-3, 1.05, 3], [3, 1.05, 3], 0.12, P.plank); k.beam([-3, 0.55, 3], [3, 0.55, 3], 0.08, P.plank);
    for (let i = 0; i < 5; i++) k.beam([-3 + i * 1.5, 0, 3], [-3 + i * 1.5, 1.1, 3], 0.12, P.oak);
    k.beam([1.9, -0.2, 3], [1.5, -2.6, 1.6], 0.2, P.oak); k.beam([-1.9, -0.2, 3], [-1.5, -2.6, 1.6], 0.2, P.oak);
  }); });
  k.shed(4, 4, 1.1, 20.34, P.red);
  for (let q = 0; q < 4; q++) k.at(0, 0, 0, { ry: (q * Math.PI) / 2 }, () => {
    k.lit(() => k.box(3.7, 1.25, 0.05, 0, 22.05, 1.95, P.lamp, { b: 0 }), 0.75);
    for (let i = 0; i < 5; i++) k.box(0.12, 1.35, 0.14, -2 + i, 22.05, 2, P.cream);
    k.box(4.2, 0.14, 0.2, 0, 21.42, 2.02, P.cream); k.box(4.2, 0.16, 0.2, 0, 22.75, 2.02, P.cream);
  });
  k.at(0, 22.85, 0, { ry: Math.PI / 4 }, () => k.cyl(4.1, 0.25, 1.9, 0, 0, 0, P.green, { seg: k.d === 2 ? 10 : k.d === 1 ? 7 : 4 }));
  k.cyl(0.4, 0.3, 0.35, 0, 24.6, 0, P.rust); k.cyl(0.06, 0.04, 2.6, 0, 24.8, 0, P.iron, { seg: 5 });
  k.sheet([[0, 27.3, 0], [0, 26.4, 0], [1.2, 26.55, 0.25], [1.5, 27, 0.1]], P.red, 0.05);
}

/** A furnace that cooked bog iron: a tapering stone stack with a brick lip, its casting arch, a wheel gone still. */
export function ironFurnace(k: Kit) {
  k.apron(8.2, P.earth, 0.2);
  k.top = [P.moss, 0.5];
  // Courses of rough stone, each smaller than the one under it.
  const rows = k.d === 0 ? 11 : k.d === 1 ? 6 : 3;
  for (let r = 0; r < rows; r++) {
    const u = r / rows, h = 10.4 / rows, w = 7.4 - u * 2.6, n = k.d === 0 ? 5 : k.d === 1 ? 2 : 1;
    for (let q = 0; q < 4; q++) k.at(0, 0, 0, { ry: (q * Math.PI) / 2 }, () => { for (let i = 0; i < n; i++) {
      const s = w / n, x = -w / 2 + (i + 0.5) * s + (r % 2 && n > 1 ? s * 0.24 : -s * 0.12);
      if (q === 0 && r / rows < 0.34 && Math.abs(x) < 1.3) continue; // the arch
      k.box(s - 0.05, h - 0.05, 1.5 + k.roll(-0.1, 0.12), x, h * (r + 0.5), w / 2 - 0.75, r % 3 ? P.stone : P.slab, { b: 0.12, ry: k.roll(-0.02, 0.02) });
    } });
  }
  for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; k.at(Math.cos(a) * 1.55, 2.1 + Math.sin(a) * 1.5, 3.85, { rz: a - Math.PI / 2 }, () => k.box(0.95, 0.62, 0.8, 0, 0, 0, P.brick, { b: 0.08 })); }
  k.box(2.6, 3.4, 0.3, 0, 1.6, 2.2, P.tar, { b: 0 });
  k.lit(() => k.box(1.5, 0.5, 0.15, 0, 0.35, 2.45, P.ember, { b: 0 }), 0.9);
  k.lathe([[2.3, 0], [2.2, 1.5], [2, 3.4], [2.25, 3.6], [2.3, 4], [1.7, 4], [1.6, 2.5]], 0, 10.2, 0, P.brick, { seg: 14 });
  for (const y of [10.9, 12.4]) k.lathe([[2.32, 0], [2.36, 0.16], [2.24, 0.2]], 0, y, 0, P.iron, { seg: 14 });
  // The sow: a cast bar still in its sand, and slag.
  k.mid(() => {
    k.box(3.2, 0.22, 0.5, 0.2, 0.22, 6.1, P.rust); for (let i = 0; i < 5; i++) k.box(0.28, 0.2, 1.1, -1.2 + i * 0.7, 0.2, 6.8, P.rust);
    for (let i = 0; i < 9; i++) k.rock(k.roll(0.25, 0.55), -4.6 + k.roll(-1, 1), 0.2, 4 + k.roll(-1.5, 1.6), i % 3 ? P.coal : P.teal);
  });
  // The bellows wheel, on two trestles, and its shaft into the wall.
  k.at(5.7, 2.7, -0.2, { ry: Math.PI / 2 }, () => { k.wheel(2.6, 0, 0, 0, P.dark, P.grey, 8, 0.34); const n = k.d === 0 ? 16 : 8; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; k.at(Math.cos(a) * 2.55, Math.sin(a) * 2.55, 0, { rz: a }, () => k.box(0.6, 0.07, 1.1, 0, 0, 0, P.grey, { b: 0.01 })); } });
  k.log([3.2, 2.7, -0.2], [7, 2.7, -0.2], 0.24, P.oak, { end: P.sawn });
  for (const s of [1, -1]) k.beam([6.8, -0.4, s * 1.5 - 0.2], [6.8, 2.8, -0.2], 0.3, P.oak);
}

/** A charcoal pit burning: billets stacked on end under turf, smoke holes, the collier's ladder, rake and barrel. */
export function charcoalKiln(k: Kit) {
  k.apron(3.9, P.coal, 0.1);
  k.top = [P.moss, 0.12];
  // The wood itself, a cone of billets leaned in to the chimney; turf covers all but the side still open.
  const n = k.d === 0 ? 34 : k.d === 1 ? 20 : 11, open = (a: number) => a > 0.75 && a < 2.4;
  const dome = [[3.45, -0.1], [3.42, 0.6], [3.15, 1.4], [2.55, 2.2], [1.6, 2.8], [0.75, 3.05]] as const, wide = (y: number) => { const j = Math.max(1, dome.findIndex((q) => q[1] >= y)), [r0, y0] = dome[j - 1]!, [r1, y1] = dome[j]!; return r0 + (r1 - r0) * ((y - y0) / (y1 - y0)); };
  k.lathe([[2.6, 0], [2.4, 1.2], [1.4, 2.5], [0.5, 2.8]], 0, 0, 0, P.tar, { seg: 14 });
  for (const [r0, r1, y0, y1, th] of [[3.05, 2.72, 0, 1.45, 0.19], [2.5, 1.35, 1.35, 2.62, 0.16]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + y0; if (!open(a % (Math.PI * 2))) continue;
    const q = a + k.roll(-0.03, 0.03), up = k.roll(-0.06, 0.16);
    k.log([Math.cos(q) * r0, y0, Math.sin(q) * r0], [Math.cos(q) * r1, y1 + up, Math.sin(q) * r1], th * k.roll(0.85, 1.1), [P.bark, 0x80604a, P.dark][i % 3]!, { r1: th * 0.8, end: P.sawn, seg: 8 });
  }
  // The turf coat: thick, ragged at its edge, scorched round the vents.
  const m = k.d === 0 ? 40 : k.d === 1 ? 22 : 12, rows = Array.from({ length: k.d ? 9 : 16 }, (_, j, y = -0.1 + 3.15 * Math.sin((j / (k.d ? 8 : 15)) * Math.PI * 0.5)) => [wide(y), y] as const), last = rows.length - 1, pos: number[] = [];
  const skin = (i: number, j: number, inner: number) => { const u = i / m, rag = (i === 0 ? 1 : i === m ? -1 : 0) * 0.1 * Math.sin((rows[j]![1]) * 5 + 1), a = 2.28 + u * 4.75 + rag, [r, y] = rows[j]!, R = r * (1 + 0.02 * Math.sin(a * 9 + rows[j]![1] * 3) + 0.018 * Math.sin(a * 17 + rows[j]![1] * 5)) - inner; return [Math.cos(a) * R, y - inner * 0.3, Math.sin(a) * R] as V3; };
  const quad = (a: V3, b: V3, c: V3, d: V3) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let j = 0; j + 1 < rows.length; j++) { for (let i = 0; i < m; i++) quad(skin(i, j, 0), skin(i, j + 1, 0), skin(i + 1, j + 1, 0), skin(i + 1, j, 0)); quad(skin(0, j, 0.34), skin(0, j + 1, 0.34), skin(0, j + 1, 0), skin(0, j, 0)); quad(skin(m, j, 0), skin(m, j + 1, 0), skin(m, j + 1, 0.34), skin(m, j, 0.34)); }
  for (let i = 0; i < m; i++) quad(skin(i, last, 0), skin(i, last, 0.3), skin(i + 1, last, 0.3), skin(i + 1, last, 0));
  const loose = new BufferGeometry(); loose.setAttribute("position", new Float32BufferAttribute(pos, 3));
  const turf = mergeVertices(loose, 0.002); turf.computeVertexNormals(); // welded, so the dome is round
  const vents = [2.95, 3.9, 4.9, 5.9];
  k.add(turf, (x, y, z) => { const a = (Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2), burn = Math.min(...vents.map((v) => Math.hypot((a - v) * 2.9, (y - 0.9) * 0.6 - 0.12))); return y > 2.95 || burn < 0.42 ? 0x2b2622 : burn < 0.62 ? 0x4d3b2c : Math.sin(a * 13 + y * 5) > 0.2 ? 0x584430 : 0x665038; }, 0.03);
  // Where it stops short of the wood, a thick broken rim of cut turf.
  for (const a0 of [2.36, 0.8]) for (let i = 0, n1 = k.d === 0 ? 13 : 7; i < n1; i++) { const y = 0.1 + (i / (n1 - 1)) * 2.75, r = wide(y) - 0.02, a = a0 + k.roll(-0.05, 0.05) * (3 / r); k.at(Math.cos(a) * r, y, Math.sin(a) * r, { ry: -a + Math.PI / 2, rx: -0.1 - (y / 3) ** 2 * 1.1 }, () => { k.box(k.roll(0.4, 0.62), k.roll(0.26, 0.38), 0.4, 0, 0, 0, i % 2 ? P.earth : 0x7d6746, { b: 0.08, rz: k.roll(-0.2, 0.2) }); k.box(k.roll(0.4, 0.6), k.roll(0.24, 0.34), 0.13, 0, 0.02, 0.23, i % 3 ? P.moss : 0x86a34c, { b: 0.05, rz: k.roll(-0.2, 0.2) }); }); }
  // Sods bedded in it, and grass that took root in a few.
  k.mid(() => { for (let i = 0; i < (k.d ? 12 : 30); i++) { const a = 2.45 + k.roll(0, 4.4), y = 0.15 + k.roll(0, 1) * 2.55, r = wide(y) - 0.17; k.ball(k.roll(0.3, 0.5), k.roll(0.2, 0.32), k.roll(0.24, 0.36), Math.cos(a) * r, y, Math.sin(a) * r, i % 4 ? [0x584430, 0x4d3b2a, 0x6b543a][i % 3]! : 0x3a2e24, { seg: 8 }); if (i % 6 === 0) for (let j = 0; j < 5; j++) { const b = a + (j - 2) * 0.05, q = wide(y) + 0.12; k.sheet([[Math.cos(b - 0.02) * q, y + 0.1, Math.sin(b - 0.02) * q], [Math.cos(b) * (q + 0.2), y + 0.5, Math.sin(b) * (q + 0.2)], [Math.cos(b + 0.02) * q, y + 0.1, Math.sin(b + 0.02) * q]], P.moss, 0.012); } } });
  // It burns: coals in the vents and between the billets, a glowing throat, smoke rolling off the top.
  for (const a of vents) k.lit(() => k.ball(0.17, 0.15, 0.17, Math.cos(a) * 3.28, 0.85, Math.sin(a) * 3.28, P.ember, { seg: 7 }), 1);
  for (const a of [0.8, 1.4, 2]) k.lit(() => k.ball(0.2, 0.3, 0.2, Math.cos(a) * 2.5, 0.5, Math.sin(a) * 2.5, P.ember, { seg: 6 }), 1);
  k.lit(() => k.ball(0.62, 0.16, 0.62, 0, 3, 0, P.ember, { seg: 10 }), 1);
  // One soft plume that swells as it leans away.
  k.flesh([{ a: [0, 3.05, 0], b: [0.15, 3.6, 0], r: 0.2, r1: 0.3 }, { a: [0.3, 4.05, 0.08], r: 0.42 }, { a: [0.72, 4.6, 0], r: 0.56 }, { a: [1.35, 5.15, 0.1], r: 0.7 }, { a: [2.1, 5.5, -0.05], r: 0.5 }], (_x, y) => (y < 3.4 ? 0xcfc4b4 : y < 4.4 ? 0xe2dbd0 : 0xf0ece4), 0.13, 0.12);
  k.mid(() => {
    for (const s of [0.28, -0.28]) k.log([-4.3, 0, s], [-1.7, 3.1, s], 0.07, P.oak, { seg: 6 });
    for (let i = 0; i < 7; i++) k.log([-4.02 + i * 0.36, 0.33 + i * 0.429, -0.34], [-4.02 + i * 0.36, 0.33 + i * 0.429, 0.34], 0.05, P.plank, { seg: 5 });
    barrel(k, 2.8, 0, -2.7, 0.5); k.log([3.5, 0, -1.5], [2.65, 2.1, -1.75], 0.05, P.oak, { seg: 5 });
    for (let i = 0; i < 5; i++) k.box(0.05, 0.24, 0.05, 2.55 + i * 0.09, 2.2, -1.9 + i * 0.08, P.iron, { b: 0 });
    for (let i = 0; i < 6; i++) k.log([-0.9 + i * 0.3 - (i > 3 ? 1.1 : 0), i > 3 ? 0.55 : 0.2, -4], [-0.9 + i * 0.3 - (i > 3 ? 1.1 : 0), i > 3 ? 0.55 : 0.2, -3.1], 0.16, P.bark, { end: P.sawn, seg: 8 });
  });
}

/** A stave barrel on its foot, `s` metres in radius. */
export function barrel(k: Kit, x: number, y: number, z: number, s = 0.4, wood: number = P.oak, full?: number) {
  k.at(x, y, z, { s: s / 0.4 }, () => {
    k.lathe([[0.31, 0], [0.38, 0.22], [0.4, 0.48], [0.38, 0.74], [0.31, 0.96], [0.27, 0.96], [0.27, 0.88], [0, 0.88]], 0, 0, 0, wood, { seg: 13 });
    k.mid(() => { for (const [r, h] of [[0.355, 0.1], [0.4, 0.33], [0.4, 0.6], [0.35, 0.82]] as const) k.lathe([[r, 0], [r + 0.018, 0.01], [r + 0.018, 0.06], [r, 0.07]], 0, h, 0, P.iron, { seg: 13 }); });
    if (full !== undefined) k.ball(0.27, 0.12, 0.27, 0, 0.9, 0, full);
  });
}

/** A cranberry grower's cart: heaped red bog crates, a wooden scoop, one crate tipped and spilled. */
export function cranberryCart(k: Kit) {
  k.apron(2.8, P.sand, 0.08);
  k.wheel(0.82, -0.25, 0.82, 0.98, P.oak, P.iron, 10); k.wheel(0.82, -0.25, 0.82, -0.98, P.oak, P.iron, 10);
  k.log([-0.25, 0.82, -1.1], [-0.25, 0.82, 1.1], 0.08, P.dark, { seg: 7 });
  for (const s of [0.55, -0.55]) k.beam([-1.6, 1.0, s], [2.9, 0.55, s * 0.8], 0.13, P.oak);
  k.log([2.85, 0.55, -0.6], [2.85, 0.55, 0.6], 0.06, P.plank, { seg: 6 }); k.beam([2.2, 0, 0.42], [2.2, 0.62, 0.42], 0.1, P.oak);
  k.at(-0.2, 1.08, 0, { rz: -0.1 }, () => k.boards(2.7, 1.5, -1.35, -0.75, 0, P.plank, { n: 5, lie: true }));
  k.at(-0.2, 1.1, 0, { rz: -0.1 }, () => {
    k.at(0, 0, 0, { rx: -Math.PI / 2 }, () => k.boards(2.7, 1.6, -1.35, -0.8, 0, P.plank, { n: 5, lie: true, th: 0.09 }));
    const put = (x: number, y: number, z: number, ry: number) => k.at(x, y, z, { ry }, () => crate(k));
    put(-0.8, 0.06, 0.36, 0.05); put(-0.8, 0.06, -0.38, -0.04); put(0.1, 0.06, 0.38, 0); put(0.1, 0.06, -0.36, 0.06); put(-0.4, 0.52, 0.05, 0.3); put(0.95, 0.06, 0, 1.5);
  });
  // The tipped crate and its berries, and the long-toothed scoop.
  k.at(-2.2, 0.35, 1.1, { rz: 1.75, ry: 0.5 }, () => crate(k, false));
  k.mid(() => { for (let i = 0; i < (k.d === 0 ? 30 : 9); i++) k.ball(0.075, 0.07, 0.075, -2.5 + k.roll(-0.7, 0.4), 0.13, 1.3 + k.roll(-0.6, 0.6), P.red, { seg: 6 }); });
  k.at(1.4, 0.2, 1.35, { ry: 0.6, rz: 0.35 }, () => { k.box(0.6, 0.06, 0.62, 0, 0, 0, P.sawn); for (const s of [1, -1]) k.box(0.6, 0.36, 0.05, 0, 0.18, s * 0.3, P.sawn); k.box(0.06, 0.4, 0.6, -0.3, 0.2, 0, P.sawn); k.log([-0.3, 0.5, -0.2], [-0.3, 0.5, 0.2], 0.04, P.oak, { seg: 6 }); k.fine(() => { for (let i = 0; i < 9; i++) k.beam([0.28, 0, -0.27 + i * 0.067], [0.72, 0.05, -0.27 + i * 0.067], 0.026, P.dark); }); });
}
function crate(k: Kit, full = true) {
  for (const s of [1, -1]) { k.boards(0.82, 0.42, -0.41, 0, s * 0.3, P.sawn, { n: 3, lie: true, th: 0.035 }); k.at(0, 0, 0, { ry: Math.PI / 2 }, () => k.boards(0.6, 0.42, -0.3, 0, s * 0.41, P.sawn, { n: 2, lie: true, th: 0.05 })); }
  k.box(0.78, 0.04, 0.58, 0, 0.02, 0, P.sawn, { b: 0 });
  if (!full) return;
  k.box(0.76, 0.3, 0.56, 0, 0.2, 0, P.red, { b: 0.05 });
  k.fine(() => { for (let i = 0; i < 26; i++) k.ball(0.075, 0.065, 0.075, k.roll(-0.34, 0.34), 0.38 + k.roll(0, 0.05), k.roll(-0.23, 0.23), i % 5 ? P.red : 0xd9583c, { seg: 5 }); });
  k.mid(() => k.box(0.66, 0.09, 0.46, 0, 0.38, 0, P.red, { b: 0.04 }));
}

/** A great blue heron, taller than your chest: slate back, black plume, a neck like a question mark. It lifts off. */
export function heron(k: Kit) {
  wader(k, { body: 0x6f8ba3, wing: 0x557089, tip: 0x2c3846, neck: 0xb9c0bd, face: P.white, bill: P.yellow, leg: 0x4a443a, iris: 0xf2c83c, plume: 0x23292f, s: 1 });
}
export interface Wader { body: number; wing: number; tip: number; neck: number; face: number; bill: number; leg: number; iris: number; plume?: number; s: number; spoon?: boolean }
/** A long-legged wading bird facing +x: how both the heron and the spoonbill are drawn. */
export function wader(k: Kit, c: Wader) {
  k.at(0, 0, 0, { s: c.s }, () => {
    k.ball(0.42, 0.24, 0.21, -0.02, 0.98, 0, c.body, { rz: 0.22 }); k.ball(0.22, 0.2, 0.17, 0.24, 1.04, 0, c.body);
    k.limb("tail", [-0.35, 0.92, 0], 0, () => { for (const s of [0.05, 0, -0.05]) k.sheet([[-0.3, 0.94, s * 1.5], [-0.72, 0.8, s * 2.4], [-0.68, 0.74, s * 2.2], [-0.28, 0.84, s]], c.wing, 0.025); });
    for (const s of [1, -1]) k.limb("wing", [0.12, 1.1, s * 0.15], 0, () => {
      k.tube([[0.18, 1.1, s * 0.14], [0.26, 1.14, s * 0.5], [0.1, 1.12, s * 1.05]], [0.075, 0.06, 0.035], c.wing, { seg: 6 });
      const n = k.d === 0 ? 8 : 4;
      for (let i = 0; i < n; i++) { const u = i / (n - 1), z0 = 0.16 + u * 0.86, x1 = -0.42 + u * 0.16 + (u > 0.8 ? 0.06 : 0), z1 = z0 + 0.1 + u * u * 0.5, w = 0.95 / n; k.sheet([[0.2 - u * 0.06, 1.12, s * z0], [x1, 1.07, s * z1], [x1 + 0.04, 1.07, s * (z1 + w)], [0.2 - u * 0.06, 1.13, s * (z0 + w)]], u > 0.5 ? c.tip : c.wing, 0.022); }
    });
    for (const s of [1, -1]) k.leg([0.02, 0.86, s * 0.09], [-0.07, 0.45, s * 0.09], [0.03, 0.02, s * 0.09], 0.026, c.leg, s > 0 ? 0 : 0.5, () => { for (const a of [-0.5, 0, 0.5, Math.PI]) k.tube([[0, 0.01, 0], [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15]], [0.02, 0.01], c.leg, { seg: 4, steps: 1 }); });
    k.tube([[0.3, 1.06, 0], [0.52, 1.2, 0], [0.4, 1.42, 0], [0.42, 1.62, 0], [0.54, 1.72, 0]], [0.13, 0.085, 0.066, 0.062, 0.075], c.neck, { seg: 8, steps: 14 });
    k.ball(0.135, 0.105, 0.095, 0.6, 1.75, 0, c.face);
    if (c.spoon) { k.tube([[0.7, 1.73, 0], [0.92, 1.64, 0], [1.1, 1.56, 0]], [0.045, 0.028, 0.035], c.bill, { seg: 6 }); k.ball(0.13, 0.028, 0.095, 1.15, 1.54, 0, c.bill, { rz: -0.4 }); }
    else k.tube([[0.68, 1.75, 0], [0.88, 1.735, 0], [1.14, 1.7, 0]], [0.05, 0.032, 0.006], c.bill, { seg: 6 });
    if (c.plume !== undefined) { const p = c.plume; for (const s of [1, -1]) k.tube([[0.66, 1.82, s * 0.05], [0.5, 1.86, s * 0.07], [0.24, 1.72, s * 0.05]], [0.022, 0.03, 0.004], p, { seg: 5 }); k.fine(() => { for (let i = 0; i < 5; i++) k.tube([[0.44 + i * 0.02, 1.26, (i - 2) * 0.035], [0.43, 1.1, (i - 2) * 0.05], [0.4, 0.92, (i - 2) * 0.05]], [0.018, 0.014, 0.003], c.neck, { seg: 4, steps: 3 }); }); }
    k.eyes(0.034, 0.655, 1.785, 0.066, c.iris);
  });
}

/** An eastern box turtle: a high dome painted in yellow dashes, orange cheeks, and a door it shuts. */
export function boxTurtle(k: Kit) {
  const skin = (x: number, y: number, z: number) => (Math.sin(x * 70 + z * 40) + Math.sin(z * 90 - y * 60) > 0.9 ? P.yellow : 0x7a4f28);
  // Where the shell's plates are centred: five down the back, four a side.
  const plates: V3[] = [[0.86, 0.5, 0], [0.45, 0.9, 0], [0, 1, 0], [-0.45, 0.9, 0], [-0.86, 0.5, 0]];
  for (const s of [1, -1]) for (const x of [0.62, 0.22, -0.22, -0.62]) plates.push([x, 0.52, s * (0.85 - Math.abs(x) * 0.35)]);
  const near = (x: number, y: number, z: number) => { let a = 9, b = 9, best = 0; plates.forEach((p, i) => { const d = Math.hypot(x - p[0], y - p[1], z - p[2]); if (d < a) { b = a; a = d; best = i; } else if (d < b) b = d; }); return { seam: b - a, off: a, p: plates[best]! }; };
  k.at(0, 0, 0, { s: 1.75 }, () => {
    const shell = new SphereGeometry(1, k.seg(56), k.seg(26), 0, Math.PI * 2, 0, Math.PI * 0.52), at = shell.getAttribute("position");
    const RX = 0.31, RY = 0.245, RZ = 0.26, Y0 = 0.09;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i), z = at.getZ(i), n = near(x, y, z), rim = y < 0.24, flare = 1 + 0.13 * clamp01((0.24 - y) / 0.24);
      const up = 1 + (rim ? 0 : 0.055 * clamp01(n.seam / 0.14) + 0.03 * clamp01(1 - n.off / 0.3));
      at.setXYZ(i, x * RX * up * flare, y * RY * up + Y0, z * RZ * up * flare);
    }
    shell.computeVertexNormals();
    k.add(shell, (X, Y, Z) => {
      const x = X / RX, y = (Y - Y0) / RY, z = Z / RZ;
      if (y < 0.24) return Math.sin(Math.atan2(z, x) * 22) > 0.45 ? P.yellow : 0x3b2a1a;
      const l = Math.hypot(x, y, z) || 1, n = near(x / l, y / l, z / l);
      if (n.seam < 0.07) return 0x1f1610;
      const px = n.p[0], pz = n.p[2], ray = Math.sin(Math.atan2(z / l - pz, x / l - px) * 6 + px * 5);
      return n.off < 0.07 || (ray > 0.35 && n.off < 0.42) ? P.yellow : 0x4a321d;
    }, 0.02);
    k.ball(0.29, 0.05, 0.24, 0, 0.095, 0, 0xd2a648);
    k.limb("head", [0.18, 0.13, 0], 0, () => {
      k.flesh([{ a: [0.2, 0.12, 0], b: [0.36, 0.2, 0], r: 0.055, r1: 0.05 }, { a: [0.39, 0.225, 0], b: [0.45, 0.215, 0], r: 0.062, r1: 0.045 }, { a: [0.475, 0.2, 0], r: 0.03, sz: 1.2 }], (x, y, z) => (x > 0.47 ? 0x6a4526 : Math.sin(y * 95 + z * z * 300) > 0.35 && x > 0.3 ? P.yellow : 0xc4682a), 0.013, 0.012);
      k.eyes(0.019, 0.432, 0.24, 0.046, 0xc23a22);
    });
    for (const x of [0.19, -0.19]) for (const s of [1, -1]) k.limb("head", [x * 0.5, 0.13, s * 0.1], 0, () => {
      const o = Math.sign(x) * 0.05;
      k.flesh([{ a: [x * 0.8, 0.12, s * 0.15], b: [x + o, 0.065, s * 0.235], r: 0.055, r1: 0.05 }, { a: [x + o, 0.065, s * 0.235], b: [x + o * 1.5, 0.03, s * 0.25], r: 0.045, r1: 0.04 }], skin, 0.018, 0.015);
      k.mid(() => { for (const c of [-0.028, 0, 0.028]) k.tube([[x + o * 1.5 + 0.02, 0.025, s * 0.25 + c], [x + o * 1.5 + 0.075, 0.005, s * 0.255 + c * 1.3]], [0.012, 0.003], 0xe0cfa4, { seg: 4, steps: 1 }); });
    });
    k.limb("head", [-0.2, 0.12, 0], 0, () => k.tube([[-0.28, 0.1, 0], [-0.4, 0.04, 0.02]], [0.03, 0.005], 0x7a4f28, { seg: 6 }));
  });
}
