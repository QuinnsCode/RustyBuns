// Physics judge for Skate Tech Park: runs fixed headless rides and scores them against reference.json.
// bun scripts/judge/score.ts [path to a RustyBuns checkout or to apps/skate-tech-park] [--json]
// Froude scaling: lengths in board lengths L, times in sqrt(L/g), speeds in sqrt(gL), accelerations in g.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { readReference } from "./reference.ts";

const DEFAULT = resolve(import.meta.dir, "../..");
const arg = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? DEFAULT;
const app = existsSync(join(arg, "src/sim.ts")) ? resolve(arg) : resolve(arg, "apps/skate-tech-park");
const sim = await import(join(app, "src/sim.ts"));
const lv = await import(join(app, "src/level.ts"));
const pcs = await import(join(app, "src/levels/pieces.ts"));
const metrics = readReference("reference.json");

const { DT, IDLE, start, step } = sim;
type S = ReturnType<typeof start>;
const BOUNDS = { minX: -2000, maxX: 2000, minZ: -2000, maxZ: 2000 };
const flat = lv.makeLevel({ name: "judge-flat", pieces: [], rails: [], spawns: [], bounds: BOUNDS });
const L = 2 * lv.BOARD.halfLen;
const run = (s: S, inp: object, level = flat) => step(s, { ...IDLE, ...inp }, level);

// gravity, measured: drop the board from high over flat ground
const G = (() => {
  const s = Object.assign(start(0, 0, 0, flat), { air: true, y: 500, vy: 0 });
  for (let i = 0; i < 30; i++) run(s, {});
  return -s.vy / (30 * DT);
})();
const t0 = Math.sqrt(L / G), v0 = Math.sqrt(G * L);

const at = (v: number) => Object.assign(start(0, 0, 0, flat), { speed: v });

function ollie() {
  const s = at(1.07 * v0); // 3 m/s real
  for (let i = 0; i < 30; i++) run(s, {});
  const before = s.speed;
  run(s, { jump: true });
  let n = 0;
  while (s.air && n < 1000) { run(s, {}); n++; }
  const air = s.airTime;
  run(s, {});
  return { ollieAir: air / t0, rollAway: s.speed / before };
}

function flip() {
  const s = at(1.07 * v0);
  run(s, { jump: true }); run(s, {});
  run(s, { flick: "kickflip" });
  let n = 1;
  while (s.air && !s.tricks.includes("kickflip") && n < 1000) { run(s, {}); n++; }
  return { flipTime: s.tricks.includes("kickflip") ? (n * DT) / t0 : sim.flickTime("kickflip") / t0 };
}

function coast() {
  const s = at(1.428 * v0);
  let d = 0;
  for (let i = 0; i < 600 / DT && Math.abs(s.speed) > 0.01; i++) { const z = s.z; run(s, {}); d += s.z - z; }
  return { coastDistance: d / L };
}

function push() {
  const s = at(0);
  let top = 0, half = -1;
  const speeds: number[] = [];
  for (let i = 0; i < 40 / DT; i++) { run(s, { throttle: 1 }); speeds.push(s.speed); top = Math.max(top, s.speed); }
  half = speeds.findIndex((v) => v >= top / 2);
  return { pushTop: top / v0, pushAccel: top / 2 / ((half + 1) * DT) / G };
}

function carve() {
  const s = at(0);
  for (let i = 0; i < 40 / DT; i++) run(s, { throttle: 1 });
  for (let i = 0; i < 1 / DT; i++) run(s, { throttle: 1, steer: 1 });
  const y0 = s.yaw, n = Math.round(1 / DT);
  let v = 0;
  for (let i = 0; i < n; i++) { run(s, { throttle: 1, steer: 1 }); v += s.speed / n; }
  const lat = (v * (s.yaw - y0)) / (n * DT) / G;
  const k = at(0.536 * v0); // 1.5 m/s real
  run(k, { steer: 1 }); run(k, { steer: 1 });
  const ky = k.yaw, m = Math.round(0.25 / DT);
  let kv = 0;
  for (let i = 0; i < m; i++) { run(k, { steer: 1 }); kv += k.speed / m; }
  const rate = (k.yaw - ky) / (m * DT);
  return { carveLateral: lat, carveRadiusSlow: kv / rate / L };
}

function grind() {
  const rail = { kind: "rail" as const, a: { x: 0, z: 0 }, b: { x: 0, z: 400 }, y: 1.5 };
  const level = lv.makeLevel({ name: "judge-rail", pieces: [], rails: [rail], spawns: [], bounds: BOUNDS });
  const v = 1.428 * v0;
  const s = Object.assign(start(0, 5, 0, level), { air: true, y: 1.6, vx: 0, vz: v, vy: -0.5, speed: v, airTime: 0.5 });
  for (let i = 0; i < 10 && s.grind < 0; i++) step(s, { ...IDLE }, level);
  if (s.grind < 0) return { grindKeep: NaN };
  const z0 = s.z, entry = s.speed;
  while (s.grind >= 0 && s.z - z0 < 3 * L) step(s, { ...IDLE, steer: Math.max(-1, Math.min(1, s.balance * 2)) }, level);
  return { grindKeep: s.grind >= 0 || s.bail <= 0 ? s.speed / entry : NaN };
}

// a push still works on a gentle street grade: the share of the flat push left pushing up a 6 deg (10.5%) hill, net of gravity
function pushGrade() {
  const th = (6 * Math.PI) / 180, d = 400;
  const hill = lv.makeLevel({ name: "judge-hill", pieces: [lv.piece("ramp", "hill", 0, d / 2, 0, 40, d, 0, d * Math.tan(th))], rails: [], spawns: [], bounds: BOUNDS });
  const accel = (level: typeof flat, z: number, grav: number) => {
    const s = Object.assign(start(0, z, 0, level), { speed: 0.5 * v0 });
    run(s, { throttle: 1 }, level);
    const a = s.speed, n = Math.round(0.3 / DT);
    for (let i = 0; i < n; i++) run(s, { throttle: 1 }, level);
    return (s.speed - a) / (n * DT) + grav;
  };
  return { pushGrade: accel(hill, 40, G * Math.sin(th)) / accel(flat, 40, 0) };
}

// a long hill gives the board speed until only the wheels and the air hold it back: no input, 50 L down a 6 deg street grade from push top
function hillRoll() {
  const th = (6 * Math.PI) / 180, d = 2000, from = 1.61 * v0;
  const hill = lv.makeLevel({ name: "judge-downhill", pieces: [lv.piece("ramp", "hill", 0, d / 2, 0, 40, d, 0, d * Math.tan(th))], rails: [], spawns: [], bounds: BOUNDS });
  const s = Object.assign(start(0, 1900, Math.PI, hill), { speed: from });
  for (let i = 0; i < 120 / DT && 1900 - s.z < 50 * L && s.speed > 0.01; i++) run(s, {}, hill);
  return { hillRoll: s.speed / v0 };
}

// a manual leaned forward until its front wheels come down (push held through it): the board rolls on, nobody falls
function manualSetDown() {
  const s = at(1.07 * v0), before = s.speed;
  for (let i = 0; i < 3 / DT && (s.manual || i === 0) && s.bail <= 0; i++) run(s, { manual: 1, throttle: 1 });
  run(s, {});
  return { manualSetDown: s.bail > 0 ? 0 : s.speed / before };
}

// the highest drop onto flat ground the rider rolls away from at a cruise, searched in board lengths up to 20
function dropLimit() {
  const rides = (h: number) => {
    const s = Object.assign(start(0, 0, 0, flat), { air: true, y: h * L, vy: 0, vz: 1.07 * v0, speed: 1.07 * v0, airTime: 0.5 });
    for (let i = 0; i < 2000 && s.air; i++) run(s, {});
    run(s, {});
    return s.bail <= 0;
  };
  let lo = 0, hi = 20;
  if (rides(hi)) return { dropLimit: hi };
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (rides(m)) lo = m; else hi = m; }
  return { dropLimit: lo };
}

// the game's own creek pipe is wide and shallow; `radius` (board lengths) builds a round one of a real ramp's proportions instead, wall as tall as its transition
function pipe(rider: (s: S, h: number) => object, secs: number, from = 0.5, radius?: number) {
  const K = pcs.K, R = (radius ?? 0) * L, hp = pcs.halfpipe({ x: 0, z: 0 }, radius ? { w: (2 * R + 14) / K, d: 40, h: R / K } : { w: 20, d: 40, h: 3 });
  const level = lv.makeLevel({ name: "judge-pipe", pieces: hp.pieces, rails: [], spawns: [], bounds: BOUNDS });
  const h = Math.max(...hp.rails.map((r: { y: number }) => r.y));
  const s = Object.assign(start(0, 0, Math.PI / 2, level), { speed: Math.sqrt(2 * G * from * h) });
  const peaks: number[] = [];
  let side = 0, peak = 0;
  for (let i = 0; i < secs / DT; i++) {
    step(s, { ...IDLE, ...rider(s, h) }, level);
    const w = Math.abs(s.x) > 5 ? Math.sign(s.x) : 0;
    if (w && w !== side) { if (side) peaks.push(peak); side = w; peak = 0; }
    if (w) peak = Math.max(peak, s.y);
  }
  if (side) peaks.push(peak);
  return { peaks, h };
}

function halfpipe() {
  // no input, in the same round mini ramp as the pump (3 board length transition): what four walls of coasting keep
  const idle = pipe(() => ({}), 20, 0.5, 3).peaks.slice(0, 4);
  const decay = idle.length > 1 ? (idle[idle.length - 1]! / idle[0]!) ** (1 / (idle.length - 1)) : NaN;
  // a rider pumping the walls only, in a mini ramp of real proportions (a 2.4 m transition under a 0.8 m board): legs held on the transitions (where the game's push turns into a pump), never on the flat bottom, and let go near the coping
  const pumped = pipe((s, h) => ({ throttle: Math.abs(s.x) > 4 && s.y < 0.85 * h ? 1 : 0 }), 30, 0.5, 3);
  // gain on the first wall: the ride starts at the bottom with just enough speed for half the wall
  const gain = pumped.peaks.length ? Math.min(pumped.peaks[0]!, pumped.h) / (0.5 * pumped.h) : NaN; // capped at the coping: past it the rider let go
  // sustained vert, in a ramp as tall as the clips' (3.4 m under a 0.8 m board): dropped in from half a wall over the coping with the push held, the air it settles at (the tenth wall)
  const vert = pipe(() => ({ throttle: 1 }), 60, 1.5, 4.25);
  const settled = vert.peaks[9] ?? NaN;
  return { pipeDecay: decay, pumpGain: gain, vertAir: Math.max(0, settled - vert.h) / vert.h, _peaksIdle: idle, _peaksPumped: pumped.peaks.slice(0, 8), _peaksVert: vert.peaks.slice(0, 10) };
}

const game: Record<string, number | number[]> = { ...ollie(), ...flip(), ...coast(), ...push(), ...pushGrade(), ...hillRoll(), ...carve(), ...grind(), ...manualSetDown(), ...dropLimit(), ...halfpipe() };
const score = (x: number, t: number, tol: number) => (!Number.isFinite(x) ? 0 : Math.max(0, Math.min(100, 100 * (1 - (Math.abs(x - t) - tol) / (2 * tol)))));
const rows = Object.entries(metrics).map(([k, m]) => {
  const x = game[k] as number;
  return { metric: k, target: m.target, tol: m.tol, game: Number.isFinite(x) ? +x.toFixed(3) : null, score: Math.round(score(x, m.target, m.tol)), weight: m.weight, kind: m.kind, unit: m.unit };
});
const total = rows.reduce((n, r) => n + r.score * r.weight, 0) / rows.reduce((n, r) => n + r.weight, 0);
if (process.argv.includes("--json")) console.log(JSON.stringify({ app, G, L, t0, v0, rows, total, raw: game }, null, 2));
else {
  console.log(`judge: ${app}\nscale: L ${L} m, g ${G.toFixed(2)}, t0 ${t0.toFixed(3)} s, v0 ${v0.toFixed(2)} m/s\n`);
  console.log("metric".padEnd(16) + "target".padStart(8) + "  +/-".padEnd(8) + "game".padStart(8) + "score".padStart(7) + "  w   kind");
  for (const r of rows) console.log(r.metric.padEnd(16) + String(r.target).padStart(8) + `  ${r.tol}`.padEnd(8) + String(r.game ?? "n/a").padStart(8) + String(r.score).padStart(7) + `  ${String(r.weight).padEnd(3)} ${r.kind}`);
  console.log(`\nweighted total: ${total.toFixed(1)} / 100`);
  console.log(`pipe peaks idle ${(game._peaksIdle as number[]).map((p) => p.toFixed(2)).join(" ")} | wall-pumped ${(game._peaksPumped as number[]).map((p) => p.toFixed(2)).join(" ")} | vert ${(game._peaksVert as number[]).map((p) => p.toFixed(2)).join(" ")} (walls: creek pipe 6, mini ramp ${(3 * L).toFixed(1)}, vert ramp ${(4.25 * L).toFixed(1)})`);
}
