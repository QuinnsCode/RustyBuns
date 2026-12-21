// Region 7, the Bayou and the Everglades: a stranded paddle steamer, a cabin on stilts, a pirogue and its traps, a crab
// boil, a roseate spoonbill and a young alligator.
import { barrel, wader } from "./pines.ts";
import { P } from "./paint.ts";
import type { Kit, V3 } from "./kit.ts";

/** Moss hanging from a line between two points. */
function moss(k: Kit, a: V3, b: V3, n: number) {
  k.mid(() => { for (let i = 0; i < (k.d === 0 ? n : Math.ceil(n / 2)); i++) { const u = (i + k.roll(0.1, 0.9)) / n, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, z = a[2] + (b[2] - a[2]) * u, L = k.roll(0.5, 1.4); k.tube([[x, y, z], [x + k.roll(-0.08, 0.08), y - L * 0.5, z], [x + k.roll(-0.1, 0.1), y - L, z]], [0.07, 0.1, 0.01], 0x93a078, { seg: 4, steps: 3 }); } });
}

/** A paddle steamer the river left in a field: two decks of gingerbread, twin stacks, her red wheel stopped, listing. */
export function steamer(k: Kit) {
  k.apron(8, P.mud, 0.25, 2);
  k.at(0, 0, 0, { rx: 0.07, rz: 0.025 }, () => {
    // Hull, guards and the main deck.
    k.tube([[-11, 0.7, 0], [0, 0.6, 0], [9, 0.75, 0], [12.4, 1.2, 0]], [3.2, 3.3, 2.7, 0.3], P.white, { seg: 10, steps: 12 });
    k.box(24, 0.3, 7.6, -0.6, 1.75, 0, P.plank); k.sheet([[11.4, 1.9, 3.8], [15, 1.95, 0], [11.4, 1.9, -3.8]], P.plank, 0.28);
    const deck = (y: number, w: number, d: number, x: number, n: number) => {
      k.at(x, y, 0, {}, () => {
        k.shed(w * 0.84, d * 0.56, 2.5, 0.15, P.white, { ragged: 0.03 });
        for (const s of [1, -1]) k.at(0, 0, 0, { ry: s > 0 ? 0 : Math.PI }, () => { const m = k.d === 2 ? Math.ceil(n / 2) : n; for (let i = 0; i < m; i++) { const q = -w * 0.4 + ((i + 0.5) / m) * w * 0.8; if (i % 3 === 1) { k.box(0.85, 2, 0.1, q, 1.2, d * 0.28 + 0.06, P.teal); } else k.window(0.75, 1.1, q, 1.5, d * 0.28 + 0.04, P.teal); } });
        const posts = k.d === 0 ? n + 3 : Math.ceil(n / 2) + 1;
        for (const s of [1, -1]) {
          for (let i = 0; i <= posts; i++) { const q = -w / 2 + (i / posts) * w; k.beam([q, 0, (s * d) / 2], [q, 2.75, (s * d) / 2], 0.15, P.white); k.fine(() => { for (const e of [1, -1]) if (Math.abs(q + e * 0.4) < w / 2) k.sheet([[q, 2.7, (s * d) / 2], [q + e * 0.5, 2.7, (s * d) / 2], [q + e * 0.12, 2.5, (s * d) / 2], [q, 2.15, (s * d) / 2]], P.white, 0.05); }); }
          k.mid(() => { k.beam([-w / 2, 0.95, (s * d) / 2], [w / 2, 0.95, (s * d) / 2], 0.09, P.red); k.beam([-w / 2, 0.5, (s * d) / 2], [w / 2, 0.5, (s * d) / 2], 0.06, P.white); });
        }
        k.box(w + 0.5, 0.22, d + 0.5, 0, 2.85, 0, P.cream);
      });
    };
    deck(1.9, 20, 6.6, -1, 9); deck(4.95, 17, 5.9, -1.2, 8);
    // The pilot house, the stacks with their crowns, and the steam pipes.
    k.at(2.4, 8, 0, {}, () => { k.shed(3, 2.8, 1, 0, P.white); k.lit(() => k.box(2.9, 1, 2.7, 0, 1.45, 0, P.lamp, { b: 0 }), 0.7); for (const x of [-1.5, 0, 1.5]) for (const z of [-1.4, 1.4]) k.box(0.14, 1.2, 0.14, x, 1.5, z, P.white); k.at(0, 2.05, 0, { ry: Math.PI / 4 }, () => k.cyl(2.6, 0.3, 1.1, 0, 0, 0, P.red, { seg: k.d === 2 ? 10 : k.d === 1 ? 7 : 4 })); k.lathe([[0.1, 0], [0.22, 0.3], [0.05, 0.6], [0.1, 0.8], [0, 0.95]], 0, 3.1, 0, P.brass, { seg: 9 }); });
    for (const s of [1, -1]) k.at(6.2, 7.9, s * 1.7, { rz: s > 0 ? 0 : 0.13 }, () => { k.lathe([[0.55, -2.8], [0.5, 5.6], [0.7, 5.8], [0.62, 6], [0.9, 6.7], [0.75, 6.75], [0.5, 6]], 0, 0, 0, P.tar, { seg: 14 }); k.mid(() => { const n = 10; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; k.at(Math.cos(a) * 0.86, 6.65, Math.sin(a) * 0.86, { ry: -a, rz: -0.35 }, () => k.sheet([[0, 0, 0.24], [0, 0.55, 0], [0, 0, -0.24]], P.red, 0.05)); } for (const y of [1.6, 3.8]) k.lathe([[0.53, 0], [0.6, 0.04], [0.53, 0.09]], 0, y, 0, P.red, { seg: 14 }); }); });
    k.log([6.2, 12.6, -1.6], [6.2, 12.6, 1.6], 0.07, P.iron, { seg: 5 });
    // The wheel at her stern.
    const n = k.d === 0 ? 14 : 8;
    k.at(-14, 3.1, 0, {}, () => { for (const z of [-2.6, 0, 2.6]) k.at(0, 0, z, {}, () => { k.lathe([[3.05, -0.08], [3.25, 0], [3.05, 0.08]], 0, 0, 0, P.red, { rx: Math.PI / 2, seg: 24 }); k.mid(() => { for (let i = 0; i < n; i += 2) { const a = (i / n) * 6.28; k.beam([0, 0, 0], [Math.cos(a) * 3.1, Math.sin(a) * 3.1, 0], 0.16, P.red); } }); }); for (let i = 0; i < n; i++) { if (i === 3 || i === 9) continue; const a = (i / n) * 6.28; k.at(Math.cos(a) * 3, Math.sin(a) * 3, 0, { rz: a }, () => k.box(0.85, 0.12, 5.7, 0, 0, 0, i % 4 ? P.red : P.cedar, { b: 0.02 })); } k.log([0, 0, -3.1], [0, 0, 3.1], 0.24, P.iron, { seg: 9 }); });
    for (const s of [1, -1]) k.beam([-10.8, 2.3, s * 3.1], [-14.3, 3.1, s * 3.1], 0.42, P.white);
    // The landing stage on its derrick.
    k.log([10.4, 2, 0], [10.4, 8.4, 0], 0.16, P.oak, { seg: 8 }); k.at(14, 2.6, 1.5, { rz: -0.32, ry: -0.2 }, () => k.boards(6.5, 1.3, -3, -0.6, 0, P.plank, { n: 4, lie: true })); k.log([10.4, 8.3, 0], [16, 1.7, 1.5], 0.05, P.rope, { seg: 4 });
    moss(k, [-10, 7.9, 3.1], [6, 7.9, 3.1], 12); moss(k, [-10, 4.85, -3.4], [8, 4.85, -3.4], 9);
  });
  for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; k.lathe([[0.42, 0], [0.24, 0.5], [0.15, k.roll(0.8, 1.7)], [0, 1.8]], k.roll(-11, 11), -0.1, s * k.roll(4.8, 7), P.cedar, { seg: 7 }); }
}

/** A cabin on stilts: tin roof, a porch lamp, a pier that walks down to a skiff, nets and moss hung out together. */
export function stiltCabin(k: Kit) {
  k.apron(6, P.mud, 0.1, 1.35);
  for (const x of [-3.4, 0, 3.4]) for (const z of [-2.6, 0, 3.4]) k.log([x * 1.02, -0.8, z * 1.02], [x, 3.3, z], 0.21, P.bark, { seg: 8 });
  k.mid(() => { for (const z of [-2.6, 3.4]) for (const x of [-3.4, 0]) k.beam([x, 0.6, z], [x + 3.4, 2.9, z], 0.13, P.grey); });
  k.box(8, 0.26, 7.4, 0, 3.4, 0.5, P.oak); k.fine(() => k.at(0, 3.56, 0.5, { rx: -Math.PI / 2 }, () => k.boards(8.1, 7.5, -4.05, -3.75, 0, P.plank, { n: 18, ragged: 0.1 })));
  k.at(0, 3.55, -0.7, {}, () => {
    k.shed(6.8, 4.2, 2.6, 0, P.verdigris, { gable: 1.6, ragged: 0.03 }); k.roof(6.8, 4.2, 2.6, 1.7, P.rust, { tin: true, over: 0.5 });
    k.boards(1, 2.05, -0.5, 0, 2.14, P.red, { n: 3 }); k.box(1.25, 0.12, 0.14, 0, 2.15, 2.16, P.cream); for (const x of [-0.62, 0.62]) k.box(0.12, 2.2, 0.14, x, 1.08, 2.16, P.cream);
    for (const x of [-2.1, 2.1]) k.window(1, 1, x, 1.45, 2.13, P.cream); k.at(3.42, 0, 0, { ry: Math.PI / 2 }, () => k.window(1, 1, 0, 1.45, 0.02, P.cream));
    k.box(0.8, 3.9, 0.8, -2.4, 3.3, -1.3, P.brick, { b: 0.06 }); k.box(1, 0.22, 1, -2.4, 5.25, -1.3, P.stone);
  });
  // The porch roof, its posts and rail, and a lamp.
  k.at(0, 6.1, 2.75, { rx: 0.24 }, () => { const n = k.d === 0 ? 8 : 3; for (let i = 0; i < n; i++) k.box(7.8 / n - 0.02, 0.07, 3, -3.9 + ((i + 0.5) * 7.8) / n, 0, 0, i % 3 ? P.rust : P.tin, { b: 0.01 }); });
  for (const x of [-3.7, -1.3, 1.3, 3.7]) k.beam([x, 3.5, 4], [x, 5.85, 4], 0.15, P.oak);
  k.mid(() => { for (const [a, b] of [[-3.7, -1.3], [1.3, 3.7]] as const) { k.beam([a, 4.45, 4], [b, 4.45, 4], 0.09, P.oak); k.fine(() => { for (let i = 1; i < 7; i++) k.beam([a + ((b - a) * i) / 7, 3.5, 4], [a + ((b - a) * i) / 7, 4.45, 4], 0.05, P.oak); }); } });
  k.lit(() => k.ball(0.15, 0.2, 0.15, 1.3, 5.2, 4.2, P.lamp, { seg: 8 })); k.cyl(0.2, 0.04, 0.16, 1.3, 5.38, 4.2, P.iron, { seg: 8 });
  // Steps down, and the pier.
  for (let i = 0; i < 9; i++) k.box(1.5, 0.09, 0.36, 0, 3.2 - i * 0.29, 4.4 + i * 0.32, P.plank); for (const s of [0.75, -0.75]) k.beam([s, 3.3, 4.2], [s, 0.5, 7.2], 0.14, P.oak);
  k.at(0, 0.62, 9.2, { rx: -Math.PI / 2 }, () => k.boards(1.6, 4.4, -0.8, -2.2, 0, P.grey, { n: 13, lie: true, th: 0.09, ragged: 0.2 })); for (const z of [7.4, 9.2, 11.1]) for (const x of [-0.8, 0.8]) k.log([x, -0.6, z], [x, z > 11 ? 1.6 : 1, z], 0.11, P.bark, { seg: 7 });
  k.at(1.9, 0.12, 9.8, { ry: 1.45 }, () => pirogue(k, P.blue));
  // Nets on a pole, and moss from the eaves.
  k.mid(() => { k.log([-6.2, 0, 2.6], [-6.2, 3.6, 2.6], 0.09, P.bark, { seg: 6 }); k.log([-6.3, 3.3, 2.6], [-3.8, 3.6, 3], 0.07, P.oak, { seg: 6 }); for (let i = 0; i < 7; i++) k.log([-6 + i * 0.34, 3.35 + i * 0.04, 2.65 + i * 0.05], [-5.9 + i * 0.28, 1.5 + (i % 3) * 0.2, 2.9], 0.02, P.rope, { seg: 3 }); for (let j = 0; j < 4; j++) k.log([-6, 3 - j * 0.42, 2.7], [-4.1, 3.2 - j * 0.42, 2.95], 0.018, P.rope, { seg: 3 }); });
  moss(k, [-3.8, 5.75, 4.2], [3.8, 5.75, 4.2], 9);
}
/** A pirogue lying along x, 3.8 m, on its keel. */
function pirogue(k: Kit, hex: number) {
  const N = k.d === 0 ? 10 : k.d === 1 ? 6 : 4, st = (i: number) => { const u = (i / N) * 2 - 1, f = 1 - Math.abs(u) ** 2.2, e = Math.abs(u) ** 3 * 0.24; return { x: u * 1.95, y: e, b: 0.27 * f, w: 0.42 * f + 0.015 }; };
  for (let i = 0; i < N; i++) { const a = st(i), b = st(i + 1); for (const s of [1, -1]) { k.sheet([[a.x * 0.94, a.y, s * a.b], [b.x * 0.94, b.y, s * b.b], [b.x, b.y + 0.36, s * b.w], [a.x, a.y + 0.36, s * a.w]], hex, 0.05); k.beam([a.x, a.y + 0.37, s * a.w], [b.x, b.y + 0.37, s * b.w], 0.055, P.oak); } k.sheet([[a.x * 0.94, a.y, a.b], [b.x * 0.94, b.y, b.b], [b.x * 0.94, b.y, -b.b], [a.x * 0.94, a.y, -a.b]], P.plank, 0.05); }
  k.box(0.28, 0.04, 0.72, -0.6, 0.24, 0, P.plank); k.box(0.28, 0.04, 0.66, 0.75, 0.24, 0, P.plank); k.log([-1.3, 0.42, 0.2], [1.2, 0.45, -0.2], 0.028, P.sawn, { seg: 5 }); k.mid(() => k.box(0.5, 0.03, 0.18, 1.4, 0.46, -0.22, P.sawn, { ry: 0.16 }));
}

/** A pirogue up on sawhorses, being tarred, and a stack of crab traps with their floats. */
export function pirogueRack(k: Kit) {
  k.apron(3, P.mud, 0.08, 1.1);
  // The boat comes first: long, low on two chocks, and tipped so you see into her.
  for (const x of [-1.25, 1.3]) { for (const s of [1, -1]) k.beam([x, 0, s * 0.62], [x, 0.5, s * 0.5], 0.18, P.oak); k.beam([x, 0.46, -0.85], [x, 0.46, 0.85], 0.2, P.oak); }
  k.at(0, 0.62, 0.35, { rx: 0.36, s: 1.42 }, () => pirogue(k, 0x4f8a4a));
  const trap = (x: number, y: number, z: number, ry: number) => k.at(x, y, z, { ry }, () => {
    for (const q of k.d < 2 ? [0.12, 0.31, 0.5] : []) for (const s of [1, -1]) k.beam([s * 0.43, q, -0.4], [s * 0.43, q, 0.4], 0.022, P.tin); // wire, both ways
    k.mid(() => { for (const s of [1, -1]) { k.at(0, 0.31, s * 0.41, { rx: s * Math.PI / 2 }, () => k.lathe([[0.23, 0], [0.25, 0.02], [0.23, 0.04]], 0, 0, 0, P.oak, { seg: 12 })); for (let i = 0; i < 8; i++) { const a = i * 0.785; k.beam([Math.cos(a) * 0.23, 0.31 + Math.sin(a) * 0.23, s * 0.42], [Math.cos(a) * 0.09, 0.31 + Math.sin(a) * 0.09, s * 0.1], 0.018, P.tin); } } }); // the funnel a crab walks in by
    for (const q of [0, 0.62]) for (const s of [1, -1]) { k.beam([-0.42, q, s * 0.4], [0.42, q, s * 0.4], 0.055, P.oak); k.beam([s * 0.42, q, -0.4], [s * 0.42, q, 0.4], 0.055, P.oak); }
    for (const a of [1, -1]) for (const s of [1, -1]) k.beam([a * 0.42, 0, s * 0.4], [a * 0.42, 0.62, s * 0.4], 0.055, P.oak);
    k.mid(() => { const n = k.d === 0 ? 6 : 3; for (let i = 1; i < n; i++) { const u = -0.42 + (0.84 * i) / n; for (const s of [1, -1]) { k.beam([u, 0, s * 0.4], [u, 0.62, s * 0.4], 0.02, P.tin); k.beam([s * 0.42, 0, u * 0.95], [s * 0.42, 0.62, u * 0.95], 0.02, P.tin); } k.beam([u, 0.62, -0.4], [u, 0.62, 0.4], 0.02, P.tin); } });
  });
  for (const [x, y, z, ry] of [[-2.55, 0.05, 1.7, 0.25], [-1.55, 0.05, 1.95, -0.12], [-2.05, 0.77, 1.8, 0.1]] as const) k.at(x, y, z, { ry, s: 1.12 }, () => trap(0, 0, 0, 0));
  for (const [x, z, c] of [[0.25, 2.1, P.red], [0.6, 1.8, P.white], [-2.05, 1.8, P.yellow]] as const) k.ball(0.17, 0.23, 0.17, x, c === P.yellow ? 1.63 : 0.18, z, c, { seg: 9, rx: c === P.yellow ? 0 : 1.3 });
  k.mid(() => {
    k.tube([[-0.2, 0.1, 1.95], [0.4, 0.09, 2.3], [1, 0.09, 2.1], [0.9, 0.09, 1.7], [0.5, 0.09, 1.9]], 0.025, P.rope, { seg: 5 });
    // The tar pot over its coals, and a brush.
    k.at(1.95, 0, 1.5, {}, () => { k.lit(() => k.ball(0.26, 0.08, 0.26, 0, 0.1, 0, P.ember, { seg: 8 })); for (let i = 0; i < 6; i++) { const a = i * 1.047; k.rock(0.15, Math.cos(a) * 0.36, 0.08, Math.sin(a) * 0.36, P.slab); } k.lathe([[0.14, 0], [0.27, 0.1], [0.29, 0.28], [0.24, 0.4], [0.27, 0.44], [0.2, 0.44], [0.2, 0.38], [0, 0.38]], 0, 0.2, 0, P.tar, { seg: 13 }); k.log([0.05, 0.5, 0], [0.4, 1.15, 0.1], 0.025, P.sawn, { seg: 5 }); });
    barrel(k, 2.2, 0, -0.9, 0.36);
  });
}

/** A crab boil waiting for company: a great pot steaming on a tripod, a long newspaper table, a lantern string, red claws. */
export function crabBoil(k: Kit) {
  k.apron(2.8, P.mud, 0.08);
  k.at(-1.2, 0, 0, {}, () => {
    k.lit(() => { k.ball(0.45, 0.14, 0.45, 0, 0.14, 0, P.ember, { seg: 9 }); k.fine(() => { for (let i = 0; i < 6; i++) k.cyl(0.11, 0.01, 0.42, k.roll(-0.3, 0.3), 0.15, k.roll(-0.3, 0.3), P.yellow, { seg: 5 }); }); });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; k.log([Math.cos(a) * 0.95, 0.1, Math.sin(a) * 0.95], [Math.cos(a) * 0.2, 0.2, Math.sin(a) * 0.2], 0.09, P.bark, { end: P.sawn, seg: 7 }); }
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.log([Math.cos(a) * 1.15, -0.1, Math.sin(a) * 1.15], [Math.cos(a) * -0.07, 2.95, Math.sin(a) * -0.07], 0.06, P.oak, { seg: 6 }); }
    k.log([0, 2.8, 0], [0, 1.5, 0], 0.025, P.iron, { seg: 4 }); k.tube([[-0.58, 1.1, 0], [-0.4, 1.42, 0], [0, 1.52, 0], [0.4, 1.42, 0], [0.58, 1.1, 0]], 0.028, P.iron, { seg: 5 });
    k.lathe([[0.3, 0], [0.55, 0.12], [0.63, 0.4], [0.58, 0.68], [0.64, 0.74], [0.55, 0.74], [0.52, 0.64], [0, 0.64]], 0, 0.42, 0, P.iron, { seg: 18 }); k.cyl(0.52, 0.52, 0.02, 0, 1.08, 0, 0xc26b34, { seg: 14 });
    k.mid(() => { for (let i = 0; i < 6; i++) { const a = i * 1.1; k.ball(0.12, 0.07, 0.1, Math.cos(a) * 0.32, 1.12, Math.sin(a) * 0.32, i % 3 ? 0xe04a26 : P.yellow, { seg: 7 }); } });
  });
  // The table, its paper, the pile and the bottles.
  k.at(1.15, 0, 0.1, { ry: Math.PI / 2 - 0.15 }, () => {
    for (const x of [-1.1, 1.1]) for (const s of [1, -1]) k.beam([x, 0, s * 0.42], [x, 0.85, -s * 0.3], 0.09, P.oak);
    k.at(0, 0.9, 0, { rx: -Math.PI / 2 }, () => k.boards(2.9, 0.95, -1.45, -0.48, 0, P.plank, { n: 4, lie: true })); k.box(2.3, 0.015, 0.8, 0, 0.945, 0, P.cream, { b: 0 });
    for (const s of [1, -1]) { k.box(2.7, 0.07, 0.3, 0, 0.5, s * 0.95, P.plank); for (const x of [-1, 1]) k.beam([x, 0, s * 0.95], [x, 0.48, s * 0.95], 0.09, P.oak); }
    k.mid(() => {
      const c = k.d === 0 ? 11 : 5;
      for (let i = 0; i < c; i++) k.at(k.roll(-0.7, 0.7), 1 + (i % 3) * 0.06, k.roll(-0.25, 0.25), { ry: k.roll(0, 6) }, () => { k.ball(0.13, 0.05, 0.095, 0, 0, 0, 0xdc4422, { seg: 8 }); for (const s of [1, -1]) k.tube([[0.08, 0, s * 0.07], [0.17, 0.03, s * 0.12], [0.2, 0.02, s * 0.03]], [0.02, 0.035, 0.008], 0xe8562c, { seg: 5, steps: 3 }); });
      for (const [x, z] of [[-1.15, 0.2], [1.1, -0.2], [0.95, 0.25]] as const) k.lathe([[0.055, 0], [0.06, 0.17], [0.025, 0.25], [0.025, 0.31]], x, 0.95, z, x < 0 ? P.verdigris : 0x8a5a24, { seg: 8 });
      for (let i = 0; i < 3; i++) k.tube([[-0.95 + i * 0.12, 0.99, -0.25], [-0.75 + i * 0.12, 0.99, -0.18]], 0.045, P.yellow, { seg: 6 });
    });
  });
  // Lanterns on a line between two poles.
  for (const [x, z] of [[-2.2, -1.9], [2.5, -1.7]] as const) k.log([x, -0.2, z], [x, 3, z], 0.07, P.bark, { seg: 6 });
  k.tube([[-2.2, 2.9, -1.9], [0.1, 2.35, -1.8], [2.5, 2.9, -1.7]], 0.02, P.rope, { seg: 4, steps: 8 });
  for (const [x, y, c] of [[-1.3, 2.42, 0xffa04a], [0.1, 2.12, P.lamp], [1.5, 2.42, 0xff8a5a]] as const) { k.lit(() => k.ball(0.17, 0.2, 0.17, x, y, -1.8, c, { seg: 9 })); k.mid(() => { for (const q of [0.2, -0.2]) k.cyl(0.09, 0.09, 0.03, x, y + q - 0.015, -1.8, P.tar, { seg: 7 }); }); }
}

/** A roseate spoonbill, pink as a sunset, sweeping its spoon. It lifts off in no hurry. */
export function spoonbill(k: Kit) { wader(k, { body: 0xf0a6ad, wing: 0xe8808f, tip: 0xd84a62, neck: 0xf7ece4, face: 0xc9cfae, bill: 0xa9b196, leg: 0xb04a4a, iris: 0xd03a3a, s: 0.85, spoon: true }); }

/** A young alligator, all grin. It turns to look at you, and opens its mouth when you are close enough to count teeth. */
export function gator(k: Kit) {
  const b = 0x4b5a33, y = 0xd9bd4e;
  const hide = (x: number, Y: number, z: number) => (Y < 0.115 - Math.max(0, -x - 0.45) * 0.08 && x > -0.7 ? P.cream : Math.sin(x * 21 + 0.6) > 0.72 && Math.abs(z) > 0.03 && x < 0.3 ? y : Math.sin(x * 60) * Math.sin(z * 55) > 0.75 ? 0x3b4828 : b);
  k.flesh([{ a: [0.4, 0.21, 0], b: [0.15, 0.21, 0], r: 0.125, r1: 0.165, sy: 0.85 }, { a: [0.15, 0.21, 0], b: [-0.3, 0.2, 0], r: 0.17, r1: 0.155, sy: 0.85, sz: 1.12 }, { a: [-0.3, 0.2, 0], b: [-0.62, 0.155, 0.02], r: 0.145, r1: 0.105 }], hide, 0.026, 0.03);
  k.limb("tail", [-0.55, 0.16, 0.02], 0, () => k.tube([[-0.5, 0.17, 0.01], [-0.7, 0.14, 0.05], [-0.95, 0.1, 0.1], [-1.25, 0.065, 0.02], [-1.52, 0.05, -0.12]], [0.125, 0.095, 0.066, 0.036, 0.005], hide, { seg: 12, steps: 34 }));
  // Raised scutes in rows down the back, drawing together into the tail's saw.
  const n = k.d === 0 ? 11 : 6; for (let i = 0; i < n; i++) { const x = 0.3 - (i / (n - 1)) * 0.82, h = 0.335 - Math.max(0, -x - 0.05) * 0.19; for (const z of k.d === 2 ? [0.05, -0.05] : [0.115, 0.042, -0.042, -0.115]) k.at(x, h - Math.abs(z) * 0.26, z, { rx: z * 2.2 }, () => k.cyl(0.046, 0.006, 0.065, 0, 0, 0, i % 2 ? 0x38452a : 0x5c6c3c, { seg: 5, rz: 0.45 })); }
  const m = k.d === 0 ? 13 : 7; k.limb("tail", [-0.55, 0.16, 0.02], 0, () => { for (let i = 0; i < m; i++) { const u = i / m, x = -0.58 - u * 0.86, z = 0.03 + 0.08 * Math.sin(u * 3.6) - Math.max(0, u - 0.7) * 0.42; k.at(x, 0.245 - u * 0.185, z, {}, () => k.cyl(0.045 - u * 0.022, 0.004, 0.09 - u * 0.045, 0, 0, 0, 0x38452a, { seg: 4, rz: 0.5 })); } });
  // The lower jaw stays; the upper lifts.
  k.flesh([{ a: [0.42, 0.165, 0], b: [0.88, 0.16, 0], r: 0.1, r1: 0.075, sy: 0.42, sz: 1.15 }], y, 0.026, 0.015); k.ball(0.24, 0.02, 0.075, 0.64, 0.188, 0, 0xc9685c);
  k.limb("jaw", [0.4, 0.2, 0], 0, () => {
    k.flesh([{ a: [0.4, 0.245, 0], b: [0.52, 0.25, 0], r: 0.11, r1: 0.095, sy: 0.8, sz: 1.15 }, { a: [0.52, 0.235, 0], b: [0.88, 0.226, 0], r: 0.095, r1: 0.085, sy: 0.5, sz: 1.12 }, { a: [0.9, 0.25, 0], r: 0.05, sy: 0.8, sz: 1.4 }, { a: [0.49, 0.31, 0.07], r: 0.045 }, { a: [0.49, 0.31, -0.07], r: 0.045 }], (x, Y, z) => (Math.abs(x - 0.7) < 0.022 && Math.abs(z) > 0.03 ? y : Math.sin(x * 60) * Math.sin(z * 60) > 0.75 ? 0x3b4828 : b), 0.021, 0.018);
    for (const s of [1, -1]) k.ball(0.013, 0.01, 0.013, 0.925, 0.287, s * 0.034, P.tar, { seg: 5 });
    k.eyes(0.034, 0.515, 0.325, 0.082, 0xe2b32e);
    k.mid(() => { for (let i = 0; i < 7; i++) for (const s of [1, -1]) k.cyl(0.003, 0.016, 0.055, 0.54 + i * 0.056, 0.155, s * (0.1 - i * 0.003), P.white, { seg: 4 }); });
  });
  k.mid(() => { for (let i = 0; i < 6; i++) for (const s of [1, -1]) k.cyl(0.014, 0.003, 0.05, 0.57 + i * 0.056, 0.17, s * (0.094 - i * 0.003), P.white, { seg: 4 }); });
  for (const s of [1, -1]) for (const [x, o] of [[0.24, s > 0 ? 0.5 : 0], [-0.32, s > 0 ? 0 : 0.5]] as const) k.limb("leg", [x, 0.17, s * 0.13], o, () => { k.tube([[x, 0.18, s * 0.1], [x - 0.05, 0.17, s * 0.27], [x + 0.03, 0.04, s * 0.31]], [0.1, 0.074, 0.056], b, { seg: 9, steps: 8 }); for (const a of [-0.6, 0, 0.6]) k.tube([[x + 0.03, 0.035, s * 0.31], [x + 0.03 + Math.cos(a) * 0.13, 0.014, s * 0.31 + Math.sin(a) * 0.11]], [0.034, 0.008], b, { seg: 5, steps: 1 }); });
}
