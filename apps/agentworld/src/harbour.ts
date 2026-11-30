// The "Harbour town" showcase world (worlds.ts): a rocky shore at a drizzly dusk, built with @world/kit and three.js.
import { HANDY, page } from "./showcase.ts";

const world = `// A harbour town at dusk: stone quays, leaning timber houses, a red lighthouse, boats and gulls.
import { world, sky, weather, mood, smoke, every, THREE } from "@world/kit";

const { scene } = world({ distance: 215, angle: 24 });
sky("dusk");
mood({ top: "#26395c", low: "#c98d86", fog: "#6c7391", near: 120, far: 520, sun: "#ffc9a0", power: 1.9, sky: "#a9bde8", fill: 1.35, bloom: 0.6 });
${HANDY}
// The sea, rolling, over a dark bed.
put(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), "#17273a", 0, -3, 0);
const swell = new THREE.PlaneGeometry(200, 200, 48, 48).rotateX(-Math.PI / 2);
put(swell, "#2f5578", 0, 0, 0).material.roughness = 0.25;
const at = swell.attributes.position;
every((t) => {
  for (let i = 0; i < at.count; i++) at.setY(i, Math.sin(at.getX(i) * 0.13 + t * 1.4) * 0.45 + Math.cos(at.getZ(i) * 0.17 + t) * 0.4);
  at.needsUpdate = true;
});

// The shore: a stone shelf at the back, rocks tumbling off its edge.
put(CUBE, "#5d5c66", 0, 0, -58, { size: [188, 8, 80] });
put(CUBE, "#6f6c74", -10, 4.3, -66, { size: [150, 1, 56] });
many(ROCK, "#55545f", Array.from({ length: 80 }, (_, i) => [-92 + i * 2.35, rnd(-0.5, 2.5), -17 + rnd(-3, 4), rnd(2, 5), rnd(2, 4), rnd(2, 5), rnd(0, 6)]));
many(ROCK, "#474855", Array.from({ length: 40 }, () => [rnd(-94, 94), rnd(3, 9), rnd(-98, -86), rnd(5, 11), rnd(5, 13), rnd(4, 8), rnd(0, 6)]));
// Quays running out, with posts and warm lamps.
for (const [x, long] of [[-46, 56], [6, 46]]) {
  put(CUBE, "#8a8078", x, 1.6, -18 + long / 2, { size: [9, 2.6, long] });
  for (let z = -10; z < long - 16; z += 9) for (const s of [-4.6, 4.6]) put(CUBE, "#3b2f2a", x + s, 1.6, z, { size: [1, 5, 1] });
  for (let z = -6; z < long - 18; z += 18) {
    put(CUBE, "#2b2626", x - 3.4, 6, z, { size: [0.4, 7, 0.4] });
    put(BLOB, "#ffb55c", x - 3.4, 10, z, { glow: 2.4, size: [0.9, 0.9, 0.9] });
  }
  for (let i = 0; i < 5; i++) put(CUBE, ["#9a6b3f", "#7d5634"][i % 2], x + rnd(-2, 3), 4, rnd(-10, long - 26), { turn: rnd(0, 3), size: [2.2, 2.2, 2.2] });
}

// Leaning timber houses in two rows, windows lit.
const WALLS = ["#c8b79a", "#a65a48", "#d6c39a", "#6f8791", "#b98a5a", "#8d9a7b"];
const gable = new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2);
const panes = [], dim = [], beams = [];
const house = (x, z, w, h, d, i) => {
  const g = group(x, 4.6, z, rnd(-0.18, 0.18));
  g.rotation.z = rnd(-0.045, 0.045);
  put(CUBE, WALLS[i % 6], 0, h / 2, 0, { to: g, size: [w, h, d] });
  put(gable, i % 3 ? "#3f3a4c" : "#6b3b35", 0, h + w * 0.28, 0, { to: g, size: [w * 0.66, w * 0.56, d + 1.4] });
  put(CUBE, "#7a5a4a", w * 0.25, h + w * 0.55, -d * 0.2, { to: g, size: [1.6, 4, 1.6] });
  g.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  const spot = (list, lx, ly, lz, sx, sy, sz) => { p.set(lx, ly, lz).applyMatrix4(g.matrixWorld); list.push([p.x, p.y, p.z, sx, sy, sz, g.rotation.y]); };
  for (let y = 3.2; y < h - 1; y += 4.2) for (let c = -w / 2 + 2.2; c < w / 2 - 1; c += 3.4) spot(rnd() < 0.75 ? panes : dim, c, y, d / 2 + 0.1, 1.5, 2, 0.3);
  for (let y = 1; y <= h; y += 4.2) spot(beams, 0, y, d / 2 + 0.12, w, 0.45, 0.3);
  for (const s of [-1, 1]) spot(beams, s * (w / 2 - 0.25), h / 2, d / 2 + 0.14, 0.5, h, 0.3);
  if (i % 3 === 0) smoke(x + w * 0.25, 4.6 + h + w * 0.55 + 2, z - d * 0.2);
};
[-74, -57, -40, -22, -4, 15, 33].forEach((x, i) => house(x, -41 + rnd(-3, 3), rnd(11, 14), rnd(11, 18), 11, i));
[-66, -47, -28, -8, 12, 32, 50].forEach((x, i) => house(x, -66 + rnd(-3, 3), rnd(10, 14), rnd(16, 25), 11, i + 3));
many(CUBE, "#ffc46b", panes, 1.7);
many(CUBE, "#30384c", dim);
many(CUBE, "#4a362c", beams);

// The lighthouse on its own rock, the lamp sweeping round.
const L = { x: 64, z: 14 };
many(ROCK, "#4c4b57", Array.from({ length: 34 }, () => [L.x + rnd(-13, 13), rnd(-1, 3), L.z + rnd(-13, 13), rnd(4, 8), rnd(3, 6), rnd(4, 8), rnd(0, 6)]));
put(new THREE.CylinderGeometry(9, 11, 4, 12), "#77747c", L.x, 6, L.z);
for (let i = 0; i < 5; i++) put(new THREE.CylinderGeometry(5.4 - (i + 1) * 0.5, 5.4 - i * 0.5, 7, 16), i % 2 ? "#efe6da" : "#c9362f", L.x, 11.5 + i * 7, L.z);
put(new THREE.CylinderGeometry(4.2, 4.2, 0.8, 16), "#2c2a33", L.x, 43.4, L.z);
put(new THREE.CylinderGeometry(2.2, 2.2, 4, 12), "#ffe9a8", L.x, 45.8, L.z, { glow: 3 });
put(new THREE.ConeGeometry(3.4, 4, 12), "#c9362f", L.x, 49.8, L.z);
const lamp = adrift(group(L.x, 45.8, L.z));
const ray = new THREE.CylinderGeometry(10, 0.8, 150, 20, 1, true).rotateZ(-Math.PI / 2).translate(75, 0, 0);
for (const turn of [0, Math.PI]) {
  const m = adrift(put(ray, "#ffe6a0", 0, 0, 0, { to: lamp, glow: 1, opacity: 0.13, turn }));
  m.material.side = THREE.DoubleSide;
}
const shine = new THREE.PointLight("#ffd98a", 900, 70);
shine.position.set(L.x, 46, L.z);
scene.add(shine);
every((t) => (lamp.rotation.y = t * 0.7));

// Fishing boats rocking on their ropes.
const hull = new THREE.CylinderGeometry(1, 0.6, 1, 8, 1, false, 0, Math.PI * 2);
const boats = [[-62, 18, "#2f6f8f"], [-28, 4, "#c0573c"], [-26, 34, "#d8a23a"], [-8, 14, "#3d7a5c"], [24, 12, "#8a4a78"], [22, 52, "#c0573c"], [-70, 56, "#d9d2c4"]].map(([x, z, c], i) => {
  const b = group(x, 0.8, z, rnd(-0.4, 0.4));
  put(hull, c, 0, 0.4, 0, { to: b, size: [3.4, 2.4, 8] });
  put(CUBE, "#e8ddc8", 0, 1.8, 0, { to: b, size: [5, 0.5, 11] });
  put(CUBE, "#9a6b3f", 0, 3.2, -3, { to: b, size: [3.4, 2.6, 3.4] });
  put(CUBE, "#ffcf80", 0, 3.5, -1.25, { to: b, glow: 1.8, size: [2, 1, 0.2] });
  put(CUBE, "#4a362c", 0, 8, 2, { to: b, size: [0.5, 12, 0.5] });
  put(new THREE.ConeGeometry(2.6, 8, 3), "#efe3cc", 0, 8.6, 3.6, { to: b, size: [0.18, 1, 1] });
  return { b, phase: i * 1.7 };
});
every((t) => {
  for (const { b, phase } of boats) {
    b.position.y = 0.8 + Math.sin(t * 1.2 + phase) * 0.45;
    b.rotation.z = Math.sin(t * 0.9 + phase) * 0.09;
    b.rotation.x = Math.cos(t * 0.7 + phase) * 0.04;
  }
});

// Gulls circling.
const wing = new THREE.BoxGeometry(2.8, 0.18, 0.9).translate(1.4, 0, 0);
for (let i = 0; i < 14; i++) {
  const g = adrift(group());
  put(CUBE, "#f2f2f4", 0, 0, 0, { to: g, size: [0.7, 0.6, 2] });
  const wings = [-1, 1].map((s) => adrift(put(wing, "#e6e8ee", 0, 0, 0, { to: g, size: [s, 1, 1] })));
  wings.forEach((w) => (w.material.side = THREE.DoubleSide));
  const r = rnd(18, 62), cx = rnd(-30, 40), cz = rnd(-20, 30), high = rnd(30, 56), speed = rnd(0.2, 0.45), from = rnd(0, 6);
  every((t) => {
    const a = from + t * speed;
    g.position.set(cx + Math.cos(a) * r, high + Math.sin(t + i) * 1.5, cz + Math.sin(a) * r * 0.7);
    g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a) * 0.7);
    wings.forEach((w, n) => (w.rotation.z = (n ? 1 : -1) * Math.sin(t * 6 + i) * 0.45));
  });
}

// Drizzle: thin, slanting, and gentle.
const N = 1400, drops = new Float32Array(N * 3);
for (let i = 0; i < N; i++) drops.set([rnd(-98, 98), rnd(0, 70), rnd(-98, 98)], i * 3);
const rain = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(drops, 3));
scene.add(new THREE.Points(rain, new THREE.PointsMaterial({ color: "#bccdf0", size: 0.55, transparent: true, opacity: 0.6 })));
every((t, dt) => {
  for (let i = 1; i < drops.length; i += 3) if ((drops[i] -= 30 * dt) < 0) drops[i] += 70;
  rain.attributes.position.needsUpdate = true;
});
weather("clear");
`;

export const HARBOUR_FILES: Readonly<Record<string, string>> = { "index.html": page("Harbour town", "#26395c"), "world.js": world };
