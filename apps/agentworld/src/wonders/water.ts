// Three wonders of water and ice: the Splash Park, the Upside-Down Sea and the Aurora Ice Rink.
import { MORE, wonder } from "./shared.ts";

export const SPLASH_PARK = wonder("Splash Park", "#8fd3f5", `// Splash Park: a little waterpark with two tube slides, a wave pool and a lazy river, tiny riders going round.
import { world, sky, mood, ground, move, THREE } from "@world/kit";

const { scene } = world({ distance: 225, angle: 34 });
sky("day");
mood({ top: "#3d9be0", low: "#e6f6ff", fog: "#cfeaf7", near: 260, far: 900, sun: "#fff3d6", power: 2.2, sky: "#e4f4ff", fill: 1.3, bloom: 0.3 });
${MORE}
ground({ color: "#79b84e" });
// The deck everything sits on.
put(CUBE, "#e9e2d2", 0, 0.2, 0, { size: [176, 0.4, 176] });
const pool = (x, z, w, d, color) => {
  put(CUBE, "#cfd8dc", x, 0.7, z, { size: [w + 3, 1, d + 3] });
  return put(CUBE, color, x, 1.05, z, { size: [w, 0.4, d] });
};

// The wave pool: rollers come in from the deep end and break on the beach end.
pool(-44, -48, 44, 52, "#2f9fd8");
put(CUBE, "#f3e2b0", -44, 1.1, -24, { size: [44, 0.5, 6] });
for (let i = 0; i < 4; i++) {
  const wave = put(new THREE.CylinderGeometry(1.2, 1.2, 42, 10).rotateZ(Math.PI / 2), "#bfeaff", 0, 0, 0, { opacity: 0.85 });
  move(wave, { path: [[-44, 1.4, -72], [-44, 1.6, -30], [-44, -0.5, -30], [-44, -0.5, -72]], time: 8, phase: i * 2, face: false });
}
for (let i = 0; i < 6; i++) {
  const floater = group();
  put(new THREE.TorusGeometry(1.4, 0.6, 8, 14).rotateX(Math.PI / 2), ["#ff5a5a", "#ffd24a", "#5ad1ff"][i % 3], 0, 0, 0, { to: floater });
  put(BLOB, "#f2c79a", 0, 0.9, 0, { to: floater, size: [0.6, 0.7, 0.6] });
  floater.position.set(-58 + (i % 3) * 14, 1.6, -62 + Math.floor(i / 3) * 16);
  move(floater, { bob: 0.8, rate: 1.6, phase: i, swing: 0.2, axis: "x" });
}

// The lazy river: a ring round a palm island, tubes drifting along it.
const R = { x: 40, z: 34 };
put(new THREE.CylinderGeometry(40, 40, 1, 48), "#cfd8dc", R.x, 0.6, R.z);
put(new THREE.RingGeometry(27, 37, 64).rotateX(-Math.PI / 2), "#36b1e0", R.x, 1.15, R.z);
put(new THREE.CylinderGeometry(26, 26, 1.4, 40), "#f3e2b0", R.x, 0.8, R.z);
for (let i = 0; i < 5; i++) {
  const a = (i / 5) * 6.28, x = R.x + Math.cos(a) * 12, z = R.z + Math.sin(a) * 12;
  put(new THREE.CylinderGeometry(0.5, 0.8, 12, 6), "#8a6a4a", x, 7, z, { lean: 0.15 });
  for (let k = 0; k < 6; k++) put(new THREE.BoxGeometry(0.6, 0.2, 7).translate(0, 0, 3.5), "#3f9a4a", x, 13, z, { turn: (k / 6) * 6.28, tip: 0.5 });
}
for (let i = 0; i < 10; i++) {
  const tube = group();
  put(new THREE.TorusGeometry(1.8, 0.8, 8, 16).rotateX(Math.PI / 2), ["#ff5a5a", "#ffd24a", "#5ad1ff", "#7bd35a", "#ff8fd0"][i % 5], 0, 0, 0, { to: tube });
  put(BLOB, ["#f2c79a", "#8a5a3a", "#e8b088"][i % 3], 0, 1.3, 0, { to: tube, size: [0.8, 1, 0.8] });
  move(tube, { path: loop(32, 1.8, 24, R.x, R.z), time: 50, phase: i * 5, bob: 0.3, rate: 2 });
}

// Two tube slides spiralling off a tower into the splash pool.
const T = { x: -56, z: 42 };
put(CUBE, "#e0d4c0", T.x, 14, T.z, { size: [10, 28, 10] });
put(CUBE, "#ff7a3a", T.x, 29, T.z, { size: [13, 1, 13] });
put(new THREE.ConeGeometry(9.5, 6, 4), "#ff7a3a", T.x, 34, T.z, { turn: Math.PI / 4 });
for (let y = 2; y < 28; y += 2) put(CUBE, "#b8a890", T.x + 6, y, T.z - 5 + ((y / 2) % 2) * 2, { size: [2, 0.4, 3] });
pool(-26, 72, 22, 16, "#2f9fd8");
[["#ffd24a", 1], ["#ff4a7a", -1]].forEach(([color, s], n) => {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const k = i / 16, a = s * k * Math.PI * 2.2;
    pts.push(new THREE.Vector3(T.x + Math.cos(a) * 12 * (1 - k * 0.2) + k * 24, 28 - k * 26, T.z + Math.sin(a) * 12 + k * 26));
  }
  const slide = new THREE.CatmullRomCurve3(pts);
  put(new THREE.TubeGeometry(slide, 80, 2, 8, false), color, 0, 0, 0, { opacity: 0.9 });
  const down = slide.getSpacedPoints(14).map((p) => [p.x, p.y + 1.6, p.z]);
  const end = down[down.length - 1];
  const rider = group();
  put(new THREE.TorusGeometry(1.4, 0.6, 8, 14).rotateX(Math.PI / 2), color, 0, 0, 0, { to: rider });
  put(BLOB, "#f2c79a", 0, 1, 0, { to: rider, size: [0.7, 0.8, 0.7] });
  // Down the slide, a splash, a paddle out and back up the stairs.
  move(rider, { path: [...down, [end[0], 1.6, end[2] + 2], [end[0] - 6, 1.6, end[2]], [T.x + 6, 1.6, T.z - 4], [T.x + 6, 29.6, T.z - 4], [T.x, 29.6, T.z]], time: 22, phase: n * 11 });
});
// Fountain jets that rise and fall, and umbrellas by the pools.
for (let i = 0; i < 6; i++) {
  const jet = put(new THREE.CylinderGeometry(0.5, 0.8, 8, 8).translate(0, 4, 0), "#9ee6ff", 0 + i * 6 - 15, 0.4, 76, { opacity: 0.7, glow: 0.4 });
  move(jet, { pulse: 0.45, rate: 2.2, phase: i * 0.6 });
}
for (let i = 0; i < 7; i++) {
  const x = -10 + (i % 4) * 9, z = -62 + Math.floor(i / 4) * 16;
  put(new THREE.CylinderGeometry(0.2, 0.2, 6, 6), "#f4f4f4", x, 3, z);
  put(new THREE.ConeGeometry(4, 2, 8), ["#ff5a5a", "#ffd24a", "#5ad1ff"][i % 3], x, 6.4, z);
  put(CUBE, "#ffffff", x + 2, 0.9, z + 2, { size: [2, 0.4, 5] });
}
`);

export const UPSIDE_DOWN_SEA = wonder("Upside-Down Sea", "#0b3d5c", `// Upside-Down Sea: the ocean is the sky. Whales swim overhead, kelp hangs down, and clouds lie on the ground.
import { world, sky, mood, ground, move, THREE } from "@world/kit";

const { scene } = world({ distance: 240, angle: 22 });
sky("day");
mood({ top: "#06273f", low: "#6fd0d8", fog: "#4fa9bb", near: 140, far: 620, sun: "#c8f4ff", power: 1.6, sky: "#7ee0e8", fill: 1.5, bloom: 0.55 });
${MORE}
// The ground is a sky: pale blue, with clouds lying on it.
ground({ color: "#bfe3f5" });
many(BLOB, "#ffffff", Array.from({ length: 50 }, () => [rnd(-92, 92), rnd(0, 2), rnd(-92, 92), rnd(5, 11), rnd(1.5, 3.5), rnd(4, 8)]));
// The sea's surface, high up and see-through, and its floor above that: rocks and coral hanging upside down.
put(new THREE.PlaneGeometry(196, 196).rotateX(Math.PI / 2), "#2a8fb8", 0, 78, 0, { opacity: 0.32, glow: 0.3 });
const reefs = [[-56, -48], [48, -60], [60, 40], [-44, 58], [0, -6]];
for (const [x, z] of reefs) {
  many(ROCK, "#3d5a66", Array.from({ length: 9 }, () => [x + rnd(-12, 12), rnd(86, 94), z + rnd(-12, 12), rnd(4, 8), rnd(3, 6), rnd(4, 8), rnd(0, 6)]));
  many(new THREE.ConeGeometry(1.2, 6, 5).rotateX(Math.PI), "#ff7a9a", Array.from({ length: 8 }, () => [x + rnd(-10, 10), rnd(79, 83), z + rnd(-10, 10), 1, rnd(0.8, 1.6)]), 0.4);
  // Kelp hanging down, swaying in the current.
  for (let i = 0; i < 4; i++) {
    const long = rnd(20, 32), kelp = group(x + rnd(-9, 9), 86, z + rnd(-9, 9));
    put(new THREE.BoxGeometry(0.6, long, 2.2).translate(0, -long / 2, 0), i % 2 ? "#4f9a3a" : "#3c7f2e", 0, 0, 0, { to: kelp });
    for (let k = 1; k < 5; k++) put(new THREE.BoxGeometry(3, 0.3, 1.6), "#66b44a", 1.2, -long * k / 5, 0, { to: kelp, lean: 0.4 });
    move(kelp, { swing: 0.12, axis: i % 2 ? "x" : "z", rate: 0.7, phase: i * 1.7 });
  }
}

// Whales, built facing +z, swimming slow loops overhead.
const whale = (color, belly, size) => {
  const w = group();
  put(new THREE.SphereGeometry(1, 18, 12), color, 0, 0, 0, { to: w, size: [5 * size, 4 * size, 13 * size] });
  put(new THREE.SphereGeometry(1, 14, 10), belly, 0, -1.4 * size, 1.5 * size, { to: w, size: [4 * size, 2.6 * size, 10 * size] });
  put(new THREE.ConeGeometry(2 * size, 8 * size, 6).rotateX(-Math.PI / 2), color, 0, 0, -15 * size, { to: w });
  put(CUBE, color, 0, 0.6 * size, -19 * size, { to: w, size: [11 * size, 0.6 * size, 3 * size] });
  for (const s of [-1, 1]) {
    put(CUBE, color, s * 5.5 * size, -1.5 * size, 3 * size, { to: w, size: [5 * size, 0.5 * size, 2.4 * size], lean: s * 0.4 });
    put(BLOB, "#0b1a24", s * 4 * size, 0.6 * size, 8 * size, { to: w, size: [0.5 * size, 0.5 * size, 0.5 * size] });
  }
  return w;
};
move(whale("#3b5f8a", "#d8e4ee", 1.3), { path: loop(56, 56, 20, 0, 0, 0.8), time: 70, bob: 2, rate: 0.5 });
move(whale("#4d6f96", "#e4ecf4", 0.9), { path: loop(40, 46, 16, 10, 10, 1), time: 50, phase: 20, bob: 1.5, rate: 0.6 });
move(whale("#2c4a6e", "#cfdce8", 0.7), { path: loop(64, 64, 20, 0, 0, 0.6).reverse(), time: 60, phase: 8 });
// Schools of fish going round, and jellyfish drifting.
for (let s = 0; s < 4; s++) {
  const school = group(-50 + s * 34, 40 + (s % 2) * 16, -30 + (s % 3) * 30);
  manyIn(school, new THREE.ConeGeometry(0.6, 2, 4).rotateX(Math.PI / 2), ["#ffb83a", "#ff6a5a", "#7affd8", "#ffe66a"][s], Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 6.28; return [Math.cos(a) * 9 + rnd(-1, 1), rnd(-2, 2), Math.sin(a) * 9 + rnd(-1, 1), 1, 1, 1, -a]; }), 0.5);
  move(school, { spin: 0.5 + s * 0.1 });
}
for (let i = 0; i < 8; i++) {
  const jelly = group(rnd(-80, 80), rnd(14, 36), rnd(-80, 80));
  put(new THREE.SphereGeometry(2.4, 14, 8, 0, 6.3, 0, 1.6), "#ff9ff0", 0, 0, 0, { to: jelly, glow: 1.2, opacity: 0.7 });
  for (let k = 0; k < 5; k++) put(CUBE, "#ffc8f6", Math.cos(k * 1.26) * 1.4, -3, Math.sin(k * 1.26) * 1.4, { to: jelly, glow: 0.8, opacity: 0.6, size: [0.2, 6, 0.2] });
  move(jelly, { bob: 4, rate: 0.8, phase: i, pulse: 0.1 });
}
`);

export const AURORA_RINK = wonder("Aurora Ice Rink", "#03101f", `// Aurora Ice Rink: a frozen lake under a moving aurora, skaters gliding round it, a warm cabin at the edge.
import { world, sky, weather, mood, ground, move, smoke, lamp, THREE } from "@world/kit";

const { scene } = world({ distance: 230, angle: 30 });
sky("night");
weather("snow");
mood({ top: "#03101f", low: "#0f4a4a", fog: "#0b2533", near: 150, far: 680, sun: "#bfe9ff", power: 1.3, sky: "#5fe3c0", fill: 1.2, bloom: 1.1 });
${MORE}
ground({ color: "#e8eef5" });
// The frozen lake, glossy, with a few cracks.
const ice = put(new THREE.CylinderGeometry(56, 56, 0.6, 64), "#a9d8ec", 0, 0.3, 0);
ice.material.roughness = 0.1;
put(new THREE.RingGeometry(55.5, 58, 64).rotateX(-Math.PI / 2), "#ffffff", 0, 0.62, 0);
many(CUBE, "#d8f2ff", Array.from({ length: 14 }, () => [rnd(-40, 40), 0.64, rnd(-40, 40), rnd(6, 16), 0.04, 0.3, rnd(0, 3)]));
// Pines in snow round the shore.
const pines = Array.from({ length: 70 }, () => { const a = rnd(0, 6.3), d = rnd(66, 96); return [Math.cos(a) * d, 0, Math.sin(a) * d, rnd(0.8, 1.5)]; }).filter(([x, , z]) => Math.abs(x) < 96 && Math.abs(z) < 96);
many(new THREE.ConeGeometry(4, 12, 7).translate(0, 8, 0), "#1f4a3a", pines);
many(new THREE.ConeGeometry(2.4, 4, 7).translate(0, 13, 0), "#f4f8ff", pines);
// Lanterns round the rink.
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * 6.28, x = Math.cos(a) * 61, z = Math.sin(a) * 61;
  put(CUBE, "#3a2f2a", x, 3, z, { size: [0.5, 6, 0.5] });
  put(BLOB, "#ffcf7a", x, 6.6, z, { glow: 2.6, size: [0.9, 0.9, 0.9] });
}
lamp({ x: 0, y: 14, z: 0, color: "#bfe9ff", strength: 300 });
// A cabin with its chimney smoking.
put(CUBE, "#7a4a2f", -70, 6, -62, { size: [16, 12, 12], turn: 0.5 });
put(new THREE.ConeGeometry(12, 7, 4), "#f4f8ff", -70, 15.5, -62, { turn: 0.5 + Math.PI / 4 });
put(CUBE, "#ffcf7a", -64, 5, -57, { glow: 2, size: [3, 3, 0.4], turn: 0.5 });
smoke(-74, 18, -64);

// The aurora: long glowing curtains high up, swaying and rising.
const curtain = (z, y, color, n) => {
  const g = new THREE.PlaneGeometry(150, 20, 50, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.07 + n) * 9 + Math.sin(p.getX(i) * 0.19 + n * 2) * 3);
  g.computeVertexNormals();
  const m = put(g, color, 0, y, z, { glow: 1.8, opacity: 0.2 });
  m.material.side = THREE.DoubleSide;
  m.material.blending = THREE.AdditiveBlending;
  move(m, { swing: 0.14, axis: "x", bob: 5, rate: 0.35, phase: n * 3 });
};
curtain(-40, 70, "#3dffb0", 0);
curtain(-26, 80, "#7a5cff", 1.3);
curtain(-12, 66, "#2fd4ff", 2.4);

// Skaters, built facing +z, gliding loops and figure eights; one spins in the middle.
const skater = (coat, scarf) => {
  const s = group();
  put(new THREE.CapsuleGeometry(0.9, 2, 4, 8), coat, 0, 2.6, 0, { to: s, lean: 0.1 });
  put(BLOB, "#f2c79a", 0, 4.6, 0, { to: s, size: [0.8, 0.9, 0.8] });
  put(new THREE.ConeGeometry(0.8, 1.4, 8), scarf, 0, 5.6, 0, { to: s });
  put(CUBE, scarf, 0, 3.6, -0.8, { to: s, size: [0.4, 0.3, 1.8], tip: -0.4 });
  for (const x of [-0.5, 0.5]) put(CUBE, "#dde6ee", x, 0.3, 0, { to: s, size: [0.3, 0.3, 2] });
  return s;
};
const COATS = [["#d9443a", "#ffd24a"], ["#3a6fd9", "#ffffff"], ["#4aa86b", "#ff8fd0"], ["#7a5cc8", "#ffd24a"], ["#e8b54a", "#3a6fd9"]];
const eight = (r, cx, cz) => Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [cx + Math.sin(a) * r * 1.6, 0.6, cz + Math.sin(a * 2) * r * 0.6]; });
for (let i = 0; i < 8; i++) {
  const [coat, scarf] = COATS[i % 5];
  move(skater(coat, scarf), { path: i < 5 ? loop(24 + i * 5, 0.6, 28) : eight(18, 0, (i - 6) * 14), time: 24 + i * 3, phase: i * 4 });
}
const spinner = skater("#ff5a8a", "#ffffff");
spinner.position.set(0, 0.6, 0);
move(spinner, { spin: 4 });
`);
