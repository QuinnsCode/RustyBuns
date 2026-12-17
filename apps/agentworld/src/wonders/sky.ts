// Three wonders up in the air: the Space Vortex, the Sky Dragon Roost and the Cloud Railway.
import { MORE, wonder } from "./shared.ts";

export const SPACE_VORTEX = wonder("Space Vortex", "#05030f", `// Space Vortex: a spiral of stars and dust turning over a dark glass floor. Walkers float at its rim.
import { world, sky, weather, mood, ground, move, bounce, THREE } from "@world/kit";

const { scene } = world({ distance: 230, angle: 30 });
sky("night");
weather("fireflies");
mood({ top: "#05030f", low: "#3a1260", fog: "#1a0b33", near: 160, far: 700, sun: "#c9a8ff", power: 1.2, sky: "#7a5cff", fill: 1.2, bloom: 1 });
${MORE}
ground({ color: "#120c26" });
// Rings etched in the floor, glowing faintly.
for (const r of [30, 52, 74, 92]) put(new THREE.RingGeometry(r - 0.7, r, 96).rotateX(-Math.PI / 2), "#5b3fb0", 0, 0.08, 0, { glow: 0.9 });
many(new THREE.OctahedronGeometry(1), "#2a1f4d", Array.from({ length: 60 }, () => [rnd(-95, 95), rnd(0.2, 1.2), rnd(-95, 95), rnd(0.8, 2.4), rnd(1, 3), rnd(0.8, 2.4), rnd(0, 6)]));

// The vortex: three arms of stars and dust, turning round a bright core.
const swirl = group(0, 30, 0);
const stars = [], dust = [];
for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 150; i++) {
  const k = i / 150, a = arm * ((Math.PI * 2) / 3) + k * 5.4, r = 7 + k * 78;
  const x = Math.cos(a) * r + rnd(-5, 5) * k, z = Math.sin(a) * r + rnd(-5, 5) * k, y = rnd(-4, 4) * (1 - k) + Math.sin(k * 9) * 2;
  stars.push([x, y, z, rnd(0.35, 1)]);
  if (i % 3 === 0) dust.push([x, y - 1, z, rnd(4, 8), 0.3, rnd(3, 6), -a]);
}
manyIn(swirl, new THREE.OctahedronGeometry(1), "#fff2d6", stars, 2.6);
manyIn(swirl, new THREE.CylinderGeometry(1, 1, 1, 7), "#b06cff", dust, 1.2, 0.35);
manyIn(swirl, new THREE.CylinderGeometry(1, 1, 1, 7), "#ff6fb5", dust.filter((_, i) => i % 2).map(([x, y, z, a, , b, t]) => [x * 0.9, y + 1, z * 0.9, a * 0.7, 0.3, b * 0.7, t]), 1.2, 0.3);
move(swirl, { spin: 0.14 });
const core = put(BLOB, "#ffe9b0", 0, 30, 0, { glow: 3, size: [7, 7, 7] });
move(core, { pulse: 0.18, rate: 2 });
const halo = put(new THREE.TorusGeometry(12, 1.2, 8, 40).rotateX(Math.PI / 2), "#ffb86b", 0, 30, 0, { glow: 2, opacity: 0.6 });
move(halo, { spin: -0.6, axis: "y", pulse: 0.1, rate: 1.3 });
// A pillar of light the vortex pours down.
put(new THREE.CylinderGeometry(3, 10, 30, 16, 1, true), "#c79bff", 0, 15, 0, { glow: 1.4, opacity: 0.25 });

// Rocks drifting at the rim.
for (let i = 0; i < 10; i++) {
  const a = (i / 10) * Math.PI * 2, rock = put(ROCK, i % 2 ? "#5a4c7a" : "#3f355c", Math.cos(a) * 84, 12 + (i % 3) * 7, Math.sin(a) * 84, { size: [rnd(3, 5), rnd(2, 4), rnd(3, 5)] });
  move(rock, { bob: 3, rate: 0.6, phase: i * 1.3, spin: 0.2 });
}
// A ringed planet going round the vortex.
const planet = group();
put(new THREE.SphereGeometry(6, 20, 14), "#4fb2c9", 0, 0, 0, { to: planet });
put(new THREE.RingGeometry(8, 12, 40).rotateX(-Math.PI / 2 + 0.4), "#e8c890", 0, 0, 0, { to: planet, opacity: 0.8 });
move(planet, { path: loop(66, 48, 32), time: 80, face: false });
// A comet on a long oval.
const comet = group();
put(BLOB, "#e8fbff", 0, 0, 0, { to: comet, glow: 3, size: [1.8, 1.8, 1.8] });
put(new THREE.ConeGeometry(1.6, 14, 10).rotateX(-Math.PI / 2).translate(0, 0, -7), "#7fd8ff", 0, 0, 0, { to: comet, glow: 1.6, opacity: 0.45 });
move(comet, { path: loop(80, 60, 24, 0, 0, 0.45), time: 26 });
bounce(3);
`);

export const DRAGON_ROOST = wonder("Sky Dragon Roost", "#4d8fd6", `// Sky Dragon Roost: floating islands over a sea of cloud, and a red dragon flying a slow loop that lands on the peak.
import { world, sky, mood, ground, move, THREE } from "@world/kit";

const { scene } = world({ distance: 250, angle: 26 });
sky("day");
mood({ top: "#4d8fd6", low: "#f6e7c8", fog: "#dfe8f4", near: 200, far: 800, sun: "#fff1d6", power: 2, sky: "#e3efff", fill: 1.3, bloom: 0.35 });
${MORE}
// A sea of cloud far below the islands.
ground({ color: "#eef2f8" });
many(BLOB, "#ffffff", Array.from({ length: 70 }, () => [rnd(-95, 95), rnd(-2, 1), rnd(-95, 95), rnd(6, 14), rnd(2, 4), rnd(6, 14)]));
// Floating islands: grass on top, rock hanging under, pines and a waterfall off the big ones.
const isle = (x, y, z, r, to = scene) => {
  const g = group(x, y, z, 0, to);
  put(new THREE.CylinderGeometry(r, r * 0.92, 2.4, 9), "#5f9e47", 0, 0, 0, { to: g });
  put(new THREE.ConeGeometry(r * 0.95, r * 1.6, 9).rotateX(Math.PI), "#8a7560", 0, -1.2 - r * 0.8, 0, { to: g });
  for (let i = 0; i < Math.round(r / 3); i++) {
    const a = rnd(0, 6.3), d = rnd(0, r * 0.7), h = rnd(0.8, 1.5);
    put(new THREE.ConeGeometry(1.6, 5, 6), "#2f6b3a", Math.cos(a) * d, 3.6 * h, Math.sin(a) * d, { to: g, size: [1, h, 1] });
  }
  if (r > 12) put(CUBE, "#bfe6ff", r * 0.9, -r * 0.6, 0, { to: g, opacity: 0.6, glow: 0.4, size: [1.2, r * 1.2, 4] });
  return g;
};
[[-58, 22, -40, 14], [52, 30, -52, 12], [62, 18, 40, 15], [-50, 34, 48, 11]].forEach(([x, y, z, r]) => isle(x, y, z, r));
// Two small islands that drift up and down.
move(isle(-14, 16, 70, 8), { bob: 2.5, rate: 0.5 });
move(isle(24, 38, 12, 7), { bob: 2, rate: 0.7, phase: 2 });
// The roost: the tallest island, a spire of rock with the nest on top.
const P = { x: 0, z: -8 };
isle(P.x, 46, P.z, 18);
put(new THREE.ConeGeometry(9, 20, 7), "#9a8a78", P.x, 57, P.z);
put(new THREE.TorusGeometry(6, 1.8, 6, 14).rotateX(Math.PI / 2), "#7a5a33", P.x, 67, P.z);
for (const [dx, dz] of [[-1.5, 0], [1.6, 0.8], [0, -1.8]]) put(BLOB, "#ffd36b", P.x + dx, 67.6, P.z + dz, { glow: 0.8, size: [1.1, 1.4, 1.1] });
// Rope bridges from the roost to its neighbours.
for (const [x, y, z] of [[-58, 22, -40], [52, 30, -52], [62, 18, 40]]) {
  const dx = x - P.x, dz = z - P.z, long = Math.hypot(dx, dz) - 30, a = Math.atan2(dx, dz);
  put(CUBE, "#9a6b3f", P.x + Math.sin(a) * (18 + long / 2), (46 + y) / 2, P.z + Math.cos(a) * (18 + long / 2), { turn: a, tip: Math.atan2(46 - y, long), size: [2.4, 0.3, long] });
}

// The dragon, built facing +z, then flown round its loop; it stops on the peak for a while.
const dragon = group();
put(new THREE.CapsuleGeometry(3, 12, 4, 10).rotateX(Math.PI / 2), "#b8322f", 0, 0, 0, { to: dragon });
put(new THREE.CapsuleGeometry(2.2, 10, 4, 8).rotateX(Math.PI / 2), "#f0c070", 0, -1.4, 0.5, { to: dragon });
put(new THREE.CylinderGeometry(1.3, 2.4, 9, 7).rotateX(Math.PI / 2 - 0.5), "#b8322f", 0, 2.6, 10, { to: dragon });
put(CUBE, "#c7403a", 0, 5, 15, { to: dragon, size: [3.6, 3, 6] });
put(CUBE, "#f6e6c8", 0, 4, 18.2, { to: dragon, size: [2.6, 1, 1.4] });
for (const s of [-1, 1]) {
  put(new THREE.ConeGeometry(0.6, 3.6, 5), "#f6e6c8", s * 1.3, 7.6, 13.4, { to: dragon, tip: -0.6 });
  put(BLOB, "#ffe14a", s * 1.6, 5.6, 16.6, { to: dragon, glow: 2.5, size: [0.5, 0.5, 0.5] });
}
for (let i = 0; i < 6; i++) put(new THREE.CylinderGeometry(2.4 - i * 0.38, 2.6 - i * 0.38, 4.4, 6).rotateX(Math.PI / 2), "#a52b2a", 0, -i * 0.3, -9 - i * 4, { to: dragon });
put(new THREE.ConeGeometry(2, 3, 3).rotateX(-Math.PI / 2), "#f6e6c8", 0, -2, -34, { to: dragon });
for (let i = 0; i < 5; i++) put(new THREE.ConeGeometry(0.8, 2.6, 4), "#f6e6c8", 0, 3.2, 6 - i * 4.5, { to: dragon });
const way = [...loop(70, 80, 14), [40, 76, -8], [P.x + 0.1, 70, P.z], [P.x, 70, P.z], [P.x, 70, P.z], [P.x - 0.1, 70, P.z], [-36, 78, -14], [-40, 80, 30]];
move(dragon, { path: way, time: 70 });
// Its wings ride the same loop and flap.
for (const s of [-1, 1]) {
  const wing = group();
  put(new THREE.BoxGeometry(15, 0.4, 9).translate(s * 9, 0, 0), "#7d1f2a", 0, 2, 2, { to: wing });
  put(new THREE.BoxGeometry(9, 0.3, 6).translate(s * 20, 0, -2), "#6a1924", 0, 2, 2, { to: wing });
  put(CUBE, "#3f1015", s * 9, 2.4, 6.4, { to: wing, size: [16, 0.6, 0.6] });
  move(wing, { path: way, time: 70, swing: 0.55, axis: "z", rate: 2.6 });
}
// Birds circling the lower islands.
for (let i = 0; i < 6; i++) {
  const bird = group();
  put(new THREE.BoxGeometry(3, 0.2, 0.8), "#f4f4f4", 0, 0, 0, { to: bird });
  move(bird, { path: loop(18 + i * 3, 26 + i * 4, 12, -50 + (i % 3) * 50, -10 + (i % 2) * 40), time: 14 + i * 3 });
}
`);

export const CLOUD_RAILWAY = wonder("Cloud Railway", "#7ab8f0", `// Cloud Railway: a little steam train looping a trestle track across the cloud tops. Stand on the platform to ride.
import { world, sky, mood, ground, move, ride, sign, THREE } from "@world/kit";

const { scene } = world({ distance: 235, angle: 30 });
sky("day");
mood({ top: "#7ab8f0", low: "#fde9d2", fog: "#f4e8f0", near: 220, far: 820, sun: "#fff4dd", power: 2, sky: "#ffe9f4", fill: 1.4, bloom: 0.35 });
${MORE}
ground({ color: "#f4f6fb" });
// Cloud tops, soft and heaped, a few tinted by the sun.
many(BLOB, "#ffffff", Array.from({ length: 110 }, () => [rnd(-96, 96), rnd(0, 5), rnd(-96, 96), rnd(7, 16), rnd(3, 9), rnd(7, 16)]));
many(BLOB, "#ffe6f0", Array.from({ length: 30 }, () => [rnd(-96, 96), rnd(4, 8), rnd(-96, 96), rnd(5, 9), rnd(2, 5), rnd(5, 9)]));

// The track: a closed loop that rises and dips over the clouds.
const ctrl = [[0, 14, -72], [48, 18, -64], [76, 16, -28], [70, 22, 22], [40, 14, 58], [0, 20, 70], [-44, 16, 60], [-74, 22, 20], [-72, 14, -30], [-40, 20, -66]];
const curve = new THREE.CatmullRomCurve3(ctrl.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true);
const ties = [], posts = [], up = new THREE.Vector3(0, 1, 0);
const N = 140;
for (let i = 0; i < N; i++) {
  const p = curve.getPointAt(i / N), t = curve.getTangentAt(i / N), a = Math.atan2(t.x, t.z);
  ties.push([p.x, p.y - 0.4, p.z, 4.6, 0.5, 1.2, a]);
  if (i % 7 === 0) posts.push([p.x, p.y / 2 - 0.6, p.z, 1, p.y, 1]);
}
many(CUBE, "#6b4a30", ties);
many(CUBE, "#8a6a4a", posts);
for (const side of [-1.5, 1.5]) {
  const rail = new THREE.CatmullRomCurve3(Array.from({ length: N }, (_, i) => {
    const p = curve.getPointAt(i / N), t = curve.getTangentAt(i / N), n = new THREE.Vector3().crossVectors(up, t).normalize();
    return p.add(n.multiplyScalar(side));
  }), true);
  put(new THREE.TubeGeometry(rail, 240, 0.25, 4, true), "#5a5a66", 0, 0.2, 0);
}

// The train: an engine and three carriages, each built facing +z, all on the same loop a carriage apart.
const way = curve.getSpacedPoints(60).slice(0, 60).map((p) => [p.x, p.y + 0.6, p.z]);
const TIME = 44, GAP = 1.15;
const engine = group();
put(new THREE.CylinderGeometry(1.8, 1.8, 7, 12).rotateX(Math.PI / 2), "#2f4a7a", 0, 2.8, 1.5, { to: engine });
put(CUBE, "#c8402f", 0, 3.4, -3, { to: engine, size: [4, 4.4, 3.4] });
put(CUBE, "#232833", 0, 5.9, -3, { to: engine, size: [4.6, 0.5, 4] });
put(new THREE.CylinderGeometry(0.8, 0.6, 2.6, 8), "#232833", 0, 5.2, 3.8, { to: engine });
put(new THREE.ConeGeometry(2, 2, 4).rotateX(Math.PI / 2), "#c8a040", 0, 1.2, 5.4, { to: engine, size: [1.2, 0.6, 1] });
put(BLOB, "#fff1a8", 0, 3.4, 5.2, { to: engine, glow: 2.4, size: [0.6, 0.6, 0.3] });
for (const z of [-3, 0, 3]) for (const s of [-1, 1]) put(new THREE.CylinderGeometry(1, 1, 0.5, 10).rotateZ(Math.PI / 2), "#c8402f", s * 1.8, 1, z, { to: engine });
const train = [move(engine, { path: way, time: TIME, phase: GAP * 3 })];
// Smoke puffs riding with the engine, swelling and shrinking.
for (let i = 0; i < 4; i++) {
  const puff = put(BLOB, "#ffffff", 0, 7.4 + i * 1.6, 3.6 - i * 2.4, { size: [1.2 + i * 0.5, 1 + i * 0.4, 1.2 + i * 0.5], opacity: 0.85 });
  move(puff, { path: way, time: TIME, phase: GAP * 3, pulse: 0.25, rate: 3, bob: 0.4 });
}
const COLOURS = ["#e8b54a", "#4aa86b", "#7a5cc8"];
for (let k = 0; k < 3; k++) {
  const car = group();
  put(CUBE, COLOURS[k], 0, 2.6, 0, { to: car, size: [3.8, 3, 7.4] });
  put(CUBE, "#f4efe4", 0, 4.4, 0, { to: car, size: [4.2, 0.4, 7.8] });
  for (const z of [-2.2, 0, 2.2]) for (const s of [-1, 1]) put(CUBE, "#fff0b8", s * 1.95, 3, z, { to: car, glow: 1, size: [0.1, 1, 1.2] });
  for (const z of [-2.4, 2.4]) for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.8, 0.8, 0.5, 10).rotateZ(Math.PI / 2), "#333844", s * 1.8, 0.9, z, { to: car });
  train.push(move(car, { path: way, time: TIME, phase: GAP * (2 - k) }));
}
// The station: a platform by the track with a roof and lamps. Stand on it still and the last carriage picks you up.
const stop = way[0];
put(CUBE, "#cdb89a", stop[0], stop[1] - 1.2, stop[2] - 7, { size: [16, 1.2, 6] });
put(CUBE, "#8c3b2e", stop[0], stop[1] + 6, stop[2] - 8, { size: [16, 0.6, 5] });
for (const x of [-7, 7]) put(CUBE, "#6b4a30", stop[0] + x, stop[1] + 2.4, stop[2] - 9.5, { size: [0.5, 7, 0.5] });
sign("CLOUD LINE", { x: stop[0], z: stop[2] - 10.8, size: 0.5, board: "#2f4a7a" });
ride(train[3], { x: stop[0], z: stop[2] - 4, r: 9, h: 4.6 });
// Balloons drifting over.
for (let i = 0; i < 3; i++) {
  const b = group(-60 + i * 55, 42 + i * 8, -20 + i * 25);
  put(new THREE.SphereGeometry(5, 16, 12), ["#e8423a", "#ffd24a", "#3aa8e8"][i], 0, 0, 0, { to: b });
  put(CUBE, "#8a5a33", 0, -7.4, 0, { to: b, size: [2.4, 1.6, 2.4] });
  move(b, { bob: 3, rate: 0.4, phase: i * 2 });
}
`);
