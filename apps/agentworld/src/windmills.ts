// The "Windmill valley" showcase world (worlds.ts): patchwork fields, six turning windmills and a stream, built with
// @world/kit and three.js.
import { HANDY, page } from "./showcase.ts";

const world = `// A windmill valley: patchwork fields, six white windmills, a stream with a plank bridge, sheep and fast clouds.
import { world, ground, sky, mood, heightAt, block, every, THREE } from "@world/kit";

const { scene } = world({ distance: 195, angle: 25 });
sky("day");
mood({ top: "#3f8fe0", low: "#cfeaff", fog: "#c2e0f6", near: 250, far: 850, sun: "#fff2d2", power: 2, sky: "#d8ecff", dirt: "#5f6b35", fill: 1.15, bloom: 0.25 });
ground({ type: "hills", color: "#6fae45" });
${HANDY}
const river = (z) => 6 + Math.sin(z * 0.045) * 15;

// A patch of the ground in its own colour, lying on the hills.
const drape = (x, z, w, d, color, lift = 0.35) => {
  const g = new THREE.PlaneGeometry(w, d, 10, 10).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(x + p.getX(i), z + p.getZ(i)) + lift);
  g.computeVertexNormals();
  return put(g, color, x, 0, z);
};
const FIELDS = ["#8cc152", "#e6c84f", "#5f9c3c", "#b8d65a", "#a9743f", "#9fcf6a"];
const furrows = [], hedges = [];
for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
  const x = -75 + i * 30, z = -75 + j * 30, kind = (i * 5 + j * 3 + (i % 2)) % 6;
  if (Math.abs(x - river(z)) < 24) continue;
  drape(x, z, 27, 27, FIELDS[kind]);
  if (kind === 4 || kind === 1) for (let k = -11; k <= 11; k += 3.6) for (let m = -12; m <= 12; m += 3) furrows.push([x + k, heightAt(x + k, z + m) + 0.8, z + m, 0.7, 0.7, 2.4]);
  for (let m = -13; m <= 13; m += 2.6) if (rnd() < 0.55) hedges.push([x + m, heightAt(x + m, z + 15) + 0.9, z + 15, rnd(1, 1.7)]);
}
many(BLOB, "#d9a93a", furrows);
many(BLOB, "#3f7a32", hedges);

// The stream, with light running down it, and a plank bridge.
const flow = [];
for (let z = -97; z <= 97; z += 3) {
  const x = river(z), turn = Math.atan2(river(z + 1) - river(z - 1), 2);
  put(CUBE, "#c9b98a", x, heightAt(x, z) - 0.1, z, { turn, size: [13, 1, 3.6] });
  put(CUBE, "#3f9fd8", x, heightAt(x, z) + 0.15, z, { turn, glow: 0.18, size: [9.5, 1, 3.6] });
}
for (let i = 0; i < 70; i++) flow.push([rnd(-3.6, 3.6), rnd(0, 194), rnd(1.2, 3)]);
const glints = adrift(many(CUBE, "#e8fbff", flow.map(() => [0, 0, 0]), 0.9, 0.8));
glints.frustumCulled = false;
const o = new THREE.Object3D();
every((t) => {
  flow.forEach(([off, from, long], i) => {
    const z = ((from + t * 9) % 194) - 97, x = river(z) + off;
    o.position.set(x, heightAt(river(z), z) + 0.75, z);
    o.rotation.set(0, Math.atan2(river(z + 1) - river(z - 1), 2), 0);
    o.scale.set(0.25, 0.1, long);
    o.updateMatrix();
    glints.setMatrixAt(i, o.matrix);
  });
  glints.instanceMatrix.needsUpdate = true;
});
const bz = 36, bx = river(bz), by = heightAt(bx, bz);
for (let i = -7; i <= 7; i++) put(CUBE, i % 2 ? "#a8764a" : "#8f6038", bx + i * 1.35, by + 3 - (i * i) / 28, bz, { size: [1.2, 0.6, 8] });
for (const s of [-4, 4]) {
  for (const i of [-7, -3.5, 0, 3.5, 7]) put(CUBE, "#6a4628", bx + i * 1.35, by + 4 - (i * i) / 28, bz + s, { size: [0.6, 3.4, 0.6] });
  put(CUBE, "#6a4628", bx, by + 5.4, bz + s, { size: [11, 0.5, 0.5] });
}

// Six white windmills, their sails turning at different speeds.
const mills = [[-64, -52, 1.25, 0.7], [-30, -72, 1, -0.55], [46, -68, 1.15, 0.9], [70, -26, 1.3, -0.7], [-58, 18, 1, 0.5], [54, 40, 0.95, 1.05]];
const sails = mills.map(([x, z, s, speed], i) => {
  const mill = group(x, heightAt(x, z), z, -x * 0.004);
  mill.scale.setScalar(s);
  put(new THREE.CylinderGeometry(10, 12, 3, 16), "#8cc152", 0, 1, 0, { to: mill });
  put(new THREE.CylinderGeometry(3.4, 5.8, 22, 12), "#f4f1e8", 0, 13, 0, { to: mill });
  put(new THREE.ConeGeometry(4.6, 5.5, 12), i % 2 ? "#c4483a" : "#3d6a9c", 0, 26.5, 0, { to: mill });
  put(CUBE, "#7a4a2c", 0, 4.6, 5.4, { to: mill, size: [2.6, 4.6, 0.6] });
  for (const y of [11, 18]) put(CUBE, "#35506e", 0, y, 5.6 - y * 0.09, { to: mill, size: [1.5, 2, 0.5] });
  const hub = group(0, 23, 5.6, 0, mill);
  put(BLOB, "#6a4628", 0, 0, 0, { to: hub, size: [1.3, 1.3, 1.3] });
  for (let k = 0; k < 4; k++) {
    const arm = group(0, 0, 0, 0, hub);
    arm.rotation.z = (k * Math.PI) / 2;
    put(CUBE, "#7a5230", 0, 8, 0, { to: arm, size: [0.5, 16, 0.5] });
    put(CUBE, "#fff8ea", 1.9, 9.5, 0, { to: arm, size: [3.2, 11, 0.2] });
    for (let y = 5; y <= 15; y += 2.5) put(CUBE, "#7a5230", 1.8, y, 0.15, { to: arm, size: [3.5, 0.25, 0.25] });
  }
  block(x, z, 13 * s, 13 * s);
  return { hub, speed, from: i };
});
every((t) => { for (const { hub, speed, from } of sails) hub.rotation.z = from + t * speed; });

// A farmhouse and a few round trees.
const house = group(-24, heightAt(-24, -16), -16, 0.5);
put(CUBE, "#e9d9b4", 0, 4, 0, { to: house, size: [13, 8, 9] });
put(new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), "#b4513b", 0, 10.4, 0, { to: house, size: [14.5, 4.8, 6.4] });
for (const x of [-3.6, 3.6]) put(CUBE, "#ffe08a", x, 4.6, 4.6, { to: house, glow: 0.4, size: [2.2, 2.4, 0.3] });
put(CUBE, "#3d6a9c", 0, 2.8, 4.6, { to: house, size: [2.4, 5.4, 0.3] });
block(-24, -16, 15, 12);
const crowns = [], stems = [];
for (let i = 0, n = 0; i < 300 && n < 34; i++) {
  const x = rnd(-92, 92), z = rnd(-92, 92);
  if (Math.abs(x - river(z)) < 12 || mills.some(([mx, mz]) => Math.hypot(x - mx, z - mz) < 18) || Math.hypot(x + 24, z + 16) < 14) continue;
  const s = rnd(0.8, 1.4), y = heightAt(x, z);
  stems.push([x, y + 2 * s, z, s]);
  crowns.push([x, y + 5.4 * s, z, 2.8 * s, 3.2 * s, 2.8 * s]);
  n++;
}
many(new THREE.CylinderGeometry(0.4, 0.6, 4, 6), "#6a4628", stems);
many(BLOB, "#2f7d3c", crowns);

// Sheep drifting across the grass, heads down.
for (let i = 0; i < 22; i++) {
  const flock = i % 2 ? [-42, 54] : [40, 4], x = flock[0] + rnd(-16, 16), z = flock[1] + rnd(-14, 14), phase = rnd(0, 6);
  const sheep = group(x, 0, z, rnd(0, 6.3));
  sheep.scale.setScalar(1.15);
  put(BLOB, "#faf6ee", 0, 2.1, 0, { to: sheep, size: [1.5, 1.4, 2.1] });
  const head = put(BLOB, "#3a3230", 0, 2.3, 2.2, { to: sheep, size: [0.7, 0.8, 0.9] });
  for (const [lx, lz] of [[-0.7, -1], [0.7, -1], [-0.7, 1], [0.7, 1]]) put(CUBE, "#3a3230", lx, 0.6, lz, { to: sheep, size: [0.35, 1.4, 0.35] });
  every((t) => {
    const a = t * 0.12 + phase, nx = x + Math.sin(a) * 7, nz = z + Math.cos(a * 0.8) * 5;
    sheep.position.set(nx, heightAt(nx, nz) + Math.abs(Math.sin(t * 4 + phase)) * 0.15, nz);
    sheep.rotation.y = Math.atan2(Math.cos(a) * 7, -Math.sin(a * 0.8) * 4);
    head.position.y = 2.3 - Math.max(0, Math.sin(t * 0.7 + phase)) * 1.2;
  });
}
// Flowers along both banks.
for (const color of ["#ffffff", "#ffd94a", "#ff8fb0"]) many(BLOB, color, Array.from({ length: 130 }, () => { const side = rnd() < 0.5 ? -1 : 1, z = rnd(-95, 95), x = river(z) + side * rnd(8, 13); return [x, heightAt(x, z) + 0.7, z, 0.4]; }), 0.25);

// Small clouds, moving fast.
for (let i = 0; i < 11; i++) {
  const cloud = adrift(group(0, rnd(52, 70), rnd(-90, 40)));
  for (let k = 0; k < 6; k++) adrift(put(BLOB, "#ffffff", k * 3.6 - 9 + rnd(-1, 1), rnd(-0.6, 1.6), rnd(-3, 3), { to: cloud, glow: 0.3, size: [rnd(3, 5.5), rnd(2.2, 3.6), rnd(3, 4.5)] }));
  const from = rnd(0, 260), speed = rnd(5, 9);
  every((t) => (cloud.position.x = ((from + t * speed) % 260) - 130));
}
`;

export const WINDMILL_FILES: Readonly<Record<string, string>> = { "index.html": page("Windmill valley", "#cfeaff"), "world.js": world };
