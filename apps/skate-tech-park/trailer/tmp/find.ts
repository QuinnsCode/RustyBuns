// find.ts <park> [n]: lines that land, with the most kit (by size on screen, not hidden by a hill) between the board and the landmark.
import { level as lvl } from "../../test/parks.ts";
import type { ParkLevel, Peak } from "../../src/levels/park.ts";
import { IDLE, start, step } from "../../src/sim.ts";
import { Driver, holdOf } from "../../src/agent.ts";
import { mulberry32 } from "@rustybuns/util";
const [id = "arches", n = "4000"] = process.argv.slice(2);
const l = await lvl(id) as ParkLevel, rnd = mulberry32(7), b = l.bounds;
const mark = l.landmarks.find((m): m is Peak => m.kind === "peak")!;
const FL = ["kickflip", "tre flip", "laser flip", "360 hardflip", "nightmare flip"];
const seen = (cx: number, cy: number, cz: number, x: number, y: number, z: number) => { for (let k = 1; k < 5; k++) { const u = k / 5; if (l.height(cx + (x - cx) * u, cz + (z - cz) * u) > cy + (y - cy) * u + 0.3) return false; } return true; };
/** Share of the picture the kit takes, roughly, from a camera behind the board looking at the landmark. */
function busy(x: number, y: number, z: number, face: number) {
  const fx = Math.sin(face), fz = Math.cos(face), cx = x - fx * 8, cz = z - fz * 8, cy = Math.max(y, l.height(cx, cz)) + 1.6; let sum = 0, count = 0;
  for (const p of l.pieces) {
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < 12 || d > 170) continue;
    const a = Math.abs((dx * fz - dz * fx) / d), f = (dx * fx + dz * fz) / d; if (f < 0.75 || a > 0.62) continue;
    const top = Math.max(p.h0, p.h1), h = Math.max(0.4, top - Math.min(p.h0, p.h1, l.ground.height(p.x, p.z)));
    const share = Math.min(0.05, (Math.max(p.w, p.d) * Math.min(h, 8)) / (d * d)); if (share < 0.002 || !seen(cx, cy, cz, p.x, l.height(p.x, p.z), p.z)) continue;
    sum += share; count++;
  }
  return { sum, count };
}
const out: { score: number; text: string }[] = [];
const until = performance.now() + 45_000; let tried = 0;
for (let k = 0; k < Number(n) && performance.now() < until; k++) { tried++;
  const st = l.spawns.find((p) => p.name === "street line")!, al = -30 + rnd() * 130, sd = (rnd() - 0.5) * 24;
  const street = process.argv[4] === "street", x = street ? st.x + Math.sin(st.yaw) * al + Math.cos(st.yaw) * sd : b.minX + 60 + rnd() * (b.maxX - b.minX - 120), z = street ? st.z + Math.cos(st.yaw) * al - Math.sin(st.yaw) * sd : b.minZ + 60 + rnd() * (b.maxZ - b.minZ - 120), face = Math.atan2(mark.x - x, mark.z - z);
  const first = busy(x, l.height(x, z), z, face); if (first.sum < (street ? 0.05 : 0.12)) continue;
  for (const side of [1, -1]) {
    const yaw = street ? st.yaw + (rnd() - 0.5) * 0.5 : face + side * (1 + rnd() * 0.7), speed = 18 + rnd() * 7, t1 = FL[Math.floor(rnd() * 5)]!, t2 = FL[Math.floor(rnd() * 5)]!;
    const moves = [{ seconds: 0.6 + rnd() * 0.8, push: 1 }, { seconds: 1.1, ollie: true, trick: t1 }, { seconds: 0.7, manual: "tail" }, { seconds: 0.45, push: 1 }, { seconds: 1.1, ollie: true, trick: t2 }, { seconds: 1, push: 0.6 }];
    const s = { ...start(x, z, yaw, l), speed, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed }, dr = new Driver(); void dr.ride(moves.map(holdOf));
    let bail = false, air = 0, grind = 0, sum = 0, cnt = 0, m = 0, hi = 0;
    for (let i = 0; i < 60 * 5 && !bail; i++) { step(s, { ...IDLE, ...dr.next() }, l); bail = s.bail > 0 || Math.abs(s.speed) < 6; if (s.air) { air++; hi = Math.max(hi, s.y - l.height(s.x, s.z)); } if (s.grind >= 0) grind++; if (i % 50 === 25) { const v = busy(s.x, s.y, s.z, face); sum += v.sum; cnt += v.count; m++; } }
    if (bail) continue;
    out.push({ score: sum / m + Math.min(hi, 5) * 0.02 + grind * 0.004, text: `sum ${(sum / m).toFixed(2)} n ${(cnt / m).toFixed(0)} air ${(air / 60).toFixed(1)}s hi ${hi.toFixed(1)}m grind ${(grind / 60).toFixed(1)}s score ${s.score} | at: { x: ${x.toFixed(2)}, z: ${z.toFixed(2)}, yaw: ${yaw.toFixed(4)}, speed: ${speed.toFixed(2)} }, face: ${face.toFixed(3)} moves ${JSON.stringify(moves.map((q) => ({ ...q, seconds: +q.seconds.toFixed(4) })))}` });
  }
}
out.sort((a, c) => c.score - a.score);
console.log(id, tried, "tried", out.length, "land; landmark", mark?.model, Math.round(mark.x), Math.round(mark.z)); for (const o of out.slice(0, 5)) console.log(o.text);
process.exit(0);
