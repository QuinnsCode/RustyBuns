// The "Autumn orchard" showcase world (worlds.ts): apple trees on rolling hills at a low sun, built with @world/kit
// and three.js.
import { HANDY, page } from "./showcase.ts";

const world = `// An autumn orchard: rows of apple trees in red and gold, a weathered barn, a stone wall, a scarecrow, falling leaves.
import { world, ground, sky, mood, grass, heightAt, smoke, block, every, THREE } from "@world/kit";

const { scene } = world({ distance: 180, angle: 23 });
sky("dusk");
mood({ top: "#5a78b0", low: "#ffbe73", fog: "#e8ac7e", near: 130, far: 560, sun: "#ffb35c", power: 2.2, sky: "#ffd9b0", dirt: "#6b4f2a", fill: 1.15, bloom: 0.45 });
ground({ type: "hills", color: "#a39a44" });
grass(2600, { color: "#c29a3e" });
${HANDY}
// Rows of apple trees, heavy with fruit.
const trunk = new THREE.CylinderGeometry(0.5, 0.95, 6, 6), limb = new THREE.CylinderGeometry(0.2, 0.4, 4, 5);
const crowns = { "#c8402c": [], "#e07a22": [], "#e9b32a": [], "#a82f2a": [] };
const trunks = [], limbs = [], apples = [], fallen = [], homes = [];
for (let row = 0; row < 6; row++) for (let n = 0; n < 8; n++) {
  const x = -74 + n * 18 + rnd(-2, 2), z = -62 + row * 22 + rnd(-2, 2);
  if (x > 22 && z < -8) continue; // the barn's yard
  if (Math.abs(x - 7) < 9 && z > 20) continue; // the lane
  const y = heightAt(x, z), s = rnd(0.9, 1.25), color = Object.keys(crowns)[(row + (n % 3 === 0 ? 2 : 0) + n) % 4];
  trunks.push([x, y + 3 * s, z, s]);
  for (const side of [-1, 1]) limbs.push([x + side * 1.4 * s, y + 6.4 * s, z, s, s, s, 0, 0]);
  for (let k = 0; k < 5; k++) crowns[color].push([x + (k ? rnd(-3.2, 3.2) : 0) * s, y + (k ? rnd(6.6, 9.4) : 9.6) * s, z + (k ? rnd(-3.2, 3.2) : 0) * s, rnd(2.4, 3.4) * s]);
  for (let k = 0; k < 9; k++) { const a = rnd(0, 6.3), r = rnd(3.2, 4.6) * s; apples.push([x + Math.cos(a) * r, y + rnd(6, 9.5) * s, z + Math.sin(a) * r, 0.55]); }
  for (let k = 0; k < 4; k++) { const ax = x + rnd(-5, 5), az = z + rnd(-5, 5); fallen.push([ax, heightAt(ax, az) + 0.4, az, 0.5]); }
  homes.push([x, z, y + 8 * s]);
  block(x, z, 2, 2);
}
many(trunk, "#5e3d28", trunks);
many(limb, "#5e3d28", limbs);
for (const [color, spots] of Object.entries(crowns)) many(BLOB, color, spots, 0.08);
many(BLOB, "#e8262a", apples, 0.35);
many(BLOB, "#b52a22", fallen);

// A lane of trodden earth up the middle.
for (let z = 94; z > -30; z -= 4) put(CUBE, "#b98a56", 7 + Math.sin(z * 0.05) * 3, heightAt(7 + Math.sin(z * 0.05) * 3, z) - 0.15, z, { size: [8, 0.6, 5.5] });

// The weathered barn, its loft lamp lit.
const B = { x: 55, z: -42 };
const barn = group(B.x, heightAt(B.x, B.z), B.z, -0.4);
put(CUBE, "#9c3f30", 0, 9, 0, { to: barn, size: [30, 18, 22] });
for (let x = -14; x <= 14; x += 3.5) put(CUBE, "#7e3027", x, 9, 11.1, { to: barn, size: [0.5, 18, 0.3] });
const roof = new THREE.CylinderGeometry(1, 1, 1, 5, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
put(roof, "#5b4a46", 0, 18, 0, { to: barn, size: [33, 11, 13] });
put(CUBE, "#f0e2c0", 0, 5.5, 11.2, { to: barn, size: [10, 11, 0.4] });
put(CUBE, "#6e2a22", 0, 5.2, 11.5, { to: barn, size: [8.6, 9.8, 0.4] });
for (const lean of [0.72, -0.72]) put(CUBE, "#f0e2c0", 0, 5.2, 11.8, { to: barn, lean, size: [12.5, 0.6, 0.2] });
put(CUBE, "#ffc766", 0, 15, 11.3, { to: barn, glow: 1.8, size: [4.5, 4, 0.4] });
for (const x of [-10, 10]) put(CUBE, "#ffc766", x, 8, 11.3, { to: barn, glow: 1.4, size: [3.2, 3.2, 0.4] });
put(CUBE, "#80695c", 9, 25, -4, { to: barn, size: [3, 9, 3] });
smoke(B.x + 6.7, 30, B.z - 0.2);
block(B.x, B.z, 32, 26);
const bales = [[33, -24], [38, -20], [35.5, -22], [76, -18]];
bales.forEach(([x, z], i) => put(new THREE.CylinderGeometry(3, 3, 4.5, 14), "#e2bd4f", x, heightAt(x, z) + (i === 2 ? 7 : 2.6), z, { lean: Math.PI / 2, turn: 0.4 }));
// Pumpkins by the door.
for (let i = 0; i < 16; i++) {
  const x = 40 + rnd(0, 30), z = -22 + rnd(0, 12), r = rnd(1, 2.1);
  put(BLOB, i % 4 ? "#ef7f1a" : "#f2a62a", x, heightAt(x, z) + r * 0.7, z, { glow: 0.12, size: [r, r * 0.75, r] });
  put(CUBE, "#4f6b2a", x, heightAt(x, z) + r * 1.5, z, { size: [0.4, 0.8, 0.4] });
}

// The dry stone wall along the front, a gap for the lane.
const stones = [];
for (let x = -90; x <= 90; x += 3.1) {
  if (Math.abs(x - 10) < 8) continue;
  const z = 78 + Math.sin(x * 0.06) * 4;
  for (let n = 0; n < 3; n++) stones.push([x + (n % 2) * 1.4 + rnd(-0.3, 0.3), heightAt(x, z) + 0.8 + n * 1.5, z + rnd(-0.4, 0.4), rnd(1.6, 2), rnd(0.9, 1.1), rnd(1.2, 1.6), rnd(-0.3, 0.3)]);
  block(x, z, 3, 3);
}
many(ROCK, "#a59c8c", stones.filter((_, i) => i % 2));
many(ROCK, "#8d8576", stones.filter((_, i) => !(i % 2)));

// The scarecrow, swaying.
const crow = group(-7, heightAt(-7, 64), 64);
put(CUBE, "#6a4628", 0, 6, 0, { to: crow, size: [0.8, 12, 0.8] });
put(CUBE, "#6a4628", 0, 9, 0, { to: crow, size: [11, 0.7, 0.7] });
put(CUBE, "#3f6f9a", 0, 7.6, 0, { to: crow, size: [4.4, 5, 2] });
for (const x of [-3.8, 3.8]) put(CUBE, "#3f6f9a", x, 9, 0, { to: crow, size: [3.6, 1.6, 1.6] });
for (const x of [-6, 6]) put(new THREE.ConeGeometry(0.9, 2, 6), "#e9c356", x, 8.6, 0, { to: crow });
put(BLOB, "#e8c98a", 0, 11.8, 0, { to: crow, size: [1.8, 1.8, 1.8] });
put(new THREE.CylinderGeometry(3, 3, 0.4, 12), "#7a4a24", 0, 13.1, 0, { to: crow });
put(new THREE.ConeGeometry(1.7, 3, 10), "#7a4a24", 0, 14.7, 0, { to: crow });
every((t) => (crow.rotation.z = Math.sin(t * 1.1) * 0.08));

// Leaves spiralling down from the crowns.
const LEAF = new THREE.PlaneGeometry(1.2, 0.8), o = new THREE.Object3D();
["#e8541f", "#f0a21c", "#c23125"].forEach((color) => {
  const falling = Array.from({ length: 90 }, () => { const [x, z, top] = homes[Math.floor(rnd(0, homes.length - 0.01))]; return [x + rnd(-4, 4), z + rnd(-4, 4), top + rnd(0, 5), rnd(0, 40), rnd(1.6, 3.2), rnd(1.5, 5)]; });
  const m = adrift(many(LEAF, color, falling.map(() => [0, 0, 0]), 0.3));
  m.material.side = THREE.DoubleSide;
  m.frustumCulled = false;
  every((t) => {
    falling.forEach(([x, z, top, from, speed, swirl], i) => {
      const ground = heightAt(x, z), high = Math.max(1, top - ground), fell = (from + t * speed) % high, a = t * 1.5 + from;
      o.position.set(x + Math.cos(a) * swirl + fell * 0.4, top - fell, z + Math.sin(a) * swirl);
      o.rotation.set(a * 1.3, a, a * 0.7);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
});
`;

export const ORCHARD_FILES: Readonly<Record<string, string>> = { "index.html": page("Autumn orchard", "#ffbe73"), "world.js": world };
