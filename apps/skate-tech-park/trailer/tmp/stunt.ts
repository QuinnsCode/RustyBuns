import { level as lvl } from "../../test/parks.ts";
import type { ParkLevel } from "../../src/levels/park.ts";
import { IDLE, start, step } from "../../src/sim.ts";
import { Driver, holdOf } from "../../src/agent.ts";
import { mulberry32 } from "@rustybuns/util";
const r = mulberry32(5), f4 = (n: number) => +n.toFixed(4);
async function hunt(id: string, make: () => { at: { x: number; z: number; yaw: number; speed: number }; moves: object[] }, secs: number) {
  const l = await lvl(id) as ParkLevel, out: { s: number; t: string }[] = []; const until = performance.now() + 20000; let tried = 0;
  while (performance.now() < until) {
    tried++; const c = make(), { at } = c, s = { ...start(at.x, at.z, at.yaw, l), speed: at.speed, vx: Math.sin(at.yaw) * at.speed, vz: Math.cos(at.yaw) * at.speed }, d = new Driver(); void d.ride(c.moves.map(holdOf));
    let bail = false, g = 0, air = 0, best = 0, t0 = 0, y0 = 0, x0 = 0, z0 = 0, drop = 0, when = 0, far = 0, land = 0; const names = new Set<string>(), gr: number[] = [];
    for (let i = 0; i < 60 * secs && !bail; i++) {
      step(s, { ...IDLE, ...d.next() }, l); bail = s.bail > 0; if (s.last) names.add(s.last.name); if (s.grind >= 0) { g++; gr.push(i / 60); }
      if (s.air) { if (!air) { t0 = i / 60; y0 = s.y; x0 = s.x; z0 = s.z; } air++; } else { if (air > best) { best = air; drop = y0 - s.y; when = t0; far = Math.hypot(s.x - x0, s.z - z0); land = i / 60; } air = 0; }
    }
    if (!bail && g > 90 && Math.abs(s.speed) > 8) out.push({ s: best / 60 + g / 60 + names.size * 0.15, t: `air ${(best / 60).toFixed(2)}s from ${when.toFixed(2)} to ${land.toFixed(2)}, down ${drop.toFixed(0)} far ${far.toFixed(0)}, grind ${(g / 60).toFixed(1)}s ${gr[0]?.toFixed(2)}-${gr.at(-1)?.toFixed(2)} | ${[...names]}\n  ${JSON.stringify(c)}` });
  }
  out.sort((a, b) => b.s - a.s); console.log(`== ${id} ${tried} tried ${out.length} land`); for (const o of out.slice(0, 4)) console.log(o.t);
}
await hunt("hawaii-volcanoes", () => { const yaw = 2.35633, b = [16,24,34][Math.floor(r()*3)]! + r() * 4; return { at: { x: f4(130.213 - Math.sin(yaw) * b + (r() - 0.5) * 0.3), z: f4(241.829 - Math.cos(yaw) * b + (r() - 0.5) * 0.3), yaw: f4(yaw + 0), speed: f4(19 + r() * 10) }, moves: [{ seconds: f4(3 + r() * 3.5), push: 1, jets: true }, { seconds: f4(1 + r() * 0.4), ollie: true, trick: r() < 0.5 ? "kickflip" : "tre flip" }, { seconds: 1.5 }] }; }, 8);
process.exit(0);
