// Per park: the spots where a camera 4 m up, facing the landmark, sees the most kit. Writes tmp/views.json for scout.ts.
import { level as lvl } from "../../test/parks.ts";
import type { ParkLevel, Peak } from "../../src/levels/park.ts";
import { mulberry32 } from "@rustybuns/util";
const shots: object[] = [], WEATHER: Record<string, string> = { zion: "golden", arches: "golden", haleakala: "dusk" };
for (const id of process.argv.slice(2)) {
  const l = await lvl(id) as ParkLevel, rnd = mulberry32(3), b = l.bounds, m = l.landmarks.find((q): q is Peak => q.kind === "peak"), r: { s: number; n: number; x: number; z: number; face: number }[] = [];
  if (!m) { console.log(id, "no peak"); continue; }
  const until = performance.now() + 6000;
  while (performance.now() < until) {
    const x = b.minX + 60 + rnd() * (b.maxX - b.minX - 120), z = b.minZ + 60 + rnd() * (b.maxZ - b.minZ - 120), face = Math.atan2(m.x - x, m.z - z), fx = Math.sin(face), fz = Math.cos(face), y = l.height(x, z);
    if (process.env.FACE) { const [a, b2] = process.env.FACE.split(",").map(Number); if (face < a! || face > b2!) continue; }
    const cx = x - fx * 9, cz = z - fz * 9, cy = Math.max(y, l.height(cx, cz)) + 3; let s = 0, n = 0;
    if (Math.abs(l.height(x + 3, z) - y) > 1.2 || Math.abs(l.height(x, z + 3) - y) > 1.2) continue;
    for (const p of l.pieces) {
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < 14 || d > 160 || (dx * fx + dz * fz) / d < 0.8) continue;
      const a = Math.min(0.05, Math.max(p.w, p.d) * Math.min(8, Math.max(0.5, Math.abs(p.h1 - p.h0), Math.max(p.h0, p.h1) - l.ground.height(p.x, p.z))) / (d * d)); if (a < 0.002) continue;
      const top = l.height(p.x, p.z) + 0.3; let ok = true;
      for (let k = 1; k < 8 && ok; k++) ok = l.height(cx + dx * k / 8, cz + dz * k / 8) < cy + (top - cy) * k / 8 + 0.2;
      if (ok) { s += a; n++; }
    }
    // the landmark itself must stand clear of the hills
    const rise = m.y + m.tall * 0.35; let clear = true; for (let k = 1; k <= 30 && clear; k++) { const u = k * 15 / Math.hypot(m.x - cx, m.z - cz); clear = l.height(cx + (m.x - cx) * u, cz + (m.z - cz) * u) < cy + (rise - cy) * u; }
    if (clear) r.push({ s, n, x, z, face });
  }
  r.sort((p, q) => q.s - p.s);
  const top: typeof r = []; for (const q of r) if (top.length < 6 && top.every((t) => Math.hypot(t.x - q.x, t.z - q.z) > 60)) top.push(q);
  for (const q of top) shots.push({ name: `${id} ${top.indexOf(q)}`, park: `${id}&weather=${WEATHER[id] ?? "golden"}`, at: { x: q.x, z: q.z, yaw: q.face + 1.3, speed: 14 }, face: q.face, cam: [1, 3, 9] });
  console.log(id, l.pieces.length, r.length, "views;", top.map((q) => `${q.s.toFixed(2)}/${q.n} @${q.x.toFixed(0)},${q.z.toFixed(0)} f${q.face.toFixed(2)}`).join(" | "));
}
await Bun.write(import.meta.dir + "/shots.json", JSON.stringify(shots));
process.exit(0);
