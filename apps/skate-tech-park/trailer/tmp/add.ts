import { level as lvl } from "../../test/parks.ts";
const f = import.meta.dir + "/shots.json", shots = await Bun.file(f).json();
const U = { x: -606, z: -659, yaw: Math.PI / 2, speed: 30 }, H = { x: -78, z: 62, yaw: -1.787, speed: 30 }, Y = "yosemite-falls&weather=noon", D = "half-dome&weather=golden";
shots.push({ name: "upper front", park: Y, at: U, face: -1.2, cam: [0, -2, 9], wait: 1.9 }, { name: "upper side", park: Y, at: U, face: -0.5, cam: [0, 1, 22], wait: 2.4 }, { name: "upper lip", park: Y, at: U, face: 1.6, cam: [2, 3, 9], wait: 1.1 },
  { name: "dome behind", park: D, at: H, face: -1.6, cam: [2, 3, 9], wait: 1.2 }, { name: "dome front", park: D, at: H, face: 1.0, cam: [0, -2, 9], wait: 2.6 }, { name: "dome side", park: D, at: H, face: 1.35, cam: [0, 2, 24], wait: 3 });
const l = await lvl("hawaii-volcanoes"), r = l.rails.find((q) => !q.chain && Math.hypot(q.a.x - q.b.x, q.a.z - q.b.z) > 60)!, yaw = Math.atan2(r.b.x - r.a.x, r.b.z - r.a.z);
console.log("rail", r, yaw);
const at = { x: r.a.x - Math.sin(yaw) * 34, z: r.a.z - Math.cos(yaw) * 34, yaw, speed: 28 }, K = "hawaii-volcanoes&weather=golden";
shots.push({ name: "rail up", park: K, at, face: yaw, cam: [2, 2.4, 8], wait: 3 }, { name: "rail peak", park: K, at, face: 2.6, cam: [0, 0, 12], wait: 4.2 }, { name: "rail end", park: K, at, face: yaw + 2.4, cam: [0, -1, 12], wait: 4.6 });
await Bun.write(f, JSON.stringify(shots)); process.exit(0);
