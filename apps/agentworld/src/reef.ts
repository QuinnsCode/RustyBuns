// The "Coral reef" showcase world (worlds.ts): a sea floor with corals, a wreck and fish, built with @world/kit and
// three.js.
import { HANDY, page } from "./showcase.ts";

const world = `// A coral reef on a pale sandy floor: corals, swaying sea grass, a sunken hull, fish and bubbles in shafts of light.
import { world, ground, sky, mood, heightAt, every, THREE } from "@world/kit";

const { scene } = world({ distance: 180, angle: 22 });
sky("day");
mood({ top: "#06365c", low: "#1f9aa8", fog: "#17718c", near: 100, far: 420, sun: "#cdf6ff", power: 1.7, sky: "#8fe4ff", dirt: "#8a7a55", fill: 1.25, bloom: 0.55 });
scene.fog = new THREE.Fog("#146a88", 150, 400);
ground({ type: "dunes", color: "#d9c795" });
${HANDY}
// Corals: branching ones, brain mounds, fans and tubes, in clumps.
const branches = {}, tips = [];
const COLORS = ["#ff6f91", "#ff9a4d", "#e8508a", "#ffc24d", "#a66bd8"];
const up = new THREE.Vector3(0, 1, 0), turnTo = new THREE.Quaternion(), tilt = new THREE.Euler();
function branch(from, dir, long, thick, color, depth) {
  const to = from.clone().addScaledVector(dir, long);
  (branches[color] ??= []).push([from.clone().lerp(to, 0.5), dir.clone(), long, thick]);
  if (depth === 0) return void tips.push([to.x, to.y, to.z, thick * 1.2]);
  for (let i = 0; i < 3; i++) branch(to, dir.clone().add(new THREE.Vector3(rnd(-0.9, 0.9), rnd(0, 0.5), rnd(-0.9, 0.9))).normalize(), long * 0.74, thick * 0.68, color, depth - 1);
}
const clumps = [[-52, -30], [-30, 26], [8, -44], [46, -26], [58, 30], [-62, 36], [12, 42], [-8, -8], [34, 6], [-46, 2], [70, -52], [-72, -54]];
clumps.forEach(([x, z], i) => {
  for (let k = 0; k < 3; k++) {
    const bx = x + rnd(-9, 9), bz = z + rnd(-9, 9);
    branch(new THREE.Vector3(bx, heightAt(bx, bz) - 0.5, bz), new THREE.Vector3(0, 1, 0), rnd(3.5, 6.5), rnd(0.8, 1.3), COLORS[(i + k) % 5], 3);
  }
  const mx = x + rnd(-10, 10), mz = z + rnd(-10, 10), r = rnd(2.5, 5);
  put(new THREE.IcosahedronGeometry(1, 2), COLORS[(i + 3) % 5], mx, heightAt(mx, mz) + r * 0.25, mz, { size: [r, r * 0.7, r] });
  for (let k = 0; k < 4; k++) {
    const tx = x + rnd(-12, 12), tz = z + rnd(-12, 12), h = rnd(3, 8);
    put(new THREE.CylinderGeometry(1.1, 0.7, h, 9, 1, true), COLORS[(i + 1) % 5], tx, heightAt(tx, tz) + h / 2, tz, { lean: rnd(-0.2, 0.2), glow: 0.15 }).material.side = THREE.DoubleSide;
  }
});
const stick = new THREE.CylinderGeometry(0.65, 1, 1, 6);
for (const [color, list] of Object.entries(branches)) {
  const m = new THREE.InstancedMesh(stick, paint(color, 0.18), list.length), o = new THREE.Object3D();
  list.forEach(([mid, dir, long, thick], i) => {
    o.position.copy(mid);
    o.quaternion.setFromUnitVectors(up, dir);
    o.scale.set(thick, long, thick);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  scene.add(m);
}
many(new THREE.IcosahedronGeometry(1, 0), "#ffe3c4", tips.map(([x, y, z, r]) => [x, y, z, r * 1.2]), 0.5);
many(ROCK, "#6d7f78", Array.from({ length: 70 }, () => { const x = rnd(-92, 92), z = rnd(-92, 92), r = rnd(1, 4); return [x, heightAt(x, z), z, r, r * 0.7, r, rnd(0, 6)]; }));
// Starfish on the sand.
many(new THREE.ConeGeometry(0.5, 2.4, 4).rotateZ(Math.PI / 2).translate(1.1, 0, 0), "#ff7a3d", [[-14, 34], [28, 56], [-40, 58], [50, 62]].flatMap(([x, z]) => [0, 1, 2, 3, 4].map((a) => [x, heightAt(x, z) + 0.4, z, 1.3, 1.3, 1.3, a * 1.2566])));

// The sunken hull: ribs, planks and a broken mast, leaning.
const wreck = group(24, 3.5, -62, 0.35);
wreck.rotation.z = 0.2;
for (let i = -4; i <= 4; i++) {
  const r = 11 - Math.abs(i) * 1.3;
  put(new THREE.TorusGeometry(r, 0.7, 6, 14, Math.PI), "#6a4a30", i * 5.5, r * 0.55, 0, { to: wreck, turn: Math.PI / 2, tip: 0 }).rotation.z = Math.PI;
}
for (const side of [-1, 1]) for (let n = 0; n < 4; n++) put(CUBE, n % 2 ? "#7b5636" : "#5d3f29", rnd(-3, 3), 1 + n * 1.7, side * (5 + n * 1.6), { to: wreck, size: [rnd(30, 46), 1.4, 0.7] });
put(CUBE, "#4c3423", 0, -0.5, 0, { to: wreck, size: [50, 1.2, 3] });
put(new THREE.CylinderGeometry(0.7, 1, 30, 8), "#5d3f29", -4, 15, 0, { to: wreck, lean: -0.35 });
put(CUBE, "#5d3f29", -1, 23, 0, { to: wreck, lean: -0.35, size: [14, 0.8, 0.8] });
put(BLOB, "#ffd45a", 18, 2.5, 3, { to: wreck, glow: 1.4, size: [2, 1.2, 2] });

// Sea grass, swaying.
const blade = new THREE.ConeGeometry(0.55, 1, 4).translate(0, 0.5, 0);
const patches = [[-76, 10], [-20, 56], [40, 48], [76, 2], [-30, -62], [26, -16], [-58, -8], [4, 70], [66, 62], [-70, 70]];
const meadow = ["#2f9e68", "#58b96a", "#1f7a62"].map((c, n) => {
  const spots = patches.flatMap(([x, z]) => Array.from({ length: 22 }, () => { const px = x + rnd(-8, 8), pz = z + rnd(-8, 8); return [px, heightAt(px, pz) - 0.3, pz, rnd(0.6, 1.2), rnd(4, 11), rnd(0.2, 0.5), rnd(0, 6)]; }));
  return { mesh: many(blade, c, spots, 0.15), spots };
});
const o = new THREE.Object3D();
every((t) => {
  for (const { mesh, spots } of meadow) {
    spots.forEach(([x, y, z, sx, sy, sz, turn], i) => {
      o.position.set(x, y, z);
      o.scale.set(sx, sy, sz);
      o.rotation.set(Math.cos(t * 0.9 + x * 0.1) * 0.15, turn, Math.sin(t * 1.3 + x * 0.15 + z * 0.1) * 0.28);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
});

// Schools of little fish that turn together.
const body = new THREE.OctahedronGeometry(1).scale(1.5, 0.7, 0.4);
const tail = new THREE.ConeGeometry(0.6, 0.9, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.25).translate(-1.9, 0, 0);
[["#ffd23f", 30, 44, 26], ["#4ff0e0", 62, 28, 18], ["#ff7b54", 48, 20, 36], ["#e9f4ff", 76, 38, 12], ["#c58bff", 20, 15, 40]].forEach(([color, r, count, high], s) => {
  const school = Array.from({ length: count }, () => [rnd(-0.35, 0.35), rnd(-5, 5), rnd(-7, 7), rnd(0, 6), rnd(0.8, 1.35)]);
  const shapes = [body, tail].map((g) => { const m = new THREE.InstancedMesh(g, paint(color, 0.45), count); m.frustumCulled = false; scene.add(m); return m; });
  const speed = (s % 2 ? -1 : 1) * (0.16 + s * 0.025);
  every((t) => {
    school.forEach(([lag, dy, dr, wag, big], i) => {
      const a = t * speed + s * 1.3 + lag, far = r + dr + Math.sin(t * 0.5 + wag) * 3;
      o.position.set(Math.cos(a) * far, high + dy + Math.sin(t + wag) * 1.2, Math.sin(a) * far * 0.8);
      o.scale.setScalar(big);
      o.rotation.set(0, Math.atan2(-Math.cos(a) * 0.8, -Math.sin(a)) + (speed < 0 ? Math.PI : 0) + Math.sin(t * 8 + wag) * 0.12, 0);
      o.updateMatrix();
      for (const m of shapes) m.setMatrixAt(i, o.matrix);
    });
    for (const m of shapes) m.instanceMatrix.needsUpdate = true;
  });
});

// Bubbles rising.
const vents = [[-52, -30], [8, -44], [58, 30], [-30, 26], [24, -58]];
const rising = Array.from({ length: 150 }, (_, i) => [vents[i % 5][0] + rnd(-2, 2), vents[i % 5][1] + rnd(-2, 2), rnd(0, 70), rnd(0.25, 0.8), rnd(0, 6)]);
const bubbles = adrift(many(BLOB, "#dffaff", rising.map(() => [0, 0, 0]), 0.7, 0.55));
bubbles.frustumCulled = false;
every((t) => {
  rising.forEach(([x, z, from, r, phase], i) => {
    const y = (from + t * (5 + r * 4)) % 70;
    o.position.set(x + Math.sin(t * 2 + phase) * 1.2, y + 1, z);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(r);
    o.updateMatrix();
    bubbles.setMatrixAt(i, o.matrix);
  });
  bubbles.instanceMatrix.needsUpdate = true;
});

// Shafts of light from the surface, drifting.
const shaft = new THREE.CylinderGeometry(2.5, 11, 260, 12, 1, true).translate(0, -130, 0);
for (let i = 0; i < 7; i++) {
  const m = adrift(put(shaft, "#bff3ff", -110 + i * 30, 250, rnd(-60, 30), { glow: 1, opacity: 0.07 }));
  m.material.side = THREE.DoubleSide;
  m.material.blending = THREE.AdditiveBlending;
  every((t) => (m.rotation.z = 0.22 + Math.sin(t * 0.35 + i) * 0.09));
}
`;

export const REEF_FILES: Readonly<Record<string, string>> = { "index.html": page("Coral reef", "#06365c"), "world.js": world };
