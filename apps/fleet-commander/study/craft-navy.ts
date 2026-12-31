// Nine ideas for the navy's small craft, three each of a fighter, an escort and a bomber. All square, plated and plain:
// a frame, an engine, a crew and a gun, with the armour laid over them like the big ships'. Ten units to the metre.
import * as THREE from "three";
import { type Kit, type Quad, away, sub4 } from "../src/cinema/ships/kit.ts";
import { bar, ibeam } from "../src/cinema/ships/graft.ts";
import { radiator } from "../src/cinema/ships/parts.ts";
import { type Idea, type Station, blade, box, cab, claw, eyes, hinge, hoses, jets, lip, pod, rail, skin, torpedo, tube, words } from "./craft-parts.ts";

const FLIP = new THREE.Matrix4().makeScale(1, -1, 1);
/** Built twice: as it is, and upside down under itself. */
const twice = (k: Kit, f: (up: 1 | -1) => void) => { f(1); k.within(FLIP, () => f(-1)); };

// ---- fighters: thin, pointed, quick to turn ----
const SLICE: readonly Station[] = [[-76, 25, 12.5, 37, 5, 36, 3.6], [-4, 17, 12.5, 28, 5, 27, 3.6], [58, 6, 8.6, 12, 4.4, 11, 3.4], [97, 0.8, 4.4, 2.6, 3.6, 2, 3.2]];
/** The big ships' own trick at the size of a truck: two thin wedges, and everything that matters in the gap between them. */
function slice(k: Kit) {
  twice(k, (up) => skin(k, SLICE, { band: 0.05 }, up > 0 ? (q, i, j) => { if (j !== 0 || i !== 0) return false; for (const [u0, u1, c] of [[0, 0.3, "armour"], [0.3, 0.42, "band"], [0.42, 1, "armour"]] as const) k.lay(sub4(q, u0, u1, 0, 1), { size: [18, 12], thick: [0.35, 0.8], gap: 0.3, bevel: 0.22, coat: c, open: 0 }); return true; } : undefined));
  // The core: tanks, pipe and posts, seen from the side all the way along.
  k.block("works", -14, 0, 0, 118, 6.6, 40, 0.4);
  k.both(() => { for (let i = 0; i < 7; i++) { const x = -66 + i * 15, w = 31 - Math.max(0, (x + 4) * 0.27); k.block(i % 3 === 1 ? "metal" : "dark", x, 0, w - 4, 9, 5.6, 7, 0.6); k.block("frame", x + 7.4, 0, w - 2, 1.6, 7, 6, 0.2); } k.tube("metal", [-70, 1.4, 33], [20, 1.4, 21], 0.9, 0.9, 10); k.tube("dark", [-70, -1, 33.4], [20, -1, 21.4], 0.7, 0.7, 10);
    tube(k, 24, 92, 0, 13.5, 1.5, 0.42);
    hinge(k, [-68, 0.4, 39], [-4, 0.4, 30], 2.3, 6); blade(k, [[-71, 0, 41.5], [-7, 0, 32.5], [-52, -6, 74], [-74, -6, 74]], 4, { band: 0.08, size: [16, 12] }); jets(k, -66, -6, 76, 0.9);
    blade(k, [[-78, 11, 21], [-38, 11.5, 17], [-66, 28, 27], [-80, 28, 28]], 2.4, { coat: "band", size: [18, 10] }); });
  pod(k, -76, 0, 0, 11, 34, { coat: "dark" }, 34, 24);
  cab(k, { x0: 4, x1: 40, y: 10, h: 9.4, w: 17, rake: 17, roof: "armour" }); eyes(k, 12.8, 0, -46, -14);
  k.lamp(96, 3.5, 0, 0.5); for (const s of [1, -1]) k.lamp(-76, -4, s * 75, 0.6);
}
/** One long rail gun with a man on it. The engines sit one over the other, and a square box of a tail keeps it straight. */
function needle(k: Kit) {
  box(k, [[-62, 0, 0, 25, 34], [-8, 0, 0, 27, 30], [24, -1, 0, 23, 24], [44, -4, 0, 17, 15]], 5, { band: 0.05 });
  rail(k, 36, 132, -4, 0, 5.2, "armour", 7); k.block("dark", 34, -4, 0, 20, 17, 19, 0.8);
  for (const y of [11, -11]) pod(k, -74, y, 0, 8.6, 22, { coat: "dark" }, 25, 20);
  cab(k, { x0: 0, x1: 34, y: 11.4, h: 10, w: 16.5, rake: 15, roof: "band" });
  k.both(() => {
    // Its tail: planks out to square end plates, folding upward at the hinge.
    blade(k, [[-58, 0, 13], [-18, 0, 13], [-24, 0, 33], [-58, 0, 33]], 5, { size: [16, 10] }, 0.9); hinge(k, [-57, 0, 35], [-25, 0, 35], 2.4, 5);
    blade(k, [[-58, 0, 37], [-26, 0, 37], [-34, 0, 64], [-58, 0, 64]], 4.6, { size: [16, 12] }, 0.8);
    blade(k, [[-66, -18, 66], [-26, -14, 66], [-34, 15, 66], [-66, 18, 66]], 3, { size: [18, 14], coat: "band" }, 0.9); jets(k, -60, 19.5, 66, 0.8); jets(k, -60, -19.5, 66, 0.8);
    k.quad("dark", away([[-52, -10, 12.9], [-14, -10, 14], [-14, 8, 14], [-52, 8, 12.9]], [-30, 0, 0])); radiator(k, away([[-50, -8, 13.4], [-14, -8, 14.4], [-14, 6, 14.4], [-50, 6, 13.4]], [-30, 0, 0]), 5, 0.55);
    hoses(k, [4, -9, 13], [38, -9, 8], 0.8, 2, 3); });
  eyes(k, 16, 0, -50, -14); k.block("dark", 24, -16, 0, 26, 5, 11, 0.8); k.tube("metal", [36, -17, 0], [52, -17, 0], 1.1, 0.7, 10, true);
}
/** A paper dart cut from plate: a thin keel with the crew, the gun and two small engines in it, and two folding blades. */
function dart(k: Kit) {
  box(k, [[-70, -7, 0, 12, 30], [14, -7, 0, 12.6, 30], [58, -2, 0, 11, 19], [92, 2, 0, 4, 5]], 2.8, { size: [20, 11], band: 0.07 });
  for (const y of [0.5, -15]) pod(k, -76, y, 0, 6.6, 18, { coat: "dark" }, 15, 14.4);
  k.both(() => {
    const y = (z: number) => 6 + z * 0.13;
    blade(k, [[-74, y(5), 5], [76, 5, 4], [24, y(27), 27], [-76, y(27), 27]], 3.4, { size: [21, 12], band: 0.05 }, 0.9);
    hinge(k, [-75, y(29) + 0.4, 29], [20, y(29) + 0.4, 29], 1.9, 8);
    blade(k, [[-76, y(31), 31], [15, y(31), 31], [-48, y(64) + 2, 64], [-80, y(64) + 2, 64]], 3, { size: [19, 12] }, 0.5);
    blade(k, [[-79, y(56), 57], [-50, y(56), 58], [-56, -11, 61], [-80, -11, 61]], 2, { coat: "band" }, 0.8); jets(k, -72, -13, 61, 0.8);
    bar(k, [-40, -12, 5], [-40, y(26), 25], 7, 1.8, "dark", [1, 0, 0], 0.2); bar(k, [6, -10, 5], [6, y(24), 23], 6, 1.8, "dark", [1, 0, 0], 0.2); });
  cab(k, { x0: 14, x1: 56, y: 5.4, h: 9.6, w: 12.5, rake: 20, roof: "armour" }); eyes(k, 8.6, 0, -52, -10);
  k.block("dark", -4, -25, 0, 46, 5, 8, 0.6); rail(k, -28, 84, -30, 0, 4, "armour", 7); for (const x of [-20, 14]) k.block("frame", x, -25, 0, 6, 10, 11, 0.4);
}

// ---- escorts: broad, square, guns out in front ----
/** Two gun booms with the crew slung between them, and a turret for whatever gets behind. */
function gate(k: Kit) {
  k.both(() => {
    box(k, [[-58, 0, 38, 18, 21], [22, 0, 38, 19, 25], [56, -1, 38, 15, 17]], 4, { band: 0.06 }); pod(k, -70, 0, 38, 8.6, 20, { coat: "dark" }, 21, 21);
    for (const z of [34, 42]) tube(k, 50, 100, -1, z, 1.9, 0.3); k.block("band", 30, 0, 38, 7, 26, 20, 0.5);
    // Fat with rounds: a drum box on the outside of each.
    k.block("armour", 0, -1, 51, 34, 17, 9, 1.2); for (let i = 0; i < 5; i++) k.block("dark", -12 + i * 6, -1, 55.8, 1.4, 14, 1, 0.1); hoses(k, [18, 3, 51], [40, 3, 46], 1.2, 2, 2);
    blade(k, [[-60, 9, 38], [-26, 11, 38], [-48, 30, 41], [-64, 30, 41]], 2.6, { coat: "band" }, 0.7); jets(k, -50, -12.5, 38, 0.9); });
  box(k, [[-42, 0, 0, 58, 10], [6, 0, 0, 58, 12]], 2.4, { size: [18, 14] });
  box(k, [[-56, 2, 0, 27, 22], [14, 2, 0, 28, 24], [40, -2, 0, 20, 13]], 4.5, { band: 0.05 }); k.hot(0.1, () => { for (const s of [1, -1]) radiator(k, away([[-54, 14, s * 1], [-54, 14, s * 9], [-40, 14, s * 9], [-40, 14, s * 1]], [-47, 0, 0]), 3, 0.5); });
  cab(k, { x0: 0, x1: 36, y: 12, h: 10, w: 19, rake: 13, roof: "armour" }); k.block("dark", -57, 2, 0, 3, 14, 18, 0.5);
}
/** A window frame of armour with a gun at each corner. It gets in the way: that is its job. */
function frame(k: Kit) {
  const Y = 29, Z = 50;
  twice(k, () => { box(k, [[-26, Y, 0, 2 * Z + 14, 10], [14, Y, 0, 2 * Z + 14, 13], [24, Y, 0, 2 * Z + 10, 8]], 2.6, { size: [22, 14], band: 0.07 }); for (const s of [1, -1]) radiator(k, away([[-22, Y + 5.4, s * 8], [-22, Y + 5.4, s * 42], [6, Y + 6.4, s * 42], [6, Y + 6.4, s * 8]], [0, 0, 0]), 8, 0.5); });
  k.both(() => {
    box(k, [[-24, 0, Z, 12, 2 * Y - 4], [14, 0, Z, 14, 2 * Y - 4], [23, 0, Z, 9, 2 * Y - 8]], 2.6, { size: [16, 14] });
    for (const y of [Y, -Y]) { k.block("dark", 4, y, Z, 46, 16, 16, 1.4); tube(k, 24, 82, y, Z, 2.4, 0.3); jets(k, -23, y, Z + 9, 1.1); k.block("band", 20, y, Z, 5, 17, 17, 0.6); }
    // Spars to the crew's block, and the feed for the guns.
    for (const y of [6, -6]) bar(k, [-8, y, 14], [-4, y * 1.6, Z - 5], 26, 3.4, "armour", [0, 1, 0], 0.4); hoses(k, [-14, 0, 15], [-12, 0, Z - 6], 1.3, 3, 4); });
  box(k, [[-48, 0, 0, 30, 28], [16, 0, 0, 30, 28], [44, -3, 0, 19, 14]], 5, { band: 0.05 }); pod(k, -60, 0, 0, 12, 22, { coat: "dark" }, 32, 30);
  cab(k, { x0: 2, x1: 41, y: 13, h: 10, w: 20, rake: 15, roof: "armour" }); for (const s of [1, -1]) bar(k, [-26, s * 13, 0], [-12, s * (Y - 5), 0], 9, 4, "armour", [1, 0, 0], 0.4);
}
/** A blockhouse: low, wide, armour all round, and a turret on its back and its belly. */
function blockhouse(k: Kit) {
  skin(k, [[-54, 46, 9, 60, 0, 48, -9], [22, 48, 11.5, 62, 0, 50, -11.5], [48, 38, 5, 52, -1, 42, -7]], { size: [22, 15], band: 0.06 });
  for (const z of [-42, -14, 14, 42]) pod(k, -64, 0, z, 7.6, 14, { coat: "dark" }, 24, 17);
  cab(k, { x0: 6, x1: 38, y: 9.6, h: 7.4, w: 27, rake: 9, roof: "armour" });
  k.both(() => {
    // Skirts that stand off the hull, the way the big ships' panels do.
    for (let i = 0; i < 3; i++) { const x = -42 + i * 29; k.slab(away([[x, -8, 63], [x + 26, -8, 64], [x + 26, 9, 64], [x, 9, 63]], [x + 13, 0, 0]), 2.4, 1.2, { size: [14, 12], thick: [0.3, 0.7], gap: 0.3, bevel: 0.2, coat: i === 1 ? "band" : "armour", open: 0 }); for (const y of [5, -5]) k.block("dark", x + 13, y, 61.4, 5, 2.6, 5, 0.3); }
    tube(k, 38, 78, -4, 28, 1.9, 0.35); tube(k, 38, 78, -4, 33.6, 1.9, 0.35); k.block("dark", 40, -4, 30.8, 12, 9, 15, 1); jets(k, 44, 5, 50, 1); jets(k, -50, 11, 50, 1); });
  for (const s of [1, -1]) radiator(k, away([[-52, 9.8, s * 22], [-52, 9.8, s * 44], [-28, 10.6, s * 44], [-28, 10.6, s * 22]], [-40, 0, s * 33]), 6, 0.5);
}

// ---- bombers: deep, slow, the load in plain sight ----
const BACK: readonly Station[] = [[-86, 38, 25, 52, 15, 50, 11.6], [30, 36, 25, 50, 15, 48, 11.6], [78, 24, 19, 37, 14, 35, 11.4], [90, 20, 14.6, 32, 12.8, 30, 11.4]];
/** Two slabs of armour with four torpedoes between them. */
function strongback(k: Kit) {
  twice(k, () => skin(k, BACK, { size: [24, 16], band: 0.06 }));
  k.both(() => { for (const z of [12, 34]) torpedo(k, -44, 100, 0, z, 18.5); for (const x of [-62, -46, 12, 58]) k.block("frame", x, 0, 47 - Math.max(0, x - 30) * 0.24, 6, 24, 3.4, 0.4); k.block("frame", -34, 0, 23, 90, 23, 2, 0.2);
    k.works(away([[-84, -11, 46], [-48, -11, 46], [-48, 11, 46], [-84, 11, 46]], [-60, 0, 0]), 1, 4, 11); jets(k, 78, 0, 38, 1.1); jets(k, -80, 27, 40, 1.1);
    blade(k, [[-88, 24, 32], [-48, 25, 30], [-74, 44, 38], [-92, 44, 39]], 3.4, { coat: "band", size: [20, 12] }, 0.7); });
  for (const z of [-30, 0, 30]) pod(k, -96, 0, z, 11, 16, { coat: "dark" }, 28, 25);
  cab(k, { x0: 26, x1: 68, y: 22.4, h: 10.5, w: 24, rake: 16, roof: "armour" });
  words(k, away([[-20, 25.8, 20], [24, 25.8, 20], [24, 25.8, 34], [-20, 25.8, 34]], [0, 0, 27]), 7, 10, 5, 0.05, 0.3);
}
/** A flatbed truck: cab in front, engines behind, one deep beam between them and torpedoes clamped down both sides of it. */
function flatbed(k: Kit) {
  ibeam(k, [-66, 0, 0], [54, 0, 0], 12, 40, "armour"); for (let i = 0; i < 5; i++) { const x = -52 + i * 25; for (const s of [1, -1]) k.block("dark", x, 0, s * 4, 5, 38, 6, 0.4); }
  k.both(() => { for (const y of [12, -12]) { torpedo(k, -62, 46, y, 18, 19); for (const x of [-30, 14]) { bar(k, [x, y, 5], [x, y + Math.sign(y) * 11.5, 10], 7, 3, "frame", [1, 0, 0], 0.3); bar(k, [x, y + Math.sign(y) * 11.5, 9], [x, y + Math.sign(y) * 11.5, 26], 7, 2.4, "frame", [1, 0, 0], 0.3); bar(k, [x, y + Math.sign(y) * 11.5, 26], [x, y, 29.4], 7, 2.4, "metal", [1, 0, 0], 0.3); } } });
  // The cab: a square block, thick in front, tall enough to see over the load.
  box(k, [[50, 0, 0, 46, 48], [82, 0, 0, 46, 48], [100, -8, 0, 36, 26]], 7, { size: [18, 14], band: 0.06 }); cab(k, { x0: 50, x1: 97, y: 21, h: 12, w: 32, rake: 14, roof: "band" });
  // The engines: a wall of them, wider than what they push.
  box(k, [[-92, 0, 0, 74, 44], [-66, 0, 0, 74, 44]], 7, { size: [18, 14], band: 0.05 }); k.both(() => { pod(k, -104, 0, 19, 14.5, 12, { coat: "dark" }, 35, 38); radiator(k, away([[-90, -16, 37.6], [-68, -16, 37.6], [-68, 16, 37.6], [-90, 16, 37.6]], [-80, 0, 0]), 5, 0.55); jets(k, 92, 14, 24, 1.1); jets(k, -72, 24, 24, 1.1); });
}
/** One broad folding plank: crew and engines in the middle, a torpedo at every hard point. */
function plank(k: Kit) {
  const wing = (z0: number, z1: number, c0: number, c1: number) => { const q: Quad = [[-34, 0, z0], [c0, 0, z0], [c1, 0, z1], [-34, 0, z1]]; blade(k, q, 11, { size: [22, 15], band: 0.05 }, 0.86); };
  k.both(() => {
    wing(13, 50, 30, 26); hinge(k, [-33, 1, 52.6], [25, 1, 52.6], 4, 7); wing(55, 106, 25, 16);
    for (const z of [36, 80]) { torpedo(k, -60, 58, -19, z, 19); for (const x of [-18, 12]) claw(k, x, -5.5, z, 19, 11); }
    blade(k, [[-46, -8, 107], [2, -6, 107], [-12, 16, 107], [-46, 18, 107]], 3, { coat: "band" }, 0.9); jets(k, -30, 6.4, 100, 1); pod(k, -56, 4, 17, 11, 26, { coat: "dark" }, 27, 27);
  });
  box(k, [[-40, 5, 0, 26, 24], [26, 5, 0, 30, 25], [60, 0, 0, 21, 14]], 5, { band: 0.05 }); cab(k, { x0: 10, x1: 54, y: 16.6, h: 11, w: 21, rake: 17, roof: "armour" });
}

export const NAVY_IDEAS: readonly Idea[] = [
  { id: "navy-fighter-1", side: "navy", role: "fighter", name: "Slice", draw: slice, fires: [lip(-76, 0, 0, 11)] },
  { id: "navy-fighter-2", side: "navy", role: "fighter", name: "Needle", draw: needle, fires: [lip(-74, 11, 0, 8.6), lip(-74, -11, 0, 8.6)] },
  { id: "navy-fighter-3", side: "navy", role: "fighter", name: "Paper dart", draw: dart, fires: [lip(-76, 0.5, 0, 6.6), lip(-76, -15, 0, 6.6)] },
  { id: "navy-escort-1", side: "navy", role: "escort", name: "Gate", draw: gate, guns: [{ works: "guard", size: 0.72, at: [-28, 13, 0], pitch: 0.2 }], fires: [lip(-70, 0, 38, 8.6), lip(-70, 0, -38, 8.6)] },
  { id: "navy-escort-2", side: "navy", role: "escort", name: "Window frame", draw: frame, fires: [lip(-60, 0, 0, 12)] },
  { id: "navy-escort-3", side: "navy", role: "escort", name: "Blockhouse", draw: blockhouse, guns: [{ works: "guard", size: 0.85, at: [-14, 10.6, 0], yaw: 0.5, pitch: 0.3 }, { works: "guard", size: 0.85, at: [0, -11.2, 0], yaw: -0.4, pitch: 0.2, under: true }], fires: [-42, -14, 14, 42].map((z) => lip(-64, 0, z, 7.6)) },
  { id: "navy-bomber-1", side: "navy", role: "bomber", name: "Strongback", draw: strongback, guns: [{ works: "guard", size: 0.66, at: [-46, 25, 0], yaw: 2.7, pitch: 0.25 }], fires: [-30, 0, 30].map((z) => lip(-96, 0, z, 11)) },
  { id: "navy-bomber-2", side: "navy", role: "bomber", name: "Flatbed", draw: flatbed, fires: [lip(-104, 0, 19, 14.5), lip(-104, 0, -19, 14.5)] },
  { id: "navy-bomber-3", side: "navy", role: "bomber", name: "Plank", draw: plank, fires: [lip(-56, 4, 17, 11), lip(-56, 4, -17, 11)] },
];
