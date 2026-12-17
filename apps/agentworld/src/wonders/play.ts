// Three wonders to play in: the Clockwork Carnival, the Giant's Kitchen and the Moon Garden.
import { MORE, wonder } from "./shared.ts";

export const CLOCKWORK_CARNIVAL = wonder("Clockwork Carnival", "#f08a6c", `// Clockwork Carnival at dusk: a little roller coaster with its cars running, a Ferris wheel and a carousel turning,
// and a clock tower whose gears you can watch go round.
import { world, sky, mood, ground, move, lamp, THREE } from "@world/kit";

const { scene } = world({ distance: 235, angle: 30 });
sky("dusk");
mood({ top: "#3b4f9a", low: "#ffb48a", fog: "#e8a888", near: 180, far: 700, sun: "#ffc890", power: 2, sky: "#ffd0b0", fill: 1, bloom: 0.8 });
${MORE}
ground({ color: "#8a7656" });
put(CUBE, "#c8b48a", 0, 0.1, 30, { size: [180, 0.2, 10] });
put(CUBE, "#c8b48a", 0, 0.1, 30, { size: [10, 0.2, 140] });

// The roller coaster, round the north half: a red rail on white posts, four cars running it at speed.
const track = new THREE.CatmullRomCurve3([[-82, 8, -84], [-40, 34, -86], [-4, 10, -82], [30, 26, -78], [74, 12, -74], [84, 22, -40], [62, 8, -16], [24, 24, -22], [-10, 6, -34], [-48, 20, -24], [-80, 10, -40]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), true);
put(new THREE.TubeGeometry(track, 320, 0.8, 6, true), "#d9443a", 0, 0, 0);
const posts = [];
for (let i = 0; i < 64; i++) { const p = track.getPointAt(i / 64); posts.push([p.x, p.y / 2, p.z, 0.6, p.y, 0.6]); }
many(CUBE, "#f4efe4", posts);
const ride = track.getSpacedPoints(64).slice(0, 64).map((p) => [p.x, p.y + 1.6, p.z]);
for (let k = 0; k < 4; k++) {
  const car = group();
  put(CUBE, ["#ffd24a", "#3aa8e8", "#7bd35a", "#ff7ad0"][k], 0, 0, 0, { to: car, size: [3.4, 1.6, 4.6] });
  put(CUBE, "#232833", 0, 1.2, -0.6, { to: car, size: [3, 0.8, 1.6] });
  for (const x of [-0.8, 0.8]) put(BLOB, "#f2c79a", x, 2, 0.6, { to: car, size: [0.5, 0.6, 0.5] });
  move(car, { path: ride, time: 18, phase: 0.42 * (3 - k) });
}

// The Ferris wheel: the wheel turns, and each cabin goes round with it hanging level.
const W = { x: 54, y: 30, z: 52 }, R = 22, TURN = 0.25;
const wheel = group(W.x, W.y, W.z);
put(new THREE.TorusGeometry(R, 0.6, 6, 48), "#f4efe4", 0, 0, 1.6, { to: wheel });
put(new THREE.TorusGeometry(R, 0.6, 6, 48), "#f4efe4", 0, 0, -1.6, { to: wheel });
for (let i = 0; i < 12; i++) put(CUBE, "#f4efe4", 0, 0, 0, { to: wheel, size: [0.4, R * 2, 0.4], lean: (i / 12) * Math.PI });
manyIn(wheel, BLOB, "#ffe38a", Array.from({ length: 36 }, (_, i) => [Math.cos((i / 36) * 6.28) * R, Math.sin((i / 36) * 6.28) * R, 0, 0.5]), 2.6);
move(wheel, { spin: TURN, axis: "z" });
for (const s of [-1, 1]) put(CUBE, "#9a958c", W.x + s * 9, W.y / 2, W.z, { size: [1.4, W.y + 6, 1.4], lean: s * 0.3 });
const CABINS = 8, LAP = (Math.PI * 2) / TURN;
for (let i = 0; i < CABINS; i++) {
  const cabin = group();
  put(CUBE, ["#e8423a", "#ffd24a", "#3aa8e8", "#7bd35a"][i % 4], 0, -2.4, 0, { to: cabin, size: [3.4, 3, 3] });
  put(CUBE, "#f4efe4", 0, -0.6, 0, { to: cabin, size: [3.8, 0.4, 3.4] });
  const round = Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * Math.PI * 2; return [W.x + Math.cos(a) * R, W.y + Math.sin(a) * R, W.z]; });
  move(cabin, { path: round, time: LAP, phase: (i / CABINS) * LAP, face: false });
}

// The carousel: horses and canopy turning together, the horses rising and falling.
const C = { x: -52, z: 50 };
put(new THREE.CylinderGeometry(16, 17, 2, 28), "#8a4a78", C.x, 1, C.z);
const turning = group(C.x, 2, C.z);
put(new THREE.CylinderGeometry(1.2, 1.2, 16, 10), "#ffd24a", 0, 8, 0, { to: turning });
put(new THREE.ConeGeometry(18, 7, 16), "#f4efe4", 0, 19, 0, { to: turning });
for (let i = 0; i < 16; i++) put(new THREE.ConeGeometry(18.2, 7, 16, 1, true, (i / 16) * 6.28, 6.28 / 32), "#d9443a", 0, 19.02, 0, { to: turning });
manyIn(turning, BLOB, "#ffe38a", Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * 6.28) * 17.4, 15.4, Math.sin((i / 24) * 6.28) * 17.4, 0.45]), 2.6);
move(turning, { spin: 0.5 });
const horses = group(C.x, 2, C.z);
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * 6.28, x = Math.cos(a) * 11, z = Math.sin(a) * 11;
  put(CUBE, "#f4efe4", x, 5, z, { to: horses, size: [1.4, 2, 4], turn: -a });
  put(CUBE, "#f4efe4", x + Math.cos(a + 1.57) * 2.2, 6.6, z + Math.sin(a + 1.57) * 2.2, { to: horses, size: [1.1, 2.4, 1.4], turn: -a });
  put(CUBE, ["#d9443a", "#3aa8e8", "#ffd24a", "#7bd35a"][i % 4], x, 6.2, z, { to: horses, size: [1.6, 0.4, 1.6], turn: -a });
  put(CUBE, "#c8a040", x, 8, z, { to: horses, size: [0.3, 12, 0.3] });
}
move(horses, { spin: 0.5, bob: 1, rate: 2 });

// The clock tower, its hands and gears turning.
const K = { x: 0, z: 66 };
put(CUBE, "#c8b48a", K.x, 16, K.z, { size: [12, 32, 12] });
put(new THREE.ConeGeometry(10, 10, 4), "#3f4f7a", K.x, 37, K.z, { turn: Math.PI / 4 });
put(new THREE.CylinderGeometry(5, 5, 0.6, 32).rotateX(Math.PI / 2), "#fff4e0", K.x, 24, K.z - 6.2, { glow: 0.6 });
const hand = (long, speed, color) => move(put(new THREE.BoxGeometry(0.5, long, 0.3).translate(0, long / 2, 0), color, K.x, 24, K.z - 6.7), { spin: speed, axis: "z" });
hand(4.4, -0.5, "#232833");
hand(3, -0.05, "#232833");
const gear = (x, y, r, speed) => {
  const g = group(x, y, K.z - 6.2);
  put(new THREE.CylinderGeometry(r, r, 0.6, 16).rotateX(Math.PI / 2), "#c8a040", 0, 0, 0, { to: g });
  for (let i = 0; i < 10; i++) put(CUBE, "#c8a040", 0, 0, 0, { to: g, size: [0.8, r * 2 + 1.6, 0.5], lean: (i / 10) * Math.PI });
  move(g, { spin: speed, axis: "z" });
};
gear(K.x - 3.4, 12, 3, 0.8);
gear(K.x + 2.4, 8.6, 2, -1.2);
gear(K.x - 1, 5, 1.6, 1.5);
// Striped tents and strings of lights.
for (const [x, z, c] of [[-24, 8, "#d9443a"], [24, 8, "#3aa8e8"], [-74, 6, "#7bd35a"], [80, 10, "#ffd24a"]]) {
  put(new THREE.CylinderGeometry(7, 7, 5, 12), "#f4efe4", x, 2.5, z);
  put(new THREE.ConeGeometry(8, 6, 12), c, x, 8, z);
}
many(BLOB, "#ffe38a", Array.from({ length: 60 }, (_, i) => [-88 + i * 3, 9 + Math.sin(i * 0.5) * 1.2, 24, 0.4]), 2.6);
lamp({ x: 0, y: 14, z: 30, color: "#ffcf7a", strength: 500 });
`);

export const GIANTS_KITCHEN = wonder("Giant's Kitchen", "#f7e6c4", `// The Giant's Kitchen: you are tiny on a countertop. Teacup pools, toast bridges, a spoon stirring and toast popping.
import { world, sky, mood, ground, move, THREE } from "@world/kit";

const { scene } = world({ distance: 235, angle: 34 });
sky("day");
mood({ top: "#f7e6c4", low: "#fff6e6", fog: "#f3e4cc", near: 260, far: 900, sun: "#fff1d8", power: 1.9, sky: "#fff4e0", dirt: "#a07850", fill: 1.5, bloom: 0.25 });
${MORE}
// The countertop: butcher block, the seams between its boards, and tiles up the wall behind.
ground({ color: "#d2a873" });
for (let i = 0; i < 9; i++) put(CUBE, "#b8895a", 0, 0.06, -80 + i * 20, { size: [196, 0.1, 0.5] });
put(CUBE, "#f2f2ee", 0, 30, -97, { size: [200, 60, 2] });
many(CUBE, "#cfe6ea", Array.from({ length: 60 }, (_, i) => [-90 + (i % 10) * 20, 6 + Math.floor(i / 10) * 9.5, -95.8, 18.6, 8.6, 0.4]));

// Teacups as pools, each on a saucer, with a handle.
const cup = (x, z, r, tea, china) => {
  put(new THREE.CylinderGeometry(r + 8, r + 6, 1.4, 32), china, x, 0.7, z);
  put(new THREE.CylinderGeometry(r, r * 0.75, 14, 32, 1, true), china, x, 8, z).material.side = THREE.DoubleSide;
  put(new THREE.CylinderGeometry(r * 0.75, r * 0.75, 1, 32), china, x, 1.4, z);
  put(new THREE.TorusGeometry(r + 0.2, 0.6, 6, 40).rotateX(Math.PI / 2), "#d8b04a", x, 15, z);
  put(new THREE.TorusGeometry(4, 1.2, 8, 16, Math.PI), china, x + r + 1, 8, z, { lean: -Math.PI / 2 });
  return put(new THREE.CylinderGeometry(r - 0.4, r - 0.4, 0.4, 32), tea, x, 12, z);
};
cup(-50, -40, 18, "#8a4b1f", "#f4f8ff");
cup(42, -46, 15, "#b8732a", "#ffe0ea");
cup(-6, 46, 16, "#6a3a1a", "#e4f2ff");
// A spoon stirring the first cup, the tea swirling with it.
const stir = group(-50, 12, -40);
put(new THREE.BoxGeometry(1.4, 30, 0.6).translate(0, 15, 0), "#cfd4dc", 8, -2, 0, { to: stir, lean: -0.3 });
put(new THREE.SphereGeometry(3, 12, 8), "#cfd4dc", 8, -2, 0, { to: stir, size: [1, 0.4, 1.4] });
put(new THREE.TorusGeometry(10, 0.5, 6, 30, 4).rotateX(Math.PI / 2), "#c48a4a", 0, 0.3, 0, { to: stir, opacity: 0.8 });
move(stir, { spin: 0.7 });
// Toast bridges between the cups and the counter.
const toast = (x, y, z, turn, tip) => {
  const t = group(x, y, z, turn);
  put(CUBE, "#e4b46a", 0, 0, 0, { to: t, size: [20, 2, 24], tip });
  put(CUBE, "#8a5a2a", 0, 0, 12, { to: t, size: [21, 2.4, 1.6], tip });
  put(CUBE, "#8a5a2a", 0, 0, -12, { to: t, size: [21, 2.4, 1.6], tip });
  put(CUBE, "#ffe08a", 0, 1.1, 0, { to: t, size: [9, 0.3, 9], tip });
};
toast(-8, 8, -44, Math.PI / 2, 0);
toast(-30, 7, 4, 0.7, 0.5);
toast(18, 8, 4, -0.7, -0.5);
// The toaster, two slices popping up and dropping back.
put(CUBE, "#c8ccd4", 62, 10, 34, { size: [26, 20, 16] });
put(CUBE, "#232833", 62, 20.2, 34, { size: [20, 0.4, 10] });
put(CUBE, "#232833", 76, 12, 34, { size: [2, 6, 2] });
for (const dz of [-2.5, 2.5]) {
  const slice = put(CUBE, "#e4b46a", 62, 18, 34 + dz, { size: [16, 14, 2] });
  move(slice, { bob: 5, rate: 1.1, phase: dz > 0 ? 0.3 : 0 });
}
// A teapot, steam rising off it.
put(new THREE.SphereGeometry(12, 20, 14), "#7ab0c8", -62, 10, 50, { size: [1, 0.8, 1] });
put(new THREE.CylinderGeometry(1.6, 3, 12, 10), "#7ab0c8", -48, 12, 50, { lean: -0.8 });
put(new THREE.SphereGeometry(2.4, 10, 8), "#f4f4f4", -62, 20, 50);
for (let i = 0; i < 5; i++) {
  const puff = put(BLOB, "#ffffff", -42, 20 + i * 4, 50, { opacity: 0.6, size: [2 + i * 0.6, 2 + i * 0.6, 2 + i * 0.6] });
  move(puff, { bob: 2, pulse: 0.3, rate: 1.4, phase: i * 0.5 });
}
// Sugar cubes, a butter block, a cherry, a fork lying across, and crumbs.
many(CUBE, "#ffffff", [[30, 3, 66, 6], [37, 3, 64, 6], [33, 9, 65, 6], [80, 3, -10, 6]]);
put(CUBE, "#ffe28a", 76, 4, 70, { size: [16, 8, 10] });
put(BLOB, "#c8162a", 4, 5, -74, { size: [5, 5, 5] });
put(CUBE, "#4a8a2a", 5, 12, -74, { size: [0.6, 8, 0.6], lean: 0.3 });
put(CUBE, "#cfd4dc", 30, 0.8, -6, { size: [60, 1, 4], turn: -0.5 });
for (let i = 0; i < 4; i++) put(CUBE, "#cfd4dc", 58 + i * 1.4, 0.8, -26 + i * 2.2, { size: [14, 1, 0.8], turn: -0.5 });
many(CUBE, "#c8945a", Array.from({ length: 50 }, () => [rnd(-90, 90), 0.5, rnd(-90, 90), rnd(0.6, 1.6), rnd(0.5, 1), rnd(0.6, 1.6), rnd(0, 3)]));
// Ants marching round the cups.
for (let i = 0; i < 12; i++) {
  const ant = group();
  for (let k = 0; k < 3; k++) put(BLOB, "#2a1a14", 0, 0.8, k * 1.2 - 1.2, { to: ant, size: [0.6, 0.5, 0.7] });
  move(ant, { path: loop(30, 0, 20, -6, 4, 1.4), time: 60, phase: i * 1.2 });
}
`);

export const MOON_GARDEN = wonder("Moon Garden", "#060a1f", `// Moon Garden: grey ground and low gravity, glowing flowers opening and closing, moon rabbits hopping, the Earth up high.
import { world, sky, weather, mood, ground, move, bounce, THREE } from "@world/kit";

const { scene } = world({ distance: 230, angle: 30 });
sky("night");
weather("fireflies");
mood({ top: "#060a1f", low: "#24305e", fog: "#141c3a", near: 160, far: 700, sun: "#cfd8ff", power: 1.3, sky: "#8fa8ff", fill: 1.3, bloom: 1.1 });
${MORE}
ground({ color: "#6b6f7e" });
// Craters: dark floors in pale rims.
for (const [x, z, r] of [[-60, -50, 14], [40, -66, 10], [66, 20, 16], [-30, 60, 12], [10, -10, 8], [-74, 10, 9]]) {
  put(new THREE.CylinderGeometry(r, r, 0.3, 28), "#4a4d5a", x, 0.1, z);
  put(new THREE.TorusGeometry(r, 1.6, 6, 28).rotateX(Math.PI / 2), "#8a8e9c", x, 0.4, z);
}
many(ROCK, "#7a7e8c", Array.from({ length: 40 }, () => [rnd(-94, 94), 0.3, rnd(-94, 94), rnd(0.8, 2.4), rnd(0.6, 1.6), rnd(0.8, 2.4), rnd(0, 6)]));
// The Earth, hanging over the garden.
put(new THREE.SphereGeometry(14, 24, 16), "#2f7ad9", -40, 120, -90, { glow: 0.5 });
many(BLOB, "#5ab84a", [[-46, 124, -79, 5, 4, 2], [-33, 114, -80, 4, 5, 2], [-40, 128, -84, 4, 2, 3]], 0.5);
// The flowers: stems and glowing blooms that open and close.
const COLOURS = ["#7ff5ff", "#ff8ff0", "#c09bff", "#fff4c8", "#8affc0"];
const petal = new THREE.SphereGeometry(1, 6, 4).scale(1.6, 0.4, 3.6).translate(0, 0, 3);
for (let i = 0; i < 36; i++) {
  const a = i * 2.4, d = 14 + (i % 9) * 8, x = Math.cos(a) * d, z = Math.sin(a) * d;
  if (Math.abs(x) > 90 || Math.abs(z) > 90) continue;
  const h = 5 + (i % 4) * 2, color = COLOURS[i % 5];
  put(new THREE.CylinderGeometry(0.35, 0.5, h, 5), "#3f7a6a", x, h / 2, z, { glow: 0.3 });
  const bloom = group(x, h, z);
  for (let k = 0; k < 6; k++) put(petal, color, 0, 0, 0, { to: bloom, glow: 1.8, turn: (k / 6) * 6.28, tip: -0.5 });
  put(BLOB, "#ffffff", 0, 0.4, 0, { to: bloom, glow: 2.6, size: [1.3, 1.3, 1.3] });
  move(bloom, { pulse: 0.45, rate: 0.5, phase: i * 0.7 });
}
// Glowing mushrooms by the craters.
many(new THREE.SphereGeometry(1, 10, 6, 0, 6.3, 0, 1.6), "#5ef2ff", Array.from({ length: 30 }, () => [rnd(-90, 90), 1.2, rnd(-90, 90), rnd(0.8, 1.8), rnd(0.6, 1.2)]), 1.6);
// Moon rabbits, built facing +z, hopping round.
for (let i = 0; i < 5; i++) {
  const rabbit = group();
  put(new THREE.SphereGeometry(1.4, 10, 8), "#f4f4f8", 0, 1.4, 0, { to: rabbit, size: [1, 0.9, 1.3] });
  put(new THREE.SphereGeometry(0.9, 10, 8), "#f4f4f8", 0, 2.6, 1.4, { to: rabbit });
  for (const s of [-0.35, 0.35]) put(new THREE.CapsuleGeometry(0.22, 1.6, 2, 6), "#ffe0ea", s, 4.1, 1.2, { to: rabbit, lean: s });
  put(BLOB, "#ffffff", 0, 1.8, -1.6, { to: rabbit, size: [0.5, 0.5, 0.5] });
  move(rabbit, { path: loop(20 + i * 12, 0, 16, (i % 2) * 20 - 10, (i % 3) * 14 - 14), time: 30 + i * 6, phase: i * 3, bob: 2.4, rate: 6 });
}
// Seed lanterns floating up and down.
for (let i = 0; i < 10; i++) {
  const lantern = put(BLOB, "#ffe28a", rnd(-80, 80), rnd(16, 34), rnd(-80, 80), { glow: 2.4, opacity: 0.85, size: [1.2, 1.6, 1.2] });
  move(lantern, { bob: 4, rate: 0.5, phase: i * 1.9 });
}
bounce(4);
`);
