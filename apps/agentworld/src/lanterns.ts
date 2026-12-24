// The "Lantern gate" ready-made world (worlds.ts): a whole tiny game made only of @world/kit calls. Find the five
// lanterns before the clock runs out, keep clear of the two ghosts, and the gate to the flag opens.
import { page } from "./showcase.ts";

const world = `// Lantern gate: find five lanterns in a minute, mind the ghosts, and the garden gate opens. Reach the flag to win.
import { world, ground, sky, weather, mood, path, box, sign, tower, tent, campfire, bench, pines, mushrooms, spawn, pickup, walker, gate, zone, goal } from "@world/kit";

world({ distance: 235, angle: 50 });
sky("night");
weather("fireflies");
mood({ top: "#141a44", low: "#4a3f7a", fog: "#2c2a58", fill: 1.5, power: 1.1, bloom: 0.6 });
ground({ type: "flat", color: "#3f6b45" });
path([[0, 76], [0, 20], [0, -78]], { width: 7 });

// The start.
spawn({ x: 0, z: 74 });
tent({ x: -16, z: 82 });
campfire({ x: 14, z: 82 });
bench({ x: 22, z: 74 });
sign("Find 5 lanterns", { x: 24, z: 58, glow: 1 });

// Five lanterns, and two ghosts who send you back.
for (const [x, z] of [[-44, 52], [52, 34], [-66, 2], [22, -4], [70, -20]]) pickup({ x, z, add: "lantern", color: "#ffb13a" });
const GHOST = "#cfe6ff";
walker({ path: [[-60, 24], [-14, 24]], speed: 11, back: true, enter: "Boo! Back to the start", color: GHOST });
walker({ path: [[36, -22], [36, 14]], speed: 10, back: true, enter: "Boo! Back to the start", color: GHOST });

// The garden wall, its gate, and the flag behind it.
for (const x of [-56, 56]) box({ x, z: -40.6, w: 88, d: 5, h: 7, color: "#6d6a7c" });
for (const x of [-17, 17]) tower({ x, z: -40.6, r: 4, h: 13, roof: "#8c3b5e" });
gate({ x: 0, z: -40.6, w: 26, h: 9, needs: { lantern: 5 } });
box({ x: 0, z: -78, w: 0.6, d: 0.6, h: 14, y: 0, color: "#e8e2d0" });
box({ x: 3.6, z: -78, w: 7, d: 0.4, h: 4.5, y: 9, color: "#ff4d6d", glow: 1 });
zone({ x: 0, z: -78, r: 7, add: "flag" });
goal({ lantern: 5, flag: 1 }, { time: 60, win: "You lit the garden. You win!" });

pines(26, { area: [-94, -94, -30, -52] });
pines(26, { area: [30, -94, 94, -52] });
mushrooms(30, { area: [-90, -30, 90, 60] });
`;

export const LANTERN_FILES: Readonly<Record<string, string>> = { "index.html": page("Lantern gate", "#2c2a58"), "world.js": world };
