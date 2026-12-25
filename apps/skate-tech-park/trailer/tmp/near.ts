// near.ts <park> <x> <z> <r> <minTurn> <maxTurn> [secs]: rides that land, starting within r of a spot and heading minTurn..maxTurn off the landmark, best kit in view over the whole line.
import { level as lvl } from "../../test/parks.ts";
import type { ParkLevel, Peak } from "../../src/levels/park.ts";
import { IDLE, start, step } from "../../src/sim.ts";
import { Driver, holdOf } from "../../src/agent.ts";
import { mulberry32 } from "@rustybuns/util";
const [id = "", X, Z, R, t0, t1, secs = "40"] = process.argv.slice(2), l = await lvl(id) as ParkLevel, rnd = mulberry32(11), mark = l.landmarks.find((m): m is Peak => m.kind === "peak")!;
const FL = ["kickflip", "tre flip", "laser flip", "360 hardflip", "nightmare flip", "double kickflip"], pick = () => FL[Math.floor(rnd() * FL.length)]!;
const near = l.pieces.filter((p) => Math.hypot(p.x - Number(X), p.z - Number(Z)) < Number(R) + 260);
function busy(x: number, y: number, z: number, face: number) {
  const fx = Math.sin(face), fz = Math.cos(face), cx = x - fx * 8, cz = z - fz * 8, cy = Math.max(y, l.height(cx, cz)) + 2.4; let s = 0;
  for (const p of near) {
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < 12 || d > 140 || (dx * fx + dz * fz) / d < 0.8) continue;
    const a = Math.min(0.05, Math.max(p.w, p.d) * Math.min(8, Math.max(0.5, Math.abs(p.h1 - p.h0), Math.max(p.h0, p.h1) - l.ground.height(p.x, p.z))) / (d * d)); if (a < 0.002) continue;
    const top = l.height(p.x, p.z) + 0.3; let ok = true; for (let k = 1; k < 6 && ok; k++) ok = l.height(cx + dx * k / 6, cz + dz * k / 6) < cy + (top - cy) * k / 6 + 0.2;
    if (ok) s += a;
  }
  return s;
}
const out: { score: number; text: string }[] = [], until = performance.now() + Number(secs) * 1000; let tried = 0;
while (performance.now() < until) {
  tried++;
  const a = rnd() * 6.283, q = Math.sqrt(rnd()) * Number(R), x = Number(X) + Math.cos(a) * q, z = Number(Z) + Math.sin(a) * q, face = Math.atan2(mark.x - x, mark.z - z), yaw = face + (rnd() < 0.5 ? -1 : 1) * (Number(t0) + rnd() * (Number(t1) - Number(t0))), speed = 16 + rnd() * 10;
  const moves = [{ seconds: 0.5 + rnd() * 0.9, push: 1 }, { seconds: 0.95 + rnd() * 0.3, ollie: true, trick: pick() }, { seconds: 0.5 + rnd() * 0.3, manual: "tail" }, { seconds: 0.3 + rnd() * 0.4, push: 1 }, { seconds: 0.95 + rnd() * 0.3, ollie: true, trick: pick() }, { seconds: 1.4, push: 0.6 }].map((m) => ({ ...m, seconds: +m.seconds.toFixed(4) }));
  const s = { ...start(x, z, yaw, l), speed, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed }, dr = new Driver(); void dr.ride(moves.map(holdOf));
  let bail = false, hi = 0, hiAt = 0, sum = 0, m = 0, slow = 99, g = 0; const tricks = new Set<string>(), log: string[] = [];
  for (let i = 0; i < 60 * 5.6 && !bail; i++) {
    step(s, { ...IDLE, ...dr.next() }, l); bail = s.bail > 0; slow = Math.min(slow, s.air ? 99 : Math.abs(s.speed)); if (slow < 9) bail = true;
    const h = s.y - l.height(s.x, s.z); if (s.air && h > hi) { hi = h; hiAt = i / 60; } if (s.grind >= 0) g++; if (s.last) tricks.add(s.last.name);
    if (i % 40 === 30) { const v = busy(s.x, s.y, s.z, face); sum += v; m++; log.push(v.toFixed(2)); }
  }
  if (bail) continue;
  out.push({ score: sum / m + Math.min(hi, 6) * 0.012 + Math.min(g, 60) * 0.001, text: `busy ${(sum / m).toFixed(2)} [${log}] hi ${hi.toFixed(1)}@${hiAt.toFixed(2)} grind ${(g / 60).toFixed(1)} ${[...tricks].join(",")}\n  at: { x: ${x.toFixed(2)}, z: ${z.toFixed(2)}, yaw: ${yaw.toFixed(4)}, speed: ${speed.toFixed(2)} }, face: ${face.toFixed(3)}, marks: MARKS, moves: ${JSON.stringify(moves)}` });
}
out.sort((a, c) => c.score - a.score); console.log(`== ${process.argv.slice(2)}: ${tried} tried ${out.length} land`); for (const o of out.slice(0, 4)) console.log(o.text); process.exit(0);
