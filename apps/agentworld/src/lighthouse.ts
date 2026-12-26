// The "Dark lighthouse" ready-made world (worlds.ts): an adventure in two levels made only of @world/kit calls, with all
// of talk, carry, hearts, level and tune in it. world.js is the village; its last door opens cave.js.
import { page } from "./showcase.ts";

const village = `// The dark lighthouse, level 1: Nell needs oil and a lens to light the lamp again. The way down is in cave.js.
import { world, ground, sky, weather, mood, path, box, building, lighthouse, boat, bench, pines, bushes, flowers, sign, spawn, pickup, walker, gate, talk, carry, hearts, level, tune } from "@world/kit";

world({ distance: 235, angle: 50 });
sky("dusk");
weather("fireflies");
mood({ top: "#34508f", low: "#f2a978", fog: "#b98a8f", fill: 1.4, bloom: 0.5 });
ground({ type: "flat", color: "#5c8a4c" });
path([[0, 88], [0, 30], [0, -52]], { width: 7 });
tune("E4 G4 A4 - G4 E4 D4 - E4 G4 A4 C5 B4 - A4 - G4 E4 D4 - C4 D4 E4 - G4 - D4 - C4 - - -", { speed: 3 });

spawn({ x: 0, z: 84 });
hearts(3);
building({ x: -34, z: 64, w: 18, d: 14, h: 10, color: "#d9b48a" });
building({ x: 42, z: 70, w: 16, d: 14, h: 9, color: "#9fb8c9" });
bench({ x: 22, z: 56 });

// Nell. Saying yes opens the gate.
talk({ x: 12, z: 64, name: "Nell", color: "#b5485a", lines: [
  "There you are! The lighthouse has gone dark, and the boats are still out.",
  "I need four cans of oil, and the big lens from the old mill. Carry the lens in both hands, please.",
  "Mind the geese. They bite. Will you help?",
], choices: [
  { say: "Yes, I'll help", add: "promise", reply: "Good. The gate is open. Put the lens in the blue ring by the lighthouse." },
  { say: "What do geese want?", reply: "Nobody knows. Mostly your ankles." },
] });

for (const x of [-54.5, 54.5]) box({ x, z: 32, w: 91, d: 5, h: 6, color: "#7d7467" });
gate({ x: 0, z: 32, w: 18, needs: { promise: 1 } });

// Oil, and the geese who think it is theirs.
for (const [x, z] of [[-72, 10], [64, 6], [-46, -56], [80, -60]]) pickup({ x, z, add: "oil", color: "#ffcf4a" });
const GOOSE = "#f4f1e8";
walker({ path: [[-52, 20], [-52, -10]], speed: 9, hurt: true, enter: "Honk! That hurt", color: GOOSE });
walker({ path: [[44, 16], [44, -14], [72, -14]], speed: 10, hurt: true, enter: "Honk! That hurt", color: GOOSE });
walker({ path: [[-66, -44], [-26, -44]], speed: 11, hurt: true, enter: "Honk! That hurt", color: GOOSE });

// The lens, by the old mill, and where it goes.
building({ x: -86, z: -22, w: 14, d: 14, h: 14, color: "#8f7a66" });
carry({ x: -72, z: -22, to: [18, -50], name: "lens", add: "lens", say: "The lens is in. Now the door will open", color: "#8fe3ff" });
lighthouse({ x: 0, z: -76, h: 34 });
sign("Down to the cave", { x: -18, z: -56, glow: 1 });
level("cave", { x: 0, z: -58, needs: { oil: 4, lens: 1 } });

boat({ x: 60, z: -86 });
pines(24, { area: [-96, -96, -60, -64] });
bushes(24, { area: [24, -40, 96, 24] });
flowers(160, { area: [-60, 40, 60, 96] });
`;

const cave = `// The dark lighthouse, level 2: the cave under it. Your oil came with you. Find five sparks, answer Pike, carry the flame.
import { world, ground, sky, mood, path, box, rocks, mushrooms, sign, tower, lamp, heightAt, spawn, pickup, zone, walker, gate, talk, carry, hearts, level, goal, tune, THREE } from "@world/kit";

const { scene } = world({ distance: 235, angle: 50 });
sky("night");
mood({ top: "#0c1230", low: "#27406b", fog: "#1a2748", fill: 1.7, power: 0.9, bloom: 0.7 });
ground({ type: "flat", color: "#3c4a63" });
path([[0, 88], [0, 36], [0, -64]], { width: 6, color: "#59677f" });
tune("A3 - E4 - C4 - B3 - A3 - E4 - F4 E4 - - G3 - D4 - B3 - A3 - E4 - D4 - C4 B3 A3 -", { speed: 2.5 });

spawn({ x: 0, z: 78 });
hearts(3);
level("world", { x: 26, z: 88, color: "#ffcf4a" });
lamp({ x: 18, z: 74, y: 6, color: "#ffcf8a" });

// Pike's riddle: the right answer opens the gate, a wrong one can be asked again.
talk({ x: -12, z: 60, name: "Pike", color: "#3f7f78", lines: [
  "A visitor! And you brought oil. Nell sent you, then.",
  "Nobody passes without a riddle. House rules.",
  "What gets wetter the more it dries?",
], choices: [
  { say: "The sea", reply: "The sea dries nothing. Have another think, then ask me again." },
  { say: "A towel", add: "answer", reply: "A towel! Go on through. Five sparks, then bring the flame to the lamp." },
  { say: "A fish", reply: "A dry fish is a sad fish. Ask me again." },
] });
for (const x of [-54.5, 54.5]) box({ x, z: 38, w: 91, d: 5, h: 8, color: "#56617a" });
gate({ x: 0, z: 38, w: 18, color: "#6fb7a8", needs: { answer: 1 } });

// Hot pools and bats, each one heart.
for (const [x, z, r] of [[-34, 6, 10], [36, -8, 11], [-28, -44, 9], [58, -52, 10]]) {
  const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#ff6a3a", emissive: "#ff6a3a", emissiveIntensity: 0.9 }));
  pool.position.set(x, heightAt(x, z) + 0.2, z);
  scene.add(pool);
  zone({ x, z, r, hurt: true, enter: "Hot! Keep out of the pools" });
}
walker({ path: [[-80, -14], [-48, -14]], speed: 13, hurt: true, enter: "A bat! Mind your head", color: "#4b3a6b" });
walker({ path: [[70, 20], [70, -26]], speed: 14, hurt: true, enter: "A bat! Mind your head", color: "#4b3a6b" });

for (const [x, z] of [[-66, 16], [-64, -34], [50, 18], [84, -30], [34, -66]]) pickup({ x, z, add: "spark", color: "#7df0ff" });

// The flame, and the lamp it lights.
carry({ x: -82, z: -72, to: { x: 0, z: -66, r: 6 }, name: "flame", add: "flame", say: "The lamp is lit", color: "#ff9a3d" });
sign("The lamp", { x: 16, z: -72, glow: 1 });
tower({ x: 0, z: -84, r: 6, h: 20, roof: "#ffcf4a" });
goal({ oil: 4, spark: 5, flame: 1 }, { win: "The light is back, and the boats come home. You win!" });

rocks(40, { area: [-96, -96, 96, -88] });
mushrooms(40, { area: [-94, -90, 94, 30] });
`;

export const LIGHTHOUSE_FILES: Readonly<Record<string, string>> = { "index.html": page("The dark lighthouse", "#1a2748"), "world.js": village, "cave.js": cave };
