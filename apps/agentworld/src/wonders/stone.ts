// Three wonders of rock and heat: the Volcano Forge, the Crystal Caverns and the Sandworm Dunes.
import { MORE, wonder } from "./shared.ts";

export const VOLCANO_FORGE = wonder("Volcano Forge", "#1a0505", `// Volcano Forge: lava rivers running off a smoking cone, and four giant hammers falling on a beat.
import { world, sky, weather, mood, ground, move, smoke, lamp, THREE } from "@world/kit";

const { scene } = world({ distance: 235, angle: 30 });
sky("night");
weather("fireflies");
mood({ top: "#1a0505", low: "#7a1e05", fog: "#3a0c05", near: 120, far: 560, sun: "#ff7a3a", power: 1.6, sky: "#ff5a1a", fill: 1, bloom: 1.1 });
${MORE}
ground({ color: "#2b2222" });
many(ROCK, "#3a2e2c", Array.from({ length: 60 }, () => [rnd(-95, 95), rnd(0, 1), rnd(-95, 95), rnd(1.5, 4), rnd(1, 3), rnd(1.5, 4), rnd(0, 6)]));
// The volcano: a dark cone with a glowing crater and lava running down its side.
const V = { x: -42, z: -46 };
put(new THREE.CylinderGeometry(9, 40, 46, 16, 4), "#6a4a3e", V.x, 23, V.z);
put(new THREE.CylinderGeometry(8, 8, 1, 16), "#ff6a1a", V.x, 45.6, V.z, { glow: 3 });
const crater = put(BLOB, "#ffb34a", V.x, 47, V.z, { glow: 3, size: [5, 2, 5], opacity: 0.8 });
move(crater, { pulse: 0.25, rate: 2.4 });
// Each stream lies along the slope: pointed out from the middle, tipped down the side.
for (let i = 0; i < 5; i++) {
  const a = 0.3 + i * 0.5;
  put(CUBE, "#ff5a1a", V.x + Math.cos(a) * 25, 23.5, V.z + Math.sin(a) * 25, { glow: 2.4, size: [36, 1, 2.6] }).rotation.set(0, -a, -0.98);
}
smoke(V.x, 50, V.z);
smoke(V.x + 4, 49, V.z - 3);
lamp({ x: V.x, y: 52, z: V.z, color: "#ff7a2a", strength: 900 });
// Lava rivers snaking from the volcano across the plain, with crusted chunks floating down them.
const rivers = [[[-24, -30], [-6, -10], [-18, 18], [4, 44], [10, 90]], [[-22, -50], [10, -58], [30, -34], [62, -40], [92, -28]]];
for (const pts of rivers) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0.3, z)));
  const ribbon = curve.getSpacedPoints(40);
  for (let i = 0; i < ribbon.length - 1; i++) {
    const a = ribbon[i], b = ribbon[i + 1], long = a.distanceTo(b);
    put(CUBE, i % 2 ? "#ff5a1a" : "#ff7a2a", (a.x + b.x) / 2, 0.3, (a.z + b.z) / 2, { glow: 2.4, turn: Math.atan2(b.x - a.x, b.z - a.z), size: [7, 0.4, long + 1.4] });
  }
  for (let i = 0; i < 5; i++) {
    const chunk = put(ROCK, "#2a1a16", 0, 0, 0, { size: [1.6, 0.8, 1.4] });
    move(chunk, { path: curve.getSpacedPoints(12).map((p) => [p.x, 0.9, p.z]), time: 30, phase: i * 6, spin: 0.4 });
  }
}
// The forge: a stone floor, four anvils, and over each a hammer on a frame, lifted slowly and dropped on the beat.
const F = { x: 42, z: 40 };
put(CUBE, "#4a3f3a", F.x, 0.5, F.z, { size: [60, 1, 50] });
for (let i = 0; i < 4; i++) {
  const x = F.x - 21 + i * 14, z = F.z;
  put(CUBE, "#1f1d22", x, 4, z, { size: [6, 6, 4] });
  put(CUBE, "#2c2a30", x, 7.5, z, { size: [9, 1.4, 4.6] });
  const glow = put(CUBE, "#ffb34a", x, 8.4, z, { glow: 2.6, size: [3, 0.4, 2] });
  move(glow, { pulse: 0.5, rate: 1.6, phase: i * 0.6 });
  for (const s of [-1, 1]) put(CUBE, "#5a4a40", x + s * 4, 9, z + 16, { size: [1, 18, 1] });
  put(CUBE, "#5a4a40", x, 18, z + 16, { size: [9, 1, 1] });
  // Built lying on the anvil, swung up round the pivot at the frame.
  const hammer = group(x, 11.4, z + 16);
  put(CUBE, "#6b4a30", 0, 0, -8, { to: hammer, size: [1.2, 1.2, 16] });
  put(CUBE, "#55555e", 0, 0, -16, { to: hammer, size: [6, 6, 8] });
  put(CUBE, "#ff7a2a", 0, -3.05, -16, { to: hammer, glow: 1.4, size: [5.4, 0.2, 7.4] });
  move(hammer, { swing: 1.1, slam: true, axis: "x", rate: 1.6, phase: i * 0.98 });
}
// Chains of glowing coals hanging off the frames.
many(BLOB, "#ff8a3a", Array.from({ length: 24 }, (_, i) => [F.x - 30 + i * 2.6, rnd(1, 2), F.z - 18, 0.7]), 2.4);
`);

export const CRYSTAL_CAVERNS = wonder("Crystal Caverns", "#0d0620", `// Crystal Caverns: glowing geodes in a ring of dark rock that chime as you walk near, and shards turning in the air.
import { world, sky, mood, ground, move, chime, lamp, THREE } from "@world/kit";

const { scene } = world({ distance: 230, angle: 32 });
sky("night");
mood({ top: "#0d0620", low: "#2a1050", fog: "#1a0a33", near: 120, far: 560, sun: "#b48cff", power: 1.5, sky: "#7a5cff", fill: 1.6, bloom: 1.2 });
${MORE}
ground({ color: "#3a3050" });
// The cave walls: heaped dark rock round the edge, open at the middle of each side.
const walls = [];
for (let i = 0; i < 120; i++) {
  const side = i % 4, k = rnd(-94, 94);
  if (Math.abs(k) < 18) continue;
  const [x, z] = [[k, -90], [90, k], [k, 90], [-90, k]][side];
  walls.push([x + rnd(-5, 5), rnd(4, 14), z + rnd(-5, 5), rnd(8, 14), rnd(10, 26), rnd(8, 14), rnd(0, 6)]);
}
many(ROCK, "#1d1828", walls);
// Arches of rock over the floor, stalactites hanging off them.
for (const [x, z, a] of [[-30, -20, 0.4], [34, 26, -0.6]]) {
  put(new THREE.TorusGeometry(34, 5, 8, 24, Math.PI), "#241e33", x, 0, z, { turn: a });
  for (let i = 1; i < 8; i++) {
    const t = (i / 8) * Math.PI, d = Math.cos(t) * 34, h = Math.sin(t) * 34 - 4;
    put(new THREE.ConeGeometry(1.4, rnd(4, 8), 5).rotateX(Math.PI), "#3a3050", x + Math.cos(a) * d, h - 3, z - Math.sin(a) * d);
  }
}
// The geodes: a split rock bowl full of glowing crystals, each its own note.
const GEODES = [[-60, -56, "#5ef2ff", 523], [-10, -64, "#ff5ef0", 587], [44, -58, "#ffcf4a", 659], [66, -14, "#7aff8a", 784], [58, 52, "#5ef2ff", 880], [8, 64, "#b07aff", 1047], [-48, 50, "#ff5ef0", 1175], [-66, 2, "#ffcf4a", 1319], [6, 2, "#b07aff", 698]];
const prism = new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0), tip = new THREE.ConeGeometry(1, 1.4, 6).translate(0, 0.7, 0);
for (const [x, z, color, note] of GEODES) {
  put(new THREE.SphereGeometry(8, 12, 8, 0, 6.3, 0, 1.4).rotateX(Math.PI), "#4a4058", x, 3, z, { size: [1, 0.5, 1] });
  const cluster = group(x, 0.8, z);
  for (let i = 0; i < 9; i++) {
    const a = rnd(0, 6.3), d = rnd(0, 4.6), h = rnd(4, 12), w = rnd(0.8, 1.6), lean = rnd(-0.4, 0.4);
    put(prism, color, Math.cos(a) * d, 0, Math.sin(a) * d, { to: cluster, glow: 1.6, opacity: 0.85, size: [w, h, w], lean, turn: a });
    put(tip, color, Math.cos(a) * d - Math.sin(lean) * h, Math.cos(lean) * h, Math.sin(a) * d, { to: cluster, glow: 2.2, opacity: 0.85, size: [w, w, w], lean, turn: a });
  }
  move(cluster, { pulse: 0.07, rate: 1.4, phase: note / 100 });
  lamp({ x, y: 8, z, color, strength: 260 });
  chime(x, z, { r: 13, note });
}
// Shards turning in the air, and a glowing pool.
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * 6.28, shard = put(new THREE.OctahedronGeometry(1.6), ["#5ef2ff", "#ff5ef0", "#b07aff"][i % 3], Math.cos(a) * 30, 18 + (i % 4) * 5, Math.sin(a) * 30, { glow: 2, size: [1, 2.4, 1] });
  move(shard, { spin: 1.2, bob: 2, rate: 0.9, phase: i });
}
put(new THREE.CylinderGeometry(14, 14, 0.3, 32), "#3affd8", 26, 0.3, -24, { glow: 1.6, opacity: 0.6 });
`);

export const SANDWORM_DUNES = wonder("Sandworm Dunes", "#e9a85a", `// Sandworm Dunes: hot rolling sand, old bones, a caravan camp, and every so often a giant worm bursts up out of the sand.
import { world, sky, mood, ground, move, heightAt, smoke, THREE } from "@world/kit";

const { scene } = world({ distance: 240, angle: 30 });
sky("day");
mood({ top: "#e9a85a", low: "#f7dcb0", fog: "#e8c79a", near: 160, far: 700, sun: "#fff0c8", power: 2.4, sky: "#ffe2b0", dirt: "#c9a066", fill: 1.2, bloom: 0.3 });
${MORE}
ground({ type: "dunes", color: "#e0b878" });
const on = (x, z, up = 0) => heightAt(x, z) + up;
many(ROCK, "#a8744a", Array.from({ length: 30 }, () => { const x = rnd(-94, 94), z = rnd(-94, 94); return [x, on(x, z), z, rnd(2, 6), rnd(1, 4), rnd(2, 6), rnd(0, 6)]; }));
// The bones of an old worm: a spine and ribs half sunk in the sand.
for (let i = 0; i < 9; i++) {
  const x = -70 + i * 7, z = -60 + Math.sin(i * 0.6) * 6;
  put(new THREE.TorusGeometry(7 - Math.abs(i - 4) * 0.5, 0.9, 6, 14, Math.PI), "#f2ead8", x, on(x, z, -1), z, { turn: Math.PI / 2 });
  put(BLOB, "#e8dfc8", x, on(x, z, 0.5), z, { size: [2.2, 1.6, 2.2] });
}
// A caravan camp: striped tents, a fire and a lookout.
for (const [x, z, c] of [[50, -60, "#c8503a"], [64, -50, "#3a6fd9"], [44, -42, "#e8b54a"]]) {
  put(new THREE.ConeGeometry(6, 7, 6), c, x, on(x, z, 3.5), z);
  put(new THREE.ConeGeometry(6.1, 2, 6), "#f4ecd8", x, on(x, z, 1), z);
}
put(BLOB, "#ff8a2a", 56, on(56, -50, 0.6), -50, { glow: 2.6, size: [1.4, 1, 1.4] });
smoke(56, 2, -50);
put(CUBE, "#8a5a33", 74, on(74, -70, 8), -70, { size: [1, 16, 1] });
put(CUBE, "#8a5a33", 74, on(74, -70, 16), -70, { size: [6, 1, 6] });

// The worm, built rising out of the sand at 0, 0: a long ringed body, a mouth of teeth on top. It waits under the
// sand, bursts up at one spot, sinks, and comes up again somewhere else.
const worm = group();
for (let i = 0; i < 10; i++) put(new THREE.CylinderGeometry(7.2 - i * 0.12, 7.4 - i * 0.12, 6, 14), i % 2 ? "#b9865a" : "#a6744c", 0, -i * 6 - 3, 0, { to: worm });
for (let i = 0; i < 10; i++) put(new THREE.TorusGeometry(7.4 - i * 0.12, 0.7, 6, 18).rotateX(Math.PI / 2), "#8a5a3a", 0, -i * 6, 0, { to: worm });
put(new THREE.CylinderGeometry(5, 5, 0.4, 14), "#3a0c10", 0, 0.4, 0, { to: worm });
for (let k = 0; k < 14; k++) {
  const a = (k / 14) * 6.28;
  put(new THREE.ConeGeometry(0.9, 3.6, 5), "#f6ecd0", Math.cos(a) * 5.6, 1.6, Math.sin(a) * 5.6, { to: worm, tip: Math.sin(a) * 0.6, lean: -Math.cos(a) * 0.6 });
}
for (let k = 0; k < 4; k++) {
  const a = (k / 4) * 6.28 + 0.4;
  put(new THREE.BoxGeometry(6, 0.8, 5).translate(3, 0, 0), "#c8946a", Math.cos(a) * 6, 1.2, Math.sin(a) * 6, { to: worm, turn: -a, lean: 0.9 });
}
const under = -66;
const A = [-30, 24], B = [28, 30], C = [4, -18];
const at = ([x, z], y) => [x, y, z];
const breach = (s) => [at(s, under), at(s, 4), at(s, 26), at(s, 26), at(s, 4), at(s, under)];
const way = [...breach(A), at(A, under), at(B, under), at(B, under), ...breach(B), at(B, under), at(C, under), at(C, under), ...breach(C), at(C, under), at(A, under), at(A, under)];
move(worm, { path: way, time: 54, face: false });
// Its back, arching out of the sand behind it as it goes up and down.
const back = group();
put(new THREE.TorusGeometry(16, 5, 8, 20, Math.PI), "#b9865a", 0, 0, 0, { to: back });
for (let i = 1; i < 6; i++) put(new THREE.TorusGeometry(5.4, 0.6, 6, 14), "#8a5a3a", Math.cos((i / 6) * Math.PI) * 16, Math.sin((i / 6) * Math.PI) * 16, 0, { to: back, turn: Math.PI / 2, tip: (i / 6) * Math.PI - Math.PI / 2 });
const behind = way.map(([x, y, z]) => [x + 26, y === under ? -30 : Math.min(y, 4) - 4, z]);
move(back, { path: behind, time: 54, phase: 1.2, face: false });
// Dust devils spinning across the dunes.
for (let i = 0; i < 3; i++) {
  const devil = put(new THREE.ConeGeometry(4, 18, 10, 1, true).rotateX(Math.PI).translate(0, 9, 0), "#e8c79a", 0, 0, 0, { opacity: 0.45 });
  move(devil, { path: loop(40 + i * 14, on(0, 0, 0), 12, -10 + i * 10, 10).reverse(), time: 40 + i * 9, phase: i * 7, spin: 3, face: false });
}
`);
