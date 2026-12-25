import { build } from "../../test/parks.ts";
import { LEVELS } from "../../src/levels/index.ts";
import { drive, SURVEYED } from "../../test/lines.ts";
import type { ParkLevel } from "../../src/levels/park.ts";
import { IDLE, start, step } from "../../src/sim.ts";
const near = (l: ParkLevel, x: number, z: number, r: number) => l.pieces.filter((p) => Math.hypot(p.x - x, p.z - z) < r).length + l.rails.filter((p) => !p.chain && Math.hypot(p.a.x - x, p.a.z - z) < r).length;
for (const e of LEVELS) {
  if (e.id === "plaza") continue;
  const l = await build(e) as ParkLevel;
  // sky rails: long straight bars
  const long = l.rails.filter((r) => !r.chain && Math.hypot(r.a.x - r.b.x, r.a.z - r.b.z) > 60);
  const out: string[] = [];
  for (const r of long) {
    const len = Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z), yaw = Math.atan2(r.b.x - r.a.x, r.b.z - r.a.z), ux = Math.sin(yaw), uz = Math.cos(yaw);
    let best = { g: 0, end: 0, air: 0, sp: 0, bail: true, d: 0 };
    for (const sp of [20, 24, 28]) for (const run of [16, 24, 34]) {
      const s = { ...start(r.a.x - ux * run, r.a.z - uz * run, yaw, l), speed: sp, vx: ux * sp, vz: uz * sp };
      let g = 0, air = 0, was = false, x0 = 0, z0 = 0, d = 0, bail = false, off = 0;
      for (let i = 0; i < 60 * 16; i++) {
        step(s, { ...IDLE, throttle: 1, boost: true }, l);
        if (s.grind >= 0) { g++; was = true; x0 = s.x; z0 = s.z; off = s.y; } else if (was && s.air) { air++; d = Math.hypot(s.x - x0, s.z - z0); } else if (was && g > 30) { bail = s.bail > 0; break; }
        if (s.bail > 0) { bail = true; break; }
      }
      if (g / 60 > best.g && (!bail || best.bail)) best = { g: g / 60, end: off - l.height(x0, z0), air: air / 60, sp, bail, d };
    }
    out.push(`rail ${len.toFixed(0)}m kit120=${near(l, r.b.x, r.b.z, 120)} grind ${best.g.toFixed(1)}s off ${best.end.toFixed(0)}m up, fly ${best.d.toFixed(0)}m ${best.air.toFixed(1)}s ${best.bail ? "BAIL" : "ok"} @${best.sp}`);
  }
  console.log(e.id, l.weather, l.biome, out.join(" | "));
  for (const g of l.gaps) if (g.min >= 40) console.log("   gap", g.name, "min", g.min, "len", Math.hypot(g.b.x - g.a.x, g.b.z - g.a.z).toFixed(0), "drop", (l.height(g.a.x, g.a.z) - l.height(g.b.x, g.b.z)).toFixed(0), "kit120", near(l, (g.a.x + g.b.x) / 2, (g.a.z + g.b.z) / 2, 120), "at", g.a.x.toFixed(0), g.a.z.toFixed(0), "→", g.b.x.toFixed(0), g.b.z.toFixed(0));
}
process.exit(0);
