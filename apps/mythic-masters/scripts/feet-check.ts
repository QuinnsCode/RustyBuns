// Foot check (#7222): walk each starter at rest, 35% and 70% of top speed; how far a planted foot slides a frame, floats or sinks, how far the solved foot misses its planted spot, and frames with no foot down. All as % of height. `bun scripts/feet-check.ts [ids]`
import { join } from "node:path";
import { rigFromWire } from "@rustybuns/rig";
import { loadGlb } from "@rustybuns/rig/model";
import { BeastRig, Puppet, type Beast } from "../src/beasts.ts";
import { body, ROSTER } from "../src/roster.ts";
import { newMatch } from "../src/sim.ts";
const APP = join(import.meta.dir, "..");
async function beast(id: string): Promise<Beast> {
  const sheet = BeastRig(await Bun.file(join(APP, "public", "models", `${id}.rig.json`)).json());
  const model = await loadGlb(await Bun.file(join(APP, "public", "models", `${id}.glb`)).arrayBuffer(), id);
  const t = (a: number[]): [number, number, number] => [a[0]!, a[1]!, a[2]!];
  return { model, sheet, rig: rigFromWire({ ...sheet, grid: { ...sheet.grid, dims: t(sheet.grid.dims), origin: t(sheet.grid.origin) } }) };
}
const ids = (process.argv[2] ?? "hodag,squonk,agropelter,jackalope,tatzelwurm").split(",");
for (const id of ids) {
  const c = ROSTER.find((x) => x.id === id)!;
  const b = await beast(id);
  for (const frac of [0, 0.35, 0.7]) {
    const p = new Puppet(b, body(c), c.archetype);
    const f = newMatch(c, c).f[0], h = body(c).height, v = f.b.topSpeed * frac;
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
    for (let i = 0; i < 30; i++) p.update(f, 1 / 60, i);
    f.vel = { x: v, y: 0, z: 0 };
    const feet: any[] = (p as any).feet;
    let miss = 0, missSum = 0, slide = 0, stance = 0, floatSum = 0, sinkMax = 0, floatMax = 0, airAll = 0, frames = 0;
    let prev = p.feetWorld(); const wasT = feet.map(() => 1);
    for (let i = 30; i < 330; i++) {
      f.pos.x += v / 60;
      p.update(f, 1 / 60, i);
      const now = p.feetWorld();
      if (i < 90) { prev = now; continue; }
      frames++;
      if (now.every((q) => q.y > 0.03 * h)) airAll++;
      now.forEach((q, k) => { const was = wasT[k]; wasT[k] = feet[k].t; if (was < 1) return;
        if (feet[k].t >= 1) { // planted per the puppet
          stance++;
          slide += Math.hypot(q.x - prev[k]!.x, q.z - prev[k]!.z); miss = Math.max(miss, q.distanceTo(feet[k].planted)); missSum += q.distanceTo(feet[k].planted);
          floatSum += Math.max(0, q.y); floatMax = Math.max(floatMax, q.y); sinkMax = Math.max(sinkMax, -q.y);
        }
      });
      prev = now;
    }
    const n = feet.length;
    console.log(`${id.padEnd(11)} v=${v.toFixed(1).padStart(4)} feet=${n} h=${h.toFixed(2)} slide/stance-frame=${(100 * slide / Math.max(1, stance) / h).toFixed(2)}%h float avg=${(100 * floatSum / Math.max(1, stance) / h).toFixed(1)}%h max=${(100 * floatMax / h).toFixed(1)}%h sink=${(100 * sinkMax / h).toFixed(1)}%h noFootDown=${airAll}/${frames} stanceShare=${(stance / (frames * n)).toFixed(2)} miss avg=${(100 * missSum / Math.max(1, stance) / h).toFixed(1)}%h max=${(100 * miss / h).toFixed(1)}%h`);
  }
}
