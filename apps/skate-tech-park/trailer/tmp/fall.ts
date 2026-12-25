// The three great drops, ridden as the tests ride them: how long in the air, how far, how high.
import { level as lvl } from "../../test/parks.ts";
import type { ParkLevel } from "../../src/levels/park.ts";
import { IDLE, start, step } from "../../src/sim.ts";
for (const [id, spawn, gap] of [["yosemite-falls", "shelf", "Upper Fall"], ["half-dome", "dome run", "Half Dome Face"], ["glacier-point", "plateau", "Glacier Point Gap"], ["zion", "Angels Drop run", "Angels Drop"]] as const) {
  const l = await lvl(id) as ParkLevel, g = l.gaps.find((q) => q.name === gap)!, sp = l.spawns.find((p) => p.name === spawn)!, s = start(sp.x, sp.z, sp.yaw, l), lv = { ...l, obstacles: l.trees };
  let off: number[] | null = null;
  for (let i = 0; i < 60 * 40; i++) {
    const err = Math.atan2(Math.sin(Math.atan2(g.a.x - s.x, g.a.z - s.z) - s.yaw), Math.cos(Math.atan2(g.a.x - s.x, g.a.z - s.z) - s.yaw)), along = (s.x - g.a.x) * Math.sin(s.yaw) + (s.z - g.a.z) * Math.cos(s.yaw);
    step(s, { ...IDLE, throttle: s.speed < 30 ? 1 : -1, boost: !s.air && s.speed < 30, steer: s.air ? 0 : Math.max(-1, Math.min(1, err * 3)), jump: along > 3 && along < 8 && !s.air }, lv);
    if (s.air) off ??= [i, s.x, s.y, s.z]; else if (off) { const d = Math.hypot(s.x - off[1]!, s.z - off[3]!); if (d > 30) { console.log(id, gap, `air ${((i - off[0]!) / 60).toFixed(1)}s far ${d.toFixed(0)}m down ${(off[2]! - s.y).toFixed(0)}m bail ${s.bail > 0} lip ${off.slice(1).map((v) => v.toFixed(0))} land ${s.x.toFixed(0)},${s.z.toFixed(0)}`, JSON.stringify(l.landmarks).slice(0, 300)); break; } off = null; }
  }
}
process.exit(0);
